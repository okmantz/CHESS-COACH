// The one place a move is judged in the trainers and in "Ask the coach".
//
// Each move is played on the board and the RESULTING position is searched on its own, with the whole engine on that one
// line. (The old way, one multi-line search from before the move, split the engine between every candidate and often ran
// out of time at a shallow depth: moves more than a pawn apart came out as "just as good".) All moves get the same depth,
// close calls are searched again deeper, and results are cached so every screen quotes the same number.
// No DOM; tested in tests/deepjudge.test.mjs.
import { Chess } from '../vendor/chess.js';
import { effectiveLoss, cappedCp } from './evalmath.js';

export const DEEP = { depth: 18, movetime: 4500 };
export const CONFIRM = { depth: 21, movetime: 6500 };
export const ROOT = { depth: 15, movetime: 2200 };
/** A move is "best or just as good" only when BOTH hold: little win chance given up, and a small gap in pawns. */
export const EQUAL_LOSS = 2.8;
export const EQUAL_CP = 30;

const obj = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const caches = new WeakMap();
const cacheOf = (engine) => { let c = caches.get(engine); if (!c) caches.set(engine, (c = new Map())); return c; };
const keyOf = (fen) => fen.split(' ').slice(0, 5).join(' ');

/** Cached search; a failed or abandoned search is forgotten so it can be asked again. */
function cached(engine, key, run) {
  const cache = cacheOf(engine);
  if (!cache.has(key)) {
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    const epoch = engine._epoch;
    const p = run();
    cache.set(key, p);
    // a search cut short because the page changed is shallow: never let it answer a later question
    p.then(() => { if (engine._epoch !== epoch) cache.delete(key); }, () => cache.delete(key));
  }
  return cache.get(key);
}

/**
 * What `uci` is worth, from White's point of view, with the best play that follows it.
 * @returns {Promise<{uci, pv:string[], eval:{cp?:number, mate?:number}, depth:number, over:string|null}>} null if illegal
 */
export function evaluateMove(engine, fen, uci, { depth = DEEP.depth, movetime = DEEP.movetime } = {}) {
  const c = new Chess(fen);
  const mover = c.turn();
  try { c.move(obj(uci)); } catch (e) { return Promise.resolve(null); }
  const sign = mover === 'w' ? 1 : -1;
  if (c.isCheckmate()) return Promise.resolve({ uci, pv: [uci], eval: { mate: sign }, depth: 99, over: 'mate' });
  if (c.isStalemate() || c.isInsufficientMaterial() || c.isDrawByFiftyMoves()) return Promise.resolve({ uci, pv: [uci], eval: { cp: 0 }, depth: 99, over: 'draw' });
  return cached(engine, `${keyOf(fen)}|${uci}|${depth}|${movetime}`, async () => {
    const r = await engine.go({ fen: c.fen(), depth, movetime, multipv: 1 });
    const l = r.lines && r.lines[0];
    if (!l) throw new Error('The engine returned no line');
    let ev = l.white;
    // a mate counted from the position after the move is one move longer counted from before it
    if (ev.mate != null && Math.sign(ev.mate) === sign) ev = { mate: ev.mate + sign };
    return { uci, pv: [uci, ...l.pv], eval: ev, depth: l.depth || depth, over: null };
  });
}

/** The engine's own shortlist for a position: the moves worth checking. */
export function topMoves(engine, fen, { depth = ROOT.depth, movetime = ROOT.movetime, multipv = 3 } = {}) {
  return cached(engine, `${keyOf(fen)}|root|${depth}|${movetime}|${multipv}`, async () => {
    const r = await engine.go({ fen, depth, movetime, multipv });
    const lines = (r.lines || []).filter(Boolean);
    if (!lines.length) throw new Error('The engine returned no line');
    return lines.map((l) => ({ uci: l.pv[0], pv: l.pv, eval: l.white }));
  });
}

const povCp = (e, color) => (color === 'w' ? cappedCp(e) : -cappedCp(e));
/** Higher is better for `color`: quicker mates first, then slower mates against. */
function score(e, color) {
  if (e.mate != null) { const m = color === 'w' ? e.mate : -e.mate; return m > 0 ? 100000 - m : -100000 - m; }
  return color === 'w' ? e.cp : -e.cp;
}

export function gradeOf(loss, gapCp, isBest) {
  if (isBest) return 'best';
  if (loss <= EQUAL_LOSS && gapCp <= EQUAL_CP) return 'equal';
  if (loss <= 6) return 'playable';
  if (loss <= 15) return 'mistake';
  return 'blunder';
}
export const GRADE_WORDS = { best: 'best', equal: 'just as good', playable: 'a bit worse', mistake: 'a mistake', blunder: 'a blunder' };

