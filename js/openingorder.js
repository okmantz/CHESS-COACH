// Turns a course's flat list of variations into a study plan: the main line first, then the other key variations, then the
// sub-lines that branch off each of them. Pure (DOM-free). Line indexes never change, so saved progress stays valid.
import { THEORY } from './data/openingorder.js';

export const TIERS = [
  { id: 1, name: 'Main line', hint: 'Learn this first. It is the position the opening is really about.' },
  { id: 2, name: 'Key variations', hint: 'The other replies you will meet most. One main line for each.' },
  { id: 3, name: 'Sub-lines', hint: 'Branches off the lines above. Add them once the first two levels feel easy.' },
];

const sansOf = (moves) => moves.replace(/\{[^}]*\}/g, ' ').trim().split(/\s+/);
const common = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
const label = (ply, san) => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}${san}`;
const cache = new WeakMap();

/**
 * @returns {{main:number, tiers:number[][], sequence:number[], tierOf:(i)=>number, rank:(i)=>number,
 *            chapters:{ci:number,name:string,plan:string,main:number,lines:number[],major:boolean}[],
 *            branch:(i)=>{parent:number, text:string}|null}}
 */
export function studyPlan(course) {
  if (cache.has(course)) return cache.get(course);
  const sans = course.lines.map((l) => sansOf(l.moves));
  const theory = (THEORY[course.id] || []).map(sansOf);
  const names = course.chapters && course.chapters.length ? course.chapters : [{ name: 'All variations', plan: '' }];

  // best matching variation for each theory entry: longest shared start, then the longer (more complete) line
  const bestFor = (t, pool) => pool.reduce((b, i) => {
    const n = common(sans[i], t);
    if (!b || n > b.n || (n === b.n && sans[i].length > sans[b.i].length)) return { i, n };
    return b;
  }, null);
  const all = course.lines.map((_, i) => i);

  const chapters = names.map((c, ci) => {
    const lines = all.filter((i) => (course.lines[i].chapter ?? 0) === ci);
    let score = null; // {t: theory index, n: matched plies, i}
    theory.forEach((t, ti) => {
      if (score) return;
      const b = bestFor(t, lines);
      // the entry belongs to this chapter only if no other chapter matches it better
      if (b && b.n > 0 && b.n >= bestFor(t, all).n) score = { t: ti, n: b.n, i: b.i };
    });
    return { ci, name: c.name, plan: c.plan || '', lines, main: score ? score.i : lines[0], theoryAt: score ? score.t : Infinity };
  }).filter((c) => c.lines.length);

  chapters.sort((a, b) => (a.theoryAt - b.theoryAt) || (b.lines.length - a.lines.length) || (a.ci - b.ci));
  chapters.forEach((c, k) => { c.major = k === 0 || c.theoryAt !== Infinity || c.lines.length >= course.lines.length * 0.15; });

  const main = chapters[0].main;
  const key = [];
  const add = (i) => { if (i != null && i !== main && !key.includes(i)) key.push(i); };
  for (const c of chapters) if (c.major) add(c.main);
  for (const t of theory.slice(1)) { const b = bestFor(t, all); if (b && b.n >= t.length - 1) add(b.i); }

  // inside a chapter: its main line, then the other lines ordered by how early they branch away from it
  for (const c of chapters) {
    const base = sans[c.main];
    c.lines = [c.main, ...c.lines.filter((i) => i !== c.main).sort((a, b) => common(sans[a], base) - common(sans[b], base) || a - b)];
  }
  const top = new Set([main, ...key]);
  const sub = chapters.flatMap((c) => c.lines.filter((i) => !top.has(i)));
  const tiers = [[main], key, sub];
  const sequence = tiers.flat();
  const rankMap = new Map(sequence.map((i, k) => [i, k]));
  const tierMap = new Map(); tiers.forEach((list, t) => list.forEach((i) => tierMap.set(i, t + 1)));

  /** Where a line leaves the closest more-important line: "if they play 5…a6 instead of 5…d6". */
  const branch = (i) => {
    const mine = sans[i];
    let parent = null, n = -1;
    for (const j of sequence) { if (rankMap.get(j) >= rankMap.get(i)) break; const k = common(mine, sans[j]); if (k > n) { n = k; parent = j; } }
    if (parent == null || n >= mine.length) return null;
    const ply = n + 1;
    const theirs = (ply % 2 === 1) !== (course.side === 'w');
    const other = sans[parent][n];
    const text = `${theirs ? 'If they play' : 'When you play'} ${label(ply, mine[n])}${other ? ` instead of ${label(ply, other)}` : ''}`;
    return { parent, text };
  };

  const plan = { main, tiers, sequence, chapters, tierOf: (i) => tierMap.get(i), rank: (i) => rankMap.get(i), branch };
  cache.set(course, plan);
  return plan;
}
