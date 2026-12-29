// Progress, mastery and tailoring for the Fundamentals course. DOM-free and tested: everything works on the plain saved
// state object (state.fund). Levels: 0 new, 1 learning, 2 practised, 3 test passed, 4 mastered (passed, then held up
// in a review on a later day).
import { CONCEPTS, UNITS, conceptById, conceptsOf, kindOf } from './data/fundamentals.js';
import { MOVE_TESTS, hanging, undefended, realThreats, materialLead, play } from './fundcoach.js';

const DAY = 86400000;
export const REVIEW_DAYS = [1, 3, 7, 14, 30];
export const TEST_SIZE = 10;
export const TEST_PASS = 8;
export const PRACTICE_NEED = 8;      // clean practice answers (of the last 10) that unlock "practised"
export const LEVELS = ['Not started', 'Learning', 'Practised', 'Test passed', 'Mastered'];
const KEEP = 30;

export const posKey = (item) => `${item.f.split(' ').slice(0, 2).join(' ')}${item.sq || ''}${item.m || ''}${item.take || ''}`;
const dayOf = (t) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / DAY);

export function ensure(state) {
  state.fund = state.fund || {};
  state.fund.concepts = state.fund.concepts || {};
  state.fund.watched = state.fund.watched || {};
  return state.fund;
}
export function record(state, id) {
  const f = ensure(state);
  return (f.concepts[id] = f.concepts[id] || { hist: [], seen: {}, miss: {}, test: null, box: 0, due: 0, mastered: 0, learned: 0 });
}
const peek = (state, id) => (state.fund && state.fund.concepts && state.fund.concepts[id]) || { hist: [], seen: {}, miss: {}, test: null, box: 0, due: 0, mastered: 0, learned: 0 };

export function accuracy(state, id, n = 10) {
  const h = peek(state, id).hist.slice(-n);
  return h.length ? h.filter((x) => x.ok).length / h.length : null;
}

export function levelOf(state, id) {
  const r = peek(state, id);
  if (r.mastered) return 4;
  if (r.test && r.test.passed) return 3;
  const last = r.hist.slice(-10);
  if (last.filter((x) => x.ok).length >= PRACTICE_NEED) return 2;
  return r.hist.length || r.learned ? 1 : 0;
}

/** One first-try answer. A hinted or second-try answer counts as not clean. */
export function answer(state, id, item, ok, { mode = 'practice', now = Date.now() } = {}) {
  const r = record(state, id);
  r.hist = [...r.hist, { ok: ok ? 1 : 0, t: now, m: mode }].slice(-KEEP);
  if (item) {
    const k = posKey(item);
    r.seen[k] = now;
    if (!ok) r.miss[k] = { box: 0, due: now + 10 * 60000 };
    else if (r.miss[k]) {
      r.miss[k].box++;
      if (r.miss[k].box >= 3) delete r.miss[k];
      else r.miss[k].due = now + REVIEW_DAYS[r.miss[k].box - 1] * DAY;
    }
  }
}

/** A finished test (or review). Passing on a later day than the first pass makes the concept mastered. */
export function finishTest(state, id, score, total = TEST_SIZE, now = Date.now()) {
  const r = record(state, id);
  const passed = score >= Math.ceil((total * TEST_PASS) / TEST_SIZE);
  const t = r.test || { best: 0, passed: 0, tries: 0 };
  t.tries++; t.best = Math.max(t.best, score); t.last = score;
  let outcome = passed ? 'passed' : 'failed';
  if (passed) {
    if (!t.passed) { t.passed = now; r.box = 0; r.due = now + REVIEW_DAYS[0] * DAY; }
    else if (dayOf(now) > dayOf(t.passed)) {
      if (!r.mastered) outcome = 'mastered';
      r.mastered = r.mastered || now;
      r.box = Math.min(REVIEW_DAYS.length - 1, r.box + 1); r.due = now + REVIEW_DAYS[r.box] * DAY;
    }
  } else if (t.passed) {          // a failed review takes the badge away until it is earned again
    t.passed = 0; r.mastered = 0; r.box = 0; r.due = 0; outcome = 'lapsed';
  }
  r.test = t;
  return outcome;
}

export const reviewDue = (state, now = Date.now()) => CONCEPTS.filter((c) => { const r = peek(state, c.id); return r.test && r.test.passed && r.due && r.due <= now; });

