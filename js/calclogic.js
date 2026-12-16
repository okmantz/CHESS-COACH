// Calculation training, the DOM-free half: what kind of move was it, was your move (yours or "theirs") the best one,
// and why did you miss the best move. Tested in tests/calc.test.mjs.
import { Chess } from '../vendor/chess.js';
import { judgeMoves } from './deepjudge.js';
import { moveInsight } from './insight.js';

/** Within this many win-% points of the engine's choice, a move counts as best (used by the older drills' wording). */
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

/** A quick caller (tests, scripts) may ask for one shallow depth; the app uses the full deep settings. */
const settings = ({ depth, movetime, ...rest }) => (depth ? { deep: { depth, movetime }, root: { depth, movetime }, confirm: null, ...rest } : rest);

/** Is `uci` as good as the best move? Both are played out and searched on their own. */
export async function checkMove(engine, fen, uci, opts = {}) {
  const rows = await judgeMoves(engine, fen, [uci], settings(opts));
  if (!rows) return null;
  const top = rows[0], mine = rows.find((r) => r.uci === uci);
  if (!mine) return null;
  return { best: top.uci, bestPv: top.pv, pv: mine.pv, loss: mine.loss, ok: mine.ok, grade: mine.grade, eval: mine.eval, bestEval: top.eval };
}

/** All your candidates and the engine's shortlist, each searched on its own to the same depth. Best first. */
export async function compareCandidates(engine, fen, ucis, opts = {}) {
  return judgeMoves(engine, fen, ucis, settings(opts));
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