/** Sort evaluated moves and measure every one against the best of them. */
export function rank(results, color) {
  const sorted = [...results].sort((a, b) => score(b.eval, color) - score(a.eval, color));
  const top = sorted[0];
  return sorted.map((r) => {
    const loss = r === top ? 0 : Math.max(0, effectiveLoss(top.eval, r.eval, color).loss);
    const gap = r === top ? 0 : Math.max(0, povCp(top.eval, color) - povCp(r.eval, color));
    const grade = gradeOf(loss, gap, r === top);
    return { uci: r.uci, pv: r.pv, eval: r.eval, depth: r.depth, loss, gap, grade, ok: grade === 'best' || grade === 'equal' };
  });
}

/**
 * Judge `ucis` (your candidates) against each other and against the engine's own shortlist.
 * @returns rows best first: {uci, pv, eval, loss, gap (centipawns), grade, ok, mine}. Null when nothing could be searched.
 */
export async function judgeMoves(engine, fen, ucis, { onProgress = null, deep = DEEP, confirm = CONFIRM, root = ROOT } = {}) {
  const color = fen.split(' ')[1];
  const top = await topMoves(engine, fen, root);
  const lead = povCp(top[0].eval, color);
  const set = [...new Set([...top.filter((l, i) => i === 0 || lead - povCp(l.eval, color) <= 60).map((l) => l.uci), ...ucis])];
  const results = new Map();
  let done = 0;
  for (const u of set) {
    if (onProgress) onProgress({ uci: u, done, total: set.length, confirming: false });
    const r = await evaluateMove(engine, fen, u, deep);
    if (r) results.set(u, r);
    done++;
  }
  if (!results.size) return null;
  // close calls decide what you are taught, so look at them again, deeper
  if (confirm) {
    const first = rank([...results.values()], color);
    const close = first.filter((r, i) => i > 0 && r.loss <= 8 && (r.gap >= 10 && r.gap <= 90));
    const again = close.length ? [first[0], ...close.filter((r) => ucis.includes(r.uci)).slice(0, 3)] : [];
    if (again.length > 1) {
      let n = 0;
      for (const r of again) {
        if (onProgress) onProgress({ uci: r.uci, done: n++, total: again.length, confirming: true });
        const x = await evaluateMove(engine, fen, r.uci, confirm);
        if (x) results.set(r.uci, x);
      }
      // moves searched deeper must only be compared with moves searched as deep
      const ids = new Set(again.map((r) => r.uci));
      const deeper = rank([...results.values()].filter((r) => ids.has(r.uci)), color);
      const rest = rank([...results.values()], color).filter((r) => !ids.has(r.uci));
      const best = deeper[0];
      const merged = [...deeper, ...rest.map((r) => {
        const loss = Math.max(0, effectiveLoss(best.eval, r.eval, color).loss), gap = Math.max(0, povCp(best.eval, color) - povCp(r.eval, color));
        const grade = gradeOf(loss, gap, false);
        return { ...r, loss, gap, grade, ok: grade === 'equal' };
      })];
      return merged.sort((a, b) => a.loss - b.loss || a.gap - b.gap).map((r) => ({ ...r, mine: ucis.includes(r.uci) }));
    }
  }
  return rank([...results.values()], color).map((r) => ({ ...r, mine: ucis.includes(r.uci) }));
}

/** Plain words for how a position stands, using the same borders as the Good / Level / Worse buttons. */
export function judgeWords(e, color) {
  if (!e) return 'unclear';
  if (e.mate != null) return (e.mate > 0) === (color === 'w') ? `you have a forced mate in ${Math.abs(e.mate)}` : `you are getting mated in ${Math.abs(e.mate)}`;
  const v = (color === 'w' ? e.cp : -e.cp) / 100;
  const s = `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
  const a = Math.abs(v), who = v > 0 ? 'you' : 'they';
  if (a < 0.25) return `dead level (${s})`;
  if (a < 0.7) return `about level, ${who} have a small edge (${s})`;
  if (a < 1.5) return `${who} are better (${s})`;
  if (a < 3) return `${who} are clearly better (${s})`;
  return `${who} are winning (${s})`;
}

/** Was the Good / Level / Worse judgement right? Positions on the border accept either neighbour. */
export function readFits(e, color, read) {
  if (!e || !read) return false;
  if (e.mate != null) return read === ((e.mate > 0) === (color === 'w') ? 'good' : 'bad');
  const v = color === 'w' ? e.cp : -e.cp;
  if (read === 'good') return v >= 55;
  if (read === 'bad') return v <= -55;
  return Math.abs(v) <= 85;
}