/** Choose positions: missed ones that are due, then new ones near the right difficulty, then the longest unseen. */
export function pickPositions(state, id, items, n, { now = Date.now(), rand = Math.random, test = false } = {}) {
  const r = peek(state, id);
  const acc = accuracy(state, id);
  const level = acc == null ? 1 : acc >= 0.8 ? 3 : acc >= 0.55 ? 2 : 1;
  const scored = items.map((item) => {
    const k = posKey(item), miss = r.miss[k], seenAt = r.seen[k];
    let s = rand();
    if (!test && miss && miss.due <= now) s += 100;
    else if (!seenAt) s += 50 - Math.abs((item.d || 2) - (test ? 2 : level)) * 8;
    else s += Math.min(20, (now - seenAt) / DAY);
    return { item, s };
  });
  return scored.sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.item);
}

/* ------------------------------------------------------------------ what your own games say */

/** Which concepts a mistake from a real game belongs to: {fen, played, best}. */
export function conceptsForMistake(m) {
  const out = new Set();
  if (!m || !m.fen || !m.played || !m.best) return out;
  const a = play(m.fen, m.played), b = play(m.fen, m.best);
  if (!a || !b) return out;
  const me = a.move.color;
  const opening = +m.fen.split(' ')[5] <= 12;
  const holds = (test) => { try { return MOVE_TESTS[test](m.fen, m.best).ok && !MOVE_TESTS[test](m.fen, m.played).ok; } catch (e) { return false; } };

  const hung = hanging(a.fen, me);
  if (hung.length) { out.add('safe'); if (undefended(a.fen, me, { pawns: true }).some((s) => hung.includes(s))) out.add('spot'); else out.add('count'); }
  if (b.move.captured && holds('take')) out.add('take');
  if (realThreats(m.fen, me).some((t) => t.severity >= 50) && realThreats(a.fen, me).length) { out.add('threat'); out.add('threatfind'); }
  if (holds('double')) out.add('double');
  if ((b.chess.inCheck() || b.move.captured) && !a.chess.inCheck() && !a.move.captured) out.add('forcing');
  if (opening && holds('develop')) out.add('develop');
  if (holds('castle')) out.add('castle');
  if (holds('break')) out.add('break');
  if (holds('push')) out.add('push');
  if (b.move.piece === 'r' && holds('rooks')) out.add('rooks');
  if (a.move.captured && a.move.captured !== 'p' && !b.move.captured) out.add(materialLead(m.fen, me) <= -2 ? 'behind' : 'tension');
  if (a.move.captured && b.move.captured && a.move.to === b.move.to && a.move.from !== b.move.from) out.add('recapture');
  if (materialLead(m.fen, me) >= 2 && holds('tradeAhead')) out.add('ahead');
  return out;
}

/* Working out one mistake takes a few milliseconds, so 150 of them would freeze the screen. Each result is remembered
   (also between visits), and studyMistakes() fills in the missing ones in small slices. */
const EVIDENCE_KEY = 'chesscoach.fundev.v1';
const EVIDENCE_KEEP = 400;
let memo = null;
const mistakeKey = (m) => `${m.fen}|${m.played}|${m.best}`;
function memory() {
  if (memo) return memo;
  memo = new Map();
  try { for (const [k, v] of JSON.parse(localStorage.getItem(EVIDENCE_KEY) || '[]')) memo.set(k, v); } catch (e) { /* no saved results */ }
  return memo;
}
function remember() {
  try { localStorage.setItem(EVIDENCE_KEY, JSON.stringify([...memory()].slice(-EVIDENCE_KEEP))); } catch (e) { /* storage full or missing: keep in memory */ }
}
function conceptsFor(m) {
  const k = mistakeKey(m);
  let v = memory().get(k);
  if (!v) { v = [...conceptsForMistake(m)]; memory().set(k, v); }
  return v;
}
const gameMistakes = (state, max) => (state.mistakes || []).filter((x) => !x.source).slice(-max);

/** Mistakes from real games that have not been worked out yet. */
export const pendingMistakes = (state, { max = 150 } = {}) => gameMistakes(state, max).filter((m) => !memory().has(mistakeKey(m)));

