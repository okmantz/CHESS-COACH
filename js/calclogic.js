// Calculation training, the DOM-free half: what kind of move was it, was your move (yours or "theirs") the best one,
// and why did you miss the best move. Tested in tests/calc.test.mjs.
import { Chess } from '../vendor/chess.js';
import { effectiveLoss } from './evalmath.js';
import { moveInsight } from './insight.js';

/** Within this many win-% points of the engine's choice, a move counts as best. */
export const BEST_LOSS = 3;
export const DEPTH_CHOICES = [
  { id: 'short', label: 'Their reply', plies: 1, text: 'You move, then you find their best answer.' },
  { id: 'deep', label: 'Three deep', plies: 3, text: 'Their answer, your follow-up, their answer again.' },
  { id: 'very', label: 'Five deep', plies: 5, text: 'Three moves of theirs and two follow-ups of yours.' },
];

const obj = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const sanFor = (fen, uci) => { try { return new Chess(fen).move(obj(uci)).san; } catch (e) { return uci; } };
export const after = (fen, uci) => { try { const c = new Chess(fen); c.move(obj(uci)); return c.fen(); } catch (e) { return null; } };

/** 'check' | 'capture' | 'threat' | 'quiet' — the order you should look at them in. */
export function moveKind(fen, uci) {
  let m; try { m = new Chess(fen).move(obj(uci)); } catch (e) { return 'quiet'; }
  if (m.san.includes('+') || m.san.includes('#')) return 'check';
  if (m.captured) return 'capture';
  try { const ins = moveInsight(fen, uci); if (ins && ins.attacks.some((a) => a.wins)) return 'threat'; } catch (e) { /* quiet */ }
  return 'quiet';
}

/** Search `uci` against the engine's choice inside one search. @returns {best, bestPv, pv, loss, ok, eval, bestEval} */
export async function checkMove(engine, fen, uci, { depth = 16, movetime = 1600 } = {}) {
  const color = fen.split(' ')[1];
  const r = await engine.go({ fen, depth, movetime, multipv: 3 });
  const lines = r.lines.filter(Boolean);
  let top = lines[0];
  if (!top) return null;
  let mine = lines.find((l) => l.pv[0] === uci);
  if (!mine) {
    const r2 = await engine.go({ fen, depth, movetime, multipv: 2, searchmoves: [top.pv[0], uci] });
    const l2 = r2.lines.filter(Boolean);
    mine = l2.find((l) => l.pv[0] === uci);
    top = l2.find((l) => l.pv[0] === top.pv[0]) || top;
    if (!mine) return null;
  }
  const loss = mine.pv[0] === top.pv[0] ? 0 : Math.max(0, effectiveLoss(top.white, mine.white, color).loss);
  return { best: top.pv[0], bestPv: top.pv, pv: mine.pv, loss, ok: loss <= BEST_LOSS, eval: mine.white, bestEval: top.white };
}

/** All your candidates and the best move, compared in one search. Best first. */
export async function compareCandidates(engine, fen, ucis, { depth = 18, movetime = 3000 } = {}) {
  const color = fen.split(' ')[1];
  const open = await engine.go({ fen, depth, movetime, multipv: 1 });
  const first = open.lines[0];
  if (!first) return null;
  const set = [...new Set([first.pv[0], ...ucis])];
  const r = set.length > 1 ? await engine.go({ fen, depth, movetime, multipv: set.length, searchmoves: set }) : open;
  const lines = r.lines.filter((l) => l && set.includes(l.pv[0]));
  if (!lines.length) return null;
  const top = lines[0];
  return lines.map((l) => {
    const loss = l === top ? 0 : Math.max(0, effectiveLoss(top.white, l.white, color).loss);
    return { uci: l.pv[0], pv: l.pv, eval: l.white, loss, ok: loss <= BEST_LOSS, mine: ucis.includes(l.pv[0]) };
  });
}

/**
 * Why the move you chose was not the best one.
 * 'right'   you chose it (or one as good)
 * 'chose'   the best move was on your list but you picked another: an evaluation problem
 * 'unseen'  the best move was never on your list: a candidate-move problem
 */
export function diagnose(fen, rows, chosen, candidates) {
  const mine = rows.find((x) => x.uci === chosen);
  const best = rows[0];
  if (!best) return null;
  if (mine && mine.ok) return { type: 'right', best: best.uci, loss: mine.loss };
  const loss = mine ? mine.loss : 100;
  const good = rows.filter((x) => x.ok).map((x) => x.uci);
  const listed = candidates.find((u) => good.includes(u));
  return listed ? { type: 'chose', best: listed, loss } : { type: 'unseen', best: best.uci, kind: moveKind(fen, best.uci), loss };
}
