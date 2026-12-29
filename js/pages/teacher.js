// The Teacher: a position, your idea, and an argument about it. Starts from your own mistakes.
// You can move the pieces of BOTH sides. Every move becomes part of a variation tree, gets an engine verdict, and can be
// argued with: "I think mine is better" searches both moves much deeper and says honestly which one is.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import * as llm from '../llm.js';
import { h, icon, modal, toast } from '../ui.js';
import { Board } from '../board.js';
import { createTalk } from '../talkcoach.js';
import { parseReply, analyzeReply } from '../replies.js';
import { movesInText, evalWords, verdict } from '../talklogic.js';
import { legalTargetsFor, checkSquare, engineSafe, gameOverReason } from '../chessutil.js';
import { judgeMove } from '../judge.js';
import { effectiveLoss } from '../evalmath.js';
import { moveWords, replyStory, sanLine } from '../fundcoach.js';
import { createTree, pathTo, gameAt, tokens, lineEnd, moveNumber } from '../vartree.js';
import { pvToSan, sanOf, TAGS } from '../coach.js';
import { playForMove } from '../sound.js';
import { skillForTag, playerLevel, nextGoal, focusSkills, styleProfile } from '../brain.js';
import { START_FEN } from '../analysis.js';

const DAYS = [0, 1, 3, 7, 14, 30];
const SOURCES = [['mistakes', 'My mistakes'], ['patterns', 'My trouble spots'], ['last', 'Last game'], ['free', 'Any position']];
const SIDE = { w: 'White', b: 'Black' };
const DEEP = { depth: 22, movetime: 8000 };

export function positionsFor(source, state, style) {
  if (source === 'mistakes') {
    const now = Date.now();
    return state.mistakes.slice().sort((a, b) => ((a.due || 0) > now) - ((b.due || 0) > now) || a.box - b.box || b.loss - a.loss)
      .map((m) => ({ fen: m.fen, played: m.played, playedSan: m.san, mistakeId: m.id, tag: m.tag, phase: m.phase, loss: m.loss, label: `Move ${m.moveNo} of your game` }));
  }
  if (source === 'patterns') {
    return style.structures.filter((x) => x.example).map((x) => ({ fen: x.example.fen, played: x.example.played, playedSan: x.example.san, loss: x.example.loss, label: `${x.name}: you err here ${x.lift >= 1.15 ? `${x.lift.toFixed(1)}× as often as usual` : 'too'}` }));
  }
  if (source === 'last') {
    const g = state.games.find((x) => x.review && (x.color === 'w' || x.color === 'b'));
    if (!g) return [];
    return g.review.moves.filter((m) => m.color === g.color && m.loss >= 6 && m.fenBefore).sort((a, b) => b.loss - a.loss).slice(0, 6)
      .map((m) => ({ fen: m.fenBefore, played: m.uci, playedSan: m.san, loss: Math.round(m.loss), phase: m.phase, label: `Move ${m.moveNo} of your last game` }));
  }
  return [{ fen: START_FEN, label: 'Starting position' }];
}