/** Work through the pending mistakes without blocking the page: at most `budget` ms of work, then let the screen breathe. */
export async function studyMistakes(state, { max = 150, budget = 12, shouldStop = () => false, onProgress } = {}) {
  const todo = pendingMistakes(state, { max });
  let i = 0;
  while (i < todo.length && !shouldStop()) {
    const until = Date.now() + budget;
    do { conceptsFor(todo[i++]); } while (i < todo.length && Date.now() < until);
    if (onProgress) onProgress(i, todo.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (i) remember();
  return i === todo.length;
}

/** {conceptId: how many of your saved game mistakes involve it}. Only mistakes from real games (not from drills).
    With `cachedOnly` it counts just the mistakes already worked out, which is instant. */
export function gameEvidence(state, { max = 150, cachedOnly = false } = {}) {
  const out = {};
  for (const m of gameMistakes(state, max)) {
    if (cachedOnly && !memory().has(mistakeKey(m))) continue;
    for (const id of conceptsFor(m)) out[id] = (out[id] || 0) + 1;
  }
  return out;
}

/** How much each concept needs work: game mistakes, drill accuracy and unfinished steps. Higher = weaker. */
export function needScores(state, evidence = gameEvidence(state), now = Date.now()) {
  const total = Object.values(evidence).reduce((a, b) => a + b, 0) || 1;
  return CONCEPTS.map((c) => {
    const acc = accuracy(state, c.id);
    const lvl = levelOf(state, c.id);
    const games = evidence[c.id] || 0;
    const r = peek(state, c.id);
    let score = (games / total) * 100 + Math.min(20, games * 2);
    if (acc != null) score += (1 - acc) * 40;
    score += [14, 12, 8, 2, 0][lvl];
    if (r.due && r.due <= now) score += 15;
    return { id: c.id, score, games, acc, level: lvl };
  }).sort((a, b) => b.score - a.score);
}

/** The next thing to do, in course order unless your games point somewhere clearly worse. */
export function nextStep(state, now = Date.now(), evidence = null) {
  const due = reviewDue(state, now);
  if (due.length) return { concept: due[0], stage: 'test', why: 'Due for review. Pass it again to keep it.' };
  const started = CONCEPTS.find((c) => levelOf(state, c.id) === 1 || levelOf(state, c.id) === 2);
  const ev = evidence || gameEvidence(state);
  const top = needScores(state, ev, now).find((x) => x.games >= 3 && x.level < 2);
  const stageFor = (c) => { const l = levelOf(state, c.id); return l === 0 ? 'learn' : l === 1 ? 'practice' : 'test'; };
  if (started) return { concept: started, stage: stageFor(started), why: 'Finish what you started.' };
  if (top) return { concept: conceptById(top.id), stage: 'learn', why: `This showed up in ${top.games} of your game mistakes.` };
  const next = CONCEPTS.find((c) => levelOf(state, c.id) < 3);
  return next ? { concept: next, stage: stageFor(next), why: 'Next step in the course.' } : null;
}

/** A mixed set weighted to your weak spots: [{concept, weight}] picked without replacing until all are used. */
export function smartMix(state, n = 10, { rand = Math.random, now = Date.now(), evidence = null } = {}) {
  const scores = needScores(state, evidence || gameEvidence(state), now);
  const started = scores.filter((x) => x.level >= 1 || x.games > 0);
  const pool = (started.length >= 4 ? started : scores).map((x) => ({ ...x }));
  const out = [];
  while (out.length < n && pool.length) {
    let total = pool.reduce((a, x) => a + x.score + 4, 0), r = rand() * total, i = 0;
    for (; i < pool.length - 1; i++) { r -= pool[i].score + 4; if (r <= 0) break; }
    out.push(pool[i].id);
    pool[i].score = pool[i].score * 0.45;
    if (out.filter((id) => id === pool[i].id).length >= 3) pool.splice(i, 1);
  }
  return out;
}

export function unitProgress(state, unit) {
  const list = conceptsOf(unit);
  return { done: list.filter((c) => levelOf(state, c.id) >= 3).length, mastered: list.filter((c) => levelOf(state, c.id) === 4).length, total: list.length, value: list.reduce((a, c) => a + levelOf(state, c.id), 0) / (list.length * 4) };
}
export const courseProgressValue = (state) => UNITS.reduce((a, u) => a + unitProgress(state, u.id).value, 0) / UNITS.length;
export { kindOf };
