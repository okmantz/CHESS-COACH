// The program's saved data (inside the app's normal save file, so Export/Import covers it).
import * as store from '../store.js';
import { SKILLS, freshSkill, updateSkill, overallEstimate, showRating } from './model.js';
import { srsUpdate, buildSession } from './plan.js';
import { markDaily } from '../daily.js';

export const prog = () => store.get().program || null;

/** Starting guess from what the app already knows about you, or from what you told it. */
export function priorRating(selfRating = null) {
  const s = store.get();
  const signs = [];
  const own = selfRating || (s.profile.ext && s.profile.ext.rating);
  if (own) signs.push([own, 2]);
  if (s.rating.games >= 3) signs.push([s.rating.value, Math.min(3, s.rating.games / 4)]);
  if (s.puzzles.attempts >= 10) signs.push([s.puzzles.rating, 1]);
  if (!signs.length) return { mu: 900, sd: 550 };
  const w = signs.reduce((a, x) => a + x[1], 0);
  return { mu: Math.round(signs.reduce((a, x) => a + x[0] * x[1], 0) / w), sd: s.rating.games >= 8 ? 350 : 450 };
}

export function create(selfRating = null, minutes = 30) {
  const prior = priorRating(selfRating);
  const skills = {};
  const learned = (prog() && prog().skills) || {};
  // keep what the app already learned from your games and drills, just less sure of it
  for (const sk of SKILLS) skills[sk.id] = learned[sk.id] && learned[sk.id].n ? { ...learned[sk.id], sd: Math.max(learned[sk.id].sd, 300) } : freshSkill(prior.mu + TEST_SHIFT, prior.sd);
  store.update((s) => { const old = s.program || {}; s.program = { created: Date.now(), seen: {}, queue: [], habits: {}, history: [], assessment: null, session: null, sessionsDone: 0, assessed: null, ...old, minutes, skills }; });
  return prog();
}
const TEST_SHIFT = 100;

/** Make sure there is a skills map to train against, without forcing the assessment first. */
export function ensure() {
  const p = prog();
  if (!p || !SKILLS.every((k) => p.skills && p.skills[k.id])) create(null, (p && p.minutes) || 30);
  return prog();
}

export const games = () => { const r = store.get().rating; return { rating: r.value, count: r.games }; };
export function estimate() {
  const p = prog();
  return p ? overallEstimate(p.skills, games()) : null;
}
export const estimateText = () => { const e = estimate(); return e ? showRating(e.rating) : null; };

/** Record one answered item: skill estimate, review queue, seen list, thinking habits. */
export function record(item, score, { habits = [], weight = 1 } = {}) {
  store.update((s) => {
    const p = s.program;
    const k = p.skills[item.skill];
    if (k) p.skills[item.skill] = updateSkill(k, item.rating, score, { guess: item.type === 'safety' ? 0.45 : 0.03, weight });
    p.seen[item.id] = Date.now();
    const keys = Object.keys(p.seen);
    if (keys.length > 2500) for (const x of keys.sort((a, b) => p.seen[a] - p.seen[b]).slice(0, 500)) delete p.seen[x];
    if (item.type !== 'safety') p.queue = srsUpdate(p.queue, item, score);
    for (const id of habits) p.habits[id] = (p.habits[id] || 0) + 1;
  });
  markDaily('puzzle');
  store.tick('item');
  store.logActivity('puzzles');
}

/** Keep one point per day for the progress chart. */
export function snapshot() {
  const e = estimate();
  if (!e) return;
  store.update((s) => { const d = store.today(); const h = s.program.history.filter((x) => x.date !== d); h.push({ date: d, rating: e.rating }); s.program.history = h.slice(-180); });
}

export function todaySession({ rebuild = false } = {}) {
  const p = prog();
  const d = store.today();
  if (!rebuild && p.session && p.session.date === d && p.session.minutes === p.minutes) return p.session;
  const e = estimate() || { rating: 800 };
  const last = store.get().games.find((g) => !g.review && g.color && g.color !== 'none' && (g.moves || g.pgn));
  const due = p.queue.filter((x) => x.due <= Date.now()).length;
  const steps = buildSession(p.skills, { minutes: p.minutes, due, rating: e.rating, dayIndex: p.sessionsDone, gamesToReview: last ? last.id : null });
  store.update((s) => { s.program.session = { date: d, minutes: p.minutes, steps }; });
  return prog().session;
}

export function finishStep(id) {
  store.update((s) => {
    const ses = s.program.session;
    if (!ses) return;
    const st = ses.steps.find((x) => x.id === id);
    if (st) st.done = true;
    if (ses.steps.every((x) => x.done) && !ses.counted) { ses.counted = true; s.program.sessionsDone++; }
  });
  snapshot();
}
