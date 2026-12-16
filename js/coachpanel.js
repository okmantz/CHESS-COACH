// "Ask the coach" for any game, drill or puzzle: step through the moves, ask why a move was played (yours or the opponent's),
// what it stops and prepares, why a free pawn was left alone, and play ANY move on the board for EITHER side to argue a line.
// Every answer comes from the board and from Stockfish (js/askcoach.js, js/moveidea.js). The host screen hands over its board;
// closing the panel gives the board back exactly as it was.
import { Chess } from '../vendor/chess.js';
import { h, icon } from './ui.js';
import { askCoach } from './askcoach.js';
import { legalTargetsFor, checkSquare } from './chessutil.js';
import { freeCaptures } from './moveidea.js';
import { evaluateMove, topMoves, judgeWords } from './deepjudge.js';
import { engineSafe } from './chessutil.js';
import { playForMove } from './sound.js';

const uciOf = (m) => m.from + m.to + (m.promotion || '');
const SIDE = { w: 'White', b: 'Black' };
const label = (fen, san) => { const p = fen.split(' '); return `${p[5]}${p[1] === 'w' ? '.' : '…'} ${san}`; };

/**
 * @param o.ctx         app context (ctx.engine())
 * @param o.board       the host's Board (it is handed back on close)
 * @param o.host        element that receives the panel
 * @param o.startFen    position before the first move of `moves`
 * @param o.moves       chess.js verbose moves played from startFen (may be empty: then the panel explores startFen)
 * @param o.side        the learner's colour (to say "you" and "they")
 * @param o.focusIndex  which move to explain first (default: the last one); focusFen/focusUci pick it by position instead
 * @param o.compareWith a second move to set against focusUci at the start (e.g. the engine's choice)
 * @param o.play        moves (UCI) to put on the board straight away, to talk about the position they lead to
 * @param o.whyNotUci   start by asking why the game move was played instead of this capture
 * @param o.onClose     called when the panel is closed (not when close(true) is called by the host)
 */
