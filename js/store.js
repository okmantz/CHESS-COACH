// Persistent "memory": profile, settings, rating, games, mistakes, puzzle stats, lesson progress.
// Everything lives in the browser's localStorage (no server). Export/Import JSON makes it portable.
import { START_RATING, updatePuzzleRating } from './rating.js';
import { logSkill } from './weakness.js';
import { applyEvidence, evidenceFromReview, skillForThemes } from './brain.js';

const KEY = 'chesscoach.v1';
const listeners = new Set();
let state = null;
let saveTimer = null;
let memoryFallback = false;

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export function defaults() {
  return {
    version: 1,
    created: Date.now(),
    onboarded: false,
    profile: { name: 'Player', avatar: { kind: 'portrait', value: 'knight' }, color: '#7c9cff', country: '', bio: '' },
    settings: {
      board: 'classic', theme: 'dark', coords: true, sound: true, highlights: true, legalDots: true, autoQueen: false,
      animations: true, analysisDepth: 'standard', defaultTime: 'unlimited', confirmResign: true, showEvalBar: true,
      pieceSet: 'classic', highlight: 'gold', boardFrame: 'soft', indicator: 'dot', textSize: 'm', reduceMotion: false, botChat: true,
      showArrows: true, coachVisuals: true,
    },
    rating: { value: START_RATING, games: 0, peak: START_RATING, history: [] },
    games: [],
    mistakes: [],
    puzzles: { rating: 800, level: 0, cleanRun: 0, solved: 0, attempts: 0, streak: 0, bestStreak: 0, themes: {}, seen: {}, rush: { best: 0, history: [] } },
    lessons: { openings: {}, endgames: {}, middlegames: {}, basics: {}, tactics: {}, strategy: {}, academy: {} },
    coachPlay: { games: 0, level: 0, mode: 'guided', habits: {}, lastFocus: null },
    ladder: { passed: 0, results: {} },
    crowns: {},
    plan: { date: null, items: [], streak: 0, lastCompleted: null },
    activity: {},
    eye: {},
    daily: null,
    program: null,
    myrep: { courses: {}, lines: {} },
    brain: { day: null, learned: {} },
    skills2: {},      // evidence per calculation skill (js/weakness.js)
    retry: [],        // positions you got wrong, coming back by spaced repetition
    calcSeen: {},
    mglab: { items: {}, mods: {} },
    fund: { concepts: {}, watched: {} }, // Fundamentals course (js/fundplan.js)  // Middlegame Lab progress (js/mglabplan.js)
  };
}

function merge(base, extra) {
  for (const k of Object.keys(extra || {})) {
    // a value of the wrong kind (damaged or hand-edited data) keeps the default instead of crashing the app later
    if (Array.isArray(base[k]) && !Array.isArray(extra[k])) continue;
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && (!extra[k] || typeof extra[k] !== 'object')) continue;
    if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], extra[k]);
    else base[k] = extra[k];
  }
  return base;
}

