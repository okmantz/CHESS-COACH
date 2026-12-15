// "My repertoire": the openings a player actually plays, and the spaced-repetition state of every variation in them.
// DOM-free and engine-free, so it is unit-tested. The UI lives in js/pages/repertoire.js and js/learn/repdrill.js.
//
// Stored in the saved state as  s.myrep = { courses: { [courseId]: { added, scope } }, lines: { [courseId]: { [lineKey]: stat } } }
//   stat = { box, due, n, ok, miss, last, first }       box 0..6 (Leitner), due = ms timestamp, n = tries, ok = clean tries
// Lines are keyed by a hash of their moves (not by position in the list), so progress survives a regenerated course.
import * as store from './store.js';
import { OPENINGS, courseById, parseLine } from './data/openings.js';
import { studyPlan } from './openingorder.js';

export const DAY = 86400000;
/** Days until a variation is asked again, by box: new, 1 day, 3, 7, 16, 35, 70. */
export const INTERVALS = [0, 1, 3, 7, 16, 35, 70];
export const MAX_BOX = INTERVALS.length - 1;
/** A variation counts as "known" from this box on (it has been recalled cleanly on three separate days). */
export const KNOWN_BOX = 3;

/** Stable key for a variation: a hash of its plain moves. */
export function lineKey(line) {
  const sans = parseLine(line.moves).map((x) => x.san.replace(/[+#!?]/g, '')).join(' ');
  let a = 5381, b = 52711;
  for (let i = 0; i < sans.length; i++) { const c = sans.charCodeAt(i); a = ((a << 5) + a + c) >>> 0; b = ((b << 5) ^ b ^ c) >>> 0; }
  return a.toString(36) + b.toString(36);
}
const keysCache = new WeakMap();
/** index -> key and key -> index for a course. */
export function keysOf(course) {
  if (keysCache.has(course)) return keysCache.get(course);
  const keys = course.lines.map(lineKey);
  const byKey = new Map(); keys.forEach((k, i) => { if (!byKey.has(k)) byKey.set(k, i); });
  const out = { keys, byKey };
  keysCache.set(course, out);
  return out;
}

const root = () => { const s = store.get(); if (!s.myrep) s.myrep = { courses: {}, lines: {} }; return s.myrep; };

/* ---------------------------------------------------------------- which openings are in the repertoire */
export const inRepertoire = (id) => !!root().courses[id];
export const repertoireIds = () => Object.keys(root().courses).filter((id) => courseById(id));
export const repertoireCourses = () => repertoireIds().map(courseById).sort((a, b) => (a.side === b.side ? (root().courses[a.id].added - root().courses[b.id].added) : a.side === 'w' ? -1 : 1));
export const scopeOf = (id) => (root().courses[id] || {}).scope || 'core';

export function addToRepertoire(id, scope = 'core') {
  if (!courseById(id)) return false;
  store.update((s) => { s.myrep = s.myrep || { courses: {}, lines: {} }; if (!s.myrep.courses[id]) s.myrep.courses[id] = { added: Date.now(), scope }; });
  store.flush();
  return true;
}
export function removeFromRepertoire(id) {
  store.update((s) => { if (s.myrep && s.myrep.courses) delete s.myrep.courses[id]; });   // the drill history is kept in case it is added again
  store.flush();
}
export function setScope(id, scope) {
  store.update((s) => { if (s.myrep && s.myrep.courses[id]) s.myrep.courses[id].scope = scope; });
  store.flush();
}

/* ---------------------------------------------------------------- the variations that count */
/** Indexes of the variations a course asks you to know: the main line and key variations ("core"), or every variation ("all"). */
export function activeLines(course, scope = scopeOf(course.id)) {
  const plan = studyPlan(course);
  const base = scope === 'all' ? plan.sequence.slice() : [...plan.tiers[0], ...plan.tiers[1]];
  const picks = picksOf(course.id);
  if (!Object.keys(picks).length) return base;
  const { keys } = keysOf(course);
  const out = base.filter((i) => picks[keys[i]] !== false);                    // lines you switched off
  for (const i of plan.sequence) if (picks[keys[i]] === true && !out.includes(i)) out.push(i);   // lines you added, in study order
  return out.sort((a, b) => plan.rank(a) - plan.rank(b));
}

/* ---------------------------------------------------------------- choosing individual lines */
/** { [lineKey]: true (you added it) | false (you switched it off) } for lines that differ from the opening's default set. */
export const picksOf = (courseId) => (root().courses[courseId] || {}).picks || {};
/** Is this variation part of what you drill? (default set for the scope, changed by your own picks) */
export function lineIsActive(course, li) { return activeLines(course).includes(li); }
/**
 * Add a variation to your repertoire or take it out. Adds the opening itself when needed. A pick that equals the default is
 * forgotten, so the store only holds what you changed. @returns whether the line is now in your repertoire
 */
export function setLineActive(courseId, li, on) {
  const course = courseById(courseId);
  if (!course) return false;
  if (!inRepertoire(courseId)) addToRepertoire(courseId);
  const key = keysOf(course).keys[li];
  const scope = scopeOf(courseId);
  const plan = studyPlan(course);
  const dflt = (scope === 'all' ? plan.sequence : [...plan.tiers[0], ...plan.tiers[1]]).includes(li);
  store.update((s) => {
    const c = s.myrep.courses[courseId];
    c.picks = c.picks || {};
    if (on === dflt) delete c.picks[key]; else c.picks[key] = !!on;
    if (!Object.keys(c.picks).length) delete c.picks;
  });
  store.flush();
  return lineIsActive(course, li);
}
export const toggleLine = (courseId, li) => { const c = courseById(courseId); return setLineActive(courseId, li, !(c && inRepertoire(courseId) && lineIsActive(c, li))); };

export function statOf(courseId, key) { const c = root().lines[courseId]; return (c && c[key]) || null; }
const blank = () => ({ box: 0, due: 0, n: 0, ok: 0, miss: 0, last: 0, first: 0 });

/**
 * Record one attempt at a variation.
 *   outcome 'clean'  – played every move from memory                       -> up a box
 *   outcome 'slips'  – got there, but with mistakes / hints / shown moves   -> down two boxes, asked again soon
 *   outcome 'study'  – walked through it with the moves shown (new line)     -> box 1, asked tomorrow
 */
export function recordAttempt(courseId, key, outcome, now = Date.now()) {
  let res = null;
  store.update((s) => {
    s.myrep = s.myrep || { courses: {}, lines: {} };
    const c = s.myrep.lines[courseId] || (s.myrep.lines[courseId] = {});
    const t = c[key] || (c[key] = blank());
    if (!t.first) t.first = now;
    t.last = now; t.n++;
    if (outcome === 'clean') { t.ok++; t.box = Math.min(MAX_BOX, t.box + 1); t.due = now + INTERVALS[t.box] * DAY; }
    else if (outcome === 'slips') { t.miss++; t.box = Math.max(0, t.box - 2); t.due = now + (t.box === 0 ? 10 * 60000 : DAY * 0.5); }
    else { t.box = Math.max(t.box, 1); t.due = now + DAY; }
    const d = store.today(); s.myrep.log = s.myrep.log || {}; s.myrep.log[d] = (s.myrep.log[d] || 0) + 1;
    res = { ...t };
  });
  return res;
}

/** Days in a row (ending today or yesterday) on which at least one variation was drilled, and today's count. */
export function drillStreak(now = new Date()) {
  const log = (store.get().myrep || {}).log || {};
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const d = new Date(now); const today = log[key(d)] || 0;
  if (!today) d.setDate(d.getDate() - 1);
  let n = 0;
  while (log[key(d)]) { n++; d.setDate(d.getDate() - 1); }
  return { streak: n, today };
}

/** Overall state of one variation: 'new' (never seen), 'due' (should be asked now), 'learning', or 'known'. */
export function lineState(courseId, key, now = Date.now()) {
  const t = statOf(courseId, key);
  if (!t || !t.n) return 'new';
  if (t.due <= now) return 'due';
  return t.box >= KNOWN_BOX ? 'known' : 'learning';
}

/** Numbers for one opening: how many of its active variations are new / due / known, and a 0..1 strength. */
export function courseStatus(course, now = Date.now()) {
  const { keys } = keysOf(course);
  const idx = activeLines(course);
  const st = { total: idx.length, new: 0, due: 0, learning: 0, known: 0, strength: 0 };
  let sum = 0;
  for (const i of idx) {
    const s = lineState(course.id, keys[i], now); st[s]++;
    const t = statOf(course.id, keys[i]);
    // a due line is partly forgotten: it counts for a little less than its box says
    sum += t && t.n ? (t.box / MAX_BOX) * (s === 'due' ? 0.6 : 1) : 0;
  }
  st.strength = idx.length ? sum / idx.length : 0;
  st.ready = idx.length ? st.known / idx.length : 0;
  return st;
}

export function repertoireStatus(now = Date.now()) {
  const list = repertoireCourses().map((c) => ({ course: c, ...courseStatus(c, now) }));
  const sum = (k) => list.reduce((a, x) => a + x[k], 0);
  return { list, due: sum('due'), new: sum('new'), known: sum('known'), total: sum('total'), learning: sum('learning'),
    strength: list.length ? list.reduce((a, x) => a + x.strength, 0) / list.length : 0 };
}

/**
 * Build a practice session.
 *   mode 'due'      – everything due, most overdue first, plus a few new lines
 *   mode 'new'      – only lines never seen (guided: the move is shown, you play it)
 *   mode 'weak'     – the lowest boxes first, whether or not they are due
 *   mode 'all'      – every active line, weakest first
 *   mode 'surprise' – the opponent picks replies at random (see repdrill.js); the queue is just the order of the openings
 * Lines from different openings are interleaved, which makes them stick better than doing one opening at a time.
 * @returns {{course: object, li: number, key: string, state: string}[]}
 */
export function buildQueue({ mode = 'due', ids = null, limit = 12, newPerSession = 4, now = Date.now(), rand = Math.random, only = null, reps = 3 } = {}) {
  const courses = (ids ? ids.map(courseById).filter(Boolean) : repertoireCourses());
  const per = courses.map((course) => {
    const { keys } = keysOf(course);
    const plan = studyPlan(course);
    const items = (only ? plan.sequence : activeLines(course)).map((li) => {
      const key = keys[li], t = statOf(course.id, key), state = lineState(course.id, key, now);
      return { course, li, key, state, box: t ? t.box : 0, overdue: t ? now - t.due : 0, rank: plan.rank(li) };
    });
    let pick;
    if (only) pick = items.filter((x) => only.includes(x.key)).sort((a, b) => only.indexOf(a.key) - only.indexOf(b.key)); // keep the order asked for (tournament prep shuffles it)
    else if (mode === 'repeat') pick = items.slice().sort((a, b) => a.box - b.box || a.rank - b.rank);
    else if (mode === 'new') pick = items.filter((x) => x.state === 'new').sort((a, b) => a.rank - b.rank);
    else if (mode === 'weak') pick = items.filter((x) => x.state !== 'new').sort((a, b) => a.box - b.box || b.overdue - a.overdue);
    else if (mode === 'all' || mode === 'surprise') pick = items.slice().sort((a, b) => (a.state === 'new') - (b.state === 'new') || a.box - b.box || a.rank - b.rank);
    else {
      const due = items.filter((x) => x.state === 'due').sort((a, b) => b.overdue - a.overdue || a.box - b.box);
      const fresh = items.filter((x) => x.state === 'new').sort((a, b) => a.rank - b.rank).slice(0, Math.max(1, Math.ceil(newPerSession / Math.max(1, courses.length))));
      pick = [...due, ...fresh];
    }
    return pick;
  });
  // interleave round-robin so no opening is drilled in one long block
  const out = [];
  for (let k = 0; out.length < limit; k++) {
    let any = false;
    for (const list of per) if (k < list.length && out.length < limit) { out.push(list[k]); any = true; }
    if (!any) break;
  }
  // "repeat": each line is played several times in a row (the first counts for the spaced-repetition schedule, the rest are practice)
  if (mode === 'repeat' || only) {
    const n = Math.max(1, Math.min(10, reps | 0 || 3));
    const lines = out.map((x) => ({ course: x.course, li: x.li, key: x.key, state: x.state }));
    return lines.flatMap((x) => Array.from({ length: n }, (_, r) => (r === 0 ? { ...x, rep: 1, of: n } : { ...x, rep: r + 1, of: n, retry: true, state: 'learning' })));
  }
  // light shuffle inside each pair so the order is not predictable, without breaking the interleaving
  for (let i = out.length - 1; i > 0; i--) if (rand() < 0.25) { const j = Math.max(0, i - 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.map((x) => ({ course: x.course, li: x.li, key: x.key, state: x.state }));
}

/** A one-line "what to do next" for dashboards. */
export function nextAction(now = Date.now()) {
  const st = repertoireStatus(now);
  if (!st.list.length) return { kind: 'empty', text: 'Pick the openings you play and drill them here.', cta: 'Build my repertoire', short: 'Set up', href: '#/repertoire' };
  if (st.due) return { kind: 'due', n: st.due, text: `${st.due} variation${st.due === 1 ? '' : 's'} due for review`, cta: 'Drill now', short: 'Drill', href: '#/repertoire/drill?mode=due' };
  if (st.new) return { kind: 'new', n: st.new, text: `${st.new} new variation${st.new === 1 ? '' : 's'} to learn`, cta: 'Learn new lines', short: 'Learn', href: '#/repertoire/drill?mode=new' };
  return { kind: 'sharp', text: 'All caught up — try Surprise me to test yourself', cta: 'Surprise me', short: 'Test me', href: '#/repertoire/drill?mode=surprise' };
}

/** Where a finished game left your repertoire: the first move that is not in any of your openings' variations. */
const norm = (m) => String(m).replace(/[+#!?]/g, '');
export function deviationFromRepertoire(rawSans, side) {
  const sans = rawSans.map(norm);
  const courses = repertoireCourses().filter((c) => c.side === side);
  let best = null;
  for (const c of courses) {
    const set = c.lines.map((l) => parseLine(l.moves).map((x) => norm(x.san)));
    // how many plies of the game match some variation of this opening
    let depth = 0;
    for (const line of set) { let n = 0; while (n < line.length && n < sans.length && line[n] === sans[n]) n++; if (n > depth) depth = n; }
    if (depth < 3) continue;     // it was never this opening
    if (!best || depth > best.depth) best = { course: c, depth };
  }
  if (!best) return null;
  const c = best.course;
  const set = c.lines.map((l) => parseLine(l.moves).map((x) => norm(x.san)));
  const next = sans[best.depth];
  const mineTurn = (ply) => (ply % 2 === 1) === (side === 'w');          // ply = 1-based index of the move
  const ply = best.depth + 1;
  const book = [...new Set(set.filter((l) => l.slice(0, best.depth).every((m, i) => m === sans[i]) && l[best.depth]).map((l) => l[best.depth]))];
  const whose = mineTurn(ply) ? 'you' : 'opponent';
  return { courseId: c.id, course: c, ply, moveNo: Math.ceil(ply / 2), played: rawSans[best.depth] || null, book, whose, atEnd: next == null };
}
export { OPENINGS };
