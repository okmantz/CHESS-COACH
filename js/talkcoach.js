// "Play together": the coach plays the game WITH you. It explains the position after the opening, walks you through
// a three-step method when you are stuck (safety → plan → move), and lets you talk and argue:
//   - type "why not Nf5?", "is Bd3 better than Re1?", "can I attack his king?", "what does he want?"
//   - pick a plan and the coach finds the best way to carry it out, compares it with its own choice and says whether it agrees
//   - "Ask before I move": your board moves are discussed first instead of played
//   - "Argue back": the coach looks deeper (much longer search) and either concedes or shows the line that convinces it
//   - every line can be stepped through on the board, then "Back to game"
// Logic that does not need the DOM lives in talklogic.js.
import { Chess } from '../vendor/chess.js';
import { h, icon } from './ui.js';
import { parseTalk, planMenu, movesForPlan, verdict, evalWords, passFen, GENERAL_PLANS, familyOf } from './talklogic.js';
import { effectiveLoss } from './evalmath.js';
import { moveInsight, narrateInsight, threatsAgainst, hangingPieces } from './insight.js';
import { whyShort, positionScan } from './ideas.js';
import { pvToSan, sanOf } from './coach.js';
import { COL } from './visual.js';
import { linkSquares } from './whyui.js';
import { phaseOf } from './themes.js';
import { parseReply, analyzeReply, replyText, replyOptionsFor, play as playLine } from './replies.js';
import { freeCaptures, whyNotTake, whyNotTakeText } from './moveidea.js';
import { legalTargetsFor, checkSquare, engineSafe } from './chessutil.js';

const QUICK = { depth: 15, movetime: 1800 };
const DEEP = { depth: 21, movetime: 5500 };

/**
 * @param o.board       Board
 * @param o.getFen      () => current game FEN
 * @param o.me          'w' | 'b'
 * @param o.engine      () => Promise<Engine>
 * @param o.say         (nodes, kind) => element      (coach dock)
 * @param o.myTurn      () => boolean                 (my move, not busy, game not over)
 * @param o.playUci     (uci) => void                 plays the move in the game (skipping the "ask first" step)
 * @param o.restore     () => void                    puts the game position back on the board
 * @param o.settings    store settings (arrows on/off)
 * @param o.ply         () => number                  half-moves played so far
 */
