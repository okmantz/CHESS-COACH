// The player model. Everything you do in the app becomes evidence about nine skills; reviewed games also describe your style
// and the kinds of position you keep reaching. From that one picture comes ONE plan for today. Pure (no DOM, no storage),
// so it is tested in Node (tests/brain.test.mjs).
import { analyze } from './adapt.js';
import { Chess } from '../vendor/chess.js';
import { SKILLS, skillById, freshSkill, updateSkill, rankSkills } from './program/model.js';

export const SKILL_IDS = SKILLS.map((s) => s.id);

/* ------------------------------------------------------------ which skill does a thing test? */
const TAG_SKILL = {
  'hung-piece': 'safety', 'bad-sacrifice': 'attack', 'missed-mate': 'tactics', 'allowed-mate': 'defence', 'missed-fork': 'tactics',
  'missed-pin': 'tactics', 'missed-skewer': 'tactics', 'missed-discovered': 'tactics', 'missed-capture': 'safety', 'allowed-tactic': 'calculation',
  'king-safety': 'defence', 'opening-principles': 'openings', 'endgame-technique': 'endgame', conversion: 'conversion', defense: 'defence', positional: 'positional',
};
export function skillForTag(tag, phase) {
  if (tag === 'positional' && phase === 'endgame') return 'endgame';
  if (tag === 'positional' && phase === 'opening') return 'openings';
  return TAG_SKILL[tag] || 'positional';
}
const THEME_SKILL = { fork: 'tactics', pin: 'tactics', skewer: 'tactics', discovered: 'tactics', mate: 'tactics', mateIn1: 'tactics', mateIn2: 'calculation', mateIn3: 'calculation', promotion: 'calculation', sacrifice: 'attack', defensive: 'defence', hangingPiece: 'safety' };
export function skillForThemes(themes) {
  for (const t of [].concat(themes || [])) if (THEME_SKILL[t]) return THEME_SKILL[t];
  return 'tactics';
}

/** Apply a list of {skill, level, score 0..1, weight, guess} to a skills map (a new map is returned). */
export function applyEvidence(skills, list, prior = 900) {
  const out = { ...(skills || {}) };
  for (const id of SKILL_IDS) if (!out[id]) out[id] = freshSkill(prior, 420);
  for (const e of list) {
    if (!out[e.skill]) continue;
    out[e.skill] = updateSkill(out[e.skill], e.level, e.score, { guess: e.guess ?? 0.05, weight: e.weight ?? 1 });
  }
  return out;
}

/** What one reviewed game says about each skill: every serious slip, plus how cleanly each phase was played. */
export function evidenceFromReview(review, color) {
  if (!review || !Array.isArray(review.moves) || (color !== 'w' && color !== 'b')) return [];
  const mine = review.moves.filter((m) => m.color === color && m.cls !== 'book');
  const out = [];
  for (const m of mine) {
    const bad = m.cls === 'blunder' ? 900 : m.cls === 'mistake' ? 1300 : m.cls === 'inaccuracy' && m.loss >= 8 ? 1650 : 0;
    if (bad) out.push({ skill: skillForTag((m.tags && m.tags[0]) || 'positional', m.phase), level: bad, score: 0, weight: 0.45 });
  }
  const acc = (list) => list.reduce((a, m) => a + (m.acc ?? Math.max(0, 100 - 3 * m.loss)), 0) / list.length;
  const score = (a) => Math.max(0, Math.min(1, (a - 55) / 40));
  for (const [phase, skill] of [['opening', 'openings'], ['middlegame', 'positional'], ['endgame', 'endgame']]) {
    const l = mine.filter((m) => m.phase === phase);
    if (l.length >= 4) out.push({ skill, level: 1300, score: score(acc(l)), weight: Math.min(1.6, l.length / 10) });
  }
  if (mine.length >= 10) {
    const hung = mine.filter((m) => m.loss >= 14).length / mine.length;
    out.push({ skill: 'safety', level: 1300, score: Math.max(0, 1 - hung * 12), weight: 1.2 });
  }
  return out;
}

