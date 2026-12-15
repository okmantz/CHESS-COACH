// The Teacher: a position, your idea, and an argument about it. Starts from your own mistakes. Propose a move on the board and the
// coach judges it; push back and it searches deeper; play it and the opponent answers so you can keep testing the idea.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import * as llm from '../llm.js';
import { h, icon, modal, toast } from '../ui.js';
import { Board } from '../board.js';
import { createTalk } from '../talkcoach.js';
import { parseReply, analyzeReply } from '../replies.js';
import { movesInText, evalWords } from '../talklogic.js';
import { legalTargetsFor, checkSquare, engineSafe, gameOverReason } from '../chessutil.js';
import { judgeMove } from '../judge.js';
import { pvToSan, sanOf, TAGS } from '../coach.js';
import { play as sfx, playForMove } from '../sound.js';
import { skillForTag, playerLevel, nextGoal, focusSkills, styleProfile } from '../brain.js';
import { START_FEN } from '../analysis.js';

const DAYS = [0, 1, 3, 7, 14, 30];
const SOURCES = [['mistakes', 'My mistakes'], ['patterns', 'My trouble spots'], ['last', 'Last game'], ['free', 'Any position']];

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

  const log = h('div.tc-log', { 'aria-live': 'polite' });
  const title = h('h2.tc-title');
  const sub = h('div.tc-sub');
  const dock = h('div.tc-dock');
  const actions = h('div.tc-actions');
  const tabs = h('div.seg-pills', { role: 'tablist' });
  const settings = state.settings;

  const board = new Board(h('div'), {
    coords: settings.coords, legalDots: settings.legalDots, autoQueen: true, animate: settings.animations, interactive: true,
    canSelect: (sq) => !busy && chess && chess.turn() === me && chess.get(sq) && chess.get(sq).color === me,
    legalTargets: (sq) => legalTargetsFor(chess, sq),
    onMove: (m) => { propose(m.from + m.to + (m.promotion || '')); return false; },
  });

  const say = (nodes, kind = '') => {
    const el = h('div.say', { class: kind }, ...[].concat(nodes).filter(Boolean));
    log.append(el);
    while (log.children.length > 30) log.firstChild.remove();
    requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    return el;
  };
  const show = () => board.setPosition(chess.fen(), { animate: false, check: checkSquare(chess) });

  /* ---------------- moves ---------------- */
  async function propose(uci) {
    if (busy || !talk) return;
    talk.endPreview();
    grade(uci);
    await talk.discussMove(uci);
  }
  /** The first idea you put on the board for one of your mistakes counts as your answer to it. */
  async function grade(uci) {
    if (graded || !item.mistakeId || chess.fen() !== item.fen) return;
    graded = true;
    try {
      const engine = await ctx.engine();
      const j = await judgeMove(engine, item.fen, uci, { depth: 14, movetime: 1500, verify: false });
      const ok = j.loss <= 5;
      store.update((s) => { const m = s.mistakes.find((x) => x.id === item.mistakeId); if (!m) return; m.seen++; if (ok) { m.solved++; m.box = Math.min(5, m.box + 1); } else m.box = 0; m.due = Date.now() + (ok ? DAYS[m.box] * 86400000 : 10 * 60000); });
      store.observe({ skill: skillForTag(item.tag, item.phase), level: 800 + 12 * Math.min(60, item.loss || 20), score: ok ? 1 : 0, weight: 0.7 });
      store.tick('mistake');
    } catch (e) { graded = false; }
  }
  async function playMove(uci) {
    if (busy) return;
    talk.endPreview();
    let mv; try { mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); } catch (e) { return; }
    busy = true; board.clearOverlays(); playForMove(mv, chess.inCheck()); show();
    say(h('p.talk-you', `I play ${mv.san}.`), 'talk-me');
    if (gameOverReason(chess)) { busy = false; say(h('p', `That ends it: ${gameOverReason(chess)}.`), 'good'); return; }
    try {
      const engine = await ctx.engine();
      const before = chess.fen();
      const r = await engine.go({ fen: before, depth: 15, movetime: 1500, multipv: 1 });
      if (!alive || chess.fen() !== before) return;
      const u = r.bestmove; if (!u) return;
      const reply = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      playForMove(reply, chess.inCheck()); show();
      say(h('p', h('b', `I answer ${reply.san}. `), gameOverReason(chess) ? `${gameOverReason(chess)}.` : 'What is your plan now?'));
      if (!gameOverReason(chess)) talk.onMyTurn();
    } catch (e) { say(h('p', 'The engine did not answer. Tap Reset and try again.'), 'warn'); } finally { busy = false; }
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
    const reply = parseReply(text, r.lines.filter(Boolean).slice(0, 1).map((l) => ({ fen, uci: named[0] ? named[0].uci : l.pv[0] })), { learner: me });
    if (reply && reply.kind === 'reply') {
      const x = await analyzeReply(engine, reply, { depth: 16, movetime: 1500 });
      if (x) extra.push(`Student asks about the reply ${x.replySan} to ${x.mySan}: ${x.line} (${evalWords(x.eval, me)}); their best reply is ${x.bestSan}`);
    } else if (reply && reply.kind === 'illegal') extra.push(`Student asks about ${reply.token}, which is impossible: ${reply.why}`);
    return [`ENGINE FACTS`, `FEN: ${fen}`, `Student plays ${me === 'w' ? 'White' : 'Black'} and it is ${chess.turn() === me ? 'their' : 'the opponent\'s'} move.`,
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
    log.replaceChildren(); thread = []; busy = false; graded = false;
    drawTabs();
    if (!list.length) {
      item = null; talk = null; chess = new Chess();
      board.flip('w'); show(); dock.replaceChildren(); actions.replaceChildren();
      title.textContent = 'Nothing here yet';
      sub.textContent = 'Play a game or import your games, and your own positions appear here.';
      actions.replaceChildren(h('a.btn.primary', { href: '#/coach?import=1' }, 'Import my games'), h('a.btn', { href: '#/coach-play' }, 'Play a game'));
      return;
    }
    index = ((i % list.length) + list.length) % list.length;
    item = list[index];
    chess = new Chess(item.fen);
    me = chess.turn();
    board.flip(me); board.clearOverlays(); show();
    title.textContent = `${me === 'w' ? 'White' : 'Black'} to move`;
    sub.textContent = list.length > 1 ? `${item.label} · ${index + 1} of ${list.length}` : item.label;
    talk = createTalk({ board, me, settings, say, engine: () => ctx.engine(), getFen: () => chess.fen(), ply: () => (+item.fen.split(' ')[5] - 1) * 2, myTurn: () => !busy && chess.turn() === me, playUci: playMove, restore: show, onText });
    dock.replaceChildren(talk.el);
    const input = talk.el.querySelector('input');
    if (input) input.placeholder = 'Argue: “why not Nf5?”';
    const san = item.played ? (() => { try { return sanOf(item.fen, item.played); } catch (e) { return item.playedSan; } })() : null;
    if (san) {
      if (item.tag && TAGS[item.tag]) sub.textContent += ` · ${TAGS[item.tag].label}`;
      say([h('p', h('b', `You played ${san} here. `), 'It cost you. Before I say why: what would you play now?'), h('p.small.muted', 'Move a piece to propose it, or make your case below.')]);
    } else say([h('p', h('b', 'Your move. '), 'Show me the idea on the board and tell me why it is good. I will test it.')]);
    actions.replaceChildren(...[
      san ? h('button.btn', { onclick: () => { say(h('p.talk-you', `I still like ${san}.`), 'talk-me'); talk.discussMove(item.played, { pushback: true }); } }, `Defend ${san}`) : null,
      h('button.btn', { onclick: () => { talk.endPreview(); chess = new Chess(item.fen); busy = false; board.clearOverlays(); show(); say(h('p', 'Back to the start of the position.')); } }, 'Reset'),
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

  // phones: board locked at the top, the argument scrolls underneath
  document.body.classList.add('in-learn');
  view.replaceChildren(h('div.page.tc-page',
    h('div.row.between.tc-head', h('h1', 'Teacher'), aiBtn),
    tabs,
    h('div.game-layout.learn-layout',
      h('div.board-col', h('div.board-box', board.el)),
      h('div.side-col', h('div.tc-card', title, sub, log, actions), dock))));
  drawAi();
  load(0);
  return () => { alive = false; document.body.classList.remove('in-learn'); if (talk) talk.destroy(); board.destroy(); };
}