export function load() {
  if (state) return state;
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { memoryFallback = true; }
  state = defaults();
  if (raw) { try { merge(state, JSON.parse(raw)); } catch (e) { console.warn('Could not parse saved data', e); } }
  if (!/^#[0-9a-f]{6}$/i.test(state.profile.color)) state.profile.color = defaults().profile.color;
  // one-time migration: board coordinates (a-h, 1-8) are always shown unless the player switches them off again
  if (state.settings.coordsV2 !== true) { state.settings.coords = true; state.settings.coordsV2 = true; }
  // migration: these four courses were rebuilt (they were teaching the wrong opening), so progress saved against the old
  // line numbers no longer means anything
  if (state.settings.repertoireV2 !== true) {
    for (const id of ['scandinavian', 'kings-gambit', 'evans', 'pirc']) delete state.lessons.openings[id];
    state.settings.repertoireV2 = true;
  }
  // migration: emoji avatars (v1) become portrait / emblem avatars
  const av = state.profile && state.profile.avatar;
  if (av && av.kind === 'emoji') {
    const map = { '♞': ['portrait', 'knight'], '🦁': ['portrait', 'king'], '🐺': ['portrait', 'wolf'], '♜': ['emblem', 'rook:ember'], '♝': ['emblem', 'bishop:forest'], '♛': ['emblem', 'queen:violet'], '♚': ['emblem', 'king:gold'], '♟': ['emblem', 'pawn:steel'] };
    const m = map[av.value] || ['emblem', 'knight:ocean'];
    state.profile.avatar = { kind: m[0], value: m[1] };
  }
  return state;
}

export const get = () => load();

function persist() {
  saveTimer = null;
  if (memoryFallback) return;
  const write = () => localStorage.setItem(KEY, JSON.stringify(state));
  try { write(); } catch (e) {
    // quota: strip stored reviews from the oldest games until it fits
    // oldest first, ten at a time: rewriting megabytes after every single deletion would freeze the screen
    const reviewed = state.games.filter((g) => g.review).reverse();
    for (let i = 0; i < reviewed.length; i += 10) {
      reviewed.slice(i, i + 10).forEach((g) => delete g.review);
      try { write(); return; } catch (er) { /* keep trimming */ }
    }
    try { state.mistakes = state.mistakes.slice(-300); write(); } catch (er) { console.warn('Storage full', er); memoryFallback = true; }
  }
}

export function update(fn) {
  load();
  fn(state);
  if (!saveTimer) saveTimer = setTimeout(persist, 250);
  listeners.forEach((l) => l(state));
}
export function flush() { if (saveTimer) { clearTimeout(saveTimer); persist(); } }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);

export function logActivity(kind, n = 1) {
  update((s) => { const d = today(); s.activity[d] = s.activity[d] || { games: 0, puzzles: 0, lessons: 0, reviews: 0 }; s.activity[d][kind] = (s.activity[d][kind] || 0) + n; });
}

export function exportJson() { load(); return JSON.stringify(state, null, 1); }
export function importJson(text, { replace = true } = {}) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || !data.profile) throw new Error('That file is not a Chess Coach backup.');
  update((s) => {
    if (replace) { const d = defaults(); merge(d, data); Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, d); } else {
      const ids = new Set(s.games.map((g) => g.id));
      for (const g of data.games || []) if (!ids.has(g.id)) s.games.push(g);
      const mids = new Set(s.mistakes.map((m) => m.id));
      for (const m of data.mistakes || []) if (!mids.has(m.id)) s.mistakes.push(m);
    }
  });
  flush();
}
export function resetAll() { update((s) => { const d = defaults(); Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, d); }); flush(); }

/* ---------- the player model: every mode reports here ---------- */
function ensureProgram(s) {
  if (s.program && s.program.skills) return s.program;
  s.program = { created: Date.now(), minutes: 30, skills: {}, seen: {}, queue: [], habits: {}, history: [], assessment: null, session: null, sessionsDone: 0, assessed: null, ...(s.program || {}) };
  s.program.skills = s.program.skills || {};
  return s.program;
}
const priorOf = (s) => ((s.profile.ext && s.profile.ext.rating) || (s.rating.games >= 3 ? s.rating.value : 900)) + 100;
function learnInto(s, evidence) {
  if (!evidence.length) return;
  const p = ensureProgram(s);
  p.skills = applyEvidence(p.skills, evidence, priorOf(s));
}
/** Count something done today (drives the ticks on the Today page). */
function tickInto(s, kind, n = 1) {
  const d = today();
  s.brain = s.brain || { day: null, learned: {} };
  if (!s.brain.day || s.brain.day.date !== d) s.brain.day = { date: d, counts: {} };
  s.brain.day.counts[kind] = (s.brain.day.counts[kind] || 0) + n;
}
export function tick(kind, n = 1) { update((s) => tickInto(s, kind, n)); }
/** The rating you tell us about: it sets training difficulty until the app has its own evidence. */
export function setOwnRating(v, extra = {}) {
  update((s) => {
    s.profile.ext = { ...(s.profile.ext || {}), ...extra, rating: v };
    if (!s.rating.games) { s.rating.value = v; s.rating.peak = v; }
    if (!s.puzzles.attempts) s.puzzles.rating = v;
  });
}
/** One try in one trainable area (see js/adapt.js): keeps your last few results with where to train it. */
export function noteArea(s, area, ok, meta = {}) {
  s.adapt = s.adapt || { areas: {} };
  s.adapt.areas = s.adapt.areas || {};
  const a = s.adapt.areas[area] || (s.adapt.areas[area] = { recent: [] });
  Object.assign(a, meta);
  a.recent = [...(a.recent || []), ok ? 1 : 0].slice(-10);
  a.at = Date.now();
}
/** Evidence from a drill: [{skill, level, score, weight}] */
export function observe(evidence) { update((s) => learnInto(s, [].concat(evidence))); }
/** A reviewed game teaches the model once. */
function learnGame(s, g) {
  if (!g || !g.review || (g.color !== 'w' && g.color !== 'b')) return;
  s.brain = s.brain || { day: null, learned: {} };
  if (s.brain.learned[g.id]) return;
  const ev = evidenceFromReview(g.review, g.color);
  if (!ev.length) return;
  s.brain.learned[g.id] = 1;
  learnInto(s, ev);
}