/* ------------------------------------------------------------ the positions you keep reaching */
export const STRUCTURES = {
  'king-centre': 'Your king is still in the centre',
  'opposite-castling': 'Opposite-side castling',
  'queens-off': 'Middlegames without queens',
  'isolated-pawn': 'You have an isolated queen pawn',
  'open-centre': 'Open centre',
  'closed-centre': 'Locked centre',
  'rook-ending': 'Rook endings',
  'minor-ending': 'Minor piece endings',
  'pawn-ending': 'Pawn endings',
};
export function positionKeys(fen, color, ply = 0) {
  const [placement] = fen.split(' ');
  const board = [];
  placement.split('/').forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) { f += +ch; continue; } board.push({ t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? 'w' : 'b', f, r: 8 - r }); f++; } });
  const of = (t, c) => board.filter((p) => p.t === t && (!c || p.c === c));
  const keys = [];
  const q = of('q').length, rooks = of('r').length, minors = of('n').length + of('b').length;
  if (!q && minors + rooks <= 4) {
    if (!rooks && !minors) keys.push('pawn-ending');
    else if (!minors) keys.push('rook-ending');
    else if (!rooks) keys.push('minor-ending');
  } else if (!q && ply >= 16) keys.push('queens-off');
  const mk = of('k', color)[0], ok = of('k', color === 'w' ? 'b' : 'w')[0];
  if (q && mk && ok) {
    const home = color === 'w' ? 1 : 8;
    if (ply >= 20 && mk.r === home && mk.f >= 3 && mk.f <= 5) keys.push('king-centre');
    if ((mk.f <= 2 && ok.f >= 6) || (mk.f >= 6 && ok.f <= 2)) keys.push('opposite-castling');
  }
  if (ply >= 12 && minors + rooks > 4) {
    const pawnsOn = (f, c) => of('p', c).filter((p) => p.f === f);
    if (pawnsOn(3, color).length && !pawnsOn(2, color).length && !pawnsOn(4, color).length) keys.push('isolated-pawn');
    const centre = [3, 4].reduce((n, f) => n + pawnsOn(f).length, 0);
    if (centre <= 1) keys.push('open-centre');
    const locked = of('p', 'w').filter((w) => (w.f === 3 || w.f === 4) && of('p', 'b').some((b) => b.f === w.f && b.r === w.r + 1)).length;
    if (locked >= 2) keys.push('closed-centre');
  }
  return keys;
}