export function createTalk(o) {
  const { board, getFen, say, settings } = o;
  let me = o.me;                       // the side you are speaking for; the Teacher switches it as you explore both sides
  const cache = new Map();            // fen -> Promise<{lines}>
  let askFirst = false;
  let previewing = false;
  let lastPlanFamily = null, introDone = false;
  let lastTalk = null;                // {uci, tone} of the last move we argued about
  let focus = null;                   // the move "their reply" refers to: {fen, uci, pv}
  let alive = true;

  const arrowsOn = () => settings.showArrows !== false;
  const engine = () => o.engine();
  const link = (t) => linkSquares(t, (sq) => board.flashSquares(sq));
  const p = (...kids) => h('p', ...kids);
  const btn = (label, fn, cls = '', ic = null) => h('button.btn.small', { class: cls, type: 'button', onclick: (e) => { e.stopPropagation(); fn(); } }, ic ? icon(ic, 14) : null, label);
  const row = (...b) => h('div.talk-actions', ...b.filter(Boolean));
  const san = (fen, uci) => { try { return sanOf(fen, uci); } catch (e) { return uci; } };
  const stale = (fen) => !alive || getFen() !== fen;
  const thinking = (text) => say([p(h('span.talk-dots', '•••'), ' ', text)], 'talk-wait');
  const drop = (n) => { if (n && n.remove) n.remove(); };

  /* ---------------------------------------------------------- engine helpers */
  async function base(fen) {
    if (!cache.has(fen)) cache.set(fen, engine().then((e) => e.go({ fen, multipv: 3, ...QUICK })).catch((err) => { cache.delete(fen); throw err; }));
    return cache.get(fen);
  }
  async function deepBase(fen) { const e = await engine(); return e.go({ fen, multipv: 3, ...DEEP }); }
  async function valueOf(fen, uci, lines, opts) {
    const hit = lines.find((l) => l.pv && l.pv[0] === uci);
    if (hit) return hit;
    const e = await engine();
    const r = await e.go({ fen, multipv: 1, searchmoves: [uci], ...opts });
    return r.lines[0];
  }
  const lossOf = (best, played) => (best.pv[0] === played.pv[0] ? { loss: 0, cpLoss: 0 } : effectiveLoss(best.white, played.white, me));

  /* ---------------------------------------------------------- board drawing */
  function drawMoves(list) {
    if (!arrowsOn()) return;
    board.setOverlay({ arrows: list.filter(Boolean).map((a) => ({ width: 0.13, opacity: 0.9, ...a })), marks: {} });
  }
  const arrowOf = (uci, color, extra = {}) => (uci ? { from: uci.slice(0, 2), to: uci.slice(2, 4), color, ...extra } : null);

  /**
   * Step through a line on the board without touching the game. You can leave the line at any step: move a piece for
   * EITHER side and the coach checks your move against the one in the line, then shows how it goes on.
   */
  function preview(fen, ucis, label) {
    let line = ucis.slice(0, 10);
    let fens = [], sans = [];
    const build = () => {
      const c = new Chess(fen);
      fens = [fen]; sans = [];
      for (const u of line) { try { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); sans.push(m.san); fens.push(c.fen()); } catch (e) { break; } }
      line = line.slice(0, sans.length);
    };
    build();
    if (!sans.length) return;
    previewing = true;
    let i = 0, asked = 0, note = null;
    const prevBoard = { canSelect: board.o.canSelect, legalTargets: board.o.legalTargets, onMove: board.o.onMove, interactive: board.o.interactive };
    const box = h('div.talk-preview');
    const show = () => {
      const u = line[i - 1];
      board.setPosition(fens[i], { lastMove: u ? { from: u.slice(0, 2), to: u.slice(2, 4) } : null, animate: false, check: checkSquare(new Chess(fens[i])) });
      board.setInteractive(true);
      board.setArrows(i < sans.length && arrowsOn() ? [arrowOf(line[i], i % 2 === 0 ? COL.best : COL.reply, { opacity: 0.75, dash: i % 2 === 1 })] : []);
      const startNo = +fen.split(' ')[5], startW = fen.split(' ')[1] === 'w';
      box.replaceChildren(...[
        h('div.row.tight', h('b', label), h('span.grow'), h('span.xs.muted', i === 0 ? 'Start' : `${i}/${sans.length}`)),
        h('div.talk-line', sans.map((s, k) => {
          const ply = k + (startW ? 0 : 1);
          const no = startNo + Math.floor(ply / 2);
          return h('span.mchip', { class: k === i - 1 ? 'active' : '', onclick: () => { i = k + 1; show(); } }, ply % 2 === 0 ? h('i', `${no}.`) : (k === 0 ? h('i', `${no}…`) : null), s);
        })),
        note,
        h('p.xs.muted', 'Think there is something better? Move a piece for either side and I will check it.'),
        row(btn('', () => { i = Math.max(0, i - 1); show(); }, '', 'left'), btn('', () => { i = Math.min(sans.length, i + 1); show(); }, '', 'right'), h('span.grow'), btn('Back to game', end, 'primary', 'undo'))].filter(Boolean));
    };
    /** Your own move at step i, for whichever side is to move there. */
    async function deviate(uci) {
      const at = i, from = fens[at], was = line[at] || null;
      if (was === uci) { note = null; i = at + 1; show(); return; }
      const mover = from.split(' ')[1], side = mover === 'w' ? 'White' : 'Black';
      line = [...line.slice(0, at), uci]; build();
      if (line.length <= at) return;
      const mine = sans[at], my = ++asked;
      note = h('p.small', `Checking ${mine} for ${side}…`);
      i = at + 1; show();
      if (!engineSafe(fens[i]) || new Chess(fens[i]).isGameOver()) { note = h('p.small', h('b', `${mine}: `), new Chess(fens[i]).isCheckmate() ? 'checkmate.' : 'that ends the game.'); show(); return; }
      let mineLine = null, other = null;
      try {
        const e = await engine();
        mineLine = (await e.go({ fen: from, multipv: 1, searchmoves: [uci], depth: 18, movetime: 2500 })).lines[0];
        other = (await e.go({ fen: from, multipv: 1, ...(was ? { searchmoves: [was] } : {}), depth: 18, movetime: 2500 })).lines[0];
      } catch (err) { mineLine = null; }
      if (!previewing || my !== asked) return;
      if (!mineLine || !other) { note = h('p.small', 'My engine is busy. Try that move again in a moment.'); show(); return; }
      const otherSan = san(from, other.pv[0]);
      const same = other.pv[0] === uci;
      const worse = same ? 0 : effectiveLoss(other.white, mineLine.white, mover).loss;
      const better = same ? 0 : effectiveLoss(mineLine.white, other.white, mover).loss;
      const verdictText = same ? `${mine} is my choice for ${side} too.`
        : better > 2.5 ? `You are right: ${mine} is better for ${side} than ${otherSan}${was ? ', the move in my line' : ''}.`
          : worse <= 2.5 ? `${mine} is just as good as ${otherSan}.`
            : `${otherSan} is stronger than ${mine} for ${side}.`;
      note = h(`div.say.${same || better > 2.5 || worse <= 2.5 ? 'good' : 'warn'}`, h('b', verdictText), h('div.small', `After ${mine} ${evalWords(mineLine.white, me)}.${same ? '' : ` After ${otherSan} ${evalWords(other.white, me)}.`}`), h('div.xs.muted', `Line: ${pvToSan(from, mineLine.pv, 7)}`));
      line = [...line.slice(0, at), ...mineLine.pv.slice(0, 8)]; build();
      show();
    }
    board.o.canSelect = (sq) => { const c = new Chess(fens[i]); const piece = c.get(sq); return !!piece && piece.color === c.turn(); };
    board.o.legalTargets = (sq) => legalTargetsFor(new Chess(fens[i]), sq);
    board.o.onMove = (m) => { deviate(m.from + m.to + (m.promotion || '')); return true; };
    const end = () => {
      if (!previewing) return;
      previewing = false; asked++;
      board.o.canSelect = prevBoard.canSelect; board.o.legalTargets = prevBoard.legalTargets; board.o.onMove = prevBoard.onMove;
      board.setInteractive(!!prevBoard.interactive);
      box.closest('.say') ? box.closest('.say').classList.add('done') : null;
      box.replaceChildren(h('span.xs.muted', 'Line closed.'));
      o.restore();
    };
    box._end = end;
    activePreview && activePreview._end && activePreview._end();
    activePreview = box;
    i = 1; show();
    say([box], 'talk-line-card');
  }
  let activePreview = null;
  function endPreview() { if (activePreview && activePreview._end) activePreview._end(); activePreview = null; }

  /* ---------------------------------------------------------- what to say */
  function moveText(fen, uci, max = 2, mine = true) {
    let ins = null; try { ins = moveInsight(fen, uci); } catch (e) { ins = null; }
    const parts = ins ? narrateInsight(ins, { phase: phaseOf(fen), max, mine }) : [];
    const pos = whyShort(fen, uci);
    if (pos && !parts.some((x) => x.toLowerCase().includes(pos.slice(0, 20).toLowerCase()))) parts.unshift(pos.charAt(0).toUpperCase() + pos.slice(1) + '.');
    return parts.slice(0, max).join(' ');
  }
  /** The same explanation for one of THEIR moves: the narration speaks to the mover ("your pieces"), so turn it round. */
  const theirText = (fen, uci) => (moveText(fen, uci, 1, false) || '').replace(/\byour\b/g, 'their').replace(/\bYour\b/g, 'Their').replace(/\byou\b/g, 'they').replace(/\bYou\b/g, 'They');
  const evalShort = (e) => { if (!e) return '?'; if (e.mate != null) return ((e.mate > 0) === (me === 'w') ? '#' : '-#') + Math.abs(e.mate); const v = (me === 'w' ? e.cp : -e.cp) / 100; return (v > 0 ? '+' : '') + v.toFixed(1); };
  const replyOf = (line) => (line && line.pv && line.pv[1]) || null;

  /** "Why not X?" — judge the move, explain both sides, offer to play / see / argue. */
  async function discussMove(uci, { pushback = false } = {}) {
    const fen = getFen();
    if (fen.split(' ')[1] !== me) { say([p('Wait for your turn — then we can talk about that move.')]); return; }
    const sanX = san(fen, uci);
    const wait = thinking(pushback ? `Fair challenge. Let me look at ${sanX} much more deeply…` : `Let me look at ${sanX}…`);
    let lines, played;
    try {
      const r = pushback ? await deepBase(fen) : await base(fen);
      lines = r.lines.filter(Boolean);
      played = await valueOf(fen, uci, lines, pushback ? DEEP : QUICK);
    } catch (e) { drop(wait); say([p('My engine is busy — try again in a moment.')]); return; }
    drop(wait);
    if (stale(fen) || !lines.length || !played) return;
    o.onHelp && o.onHelp(fen);
    const best = lines[0];
    const L = lossOf(best, played);
    const v = verdict(L.loss);
    const bestUci = best.pv[0], bestSan = san(fen, bestUci);
    const same = bestUci === uci;
    const reply = replyOf(played);
    const prev = lastTalk && lastTalk.uci === uci ? lastTalk : null;
    lastTalk = { uci, tone: v.tone };
    focus = { fen, uci, pv: played.pv };
    drawMoves([arrowOf(uci, COL.second), same ? null : arrowOf(bestUci, COL.best), reply ? arrowOf(reply, COL.reply, { dash: true, opacity: 0.75 }) : null]);

    const nodes = [];
    nodes.push(h('div.talk-head', h('span.talk-verdict', { class: 'v-' + v.tone }, same ? 'Top choice' : v.label), h('b', `${sanX}?`)));
    const what = moveText(fen, uci, 2);
    if (what) nodes.push(p(link(what)));
    if (same || v.tone === 'agree') {
      if (pushback && prev && prev.tone !== 'agree') nodes.push(p(h('b', 'You were right to push back. '), `With a deeper look, ${sanX} holds up — ${same ? 'it is now my first choice' : `it is as good as ${bestSan}`}. Position: ${evalWords(played.white, me)}.`));
      else nodes.push(p(same ? `Yes — ${sanX} is my first choice too. ` : `Good idea — ${sanX} is ${v.short} (${bestSan}). `, `Position after it: ${evalWords(played.white, me)}.`));
      if (reply) nodes.push(p(h('b', 'What they will try: '), link(`${san(afterFen(fen, uci), reply)} — ${theirText(afterFen(fen, uci), reply) || 'their most testing reply'}`)));
    } else {
      const fenA = afterFen(fen, uci);
      const replySan = reply ? san(fenA, reply) : null;
      if (pushback && prev && prev.tone !== 'agree') nodes.push(p(h('b', `I looked much deeper (depth ${played.depth || DEEP.depth}) and I still disagree. `)));
      nodes.push(p(replySan ? link(`After ${sanX}, their best answer is ${replySan}${(() => { const t = theirText(fenA, reply); return t ? ` — ${t.charAt(0).toLowerCase()}${t.slice(1)}` : ''; })()}`) : `${sanX} lets them improve their position.`,
        ` Then ${evalWords(played.white, me)}. With my move, ${evalWords(best.white, me)}.`));
      nodes.push(p(h('b', `My move: ${bestSan}. `), link(moveText(fen, bestUci, 2) || 'It keeps every advantage you have.')));
      if (played.pv && played.pv.length > 2) nodes.push(h('p.xs.muted', `The line that convinces me: ${pvToSan(fen, played.pv, 6)}`));
    }
    nodes.push(row(
      btn(`Play ${sanX}`, () => o.playUci(uci), same || v.tone === 'agree' ? 'primary' : ''),
      same ? null : btn(`Play ${bestSan}`, () => o.playUci(bestUci), v.tone === 'agree' ? '' : 'primary'),
      played.pv && played.pv.length > 1 ? btn('See your line', () => preview(fen, played.pv, `${sanX} — the line`), '', 'eye') : null,
      same ? null : btn('See my line', () => preview(fen, best.pv, `${bestSan} — the line`), '', 'eye'),
      !same && v.tone !== 'agree' && !pushback ? btn('Argue back', () => discussMove(uci, { pushback: true }), '', 'swords') : null));
    say(nodes, v.tone === 'agree' || same ? 'good' : v.tone === 'close' ? '' : 'warn');
  }
  function afterFen(fen, uci) { const c = new Chess(fen); try { c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); } catch (e) { /* ignore */ } return c.fen(); }

  /* ---------------------------------------------------------- "what can THEY do?" */
  const NM = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  async function replyQuestion(text) {
    const fen = getFen();
    const list = [];
    if (focus && focus.fen === fen) list.push(focus);
    else if (fen.split(' ')[1] === me) {
      try { const r = await base(fen); const l = r.lines[0]; if (l) list.push({ fen, uci: l.pv[0], pv: l.pv }); } catch (e) { /* no engine */ }
    }
    try { return parseReply(text, list, { learner: me }); } catch (e) { return null; }
  }
  async function discussReply(q) {
    const fen = getFen();
    if (q.kind === 'illegal') return say([h('div.talk-head', h('span.talk-verdict.v-agree', 'Not possible'), h('b', `${q.token}?`)), p(q.why), row(btn('What can they do instead?', () => discussReply({ ...q, kind: 'options' })))]);
    if (q.kind === 'nocapture') return say([h('div.talk-head', h('span.talk-verdict.v-agree', 'No'), h('b', 'Can they take it?')), p(q.piece ? `Nothing of theirs can legally take the ${NM[q.piece]} on ${q.square} after ${san(q.fen, q.uci)}.` : 'There is nothing there for them to take.'), row(btn('What can they do instead?', () => discussReply({ ...q, kind: 'options' })), btn(`Play ${san(q.fen, q.uci)}`, () => o.playUci(q.uci)))], 'good');
    const wait = thinking(q.kind === 'options' ? 'Looking at their best answers…' : `Playing out ${q.replySan}…`);
    try {
      const e = await engine();
      if (q.kind === 'options') {
        const res = await replyOptionsFor(e, q);
        drop(wait);
        if (stale(fen) || !res || !res.options.length) return undefined;
        o.onHelp && o.onHelp(fen);
        return say([h('div.talk-head', h('b', `Their best answers to ${res.mySan}`)),
          ...res.options.map((x) => h('div.talk-cand', h('div.grow', h('b', `${x.san} `), h('span.xs.muted', x.words), h('div.xs', x.line)), btn('Line', () => preview(fen, [q.uci, ...x.pv], `${res.mySan} ${x.san}`), 'ghost', 'eye')))]);
      }
      const res = await analyzeReply(e, q, { depth: 17, movetime: 2500 });
      drop(wait);
      if (stale(fen) || !res) return undefined;
      o.onHelp && o.onHelp(fen);
      focus = { fen: res.fen, uci: res.myUci, pv: res.fullPv };
      const t = replyText(res, { learner: me });
      drawMoves([arrowOf(res.myUci, COL.second), arrowOf(res.reply, COL.reply, { dash: true })]);
      return say([h('div.talk-head', h('span.talk-verdict', { class: t.tone === 'good' ? 'v-agree' : 'v-doubt' }, t.title), h('b', `${res.mySan} ${res.replySan}?`)),
        ...t.paragraphs.map((x) => p(link(x))),
        row(btn('Step through it', () => preview(res.fen, res.fullPv, `${res.mySan} ${res.replySan}`), 'primary', 'eye'), btn('What else can they try?', () => discussReply({ kind: 'options', fen: res.fen, prefix: [], uci: res.myUci })))], t.tone === 'warn' ? 'warn' : 'good');
    } catch (e) { drop(wait); return say([p('My engine is busy. Try that again in a moment.')], 'warn'); }
  }
  /** "Why didn't you take my knight?": about the move the opponent just chose. */
  async function whyNotYours() {
    const last = o.getLast ? o.getLast() : null;   // their last move: {fen, uci}
    if (!last) return false;
    const caps = freeCaptures(last.fen, { exclude: [last.uci] });
    if (!caps.length) { say([p('I had no capture there that wins material: everything I could take was defended well enough. Name one (for example "why not Bxb2?") and ask me about the position you mean.')]); return true; }
    const wait = thinking(`Checking ${caps[0].san}…`);
    let r = null;
    try { r = await whyNotTake(await engine(), last.fen, caps[0].uci, last.uci, { depth: 16, movetime: 2500 }); } catch (e) { r = null; }
    drop(wait);
    if (!r) { say([p('I could not check that just now.')], 'warn'); return true; }
    say([h('div.talk-head', h('b', `Why not ${caps[0].san}?`)), p(whyNotTakeText(r, 'I')), row(btn(`${caps[0].san} line`, () => preview(last.fen, r.capture.pv, `${caps[0].san} — the line`), '', 'eye'))]);
    return true;
  }

  /** "Is A better than B?" — both moves inside one search. */
  async function compare(a, b) {
    const fen = getFen();
    if (fen.split(' ')[1] !== me) return;
    const sa = san(fen, a.uci), sb = san(fen, b.uci);
    const wait = thinking(`Comparing ${sa} and ${sb}…`);
    let r;
    try { const e = await engine(); r = await e.go({ fen, multipv: 2, searchmoves: [a.uci, b.uci], depth: 18, movetime: 3500 }); } catch (e) { drop(wait); return; }
    drop(wait);
    if (stale(fen)) return;
    const ls = r.lines.filter(Boolean);
    o.onHelp && o.onHelp(fen);
    const la = ls.find((l) => l.pv[0] === a.uci), lb = ls.find((l) => l.pv[0] === b.uci);
    if (!la || !lb) { say([p('I could not compare those two — try asking about each one.')]); return; }
    const [W, Lo] = ls[0].pv[0] === a.uci ? [la, lb] : [lb, la];
    const L = effectiveLoss(W.white, Lo.white, me);
    const ws = san(fen, W.pv[0]), ls2 = san(fen, Lo.pv[0]);
    drawMoves([arrowOf(W.pv[0], COL.best), arrowOf(Lo.pv[0], COL.second)]);
    const close = L.loss <= 2.5;
    say([
      h('div.talk-head', h('span.talk-verdict', { class: close ? 'v-agree' : 'v-doubt' }, close ? 'Both fine' : `${ws} is better`), h('b', `${sa} vs ${sb}`)),
      p(close ? `They are about the same (${ws} ${evalShort(W.white)}, ${ls2} ${evalShort(Lo.white)}). Choose the one whose plan you understand.` : `${ws} is better: ${evalShort(W.white)} against ${evalShort(Lo.white)} after ${ls2}. ${cap(evalWords(W.white, me))} after ${ws}.`),
      p(h('b', `${ws}: `), link(moveText(fen, W.pv[0], 1) || '—')),
      p(h('b', `${ls2}: `), link(moveText(fen, Lo.pv[0], 1) || '—'), !close && replyOf(Lo) ? ` The problem: ${san(afterFen(fen, Lo.pv[0]), replyOf(Lo))} in reply.` : ''),
      row(btn(`Play ${ws}`, () => o.playUci(W.pv[0]), 'primary'), btn(`Play ${ls2}`, () => o.playUci(Lo.pv[0])), btn(`${ws} line`, () => preview(fen, W.pv, `${ws} — the line`), '', 'eye'), btn(`${ls2} line`, () => preview(fen, Lo.pv, `${ls2} — the line`), '', 'eye')),
    ], close ? 'good' : '');
  }

  /** A plan: find the best move that carries it out and compare with the best move overall. */
  async function discussPlan(plan, { pushback = false } = {}) {
    const fen = getFen();
    if (fen.split(' ')[1] !== me) { say([p('Let them move first — then we pick a plan.')]); return; }
    const cands = movesForPlan(fen, me, plan);
    if (!cands.length) {
      const menu = planMenu(fen, me).filter((x) => familyOf(x.id) !== familyOf(plan.id)).slice(0, 3);
      say([h('div.talk-head', h('span.talk-verdict.v-doubt', 'Not now'), h('b', plan.title)), p('Right now no move on the board carries that out directly. A plan needs a first concrete step — here are plans that do have one:'), planButtons(menu)], 'warn');
      return;
    }
    const wait = thinking(`Looking for the best way to “${plan.title.toLowerCase()}”…`);
    let bestAll, planLine;
    try {
      const r0 = pushback ? await deepBase(fen) : await base(fen);
      bestAll = r0.lines.filter(Boolean)[0];
      const e = await engine();
      const r = await e.go({ fen, multipv: 1, searchmoves: cands.map((c) => c.uci), ...(pushback ? DEEP : QUICK) });
      planLine = r.lines[0];
    } catch (e) { drop(wait); return; }
    drop(wait);
    if (stale(fen) || !bestAll || !planLine) return;
    o.onHelp && o.onHelp(fen);
    const L = lossOf(bestAll, planLine);
    const v = verdict(L.loss);
    const pu = planLine.pv[0], ps = san(fen, pu), bu = bestAll.pv[0], bs = san(fen, bu);
    const same = pu === bu;
    lastPlanFamily = familyOf(plan.id);
    drawMoves([...(plan.arrows || []).map((a) => ({ ...a, color: COL.idea, opacity: 0.6 })), arrowOf(pu, COL.second), same ? null : arrowOf(bu, COL.best)]);
    if (plan.squares && plan.squares.length) board.flashSquares(plan.squares.slice(0, 4));
    const nodes = [h('div.talk-head', h('span.talk-verdict', { class: 'v-' + (same ? 'agree' : v.tone) }, same ? 'Great plan' : v.label), h('b', plan.title))];
    if (plan.text) nodes.push(p(link(plan.text)));
    nodes.push(p(h('b', `Best way to do it: ${ps}. `), link(moveText(fen, pu, 1) || '')));
    if (same || v.tone === 'agree') nodes.push(p(same ? `That is exactly my plan — ${ps} is the best move on the board.` : `I agree with the plan: ${ps} is ${v.short} (${bs}).`, ` ${cap(evalWords(planLine.white, me))}.`));
    else {
      const fenA = afterFen(fen, pu), rep = replyOf(planLine);
      nodes.push(p(`I would not start that yet — it is ${v.short}. `, rep ? link(`After ${ps} they answer ${san(fenA, rep)}, and it is ${evalWords(planLine.white, me)}.`) : ''));
      nodes.push(p(h('b', `What I would do: ${bs}. `), link(moveText(fen, bu, 2) || '')));
      if (plan.how) nodes.push(h('p.xs.muted', `When you do go for it: ${plan.how}`));
    }
    nodes.push(row(
      btn(`Play ${ps}`, () => o.playUci(pu), same || v.tone === 'agree' ? 'primary' : ''),
      same ? null : btn(`Play ${bs}`, () => o.playUci(bu), v.tone === 'agree' ? '' : 'primary'),
      btn('See the line', () => preview(fen, planLine.pv, `${plan.title}: ${ps}`), '', 'eye'),
      !same && v.tone !== 'agree' && !pushback ? btn('I still want this plan', () => discussPlan(plan, { pushback: true }), '', 'swords') : null,
      cands.length > 1 ? btn('Other moves for it', () => say([p(`Moves that serve this plan: ${cands.slice(0, 8).map((c) => c.san).join(', ')}. Ask me about any of them.`)]), 'ghost') : null));
    say(nodes, same || v.tone === 'agree' ? 'good' : v.tone === 'close' ? '' : 'warn');
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function planButtons(items) {
    return h('div.talk-plans', items.map((pl) => h('button.talk-plan', { type: 'button', onclick: () => discussPlan(pl) },
      h('span.grow', h('b', pl.title), pl.how ? h('span.xs.muted', pl.how) : null), icon('right', 14))));
  }

  /** "What does my opponent want?" — let them move twice (null move) and see. */
  async function theirIdea() {
    const fen = getFen();
    const pf = passFen(fen);
    const th = threatsAgainst(fen, me, { limit: 3 });
    if (!pf) { say([p(h('b', 'You are in check. '), 'Deal with the check first: move the king, block, or capture the checking piece.')], 'warn'); return; }
    const wait = thinking('Thinking from their side of the board…');
    let r, now;
    try { const e = await engine(); r = await e.go({ fen: pf, multipv: 1, depth: 14, movetime: 1500 }); now = await base(fen); } catch (e) { drop(wait); return; }
    drop(wait);
    if (stale(fen)) return;
    const l = r.lines[0];
    if (!l) return;
    const u = l.pv[0], s = san(pf, u);
    const cur = now.lines[0] ? now.lines[0].white : null;
    const swing = cur && l.white.mate == null && cur.mate == null ? ((me === 'w' ? cur.cp - l.white.cp : l.white.cp - cur.cp)) : (l.white.mate != null ? 999 : 0);
    const real = swing >= 120 || th.length > 0;
    if (arrowsOn()) board.setOverlay({ arrows: [arrowOf(u, COL.reply, { dash: true, opacity: 0.9, width: 0.14 })], marks: Object.fromEntries(th.flatMap((t) => t.squares).map((q) => [q, 'warn'])) });
    say([
      h('div.talk-head', h('span.talk-verdict', { class: real ? 'v-disagree' : 'v-agree' }, real ? 'Threat' : 'No big threat'), h('b', 'Their idea')),
      p(link(`If it were their move, they would play ${s}: ${theirText(pf, u) || 'it improves their position'}`)),
      th.length ? p(h('b', '⚠ '), link(th.map((t) => t.text).join(' '))) : null,
      p(real ? 'So your move must deal with that first — defend, move away, or create a bigger threat of your own.' : 'That is not an immediate danger, so you are free to follow your own plan — but keep it in mind.'),
    ], real ? 'warn' : '');
  }

  /** The engine's top choices, each with a reason. */
  async function candidates() {
    const fen = getFen();
    if (fen.split(' ')[1] !== me) return;
    const wait = thinking('Finding the candidate moves…');
    let r; try { r = await base(fen); } catch (e) { drop(wait); return; }
    drop(wait);
    if (stale(fen)) return;
    const ls = r.lines.filter(Boolean).slice(0, 3);
    o.onHelp && o.onHelp(fen);
    drawMoves(ls.map((l, i) => arrowOf(l.pv[0], [COL.best, COL.second, COL.third][i])));
    say([h('div.talk-head', h('span.talk-verdict.v-agree', 'Candidates'), h('b', 'My top moves')),
      ...ls.map((l, i) => { const u = l.pv[0], s = san(fen, u); return h('div.talk-cand', h('span.talk-dot', { style: { background: [COL.best, COL.second, COL.third][i] } }), h('div.grow', h('b', `${s} `), h('span.xs.muted', evalWords(l.white, me)), h('div.small', link(moveText(fen, u, 1) || ''))), btn('Line', () => preview(fen, l.pv, `${s} — the line`), 'ghost', 'eye'), btn('Play', () => o.playUci(u), i === 0 ? 'primary' : '')); }),
      h('p.xs.muted', 'Disagree? Type your own move below and I will tell you what I think of it.')]);
  }

  /** The three-step method for when you do not know what to do. */
  function steps() {
    const fen = getFen();
    if (fen.split(' ')[1] !== me) { say([p('After their move I will walk you through it.')]); return; }
    const th = threatsAgainst(fen, me, { limit: 3 });
    const hang = hangingPieces(fen, me);
    const scan = (() => { try { return positionScan(fen, me); } catch (e) { return null; } })();
    const box = h('div');
    const s1 = () => {
      box.replaceChildren(
        h('div.talk-step', h('span.talk-num', '1'), h('b', 'Safety check')),
        th.length || hang.length ? p(link([...th.map((t) => t.text), ...hang.slice(0, 2).map((x) => `Your ${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' })[x.type] || 'piece'} on ${x.square} is loose.`)].join(' '))) : p('Nothing of yours hangs and they threaten nothing direct. Good — you have time for a plan.'),
        row(btn('What do they want?', theirIdea, '', 'eye'), btn('Step 2: choose a plan', s2, 'primary', 'right')));
      if (th.length || hang.length) board.setMarks(Object.fromEntries([...th.flatMap((t) => t.squares), ...hang.map((x) => x.square)].map((q) => [q, 'warn'])));
    };
    const s2 = () => {
      const menu = planMenu(fen, me);
      box.replaceChildren(
        h('div.talk-step', h('span.talk-num', '2'), h('b', 'Choose a plan')),
        scan ? h('div.talk-scan', scan.mine.slice(0, 3).map((x) => h('span.chip-s', { class: x.tone }, x.text)), scan.theirs.slice(0, 2).map((x) => h('span.chip-s', { class: x.tone === 'bad' ? 'good' : 'bad' }, x.text))) : null,
        p('Pick the plan that sounds right to you. I will find the move that starts it — and tell you honestly if I would do something else.'),
        planButtons(menu),
        row(btn('Back', s1, 'ghost', 'left'), btn('Skip: just show your moves', candidates, 'ghost')));
    };
    s1();
    say([box], 'talk-steps');
  }

  async function evalNow() {
    const fen = getFen();
    const wait = thinking('Evaluating…');
    let r; try { r = await base(fen); } catch (e) { drop(wait); return; }
    drop(wait);
    if (stale(fen) || !r.lines[0]) return;
    let scan = null; try { scan = positionScan(fen, me); } catch (e) { scan = null; }
    say([h('div.talk-head', h('b', 'Where we stand')), p(cap(evalWords(r.lines[0].white, me)) + '.'),
      scan && scan.mine.length ? p(h('b', 'You: '), scan.mine.slice(0, 3).map((x) => x.text).join('; ') + '.') : null,
      scan && scan.theirs.length ? p(h('b', 'Them: '), scan.theirs.slice(0, 3).map((x) => x.text).join('; ') + '.') : null]);
  }

  /** What can be won on each side right now, counted through every recapture. */
  function safety() {
    const fen = getFen();
    const mine = hangingPieces(fen, me), theirs = hangingPieces(fen, me === 'w' ? 'b' : 'w');
    const NM = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
    const list = (a) => a.slice(0, 3).map((x) => `${NM[x.type]} on ${x.square}`).join(', ');
    board.clearOverlays();
    board.setMarks(Object.fromEntries([...mine.map((x) => [x.square, 'warn']), ...theirs.map((x) => [x.square, 'good'])]));
    say([h('div.talk-head', h('b', 'Loose pieces')),
      p(link(mine.length ? `Yours that can be won: ${list(mine)}.` : 'Nothing of yours can be won by a capture right now.')),
      p(link(theirs.length ? `Theirs you can win: ${list(theirs)}.` : 'None of their pieces can be won by a capture right now.')),
      h('p.xs.muted', 'This counts captures only. Also look for forks, checks and threats.')], mine.length ? 'warn' : 'good');
  }

  function help() {
    const ex = ['Why not Nf3?', 'What if they play …Nxe4?', 'Can\'t they just take it?', 'What is their best reply?', 'What is hanging?', 'Why was that bad?', 'What does he want?', 'Can I attack the king?', 'Is e4 better than d4?', 'I am stuck', 'Should I trade pieces?'];
    say([p('Talk to me like a coach. You can ask:'), h('div.talk-examples', ex.map((t) => h('button.chip-s', { type: 'button', onclick: () => { input.value = t; input.focus({ preventScroll: true }); } }, t))),
      h('p.xs.muted', 'Name moves the normal way (Nf5, exd5, O-O) or in words ("knight to f5"). Turn on “Ask first” and every move you make on the board is discussed before it is played.')]);
  }

  /* ---------------------------------------------------------- reading the input */
  async function handle(text) {
    const fen = getFen();
    if (previewing) endPreview();
    const t = parseTalk(text, fen);
    say([h('p.talk-you', text)], 'talk-me');
    if (o.onText && o.onText(text)) return undefined;   // the AI teacher answers free text when one is connected
    if (/why (did ?n'?t|not|did you not).{0,6}(you|the bot|the coach).{0,20}(take|capture|grab)|why did ?n'?t you (take|capture|grab)/i.test(text) && await whyNotYours()) return undefined;
    const reply = await replyQuestion(text);
    if (reply) return discussReply(reply);
    if (stale(fen)) return undefined;
    if (t.type === 'safety') return safety();
    if (t.type === 'last') return o.reviewLast ? o.reviewLast() : help();
    if (t.type === 'move') return discussMove(t.move.uci, { pushback: t.pushback || !!(lastTalk && lastTalk.uci === t.move.uci && lastTalk.tone !== 'agree') });
    if (t.type === 'compare') return compare(t.moves[0], t.moves[1]);
    if (t.type === 'threat') return theirIdea();
    if (t.type === 'plan') {
      const menu = planMenu(fen, me, { max: 9 });
      const g = GENERAL_PLANS.find((x) => x.id === t.planId);
      const pl = menu.find((x) => familyOf(x.id) === familyOf(t.planId)) || { id: g.id, title: g.title, squares: [], arrows: [] };
      return discussPlan(pl, { pushback: t.pushback && lastPlanFamily === familyOf(pl.id) });
    }
    if (t.type === 'illegal') return say([p(`${t.token} is not a legal move in this position. Check which of your pieces can actually reach that square — or tap “Best moves” to see what is possible.`)], 'warn');
    if (t.type === 'plans') { const fenNow = getFen(); return say([p(h('b', 'Plans worth considering here:')), planButtons(planMenu(fenNow, me))]); }
    if (t.type === 'best') return candidates();
    if (t.type === 'steps') return steps();
    if (t.type === 'eval') return evalNow();
    return help();
  }

  /* ---------------------------------------------------------- the talk bar */
  const input = h('input.talk-input', { type: 'text', enterkeyhint: 'send', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: 'Ask or argue: “why not Nf5?”', 'aria-label': 'Ask the coach' });
  const form = h('form.talk-form', { onsubmit: (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) return; input.value = ''; input.blur(); handle(v); } }, input, h('button.btn.primary.small', { type: 'submit', 'aria-label': 'Send' }, icon('right', 16)));
  const askBtn = h('button.chip-s.talk-toggle', { type: 'button', 'aria-pressed': 'false', onclick: () => { askFirst = !askFirst; askBtn.classList.toggle('on', askFirst); askBtn.setAttribute('aria-pressed', String(askFirst)); askBtn.textContent = askFirst ? '✓ Ask first' : 'Ask first'; say([p(askFirst ? 'Ask-first is on: when you move a piece I will discuss the move before it is played. Tap “Play” to confirm.' : 'Ask-first is off: your moves are played straight away (the blunder check still watches).')]); } }, 'Ask first');
  const chip = (label, fn) => h('button.chip-s', { type: 'button', onclick: () => { if (previewing) endPreview(); fn(); } }, label);
  const el = h('div.card.talk-bar',
    h('div.talk-chips', chip('Step by step', steps), chip('Plans', () => say([p(h('b', 'Plans worth considering here:')), planButtons(planMenu(getFen(), me))])), chip('Best moves', candidates), chip('Their idea', theirIdea), chip('Eval', evalNow), askBtn),
    form);

  /* ---------------------------------------------------------- game hooks */
  /** Called at the start of each of my turns. After the opening the coach volunteers the key idea (only when it changes). */
  function onMyTurn() {
    const fen = getFen();
    base(fen).catch(() => {});    // warm the cache while the player thinks
    const ply = o.ply();
    const ph = phaseOf(fen, ply);
    if (ph === 'opening' && ply < 16) return;
    let menu = [];
    try { menu = planMenu(fen, me, { max: 3 }); } catch (e) { menu = []; }
    const top = menu.find((x) => x.source === 'position') || menu[0];
    if (!introDone) {
      introDone = true;
      say([h('div.talk-head', h('span.talk-verdict.v-agree', 'Now we think'), h('b', 'The opening is over')),
        p('This is where it is easy to get stuck. From now on, each move: 1) check safety, 2) pick a plan, 3) find the move that starts it.'),
        top ? p(h('b', 'My first idea here: '), link(top.title + '. ' + (top.how || ''))) : null,
        row(btn('Walk me through it', steps, 'primary', 'right'), btn('Show me the plans', () => say([planButtons(planMenu(getFen(), me))]), 'ghost'))], 'good');
      lastPlanFamily = top ? familyOf(top.id) : null;
      return;
    }
    if (top && familyOf(top.id) !== lastPlanFamily) {
      lastPlanFamily = familyOf(top.id);
      say([p(h('b', 'New idea: '), link(`${top.title}. ${top.how || ''}`)), row(btn('Is it good now?', () => discussPlan(top), '', 'target'), btn('Walk me through it', steps, 'ghost'))]);
    }
  }

  return {
    el,
    get askFirst() { return askFirst; },
    get previewing() { return previewing; },
    discussMove,
    onMyTurn,
    endPreview,
    /** Speak for the other colour (the Teacher, when you explore their moves). */
    setSide(c) { if (c !== me) { me = c; lastTalk = null; focus = null; lastPlanFamily = null; } },
    destroy() { endPreview(); alive = false; cache.clear(); },
  };
}
