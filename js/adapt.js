// What to work on next, worked out from everything you do: drills, puzzles, lessons, endgames, games and keep-playing.
// No DOM (tested in Node). Every mode reports what happened; `analyze` turns that into weaknesses (each with the exact
// screen that trains it) and strengths, and the Today page is built from the top of that list.
import * as store from './store.js';
import { courseById } from './data/openings.js';
import { keysOf, lineState } from './myrep.js';

const WINDOW = 6;          // only your latest tries count, so improving shows up straight away
const MAX_OWN = 150;       // positions saved from drills (game mistakes have their own cap in the store)

/** Save a position you got wrong so the mistake trainer and the Teacher can bring it back. */
export function recordMiss({ source, fen, best, played, san, bestSan, phase = 'middlegame', loss = 15, tag = 'positional' }) {
  if (!fen || !best || !played || best === played) return;
  store.update((s) => {
    const have = s.mistakes.find((m) => m.fen === fen && m.best === best);
    if (have) { have.box = 0; have.due = 0; have.played = played; have.san = san; have.date = Date.now(); return; }
    const f = fen.split(' ');
    s.mistakes.push({ id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, source, fen, best, played, san, bestSan: bestSan || best, phase, loss: Math.round(loss), tag, cls: 'mistake', color: f[1], moveNo: +f[5] || 1, themes: [], box: 0, due: 0, seen: 0, solved: 0, date: Date.now() });
    const own = s.mistakes.filter((m) => m.source);
    if (own.length > MAX_OWN) { const drop = new Set(own.slice(0, own.length - MAX_OWN).map((m) => m.id)); s.mistakes = s.mistakes.filter((m) => !drop.has(m.id)); }
  });
}

/** One try in one area ("gym:threat", "endgame:lucena" ...). `meta` says what to call it and where to train it. */
export function result(area, ok, meta = {}) { store.update((s) => store.noteArea(s, area, ok, meta)); }
/** Something of this kind was finished today (ticks off the matching step on the Today page). */
export function noteTraining(kind) { store.tick(`fix:${kind}`); }

const rate = (list) => (list.length ? list.filter(Boolean).length / list.length : 0);
const recovered = (list) => list.length >= 2 && list[list.length - 1] && list[list.length - 2];
const MIN_TRIES = { gym: 3, puzzle: 3, endgame: 1, middlegame: 1, lesson: 1, scope: 3, calc: 3, mglab: 3 };
const MINS = { gym: 6, puzzle: 5, endgame: 6, middlegame: 7, lesson: 5, scope: 12, calc: 10, mglab: 6 };
const NEED = { gym: 4, puzzle: 8, endgame: 1, middlegame: 1, lesson: 1, scope: 1, calc: 1, mglab: 1 };

/** Repertoire lines you have got wrong and not yet fixed. */
export function shakyLines(state, now = Date.now()) {
  const lines = (state.myrep && state.myrep.lines) || {};
  const out = [];
  for (const [courseId, byKey] of Object.entries(lines)) {
    const course = courseById(courseId);
    if (!course) continue;
    const { keys } = keysOf(course);
    for (const [key, t] of Object.entries(byKey)) {
      const li = keys.indexOf(key);
      if (li < 0 || !t.miss || (t.box || 0) > 1) continue;
      out.push({ course, key, li, miss: t.miss, n: t.n || 0, last: t.last || 0, state: lineState(courseId, key, now) });
    }
  }
  return out.sort((a, b) => (b.miss / Math.max(1, b.n)) - (a.miss / Math.max(1, a.n)) || b.last - a.last);
}

/** Accuracy by phase over your last few reviewed games. */
export function phaseForm(state, games = 6) {
  const sum = { opening: [0, 0], middlegame: [0, 0], endgame: [0, 0] };
  const recent = (state.games || []).filter((g) => g.review && g.review.moves && (g.color === 'w' || g.color === 'b'))
    .sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, games);
  for (const g of recent) {
    for (const m of g.review.moves) {
      if (m.color !== g.color || !sum[m.phase] || typeof m.acc !== 'number') continue;
      sum[m.phase][0] += m.acc; sum[m.phase][1]++;
    }
  }
  return Object.fromEntries(Object.entries(sum).map(([k, [a, n]]) => [k, { n, acc: n ? Math.round(a / n) : null }]));
}

const PHASE_FIX = {
  opening: { title: 'Sharpen your openings', href: '#/prep/openings', kind: 'opening', need: 2 },
  middlegame: { title: 'Work on your middlegames', href: '#/learn/middlegames/gym', kind: 'gym', need: 4 },
  endgame: { title: 'Practise your endgames', href: '#/learn/endgames/shuffle', kind: 'endgame', need: 2 },
};

/** @returns {{weak:Array, strong:Array}} weak is sorted, most urgent first */
export function analyze(state, { now = Date.now(), date } = {}) {
  const day = state.brain && state.brain.day && (!date || state.brain.day.date === date) ? state.brain.day.counts : {};
  const today = (kind) => day[`fix:${kind}`] || 0;
  const weak = [], strong = [];
  const add = (w) => weak.push({ done: today(w.kind) >= w.need, ...w });

  const lines = shakyLines(state, now);
  if (lines.length) {
    const top = lines.slice(0, 4);
    const ids = [...new Set(top.map((l) => l.course.id))];
    add({ id: 'openings', kind: 'opening', score: 60 + Math.min(30, lines.length * 5), mins: 6, need: Math.min(2, top.length),
      title: 'Fix the opening lines you miss', why: `${lines.length === 1 ? '1 line keeps' : `${lines.length} lines keep`} slipping, starting with ${top[0].course.name}: ${top[0].course.lines[top[0].li].name}.`,
      href: `#/repertoire/drill?mode=repeat&c=${ids.join(',')}&line=${top.map((l) => l.key).join(',')}&reps=2&from=today` });
  }

  const areas = (state.adapt && state.adapt.areas) || {};
  for (const [area, a] of Object.entries(areas)) {
    const type = area.split(':')[0];
    const recent = (a.recent || []).slice(-WINDOW);
    if (!a.href || recent.length < (MIN_TRIES[type] || 3)) continue;
    const r = rate(recent);
    if (r < 0.7 && !recovered(recent)) {
      add({ id: area, kind: area, score: Math.round(40 + (0.7 - r) * 60 + Math.min(10, recent.length)), mins: MINS[type] || 5, need: NEED[type] || 1,
        title: a.label, why: recent.length === 1 ? 'It got away from you last time.' : `${recent.filter(Boolean).length} of your last ${recent.length} went right.`, href: a.href });
    } else if (r >= 0.8 && recent.length >= 4) strong.push({ id: area, title: a.label, detail: `${recent.filter(Boolean).length} of your last ${recent.length} right`, score: r });
  }

  const form = phaseForm(state);
  for (const [phase, f] of Object.entries(form)) {
    if (f.n < 8) continue;
    const fix = PHASE_FIX[phase];
    if (f.acc < 75) add({ id: `phase:${phase}`, kind: fix.kind, score: Math.round(45 + (75 - f.acc)), mins: 7, need: fix.need, title: fix.title, why: `Your ${phase} accuracy is ${f.acc}% over your recent games.`, href: fix.href });
    else if (f.acc >= 85) strong.push({ id: `phase:${phase}`, title: `${phase[0].toUpperCase()}${phase.slice(1)} play in games`, detail: `${f.acc}% accuracy`, score: f.acc / 100 });
  }

  weak.sort((a, b) => b.score - a.score);
  strong.sort((a, b) => b.score - a.score);
  return { weak, strong };
}
