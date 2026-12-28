// Keep playing from any position (after a puzzle, a lesson answer or one of your own mistakes). You keep your colour, the
// computer defends, and the coach grades each move and can explain the better one.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { botMove } from '../bot.js';
import { judgeMove, searchPosition } from '../judge.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe, gameOverReason } from '../chessutil.js';
import { classBadge } from '../components.js';
import { moveInsight, narrateInsight, threatsAgainst } from '../insight.js';
import { explainPanel } from '../explainui.js';
import { currentRung } from '../ladder.js';
import { play as sfx, playForMove } from '../sound.js';
import { revealBelow } from '../playout.js';
import { createRecorder, resultOf } from '../gamelog.js';
import { recordMiss } from '../adapt.js';
import { withTimeout, fallbackMove } from '../safeengine.js';

/**
 * Take over `board` and play on from `fen`.
 * @param side  the colour the learner plays
 * @param host  element that receives the coach panel
 * @returns stop() — restores the board's previous handlers and removes the panel
 */
export function continuePlay({ ctx, board, fen, side, host, onExit = null, intro }) {
  const chess = new Chess(fen);
  const prev = { onMove: board.o.onMove, canSelect: board.o.canSelect, legalTargets: board.o.legalTargets, interactive: board.o.interactive, premove: board.o.premove };
  let alive = true, locked = true, token = 0, explain = null, strong = true;
  const history = [];                       // FENs before each learner move, for take-back
  // the game is kept in My games. `sans` is our own list because chess.load() (used by take-back) forgets the move history
  const sans = [], lens = [];
  const glog = createRecorder({ source: 'keep', title: 'Keep playing from a position', color: side, opp: 'Stockfish', startFen: fen });
  let ended = false;

  const feed = h('div.cp-feed');
  const stat = h('div.small.muted');
  const say = (node, kind = '') => { const b = h('div.say', { class: kind }, node); feed.prepend(b); while (feed.children.length > 4) feed.lastChild.remove(); revealBelow(b); };
  const oppSeg = h('div.seg');
  const drawSeg = () => oppSeg.replaceChildren(...[[true, 'Best defence'], [false, 'My level']].map(([k, l]) => h('button', { class: k === strong ? 'active' : '', onclick: () => { strong = k; drawSeg(); } }, l)));
  drawSeg();
  const explainHost = h('div');
  const btnUndo = h('button.btn.small', { onclick: () => takeback() }, icon('undo', 15), 'Take back');
  const btnBest = h('button.btn.small', { onclick: () => showBest() }, icon('bulb', 15), 'What is best?');
  const btnStop = h('button.btn.small', { onclick: () => { stop(); if (onExit) onExit(); } }, icon('x', 15), 'Stop');
  const panel = h('div.card.cp-panel', h('div.row.between', h('b', 'Keep playing'), oppSeg), stat, feed, h('div.row.tight', btnUndo, btnBest, btnStop), explainHost);
  host.append(panel);

  board.o.canSelect = (sq) => !locked && chess.turn() === side && !!chess.get(sq) && chess.get(sq).color === side;
  board.o.legalTargets = (sq) => legalTargetsFor(chess, sq);
  board.o.onMove = (m) => userMove(m);
  board.clearPremoves();
  board.o.premove = { color: side, active: () => alive && !ended && !explain && chess.turn() !== side && !chess.isGameOver() };

  const show = (mv) => board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: false, check: checkSquare(chess) });
  const clearExplain = () => { if (explain) { explain.cancel(); explain = null; } explainHost.replaceChildren(); };

  function over() {
    const r = gameOverReason(chess);
    if (!r) return false;
    locked = true; board.setInteractive(false);
    if (!ended) { ended = true; glog.finish(sans, resultOf(chess, side)); }
    const won = chess.isCheckmate() && chess.turn() !== side;
    stat.textContent = 'Game over';
    say(chess.isCheckmate() ? (won ? 'Checkmate — you finished it off.' : 'Checkmate. Take back and look at their threats first.') : `Draw by ${r}.`, won ? 'good' : '');
    return true;
  }
  async function turn() {
    if (!alive || over()) return;
    const my = ++token;
    if (chess.turn() === side) {
      locked = false; board.setInteractive(true);
      const th = threatsAgainst(chess.fen(), side, { limit: 1 });
      stat.textContent = th.length ? `Your move. Careful: ${th[0].text}` : 'Your move.';
      board.playPremove();
      return;
    }
    locked = true; board.setInteractive(false); stat.textContent = 'They are thinking…';
    let uci = null, simple = false;
    try {
      const engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
      if (strong) uci = (await withTimeout(engine.go({ fen: chess.fen(), depth: 14, movetime: 1200 }), 12000)).bestmove;
      else uci = (await withTimeout(botMove(engine, chess.fen(), currentRung()), 15000)).uci;
    } catch (e) { console.warn(e); }
    if (!alive || my !== token) return;
    // the engine failed or timed out: answer with a simple sensible move so the board never stays locked
    if (!uci) { uci = fallbackMove(chess.fen()); simple = true; }
    if (!uci) { over(); return; }
    try {
      const before = chess.fen();
      const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      sans.push(mv.san); glog.sync(sans);
      playForMove(mv, chess.inCheck()); show(mv);
      const ins = moveInsight(before, uci);
      say(h('div', h('b', `They play ${mv.san}. `), narrateInsight(ins, { max: 1, mine: false }).join(' '), simple ? h('div.small.muted', 'The engine is slow right now, so this was a simple move.') : null));
    } catch (e) {
      console.warn(e);
      const fb = fallbackMove(chess.fen());
      if (!fb) return;
      const mv = chess.move({ from: fb.slice(0, 2), to: fb.slice(2, 4), promotion: fb[4] });
      sans.push(mv.san); glog.sync(sans); show(mv);
    }
    turn();
  }
  async function userMove(m) {
    if (locked || chess.turn() !== side) return false;
    const before = chess.fen();
    let mv; try { mv = chess.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    locked = true; token++; history.push(before); lens.push(sans.length); sans.push(mv.san); glog.sync(sans); clearExplain();
    board.clearOverlays(); playForMove(mv, chess.inCheck()); show(mv);
    const my = token;
    stat.textContent = 'Checking your move…';
    try {
      const engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
      if (!chess.isGameOver() && engineSafe(before)) {
        const j = await withTimeout(judgeMove(engine, before, uciOf(mv), { depth: 14, movetime: 1500, verify: false }), 12000);
        if (!alive || my !== token) return true;
        const ins = moveInsight(before, uciOf(mv));
        const good = j.loss <= 5;
        const bestSan = j.isTop ? null : new Chess(before).move({ from: j.best.slice(0, 2), to: j.best.slice(2, 4), promotion: j.best[4] }).san;
        say(h('div', h('div.row.tight', classBadge(j.cls), h('b', mv.san)), h('div.small', narrateInsight(ins, { max: 2 }).join(' ')),
          !good && bestSan ? h('div.row.tight.mt-s', h('button.play-chip', { onclick: () => { takeback(); explainAt(before, j.best); } }, icon('eye', 14), `Take back and show why ${bestSan}`)) : null), good ? 'good' : 'bad');
        sfx(good ? 'good' : 'bad');
        if (j.loss >= 10 && bestSan) recordMiss({ source: 'play', fen: before, best: j.best, played: uciOf(mv), san: mv.san, bestSan, loss: j.loss });
        store.logActivity('lessons', 0);
      }
    } catch (e) { /* keep playing without a verdict */ }
    if (alive && my === token) turn();
    return true;
  }
  function takeback() {
    if (!history.length) return;
    token++; board.clearPremoves(); clearExplain();
    chess.load(history.pop()); sans.length = lens.pop();
    board.clearOverlays(); show(null);
    locked = false; board.setInteractive(true); stat.textContent = 'Taken back — try another idea.';
  }
  function explainAt(position, bestUci) {
    clearExplain();
    explain = explainPanel({ ctx, board, fen: position, known: bestUci ? [bestUci] : null });
    explainHost.replaceChildren(explain.el);
  }
  async function showBest() {
    if (locked || chess.turn() !== side) return;
    const position = chess.fen(), my = token;
    stat.textContent = 'Looking for the best move…';
    try {
      const engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
      const r = await withTimeout(searchPosition(engine, position, { depth: 15, movetime: 1800, multipv: 1 }), 12000);
      if (!alive || my !== token || !r.best) return;
      board.setArrows([{ from: r.best.slice(0, 2), to: r.best.slice(2, 4), color: '#5fc88f', opacity: 0.9 }]);
      explainAt(position, r.best);
    } catch (e) { stat.textContent = 'The engine is not available.'; }
  }
  function stop() {
    if (!alive) return;
    if (!ended) glog.leave(sans);
    board.clearPremoves();
    alive = false; token++; clearExplain(); panel.remove();
    Object.assign(board.o, prev);
    board.setInteractive(false);
  }

  show(null);
  if (intro !== null) say(intro || `You are ${side === 'w' ? 'White' : 'Black'}. Convert the position — I will check every move.`);
  turn();
  return stop;
}
