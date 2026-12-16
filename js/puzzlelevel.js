// Adaptive puzzles: which puzzles exist, how hard each one is, and where your level goes after every answer.
// No DOM (the pack is fetched only in a browser). Tested in tests/puzzlelevel.test.mjs.
import { Chess } from '../vendor/chess.js';
import { PUZZLES } from './data/puzzles.js';

export const MIN_LEVEL = 450, MAX_LEVEL = 2900;
/** The built-in beginner puzzles were stamped with a handful of flat numbers, so their difficulty is worked out here. */
const FLAT = new Set([630, 730, 770]);
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** A difficulty estimate from the position itself: quiet, long, crowded solutions are harder to find. */
export function estimateRating(p) {
  let c, mv;
  try { c = new Chess(p.f); } catch (e) { return p.r; }
  const legal = c.moves().length;
  const pieces = p.f.split(' ')[0].replace(/[^a-z]/gi, '').length;
  try { mv = c.move({ from: p.m[0].slice(0, 2), to: p.m[0].slice(2, 4), promotion: p.m[0][4] }); } catch (e) { return p.r; }
  let r = 520 + Math.min(200, legal * 4.5) + Math.min(120, pieces * 4);
  r += Math.max(0, Math.ceil(p.m.length / 2) - 1) * 230;            // each further move of your own to see
  const check = /[+#]/.test(mv.san);
  if (!check && !mv.captured) r += 190;                             // a quiet key move
  else if (mv.captured && !check) r -= VAL[mv.captured] >= 5 ? 90 : 30;
  if (mv.captured && VAL[mv.piece] > VAL[mv.captured] && !c.isCheckmate()) r += 110;   // looks like a sacrifice
  if (p.t.includes('defensive')) r += 140;
  if (p.t.includes('mateIn1') || (p.t.includes('mate') && p.m.length === 1)) r -= 60;
  return Math.round(Math.max(500, Math.min(1500, r)) / 10) * 10;
}

export const puzzleId = (p) => p.f.split(' ').slice(0, 2).join(' ').replace(/\//g, '').slice(0, 40) + p.m[0];
const shape = (p) => ({ ...p, id: puzzleId(p) });
let builtin = null, pack = [], loading = null;
const own = () => builtin || (builtin = PUZZLES.map((p) => shape(FLAT.has(p.r) ? { ...p, r: estimateRating(p), estimated: true } : p)));

export function addPack(list) { pack = (list || []).filter((p) => p && p.f && Array.isArray(p.m) && p.m.length && p.r).map((p) => shape({ ...p, t: p.t || [] })); return pack.length; }
/** The 4,000+ stronger puzzles in data/puzzle-pack.json. Safe to call often; a failed load is retried next time. */
export function loadPack() {
  if (pack.length || typeof window === 'undefined') return Promise.resolve(pack.length);
  if (!loading) loading = fetch('data/puzzle-pack.json').then((r) => (r.ok ? r.json() : null)).then((d) => addPack(d && d.puzzles)).catch(() => 0).finally(() => { loading = null; });
  return loading;
}
export function allPuzzles() {
  const seen = new Set();
  return [...own(), ...pack].filter((p) => (seen.has(p.id) ? false : seen.add(p.id)));
}

/**
 * Where the difficulty goes next. A clean solve steps up (more if quick, more again on a streak); a miss, hint or skip
 * steps down. The steps are big enough to find your level within a few puzzles.
 */
export function nextLevel(level, { clean, seconds = 60, moves = 1, streak = 0 }) {
  let step;
  if (!clean) step = -90;
  else {
    const quick = seconds <= 12 * Math.max(1, moves);
    const slow = seconds > 60 * Math.max(1, moves);
    step = slow ? 25 : quick ? 100 : 60;
    if (streak >= 3 && !slow) step += 50;
  }
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(level + step)));
}

/** The puzzle nearest `target`, preferring ones not seen, with a little variety. */
export function choosePuzzle(pool, target, seen = {}, rand = Math.random) {
  if (!pool.length) return null;
  const fresh = pool.filter((p) => !seen[p.id]);
  // once the fresh puzzles at this level run out, a repeat at the right level beats a fresh one far from it
  const near = fresh.some((p) => Math.abs(p.r - target) <= 150) ? fresh : pool;
  let best = null, score = Infinity;
  for (const p of near) {
    const s = Math.abs(p.r - target) + rand() * 90 + (seen[p.id] ? 60 : 0);
    if (s < score) { score = s; best = p; }
  }
  return best;
}