/* ---------- helpers used across pages ---------- */

/**
 * Insert or update a game by id. `{ flush: false }` is for the "save after every move" calls of games in progress
 * (the write is still debounced and always flushed when the page is hidden); a finished game is flushed at once.
 */
export function saveGame(g, { flush: doFlush = true } = {}) {
  update((s) => {
    g.id = g.id || uid();
    g.date = g.date || Date.now();
    const i = s.games.findIndex((x) => x.id === g.id);
    if (i >= 0) s.games[i] = { ...s.games[i], ...g }; else s.games.unshift(g);
    if (s.games.length > 300) s.games.length = 300;
    learnGame(s, s.games.find((x) => x.id === g.id));
  });
  if (doFlush) flush();
  return g.id;
}
export const getGame = (id) => load().games.find((g) => g.id === id);
export function deleteGame(id) { update((s) => { s.games = s.games.filter((g) => g.id !== id); s.mistakes = s.mistakes.filter((m) => m.gameId !== id); }); flush(); }

/** Replace the mistakes belonging to a game with freshly extracted ones. */
export function setGameMistakes(gameId, list) {
  update((s) => {
    s.mistakes = s.mistakes.filter((m) => m.gameId !== gameId);
    for (const m of list) s.mistakes.push({ id: uid(), gameId, box: 0, due: 0, seen: 0, solved: 0, date: Date.now(), ...m });
    if (s.mistakes.length > 600) s.mistakes = s.mistakes.slice(-600);
  });
  flush();
}

const PUZZLE_NAMES = { fork: 'Fork', pin: 'Pin', skewer: 'Skewer', discovered: 'Discovered attack', mate: 'Checkmate', mateIn1: 'Mate in one', mateIn2: 'Mate in two', mateIn3: 'Mate in three', hangingPiece: 'Win material', defensive: 'Defence', sacrifice: 'Sacrifice', promotion: 'Promotion' };
export function recordPuzzle(theme, solved, puzzleId, puzzleRating) {
  update((s) => {
    const p = s.puzzles;
    p.attempts++; if (solved) { p.solved++; p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak); } else p.streak = 0;
    const themes = Array.isArray(theme) ? theme : [theme];
    for (const th of themes) { const t = p.themes[th] || (p.themes[th] = { attempts: 0, solved: 0 }); t.attempts++; if (solved) t.solved++; }
    for (const th of themes.filter(Boolean)) {
      noteArea(s, `puzzle:${th}`, solved, { label: `${PUZZLE_NAMES[th] || th} puzzles`, href: `#/train/puzzles?theme=${th}&n=8` });
      tickInto(s, `fix:puzzle:${th}`);
    }
    // adaptive Elo-style puzzle rating (see rating.js): easy or repeated puzzles pay nothing
    logSkill(s, 'puzzle', !!solved);
    const again = !!(puzzleId && p.seen[puzzleId] && p.seen[puzzleId].ok);
    p.rating = updatePuzzleRating(p.rating, p.attempts - 1, puzzleRating, !!solved, { again });
    if (puzzleId) p.seen[puzzleId] = { ok: solved ? 1 : 0, t: Date.now() };
    if (!again) learnInto(s, [{ skill: skillForThemes(themes), level: puzzleRating || 1000, score: solved ? 1 : 0, weight: 0.6 }]);
  });
  logActivity('puzzles');
}
