// Turns the app's material (engine-verified bank, puzzles, opening lines, endgames) into practice items, and picks the ones
// that fit a player's level. No DOM.
import { Chess } from '../../vendor/chess.js';
import { PUZZLES } from '../data/puzzles.js';
import { TRAINBANK } from '../data/trainbank.js';
import { OPENINGS, parseLine } from '../data/openings.js';
import { keyFive } from '../keylines.js';
import { SKILLS, skillById } from './model.js';

export const itemId = (fen, move) => `${fen.split(' ').slice(0, 2).join(' ')} ${move}`;
const uciOf = (m) => m.from + m.to + (m.promotion || '');

export const bankItem = (x) => ({
  id: itemId(x.f, x.b), type: 'move', fen: x.f, best: x.b, alt: x.a || [], rating: x.r,
  skill: x.c === 'middlegame' ? (x.m || 'positional') : x.c, source: x.s, course: x.o || null,
});

export function puzzleSkill(p) {
  if (p.t.some((t) => t === 'mateIn2' || t === 'mateIn3') || p.m.length >= 3) return 'calculation';
  if (p.t.includes('defensive')) return 'defence';
  if (p.t.includes('sacrifice')) return 'attack';
  return 'tactics';
}
export const puzzleItem = (p, skill = puzzleSkill(p)) => ({ id: itemId(p.f, p.m[0]), type: 'line', fen: p.f, line: p.m, best: p.m[0], alt: [], rating: p.r, skill, source: 'puzzle', themes: p.t });

/** The optional large puzzle pack (data/puzzle-pack.json, built by the "Build puzzle pack" GitHub action). */
let extra = [], tried = false;
export function addPuzzles(list) { extra = (list || []).filter((p) => p && p.f && Array.isArray(p.m) && p.m.length && p.r); pools.clear(); return extra.length; }
export async function loadPuzzlePack() {
  if (tried || typeof window === 'undefined') return extra.length;
  tried = true;
  try { const r = await fetch('data/puzzle-pack.json'); if (r.ok) return addPuzzles((await r.json()).puzzles); } catch (e) { /* offline or not built */ }
  return 0;
}

/** Positions from the opening lines, with the book move as the answer. Later moves are harder. */
function openingItems() {
  const out = [], seen = new Set();
  for (const c of OPENINGS) {
    for (const k of keyFive(c).slice(0, 3)) {
      const sans = parseLine(c.lines[k.li].moves).map((x) => x.san);
      const ch = new Chess();
      for (let ply = 0; ply < Math.min(sans.length, 17); ply++) {
        const fen = ch.fen();
        let mv; try { mv = ch.move(sans[ply]); } catch (e) { break; }
        if (ply < 2 || (ply % 2 === 0) !== (c.side === 'w')) continue;
        const id = itemId(fen, uciOf(mv));
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ id, type: 'move', fen, best: uciOf(mv), alt: [], rating: 500 + ply * 95, skill: 'openings', source: 'line:' + c.id, course: c.id, book: true });
      }
    }
  }
  return out;
}

const pools = new Map();
const RELATED = { tactics: ['calculation'], attack: ['calculation', 'tactics'], defence: ['calculation'] };
/** All ready-made items for a skill, easiest first. (Board safety items are generated live: see the runner.) */
export function poolFor(skill) {
  if (pools.has(skill)) return pools.get(skill);
  let list;
  if (skill === 'openings') list = openingItems();
  else {
    list = TRAINBANK.map(bankItem).filter((x) => x.skill === skill);
    list.push(...[...PUZZLES, ...extra].filter((p) => puzzleSkill(p) === skill).map((p) => puzzleItem(p, skill)));
  }
  const seen = new Set();
  list = list.filter((x) => (seen.has(x.id) ? false : seen.add(x.id))).sort((a, b) => a.rating - b.rating);
  pools.set(skill, list);
  return list;
}

/**
 * Pick `n` items near `target` difficulty, skipping ones already seen. Positions from the grandmasters who are known for the
 * skill are preferred when they fit, so their games keep turning up in your training.
 */
export function pickItems(skill, target, n, { seen = {}, rand = Math.random, exclude = new Set() } = {}) {
  let pool = poolFor(skill);
  // short of hard material for this skill: borrow from its neighbours so strong players still get tested
  if (pool.filter((x) => x.rating >= target - 300 && !seen[x.id]).length < n * 4) pool = pool.concat(...(RELATED[skill] || []).map(poolFor));
  const liked = new Set((skillById(skill) || { masters: [] }).masters.map((m) => 'gm:' + m));
  const chosen = [], used = new Set(exclude);
  for (let i = 0; i < n; i++) {
    const aim = target + (rand() - 0.5) * 250;
    let best = null, bestScore = Infinity;
    for (const it of pool) {
      if (used.has(it.id)) continue;
      const score = Math.abs(it.rating - aim) + (seen[it.id] ? 900 : 0) - (liked.has(it.source) ? 60 : 0) + rand() * 120;
      if (score < bestScore) { best = it; bestScore = score; }
    }
    if (!best) break;
    used.add(best.id); chosen.push(best.skill === skill ? best : { ...best, skill });
  }
  return chosen;
}
export const hardest = (skill) => { const p = poolFor(skill); return p.length ? p[p.length - 1].rating : 0; };
export { SKILLS, TRAINBANK };
