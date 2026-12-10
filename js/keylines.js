// The Key 5: the five variations of each opening a player must know cold. DOM-free (tested in Node).
//
// Selection, in order:
//   1. the main line (the position the opening is really about),
//   2. the key variations from the curated study plan (js/openingorder.js, one per major reply),
//   3. if that is fewer than five, the sub-lines that part ways with the main line EARLIEST. They answer a different
//      opponent move, so they cover the widest range of what you will actually meet.
// Line indexes never change, so progress and stars survive a regenerated course.
import { studyPlan } from './openingorder.js';
import { keysOf } from './myrep.js';

export const KEY_COUNT = 5;

const sansOf = (moves) => moves.replace(/\{[^}]*\}/g, ' ').trim().split(/\s+/);
const common = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
const cache = new WeakMap();

/**
 * @returns {{li:number, key:string, rank:number, role:'main'|'key'|'cover', label:string, why:string}[]}
 *   exactly min(5, lines) entries, in the order to learn them
 */
export function keyFive(course) {
  if (cache.has(course)) return cache.get(course);
  const plan = studyPlan(course);
  const { keys } = keysOf(course);
  const sans = course.lines.map((l) => sansOf(l.moves));
  const chosen = [plan.main];
  for (const i of plan.tiers[1]) if (chosen.length < KEY_COUNT && !chosen.includes(i)) chosen.push(i);
  if (chosen.length < KEY_COUNT) {
    const base = sans[plan.main];
    const firstSeen = new Set(chosen.map((i) => sans[i][common(sans[i], base)] || ''));
    const rest = plan.tiers[2].filter((i) => !chosen.includes(i))
      .map((i) => ({ i, n: common(sans[i], base), at: sans[i][common(sans[i], base)] || '' }))
      .sort((a, b) => a.n - b.n || plan.rank(a.i) - plan.rank(b.i));
    // first pass: lines whose first deviation from the main line is a reply nobody above covers yet
    for (const r of rest) if (chosen.length < KEY_COUNT && r.at && !firstSeen.has(r.at)) { chosen.push(r.i); firstSeen.add(r.at); }
    for (const r of rest) if (chosen.length < KEY_COUNT && !chosen.includes(r.i)) chosen.push(r.i);
  }
  const chapterName = (i) => { const c = course.chapters && course.chapters[course.lines[i].chapter ?? 0]; return c ? c.name : ''; };
  const out = chosen.slice(0, KEY_COUNT).map((li, k) => {
    const role = li === plan.main ? 'main' : plan.tiers[1].includes(li) ? 'key' : 'cover';
    const ch = chapterName(li);
    return {
      li, key: keys[li], rank: k + 1, role,
      label: course.lines[li].name,
      why: role === 'main' ? 'The main line: the position this opening is really about.'
        : role === 'key' ? `The main reply to ${ch || 'the next most popular move'}. You will meet this one often.`
        : `Covers a different reply${ch ? ` (${ch})` : ''}, so you are ready when the opponent leaves the main line.`,
    };
  });
  cache.set(course, out);
  return out;
}

/** Position in the Key 5 (1-5) or 0 when the line is not one of them. */
export function keyRank(course, li) { const k = keyFive(course).find((x) => x.li === li); return k ? k.rank : 0; }
export const isKeyLine = (course, li) => keyRank(course, li) > 0;
export const keyLineKeys = (course) => keyFive(course).map((k) => k.key);