const openingFamily = (name) => String(name || 'Other').split(':')[0].trim();
const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Style and habits from reviewed games. `games` are saved games ({color, review, outcome, sans}). */
export function styleProfile(games) {
  const used = (games || []).filter((g) => g.review && Array.isArray(g.review.moves) && (g.color === 'w' || g.color === 'b')).slice(0, 60);
  const tally = () => ({ n: 0, bad: 0 });
  const sit = { ahead: tally(), level: tally(), behind: tally() };
  const pieces = {}, structs = {}, openings = {};
  const phase = { opening: { n: 0, acc: 0 }, middlegame: { n: 0, acc: 0 }, endgame: { n: 0, acc: 0 } };
  const total = tally();
  let forcing = 0, castled = 0, castleMoveSum = 0;
  for (const g of used) {
    let didCastle = false;
    for (const m of g.review.moves) {
      if (m.color !== g.color) continue;
      const bad = (m.cls === 'mistake' || m.cls === 'blunder') ? 1 : 0;
      total.n++; total.bad += bad;
      if (/[x+#]/.test(m.san)) forcing++;
      if (/^O-O/.test(m.san) && !didCastle) { didCastle = true; castled++; castleMoveSum += m.moveNo; }
      const wp = m.wpBefore ?? 50;
      const s = sit[wp >= 65 ? 'ahead' : wp <= 35 ? 'behind' : 'level'];
      s.n++; s.bad += bad;
      const pc = /^[NBRQK]/.test(m.san) ? m.san[0].toLowerCase() : m.san[0] === 'O' ? 'k' : 'p';
      const p = pieces[pc] || (pieces[pc] = tally()); p.n++; p.bad += bad;
      if (m.phase && phase[m.phase]) { phase[m.phase].n++; phase[m.phase].acc += m.acc ?? Math.max(0, 100 - 3 * m.loss); }
      if (m.fenBefore) for (const k of positionKeys(m.fenBefore, g.color, m.ply)) { const x = structs[k] || (structs[k] = { n: 0, bad: 0, games: new Set(), example: null }); x.n++; x.bad += bad; x.games.add(g.id); if (bad && !x.example) x.example = { fen: m.fenBefore, best: m.best, played: m.uci, san: m.san, bestSan: m.bestSan, moveNo: m.moveNo, color: m.color, gameId: g.id, loss: Math.round(m.loss) }; }
    }
    const name = openingFamily(g.review.opening && g.review.opening.name);
    const key = name + '|' + g.color;
    const o = openings[key] || (openings[key] = { name, color: g.color, games: 0, points: 0, decided: 0 });
    o.games++;
    if (g.outcome) { o.decided++; o.points += g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0; }
  }
  const rate = (t) => (t.n ? t.bad / t.n : 0);
  const base = rate(total);
  const structures = Object.entries(structs).map(([id, x]) => ({ id, name: STRUCTURES[id], n: x.n, games: x.games.size, errRate: rate(x), lift: base ? rate(x) / base : 0, example: x.example }))
    .filter((x) => x.n >= 8).sort((a, b) => b.lift - a.lift || b.n - a.n);
  const traits = [];
  if (total.n >= 40) {
    const f = forcing / total.n;
    traits.push(f >= 0.28 ? 'You play for contact: many captures and checks.' : f <= 0.18 ? 'You play quietly and avoid early contact.' : 'You mix quiet and forcing play.');
    if (sit.ahead.n >= 10 && rate(sit.ahead) > base * 1.25) traits.push('You relax when you are winning. Errors jump once you are ahead.');
    if (sit.behind.n >= 10 && rate(sit.behind) > base * 1.25) traits.push('One setback tends to become two. You err more when you are behind.');
    if (sit.level.n >= 10 && rate(sit.level) > base * 1.2) traits.push('Balanced positions are where you slip most: you need a plan routine.');
    const worstPiece = Object.entries(pieces).filter(([, t]) => t.n >= 10).sort((a, b) => rate(b[1]) - rate(a[1]))[0];
    if (worstPiece && rate(worstPiece[1]) > base * 1.3) traits.push(`Your ${PIECE[worstPiece[0]]} moves go wrong most often.`);
    if (used.length >= 4 && castled / used.length < 0.6) traits.push('You often leave your king in the centre.');
  }
  return {
    games: used.length, moves: total.n, errorRate: base,
    situations: Object.fromEntries(Object.entries(sit).map(([k, t]) => [k, { n: t.n, rate: rate(t) }])),
    phases: Object.fromEntries(Object.entries(phase).map(([k, p]) => [k, { n: p.n, acc: p.n ? Math.round(p.acc / p.n) : null }])),
    structures, traits, castleMove: castled ? Math.round(castleMoveSum / castled) : null,
    openings: Object.values(openings).sort((a, b) => b.games - a.games).slice(0, 6).map((o) => ({ ...o, score: o.decided ? o.points / o.decided : null })),
  };
}

/* ------------------------------------------------------------ level, goal and focus */
/** The rating you are playing at: what you told us (or an imported account) beats the app's own young estimate. */
export function playerLevel(state) {
  const ext = state.profile && state.profile.ext;
  const app = state.rating;
  if (ext && ext.rating) {
    if (app.games < 10) return Math.round(ext.rating);
    return Math.round((ext.rating + app.value) / 2);
  }
  return Math.round(app.value);
}
const GOALS = [600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600];
export const nextGoal = (level) => GOALS.find((g) => g >= level + 120) || 2800;

/** Skills, weakest first, with a plain reason. Only skills with real evidence count as "measured". */
export function focusSkills(state) {
  const skills = (state.program && state.program.skills) || {};
  const tagCount = {};
  for (const m of state.mistakes || []) { const k = skillForTag(m.tag, m.phase); tagCount[k] = (tagCount[k] || 0) + 1; }
  const level = playerLevel(state);
  const ranked = rankSkills(Object.keys(skills).length ? skills : {});
  return ranked.map((s) => {
    const n = tagCount[s.id] || 0;
    // an error you keep making in real games counts extra against that skill
    const need = -s.gap + Math.min(150, n * 12) + s.weight * (level < 1400 && (s.id === 'safety' || s.id === 'tactics') ? 500 : 250);
    return { ...s, mistakes: n, need, why: n ? `${n} of your game mistakes came from this` : s.n ? 'Below your other skills' : 'Not measured yet' };
  }).sort((a, b) => b.need - a.need);
}

/* ------------------------------------------------------------ one plan for today */
const BASICS = [['basics', 'values', 'How much each piece is worth'], ['basics', 'checkmate', 'What checkmate is'], ['basics', 'golden-center', 'Control the centre'], ['basics', 'golden-develop', 'Bring your pieces out'], ['basics', 'castling', 'Keep your king safe'], ['tactics', 'hanging-pieces', 'Stop leaving pieces unprotected']];
export const botFor = (level) => (level < 700 ? 1 : level < 900 ? 2 : level < 1100 ? 3 : level < 1300 ? 4 : level < 1500 ? 5 : level < 1700 ? 6 : level < 1900 ? 7 : level < 2100 ? 8 : level < 2300 ? 9 : 10);

/**
 * @returns {Array<{id,kind,title,why,href,mins,done}>} at most four steps. `done` comes from what was actually done today.
 */
export function buildToday(state, { now = Date.now(), date } = {}) {
  const day = (state.brain && state.brain.day && state.brain.day.date === date) ? state.brain.day : { counts: {} };
  const c = (k) => day.counts[k] || 0;
  const level = playerLevel(state);
  const steps = [];
  const lessons = state.lessons || {};
  const nextBasic = BASICS.find(([t, id]) => !((lessons[t] || {})[id] || {}).done);
  if (level < 700 && nextBasic) {
    const [t, id, title] = nextBasic;
    steps.push({ id: 'basics', kind: 'lesson', title, why: 'Your next step as a new player', href: `#/learn/${t}/${id}`, mins: 5, done: c('lesson') >= 1 });
  }
  const due = (state.mistakes || []).filter((m) => (m.due || 0) <= now).length;
  const unreviewed = (state.games || []).find((g) => !g.review && !g.unfinished && (g.color === 'w' || g.color === 'b') && g.sans && g.sans.length >= 12);
  if (unreviewed) steps.push({ id: 'study', kind: 'study', title: 'Let the coach study your games', why: 'New games waiting. This is how it learns you.', href: '#/coach?study=1', mins: 3, done: false });
  if (due || c('mistake')) {
    const n = Math.min(5, due + c('mistake'));
    steps.push({ id: 'debate', kind: 'mistake', title: 'Argue your own mistakes', why: `${due} position${due === 1 ? '' : 's'} you got wrong in games and drills. Defend your idea or find a better one.`, href: '#/teacher?from=mistakes', mins: 6, done: c('mistake') >= Math.min(3, n) });
  }
  // the two most urgent things your own results point at
  const fixes = [];
  for (const w of analyze(state, { now, date }).weak) {
    if (fixes.length >= 2) break;
    const group = w.id.split(':')[0];
    if (fixes.some((x) => x.group === group)) continue;
    fixes.push({ group, id: `fix:${w.id}`, kind: 'fix', title: w.title, why: w.why, href: w.href, mins: w.mins, done: w.done });
  }
  steps.push(...fixes.map(({ group, ...x }) => x));
  const focus = focusSkills(state)[0];
  const need = level < 700 ? 5 : 8;
  if (fixes.length < 2) steps.push({ id: 'drill', kind: 'drill', skill: focus.id, title: `Train ${focus.name.toLowerCase()}`, why: `Your weakest area. ${focus.habit}`, href: `#/program/drill/${focus.id}`, mins: 7, done: c('item') >= need, progress: [Math.min(c('item'), need), need] });
  steps.push({ id: 'play', kind: 'play', title: 'Play one serious game', why: `Level ${botFor(level)} opponent. The coach reviews it and learns from it.`, href: '#/coach-play', mins: 15, done: c('game') >= 1 });
  // a real game is how the next weaknesses are found, so it always stays on the list
  const play = steps.pop();
  return [...steps.slice(0, 4), play];
}

export { skillById };

/** Replay SAN moves into the {sans,startFen,fens,ucis} shape the reviewer wants. */
export function gameToReviewInput(g, startFen) {
  const chess = startFen ? new Chess(startFen) : new Chess();
  const fens = [chess.fen()], ucis = [];
  for (const san of g.sans) { const m = chess.move(san); ucis.push(m.from + m.to + (m.promotion || '')); fens.push(chess.fen()); }
  return { sans: g.sans, startFen: fens[0], headers: g.headers || {}, fens, ucis };
}