export function coachPanel(o) {
  const { board, host } = o;
  const moves = (o.moves || []).slice();
  const fens = [o.startFen];
  { const c = new Chess(o.startFen); for (const m of moves) { try { c.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { break; } fens.push(c.fen()); } }
  moves.length = fens.length - 1;
  const prev = { canSelect: board.o.canSelect, legalTargets: board.o.legalTargets, onMove: board.o.onMove, interactive: board.o.interactive, squareMode: board.squareMode };
  let alive = true, at = 0, line = [], chess = new Chess(o.startFen);

  // which move to start on
  if (o.focusFen) { const i = fens.indexOf(o.focusFen); at = i >= 0 ? i : 0; }
  else if (o.focusIndex != null) at = Math.max(0, Math.min(o.focusIndex, fens.length - 1));
  else at = moves.length ? moves.length - 1 : 0;

  const baseFen = () => fens[at];
  const nowFen = () => chess.fen();
  const gameMove = () => (at < moves.length ? moves[at] : null);
  const who = (c) => (o.side ? (c === o.side ? 'you' : 'they') : SIDE[c]);

  const ac = askCoach({ ctx: o.ctx, board, title: 'Ask anything about this position',
    getFens: () => (line.length ? [nowFen(), lastStep ? lastStep.fen : baseFen(), baseFen()] : [baseFen()]),
    getSide: () => o.side || null,
    getBook: () => { const g = gameMove(); return !line.length && g ? [{ fen: baseFen(), uci: uciOf(g), san: g.san }] : []; } });

  const posLabel = h('div.cp-pos');
  const chips = h('div.askcoach-chips');
  const tryNote = h('div.small.muted');
  const btnFirst = h('button.btn.small', { type: 'button', onclick: () => goTo(0), 'aria-label': 'First move' }, icon('first', 15));
  const btnPrev = h('button.btn.small', { type: 'button', onclick: () => goTo(at - 1), 'aria-label': 'Previous move' }, icon('left', 15));
  const btnNext = h('button.btn.small', { type: 'button', onclick: () => goTo(at + 1), 'aria-label': 'Next move' }, icon('right', 15));
  const btnLast = h('button.btn.small', { type: 'button', onclick: () => goTo(fens.length - 1), 'aria-label': 'Last move' }, icon('last', 15));
  const btnReset = h('button.btn.small.hidden', { type: 'button', onclick: () => goTo(at) }, icon('undo', 14), 'Back to the game position');
  const replyNote = h('div.cp-reply');
  const takeChips = h('div.askcoach-chips');
  const btnBack = h('button.btn.small.hidden', { type: 'button', onclick: () => backOne() }, icon('left', 14), 'Undo one');
  const btnEngine = h('button.btn.small', { type: 'button', onclick: () => engineAnswers() }, icon('cpu', 14), 'Engine plays a move');
  const el = h('div.card.coach-panel',
    h('div.row.between', h('b', icon('graduation', 16), ' ', o.title || 'Explore with the coach'), h('button.btn.small.primary', { type: 'button', onclick: () => close() }, 'Back to the game')),
    moves.length ? h('div.row.tight.cp-nav', btnFirst, btnPrev, posLabel, btnNext, btnLast) : posLabel,
    h('p.small.muted.m0', 'Play any move on the board, for either side, and I will compare it with the game and the engine. Tap a question below, or type your own.'),
    replyNote, takeChips, chips, h('div.row.tight', btnBack, btnReset, btnEngine), tryNote, ac.el);
  host.append(el);

  function show(lastMove) {
    board.clearOverlays();
    board.setPosition(nowFen(), { lastMove: lastMove ? { from: lastMove.from, to: lastMove.to } : null, animate: false, check: checkSquare(chess) });
    board.setInteractive(true);
  }
  /** The position on the board came from `uci` played in `prev`: say what their best answer is, and draw it. */
  let watching = 0, lastStep = null;
  async function watchReply() {
    const my = ++watching, step = lastStep;
    takeChips.replaceChildren(); replyNote.replaceChildren();
    if (!step) return;
    const fen = nowFen(), c = new Chess(fen);
    const takes = c.moves({ verbose: true }).filter((m) => m.captured && (!m.promotion || m.promotion === 'q')).slice(0, 6);
    if (takes.length) takeChips.replaceChildren(h('span.xs.muted', `Captures for ${SIDE[c.turn()]}: `), ...takes.map((m) => h('button.chip', { type: 'button', onclick: () => ac.checkReply(step.fen, step.uci, uciOf(m), m.san, `Why can or can't ${who(c.turn())} play ${m.san}?`) }, `${m.san}?`)));
    if (c.isGameOver() || !engineSafe(fen)) return;
    replyNote.textContent = 'Checking their best reply…';
    try {
      const e = await o.ctx.engine();
      const r = await evaluateMove(e, step.fen, step.uci);
      if (!alive || my !== watching || nowFen() !== fen || !r || !r.pv[1]) { if (my === watching) replyNote.replaceChildren(); return; }
      const reply = r.pv[1];
      const san = new Chess(fen).move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] }).san;
      const mine = o.side || step.fen.split(' ')[1];
      replyNote.replaceChildren(h('b', `Best reply for ${SIDE[c.turn()]}: ${san}. `), `After that line ${judgeWords(r.eval, mine)}.`);
      board.setArrows([{ from: reply.slice(0, 2), to: reply.slice(2, 4), color: '#ff5d5d', opacity: 0.85 }]);
    } catch (e) { if (alive && my === watching) replyNote.replaceChildren(); }
  }
  function backOne() {
    if (!alive || !line.length) return;
    ac.restore(); ac.setFocus(null);
    line.pop(); chess.undo();
    const prevMove = line[line.length - 1] || (at > 0 ? moves[at - 1] : null);
    lastStep = stepBefore();
    show(prevMove); refreshChips(); watchReply();
  }
  /** The last move played to reach the board, with the position it was played in. */
  function stepBefore() {
    if (line.length) { const c = new Chess(baseFen()); for (const m of line.slice(0, -1)) c.move({ from: m.from, to: m.to, promotion: m.promotion }); return { fen: c.fen(), uci: uciOf(line[line.length - 1]) }; }
    return at > 0 ? { fen: fens[at - 1], uci: uciOf(moves[at - 1]) } : null;
  }
  function refreshChips() {
    const fen = baseFen(), g = gameMove(), turn = fen.split(' ')[1];
    if (!line.length) {
      posLabel.textContent = g ? `Before ${label(fen, g.san)} (${SIDE[turn]} to move)` : moves.length ? `Final position (${SIDE[turn]} to move)` : `${SIDE[turn]} to move`;
    } else posLabel.textContent = `Your line: ${line.map((x) => x.san).join(' ')}`;
    btnPrev.disabled = btnFirst.disabled = at <= 0; btnNext.disabled = btnLast.disabled = at >= fens.length - 1;
    btnReset.classList.toggle('hidden', !line.length);
    btnBack.classList.toggle('hidden', !line.length);
    const f = nowFen(), items = [];
    if (!line.length && g) {
      items.push([`Why ${g.san}?`, () => ac.whyMove(fen, uciOf(g), `Why did ${who(turn)} play ${g.san}?`)]);
      for (const c of freeCaptures(fen, { exclude: [uciOf(g)] }).slice(0, 2)) items.push([`Why not ${c.san}?`, () => ac.whyNot(fen, c.uci, uciOf(g), `Why didn't ${who(turn)} take with ${c.san}?`)]);
    }
    items.push(['Their best reply?', () => ac.ask('what is their best reply?')]);
    items.push(['Can they take it?', () => ac.ask('can\'t they just take it?')]);
    items.push(['Best move here', () => ac.bestMove(f, `What is best for ${SIDE[f.split(' ')[1]]} here?`)]);
    items.push(['What is the plan?', () => ac.plans(f, 'What is the plan here?')]);
    items.push(['Any threats?', () => ac.threats(f, 'What is each side threatening?')]);
    chips.replaceChildren(...items.map(([t, fn]) => h('button.chip', { type: 'button', onclick: fn }, t)));
  }
  function goTo(i) {
    if (!alive) return;
    ac.restore();
    at = Math.max(0, Math.min(i, fens.length - 1)); line = [];
    ac.setFocus(null);
    chess = new Chess(baseFen());
    show(at > 0 ? moves[at - 1] : null);
    tryNote.textContent = '';
    refreshChips();
    lastStep = stepBefore(); watchReply();
  }
  /** A move you play on the board, for whichever side is to move: compared with the game move and the engine. */
  function tryMove(m) {
    if (!alive) return false;
    ac.restore();
    const before = nowFen();
    let mv; try { mv = chess.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' }); } catch (e) { return false; }
    if (!mv) return false;
    playForMove(mv, chess.inCheck());
    const first = !line.length, g = gameMove();
    line.push(mv);
    show(mv);
    refreshChips();
    lastStep = { fen: before, uci: uciOf(mv) };
    watchReply();           // queued first, so their best reply shows before the longer explanation
    const turn = before.split(' ')[1];
    if (first && g && uciOf(g) !== uciOf(mv)) {
      tryNote.textContent = `You tried ${mv.san} for ${SIDE[turn]} instead of the game move ${g.san}. Keep moving pieces to follow your line.`;
      ac.compare(before, uciOf(mv), uciOf(g), `${mv.san} instead of ${g.san}?`);
    } else {
      tryNote.textContent = first && g ? `${mv.san} is the game move.` : `${mv.san} for ${SIDE[turn]}. Keep going, or press Engine plays a move.`;
      ac.whyMove(before, uciOf(mv), `What about ${mv.san} for ${SIDE[turn]}?`);
    }
    return true;
  }
  async function engineAnswers() {
    if (!alive) return;
    const fen = nowFen();
    btnEngine.disabled = true;
    try {
      const e = await o.ctx.engine();
      const r = await e.go({ fen, depth: 14, movetime: 1200, multipv: 1 });
      if (!alive || fen !== nowFen() || !r.bestmove) return;
      const u = r.bestmove;
      tryMove({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    } catch (e) { tryNote.textContent = 'The engine is not available right now.'; }
    finally { btnEngine.disabled = false; }
  }

  // the board is ours while the panel is open: any piece of the side to move can be moved
  board.setSquareMode(null);
  board.o.canSelect = (sq) => alive && !!chess.get(sq) && chess.get(sq).color === chess.turn();
  board.o.legalTargets = (sq) => legalTargetsFor(chess, sq);
  board.o.onMove = (m) => tryMove(m);

  function close(silent = false) {
    if (!alive) return;
    alive = false;
    try { ac.destroy(); } catch (e) { /* ignore */ }
    el.remove();
    board.o.canSelect = prev.canSelect; board.o.legalTargets = prev.legalTargets; board.o.onMove = prev.onMove;
    board.setInteractive(!!prev.interactive);
    if (prev.squareMode) board.setSquareMode(prev.squareMode);
    if (!silent && o.onClose) { try { o.onClose(); } catch (e) { console.warn(e); } }
  }

  goTo(at);
  // start with the question people ask most: why the move here was played (or, with no moves, what is best)
  const g0 = gameMove();
  if (o.play && o.play.length) {
    let step = null;
    for (const u of o.play) {
      const before = nowFen();
      let mv; try { mv = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { break; }
      line.push(mv); step = { fen: before, uci: u };
    }
    if (step) {
      lastStep = step; show(line[line.length - 1]); refreshChips(); watchReply();
      ac.setFocus({ fen: step.fen, uci: step.uci });
      ac.theirReplies({ fen: step.fen, prefix: [], uci: step.uci }, 'What are their best answers?');
    }
  } else if (o.whyNotUci && g0) ac.whyNot(baseFen(), o.whyNotUci, uciOf(g0), `Why didn't ${who(new Chess(baseFen()).turn())} take?`);
  else if (o.focusUci && o.compareWith && o.compareWith !== o.focusUci) ac.compare(baseFen(), o.focusUci, o.compareWith);
  else if (o.focusUci && (!g0 || uciOf(g0) !== o.focusUci)) ac.whyMove(baseFen(), o.focusUci);
  else if (g0) ac.whyMove(baseFen(), uciOf(g0), `Why ${g0.san}?`);
  else ac.bestMove(baseFen(), 'What is best here, and why?');
  if (el.scrollIntoView) setTimeout(() => { if (alive && !(window.matchMedia && matchMedia('(max-width: 700px)').matches)) el.scrollIntoView({ block: 'nearest' }); }, 50);
  return { el, close };
}
