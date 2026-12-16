// The DOM-free half of the Opening → Middlegame trainer: which variation comes next, and how your judgement is scored.
// Tested in tests/positional.test.mjs.
import { OPENINGS, courseById, parseLine } from './data/openings.js';
import { activeLines, keysOf, repertoireCourses } from './myrep.js';
import { drawFromBag, tournamentList } from './prep.js';

export const LENGTHS = [6, 12, 20];
export const OPENING_MODES = [
  ['memory', 'From memory', 'You play your side of the line. Slips are counted and the line comes back sooner.'],
  ['guided', 'Show the moves', 'An arrow shows each book move. Good for a line you are still learning.'],
  ['skip', 'Jump to the middlegame', 'The opening is played for you and you start where the book ends.'],
];
export const POOLS = [['core', 'Main line and key variations'], ['all', 'Every variation']];
export const blankLines = () => ({ opts: { courses: null, pick: {}, mode: 'memory', pool: 'core', length: 12, findReply: true }, bags: {}, last: null, stats: { decisions: 0, best: 0, listed: 0, reads: 0, readsRight: 0, replies: 0, repliesRight: 0 } });

/** The openings to start with: your choice, else tournament prep, else your repertoire, else one for each colour. */
export function startingCourses(saved) {
  const chosen = (saved || []).map(courseById).filter(Boolean);
  if (chosen.length) return chosen;
  const prep = tournamentList();
  if (prep.length) return prep;
  const rep = repertoireCourses();
  if (rep.length) return rep;
  return ['italian', 'caro-kann'].map(courseById).filter(Boolean);
}
export const allCourses = () => OPENINGS.filter((c) => c.id !== 'principles');

/** Line indexes of a course that the pool allows. */
export function poolOf(course, pool) {
  const list = activeLines(course, pool);
  return list.length ? list : course.lines.map((_, i) => i);
}

/**
 * The next variation. Openings take turns; inside one opening every variation comes round before any repeats.
 * `bags` is updated in place.
 * @returns {{course, li:number, key:string}}
 */
export function nextLine(courses, { pool = 'core', pick = {}, bags = {}, last = null } = {}, rand = Math.random) {
  const at = courses.findIndex((c) => c.id === last);
  const course = courses[at >= 0 ? (at + 1) % courses.length : Math.floor(rand() * courses.length)];
  const { keys, byKey } = keysOf(course);
  if (pick[course.id] != null && byKey.has(pick[course.id])) return { course, li: byKey.get(pick[course.id]), key: pick[course.id] };
  const ids = [...new Set(poolOf(course, pool).map((i) => keys[i]))];
  const { take, rest } = drawFromBag(ids, bags[course.id], 1, rand);
  bags[course.id] = rest;
  return { course, li: byKey.get(take[0]), key: take[0] };
}

export const sansOf = (course, li) => parseLine(course.lines[li].moves);