export default async function teacher(view, ctx) {
  const state = store.get();
  const style = styleProfile(state.games);
  let source = ctx.query.from || (ctx.query.fen ? 'free' : state.mistakes.length ? 'mistakes' : 'free');
  let list = ctx.query.fen ? [{ fen: ctx.query.fen, label: 'Your position' }] : positionsFor(source, state, style);
  let index = 0;
  let alive = true, talk = null, chess = null, item = null, me = 'w', busy = false, graded = false, thread = [];
  let tree = null, node = null, autoReply = false, visit = 0;

  const log = h('div.tc-log', { 'aria-live': 'polite' });
  const title = h('h2.tc-title');
  const sub = h('div.tc-sub');
  const dock = h('div.tc-dock');
  const actions = h('div.tc-actions');
  const tabs = h('div.seg-pills', { role: 'tablist' });
  const nav = h('div.tc-nav');
  const moveList = h('div.tc-tree');
  const settings = state.settings;

  const board = new Board(h('div'), {
    coords: settings.coords, legalDots: settings.legalDots, autoQueen: true, animate: settings.animations, interactive: true,
    canSelect: (sq) => !busy && !!item && chess.get(sq) && chess.get(sq).color === chess.turn(),
    legalTargets: (sq) => legalTargetsFor(chess, sq),
    onMove: (m) => { if (busy || !talk) return false; boardMove(m.from + m.to + (m.promotion || '')); return true; },
  });

  const say = (nodes, kind = '') => {
    const el = h('div.say', { class: kind }, ...[].concat(nodes).filter(Boolean));
    log.append(el);
    while (log.children.length > 30) log.firstChild.remove();
    requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    return el;
  };
  const show = (lastUci = node && node.uci) => {
    board.setPosition(chess.fen(), { lastMove: lastUci ? { from: lastUci.slice(0, 2), to: lastUci.slice(2, 4) } : null, animate: false, check: checkSquare(chess) });
    board.setInteractive(true);
  };
  const btn = (label, fn, cls = '', ic = null) => h('button.btn.small', { class: cls, type: 'button', onclick: fn }, ic ? icon(ic, 14) : null, label);
  const engineErr = () => say(h('p', 'The engine did not answer. Try that again in a moment.'), 'warn');

  /* ---------------- the variation tree ---------------- */
  /** Move to any point of the tree. */
  function go(target) {
    if (!target || !alive) return;
    if (talk) talk.endPreview();
    visit++; busy = false; node = target; chess = gameAt(node);
    board.clearOverlays(); show();
    if (talk) talk.setSide(chess.turn());
    drawVars();
  }
  function drawVars() {
    if (!tree) { nav.replaceChildren(); moveList.replaceChildren(); return; }
    const b = (name, ic, fn, off) => h('button.btn.small', { type: 'button', 'aria-label': name, title: name, disabled: off || null, onclick: fn }, icon(ic, 15));
    const start = !node.parent, end = !node.children.length;
    nav.replaceChildren(
      b('Back to the start', 'first', () => go(tree.root), start), b('One move back', 'left', () => go(node.parent), start),
      b('One move forward', 'right', () => go(node.children[0]), end), b('To the end of the line', 'last', () => go(lineEnd(node)), end),
      b('Flip the board', 'flip', () => board.flip()),
      h('span.tc-turn', `${SIDE[chess.turn()]} to move`));
    const parts = [];
    for (const t of tokens(tree)) {
      if (t.type === 'open') parts.push(h('span.tc-paren', '('));
      else if (t.type === 'close') parts.push(h('span.tc-paren', ')'));
      else parts.push(h('button.mchip', { type: 'button', class: t.node === node ? 'active' : '', onclick: () => go(t.node) }, t.num ? h('i', t.num) : null, t.node.san));
    }
    const onPath = node.parent;
    moveList.replaceChildren(...[
      parts.length ? h('div.tc-moves', parts) : h('p.xs.muted.m0', 'Move any piece, for either side. Each try is kept here as a variation.'),
      h('div.row.tight.tc-tools',
        btn('Best moves here', ideas, '', 'bulb'),
        btn(`Engine moves for ${SIDE[chess.turn()]}`, engineMove, '', 'cpu'),
        h('label.tc-auto', h('input', { type: 'checkbox', checked: autoReply || null, onchange: (e) => { autoReply = e.target.checked; } }), ' Engine answers my moves'),
        onPath && node.parent.children[0] !== node ? btn('Make main line', () => { tree.promote(node); drawVars(); }, 'ghost') : null,
        onPath ? btn('Delete from here', () => go(tree.remove(node)), 'ghost', 'trash') : null),
    ].filter(Boolean));
  }

  /* ---------------- moves ---------------- */
  /** A move made on the board, for whichever side is to move. */
  async function boardMove(uci) {
    talk.endPreview();
    const from = node;
    const next = tree.add(from, uci);
    if (!next) { show(); return; }
    if (!from.parent && from.fen === item.fen && chess.turn() === me) grade(next.uci);
    go(next);
    playForMove({ captured: next.san.includes('x') ? 'p' : null, flags: next.san.startsWith('O-O') ? 'k' : '', san: next.san }, chess.inCheck());
    const my = visit;
    await review(next);
    if (autoReply && alive && my === visit && !gameOverReason(chess)) await engineMove();
  }
  /** The engine plays the best move for the side to move. */
  async function engineMove() {
    if (busy || !node) return;
    if (gameOverReason(chess)) { say(h('p', `The game is over here: ${gameOverReason(chess)}.`)); return; }
    talk.endPreview();
    busy = true;
    const my = visit, from = node;
    try {
      const engine = await ctx.engine();
      const r = await engine.go({ fen: from.fen, depth: 16, movetime: 1500, multipv: 1 });
      if (!alive || my !== visit) return;
      if (!r.bestmove) return;
      const next = tree.add(from, r.bestmove);
      go(next);
      say(h('p', h('b', `${SIDE[next.color]} plays ${next.san}. `), moveWords(from.fen, next.uci, 2)));
    } catch (e) { engineErr(); } finally { if (my === visit) busy = false; }
  }
  /** Play a move from a given node and jump there (used by the coach's buttons). */
  function playAt(from, uci) { const next = tree.add(from, uci); if (next) go(next); }
  /** Add a whole line as a variation and stand on its first move, so it can be walked with the arrows. */
  function walk(from, ucis) { const added = tree.addLine(from, ucis); if (added.length) go(added[0]); }

  /* ---------------- verdicts ---------------- */
  const turnAround = (text) => text.replace(/\byour\b/g, 'their').replace(/\bYour\b/g, 'Their').replace(/\byou\b/g, 'they').replace(/\bYou\b/g, 'They');
  const words = (fen, uci, n = 2) => { const t = moveWords(fen, uci, n); return fen.split(' ')[1] === me ? t : turnAround(t); };

  /** What the engine thinks of the move that led to `n`, and what it would answer. */
  async function review(n) {
    const from = n.parent, mover = n.color, side = SIDE[mover];
    const head = `${moveNumber(n, { always: true })} ${n.san}`;
    if (new Chess(n.fen).isGameOver() || !engineSafe(n.fen)) { say([h('p', h('b', `${head}: `), gameOverReason(gameAt(n)) || 'that ends the game.')], 'good'); return; }
    const wait = say(h('p', h('span.talk-dots', '•••'), ` Checking ${head} for ${side}…`), 'talk-wait');
    let j;
    try { const engine = await ctx.engine(); j = await judgeMove(engine, from.fen, n.uci, { depth: 16, movetime: 1800, verify: false }); } catch (e) { wait.remove(); engineErr(); return; }
    wait.remove();
    if (!alive || !n.parent || !n.parent.children.includes(n)) return;
    const v = verdict(j.loss);
    const same = j.isTop || j.best === n.uci;
    const bestSan = sanOf(from.fen, j.best);
    const reply = replyStory(from.fen, n.uci, j.playedPv);
    const good = same || v.tone === 'agree';
    say([
      h('div.talk-head', h('span.talk-verdict', { class: 'v-' + (same ? 'agree' : v.tone) }, same ? 'Top choice' : v.label), h('b', `${head} for ${side}`)),
      h('p', words(from.fen, n.uci, 2)),
      h('p.small', `After it ${evalWords(j.playedEval, me)}.`),
      same ? null : h('p', h('b', good ? `I had ${bestSan}, which is about the same. ` : `I prefer ${bestSan}. `), words(from.fen, j.best, 2), good ? '' : ` Then ${evalWords(j.bestEval, me)}.`),
      reply ? h('p', h('b', `Best answer for ${SIDE[mover === 'w' ? 'b' : 'w']}: ${reply.san}. `), h('span.xs.muted', `Line: ${reply.line}`)) : null,
      h('div.talk-actions', ...[
        reply ? btn(`Play ${reply.san}`, () => playAt(n, reply.uci)) : null,
        reply ? btn('Walk the line', () => walk(n, j.playedPv.slice(1, 9)), '', 'eye') : null,
        same ? null : btn(`Try ${bestSan} instead`, () => playAt(from, j.best), good ? '' : 'primary'),
        same ? btn('Is there something better?', () => challenge(from, n.uci, null), '', 'search') : btn(`I think ${n.san} is better`, () => challenge(from, n.uci, j.best), '', 'swords'),
      ].filter(Boolean)),
    ], good ? 'good' : v.tone === 'close' ? '' : 'warn');
  }

  /**
   * Settle a disagreement: both moves in one much deeper search. With no rival, the engine's second choice is the rival.
   */
  async function challenge(from, uci, rival) {
    const mover = from.fen.split(' ')[1], side = SIDE[mover];
    const mine = sanOf(from.fen, uci);
    const wait = say(h('p', h('span.talk-dots', '•••'), ` Fair challenge. Searching much deeper for ${side}…`), 'talk-wait');
    let a, b;
    try {
      const engine = await ctx.engine();
      if (!rival) {
        const r = await engine.go({ fen: from.fen, multipv: 2, depth: 18, movetime: 5000 });
        const alt = r.lines.filter(Boolean).find((l) => l.pv[0] !== uci);
        rival = alt ? alt.pv[0] : null;
      }
      if (!rival) { wait.remove(); say(h('p', `${mine} is the only move here.`), 'good'); return; }
      a = (await engine.go({ fen: from.fen, multipv: 1, searchmoves: [uci], ...DEEP })).lines[0];
      b = (await engine.go({ fen: from.fen, multipv: 1, searchmoves: [rival], ...DEEP })).lines[0];
    } catch (e) { wait.remove(); engineErr(); return; }
    wait.remove();
    if (!alive || !a || !b) return;
    const other = sanOf(from.fen, rival);
    const worse = effectiveLoss(b.white, a.white, mover).loss;       // how much yours gives up against theirs
    const better = effectiveLoss(a.white, b.white, mover).loss;      // how much theirs gives up against yours
    const headline = better > 2 ? `You are right. ${mine} is better than ${other}.` : worse <= 2 ? `${mine} holds up: it is as good as ${other}.` : `I still prefer ${other}.`;
    say([
      h('div.talk-head', h('span.talk-verdict', { class: better > 2 || worse <= 2 ? 'v-agree' : 'v-disagree' }, `Depth ${Math.min(a.depth || 0, b.depth || 0)}`), h('b', headline)),
      h('p', `${mine}: ${evalWords(a.white, me)}. ${other}: ${evalWords(b.white, me)}.`),
      h('p.xs.muted', `${mine} line: ${pvToSan(from.fen, a.pv, 7)}`),
      h('p.xs.muted', `${other} line: ${pvToSan(from.fen, b.pv, 7)}`),
      h('div.talk-actions', btn(`Walk ${mine}`, () => walk(from, a.pv.slice(0, 8)), better > 2 || worse <= 2 ? 'primary' : '', 'eye'), btn(`Walk ${other}`, () => walk(from, b.pv.slice(0, 8)), worse > 2 ? 'primary' : '', 'eye')),
    ], better > 2 || worse <= 2 ? 'good' : 'warn');
  }

  /** The engine's three best moves for whoever is to move, each one tap away. */
  async function ideas() {
    if (!node) return;
    talk.endPreview();
    const from = node, my = visit, side = SIDE[from.fen.split(' ')[1]];
    if (gameOverReason(chess)) { say(h('p', `The game is over here: ${gameOverReason(chess)}.`)); return; }
    const wait = say(h('p', h('span.talk-dots', '•••'), ` Finding the best moves for ${side}…`), 'talk-wait');
    let ls;
    try { const engine = await ctx.engine(); ls = (await engine.go({ fen: from.fen, multipv: 3, depth: 17, movetime: 2500 })).lines.filter(Boolean); } catch (e) { wait.remove(); engineErr(); return; }
    wait.remove();
    if (!alive || my !== visit) return;
    const colors = ['#7fb855', '#5aa9ff', '#e0a843'];
    board.setArrows(ls.map((l, i) => ({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), color: colors[i], opacity: 0.85 })));
    say([h('div.talk-head', h('b', `Best moves for ${side}`)),
      ...ls.map((l, i) => h('div.talk-cand', h('span.talk-dot', { style: { background: colors[i] } }),
        h('div.grow', h('b', `${sanOf(from.fen, l.pv[0])} `), h('span.xs.muted', evalWords(l.white, me)), h('div.small', words(from.fen, l.pv[0], 1)), h('div.xs.muted', sanLine(from.fen, l.pv, 6))),
        btn('Play', () => playAt(from, l.pv[0]), i === 0 ? 'primary' : ''))),
      h('p.xs.muted', 'See something better? Move it on the board and I will compare.')]);
  }

  /** The first idea you put on the board for one of your mistakes counts as your answer to it. */
  async function grade(uci) {
    if (graded || !item.mistakeId) return;
    graded = true;
    const fen = item.fen, it = item;
    try {
      const engine = await ctx.engine();
      const j = await judgeMove(engine, fen, uci, { depth: 14, movetime: 1500, verify: false });
      const ok = j.loss <= 5;
      store.update((s) => { const m = s.mistakes.find((x) => x.id === it.mistakeId); if (!m) return; m.seen++; if (ok) { m.solved++; m.box = Math.min(5, m.box + 1); } else m.box = 0; m.due = Date.now() + (ok ? DAYS[m.box] * 86400000 : 10 * 60000); });
      store.observe({ skill: skillForTag(it.tag, it.phase), level: 800 + 12 * Math.min(60, it.loss || 20), score: ok ? 1 : 0, weight: 0.7 });
      store.tick('mistake');
    } catch (e) { graded = false; }
  }

  /* ---------------- the AI voice (optional) ---------------- */
  async function facts(text) {
    const engine = await ctx.engine();
    const fen = chess.fen();
    const r = await engine.go({ fen, multipv: 3, depth: 16, movetime: 2200 });
    const lines = r.lines.filter(Boolean).map((l) => `${pvToSan(fen, l.pv, 8)} (${evalWords(l.white, me)})`);
    const named = movesInText(text, fen).slice(0, 2);
    const extra = [];
    for (const m of named) {
      const x = await engine.go({ fen, multipv: 1, depth: 16, movetime: 1500, searchmoves: [m.uci] });
      if (x.lines[0]) extra.push(`Student mentions ${m.san}: best continuation ${pvToSan(fen, x.lines[0].pv, 8)} (${evalWords(x.lines[0].white, me)})`);
    }
    const reply = parseReply(text, r.lines.filter(Boolean).slice(0, 1).map((l) => ({ fen, uci: named[0] ? named[0].uci : l.pv[0] })), { learner: chess.turn() });
    if (reply && reply.kind === 'reply') {
      const x = await analyzeReply(engine, reply, { depth: 16, movetime: 1500 });
      if (x) extra.push(`Student asks about the reply ${x.replySan} to ${x.mySan}: ${x.line} (${evalWords(x.eval, me)}); their best reply is ${x.bestSan}`);
    } else if (reply && reply.kind === 'illegal') extra.push(`Student asks about ${reply.token}, which is impossible: ${reply.why}`);
    const tried = pathTo(node).map((n) => n.san).join(' ');
    return [`ENGINE FACTS`, `FEN: ${fen}`, `Student plays ${SIDE[me]} and it is ${chess.turn() === me ? 'their' : 'the opponent\'s'} move.`,
      tried ? `Moves the student has tried from the starting position (both sides): ${tried}` : '',
      item.playedSan && fen === item.fen ? `In the real game they played ${sanOf(fen, item.played)}, which lost about ${item.loss}% winning chances.` : '',
      `Top lines: ${lines.join(' | ')}`, ...extra].filter(Boolean).join('\n');
  }
  function onText(text) {
    if (!llm.hasKey()) return false;
    const fen = chess.fen();
    const wait = say(h('p', h('span.talk-dots', '•••'), ' Thinking about your argument…'), 'talk-wait');
    (async () => {
      try {
        const f = await facts(text);
        const level = playerLevel(store.get());
        const student = { level, goal: nextGoal(level), weak: focusSkills(store.get()).slice(0, 3).map((x) => x.name.toLowerCase()).join(', '), traits: style.traits.join(' ') };
        const messages = [...thread, { role: 'user', content: `${f}\n\nStudent says: ${text}` }];
        const reply = await llm.ask({ system: llm.systemPrompt(student), messages });
        wait.remove();
        if (!alive || chess.fen() !== fen) return;
        thread = [...messages, { role: 'assistant', content: reply }].slice(-10);
        say(h('p.tc-ai', reply));
      } catch (e) {
        wait.remove();
        say([h('p', `AI teacher: ${e.message || e}`), h('button.btn.small', { onclick: aiSettings }, 'Check the key')], 'warn');
      }
    })();
    return true;
  }
  function aiSettings() {
    const key = h('input', { type: 'password', autocomplete: 'off', placeholder: llm.hasKey() ? 'Key saved. Paste a new one to replace it.' : 'sk-ant-…', 'aria-label': 'Anthropic API key' });
    const model = h('input', { type: 'text', value: llm.getModel(), autocapitalize: 'off', spellcheck: false, 'aria-label': 'Model' });
    const m = modal(h('div.col',
      h('p.muted', 'Without a key the Teacher uses built-in coaching and Stockfish. With your own Anthropic API key you can argue in full sentences. Anthropic bills the key per message.'),
      h('p.small.muted', 'The key stays in this browser, is left out of backups, and is sent only to Anthropic. Use one with a low spending limit, and do not add it on a shared device.'),
      h('label.field', 'API key'), key, h('label.field', 'Model'), model,
      h('div.row', h('button.btn.primary', { onclick: () => { llm.saveAi({ key: key.value || undefined, model: model.value }); m.close(); toast(llm.hasKey() ? 'AI teacher connected' : 'No key saved'); drawAi(); } }, 'Save'),
        llm.hasKey() ? h('button.btn.ghost', { onclick: () => { llm.saveAi({ key: '' }); m.close(); drawAi(); } }, 'Remove key') : null)), { title: 'Talk in full sentences' });
  }
  const aiBtn = h('button.btn.small.ghost', { type: 'button', onclick: aiSettings });
  const drawAi = () => aiBtn.replaceChildren(icon('sparkle', 14), llm.hasKey() ? 'AI teacher on' : 'Connect AI teacher');

  /* ---------------- positions ---------------- */
  function load(i) {
    if (talk) talk.destroy();
    log.replaceChildren(); thread = []; busy = false; graded = false; visit++;
    drawTabs();
    if (!list.length) {
      item = null; talk = null; tree = null; node = null; chess = new Chess();
      board.flip('w'); show(null); board.setInteractive(false); dock.replaceChildren(); drawVars();
      title.textContent = 'Nothing here yet';
      sub.textContent = 'Play a game or import your games, and your own positions appear here.';
      actions.replaceChildren(h('a.btn.primary', { href: '#/coach?import=1' }, 'Import my games'), h('a.btn', { href: '#/coach-play' }, 'Play a game'));
      return;
    }
    index = ((i % list.length) + list.length) % list.length;
    item = list[index];
    chess = new Chess(item.fen);
    tree = createTree(item.fen); node = tree.root;
    me = chess.turn();
    board.flip(me); board.clearOverlays(); show(null);
    title.textContent = `You are ${SIDE[me]}`;
    sub.textContent = list.length > 1 ? `${item.label} · ${index + 1} of ${list.length}` : item.label;
    talk = createTalk({ board, me, settings, say, engine: () => ctx.engine(), getFen: () => chess.fen(), ply: () => (+chess.fen().split(' ')[5] - 1) * 2, myTurn: () => !busy, playUci: (u) => playAt(node, u), restore: () => show(), onText });
    dock.replaceChildren(talk.el);
    const input = talk.el.querySelector('input');
    if (input) input.placeholder = 'Argue: “why not Nf5?”';
    const san = item.played ? (() => { try { return sanOf(item.fen, item.played); } catch (e) { return item.playedSan; } })() : null;
    if (san) {
      if (item.tag && TAGS[item.tag]) sub.textContent += ` · ${TAGS[item.tag].label}`;
      say([h('p', h('b', `You played ${san} here. `), 'It cost you. Before I say why: what would you play now?'), h('p.small.muted', 'Move a piece to try it. Then move for your opponent too, and see whether your idea survives.')]);
    } else say([h('p', h('b', 'Show me your idea. '), 'Move the pieces for both sides and I will check every move.')]);
    drawVars();
    actions.replaceChildren(...[
      san ? h('button.btn', { onclick: () => { go(tree.root); say(h('p.talk-you', `I still like ${san}.`), 'talk-me'); talk.discussMove(item.played, { pushback: true }); } }, `Defend ${san}`) : null,
      h('button.btn', { onclick: () => { go(tree.root); say(h('p', 'Back to the start of the position. Your variations are kept.')); } }, 'Reset'),
      list.length > 1 ? h('button.btn.primary', { onclick: () => load(index + 1) }, 'Next position') : null,
      source === 'free' ? h('button.btn', { onclick: pastePosition }, 'Paste position') : null,
    ].filter(Boolean));
    if (!engineSafe(item.fen)) say(h('p', 'That position cannot be analysed.'), 'warn');
  }
  function pastePosition() {
    const box = h('textarea', { rows: 3, placeholder: 'Paste a FEN', 'aria-label': 'FEN' });
    const m = modal(h('div.col', box, h('button.btn.primary', { onclick: () => {
      try { const c = new Chess(box.value.trim()); if (!engineSafe(c.fen())) throw new Error('bad'); list = [{ fen: c.fen(), label: 'Your position' }]; m.close(); load(0); } catch (e) { toast('That is not a valid FEN', 'bad'); }
    } }, 'Discuss this position')), { title: 'Paste a position' });
  }
  function drawTabs() {
    tabs.replaceChildren(...SOURCES.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === source), class: id === source ? 'active' : '', onclick: () => { source = id; list = positionsFor(id, store.get(), style); load(0); } }, label)));
  }

  const onKey = (e) => {
    if (!node || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
    if (e.key === 'ArrowLeft' && node.parent) { e.preventDefault(); go(node.parent); }
    else if (e.key === 'ArrowRight' && node.children[0]) { e.preventDefault(); go(node.children[0]); }
  };
  window.addEventListener('keydown', onKey);

  // phones: board locked at the top, the argument scrolls underneath
  document.body.classList.add('in-learn');
  view.replaceChildren(h('div.page.tc-page',
    h('div.row.between.tc-head', h('h1', 'Teacher'), aiBtn),
    tabs,
    h('div.game-layout.learn-layout',
      h('div.board-col', h('div.board-box', board.el), nav),
      h('div.side-col', moveList, h('div.tc-card', title, sub, log, actions), dock))));
  drawAi();
  load(0);
  return () => { alive = false; window.removeEventListener('keydown', onKey); document.body.classList.remove('in-learn'); if (talk) talk.destroy(); board.destroy(); };
}
