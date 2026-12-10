// Tournament prep: a short, repeatable routine that readies you for an event.
//   1. Openings   — the Key 5 variations of your tournament openings (usually 1 as White, 2 as Black), drilled on repeat.
//   2. Middlegame — the plans and tactics that those openings lead to (pawn breaks, structures, typical tactics).
//   3. Endgames   — the key endings you must be able to play without thinking (Lucena, Philidor, opposition ...).
// DOM-free: the screen is js/pages/prep.js. Progress is derived from what you actually did (drill counters, lessons, puzzles).
import * as store from './store.js';
import { OPENINGS, courseById } from './data/openings.js';
import { repertoireCourses, keysOf, lineState, statOf, MAX_BOX, KNOWN_BOX } from './myrep.js';
import { keyFive } from './keylines.js';

export const DAY = 86400000;

/* ---------------------------------------------------------------- what each opening leads to */
const FAMILY = {
  open: { ideas: ['Fight for the centre with d4 (or f4) at the right moment: that break opens lines for your pieces.', 'Keep every piece protected; most open-game tactics are forks and pins on loose pieces.', 'Castle early. The e-file and the f7/f2 squares decide many games.'], themes: ['fork', 'pin', 'hangingPiece'], lessons: [['middlegames', 'pawn-breaks'], ['tactics', 'forks'], ['tactics', 'pins']] },
  semi: { ideas: ['Know your pawn break (c5 or e5, f6): it is the freeing move of the whole opening.', 'Watch the pawn structure: it tells you where the pieces belong.', 'Trade your bad piece for their good one.'], themes: ['pin', 'defensive', 'fork'], lessons: [['middlegames', 'read-structure'], ['middlegames', 'pawn-breaks'], ['strategy', 'pawn-structure']] },
  closed: { ideas: ['Pressure the centre with pieces first, then break with c4/e4 when you are ready.', 'The minority attack (b4-b5) and the e4 break are the two big plans.', 'Keep the bishops active: do not lock them behind your pawns.'], themes: ['pin', 'discovered', 'hangingPiece'], lessons: [['middlegames', 'minority'], ['middlegames', 'pawn-breaks'], ['strategy', 'outposts']] },
  indian: { ideas: ['The fianchetto bishop is your best piece: open the long diagonal or trade the opponent\'s.', 'With opposite plans, count tempi: whose attack is faster?', 'Meet a flank attack with a central counter-strike.'], themes: ['sacrifice', 'discovered', 'defensive'], lessons: [['middlegames', 'kingside-attack'], ['middlegames', 'attack-king'], ['strategy', 'king-safety']] },
  flank: { ideas: ['Flank openings are flexible: choose your central pawn move once you see their setup.', 'Control the centre from the side, then strike with d4 or e4.', 'Long-diagonal bishops make pins and back-rank tricks.'], themes: ['pin', 'fork', 'hangingPiece'], lessons: [['middlegames', 'pawn-breaks'], ['strategy', 'piece-activity'], ['strategy', 'weak-squares']] },
};
const BY_ID = {
  italian: { fam: 'open', ideas: ['Play c3 and d4 to build a big centre, or d3 and Nbd2-f1-g3 for a slow squeeze.', 'The f7 and f2 squares are the targets: watch Ng5, Bxf7+ and ...Bxf2+ tactics.', 'Castle, then open the centre: pieces beat pawns in open lines.'], themes: ['fork', 'pin', 'sacrifice'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'kingside-attack'], ['tactics', 'pins']] },
  'ruy-lopez': { fam: 'open', ideas: ['Pressure on c6 is pressure on e5: the Bb5 pin is the engine of the opening.', 'The d4 break (after Re1, c3, h3) is the main plan; know when e5 can be captured.', 'Bb3/Bc2 retreats keep the bishop on the b3-g8 diagonal; a slow build-up wins.'], themes: ['pin', 'discovered', 'defensive'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'prophylaxis'], ['strategy', 'prophylaxis']] },
  scotch: { fam: 'open', themes: ['fork', 'pin', 'discovered'] },
  vienna: { fam: 'open', themes: ['fork', 'sacrifice', 'pin'] },
  'kings-gambit': { fam: 'open', ideas: ['You trade a pawn for fast development and an open f-file: use it before the opponent consolidates.', 'King safety is the price: know when to castle and when to keep the king in the centre.', 'Most traps are tactics on f7/f2 and the e-file.'], themes: ['sacrifice', 'fork', 'mate'] },
  evans: { fam: 'open', themes: ['sacrifice', 'fork', 'pin'] },
  petroff: { fam: 'open', ideas: ['It is a trading opening: simplify safely, then outplay in the endgame.', 'Know the symmetrical structure: whoever finishes development first gets the initiative.', 'Beware the e-file pins when the kings are still in the centre.'], themes: ['pin', 'defensive', 'discovered'] },
  'two-knights': { fam: 'open', themes: ['fork', 'sacrifice', 'pin'] },
  london: { fam: 'closed', ideas: ['Build the same setup every time: d4, Nf3, Bf4, e3, c3, Bd3, Nbd2, then O-O.', 'The e4 break (after Nbd2, Re1) is the freeing move; look for Ne5 and Bxh7+ ideas too.', 'Do not let ...c5 and ...Qb6 hit b2 without a plan.'], themes: ['pin', 'discovered', 'fork'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'kingside-attack'], ['strategy', 'outposts']] },
  'queens-gambit': { fam: 'closed', ideas: ['The Carlsbad structure (after cxd5 exd5): attack with the minority attack b4-b5.', 'Or break in the centre with e4 when pieces are ready.', 'Keep an eye on the isolated d-pawn lines: activity versus weakness.'], themes: ['pin', 'discovered', 'hangingPiece'], lessons: [['middlegames', 'minority'], ['middlegames', 'iqp'], ['strategy', 'pawn-structure']] },
  catalan: { fam: 'closed', themes: ['pin', 'discovered', 'hangingPiece'] },
  colle: { fam: 'closed', themes: ['sacrifice', 'pin', 'fork'] },
  sicilian: { fam: 'semi', ideas: ['The ...d5 break (or ...b5 and ...Bb7) frees Black; know when it is ready.', 'Opposite castling means a pawn race: count attackers and defenders on the king.', 'Black gets counterplay on the c-file and with ...Qb6/...Qa5: always check your loose pieces.'], themes: ['sacrifice', 'fork', 'pin'], lessons: [['middlegames', 'opposite-castling'], ['middlegames', 'tactics-radar'], ['middlegames', 'kingside-attack']] },
  dragon: { fam: 'indian', ideas: ['A pawn race: White attacks on the kingside with h4-h5, you on the c-file and the long diagonal.', 'The exchange sacrifice ...Rxc3 is a thematic resource: know when it works.', 'Your Bg7 is your best piece: do not let it be traded without a reason.'], themes: ['sacrifice', 'mate', 'discovered'] },
  french: { fam: 'semi', ideas: ['Your plan is ...c5 (and ...f6): attack the base of White\'s pawn chain.', 'The light-squared bishop is your problem piece: trade it or reroute it.', 'White attacks with e5-pawn space; you counter in the centre and on the queenside.'], themes: ['pin', 'fork', 'defensive'] },
  'caro-kann': { fam: 'semi', ideas: ['Solid structure, good bishop outside the pawn chain: aim for a safe endgame edge.', 'Break with ...c5 or ...e5 when your pieces are ready.', 'Avoid the traps in the early queen moves and the Bxf6 ideas.'], themes: ['defensive', 'pin', 'hangingPiece'] },
  scandinavian: { fam: 'semi', themes: ['hangingPiece', 'pin', 'fork'] },
  qgd: { fam: 'closed', ideas: ['Defend the Carlsbad structure: counter the minority attack with ...a5 or ...Ne4, and prepare ...c5.', 'Free your game with ...c5 or ...e5; trade your bad light-squared bishop.', 'Watch Bg5 and Qb3 pins against your knight on f6.'], themes: ['pin', 'defensive', 'hangingPiece'], lessons: [['middlegames', 'minority'], ['middlegames', 'iqp'], ['strategy', 'trading']] },
  slav: { fam: 'closed', themes: ['pin', 'fork', 'defensive'] },
  'kings-indian': { fam: 'indian', ideas: ['Typical plan: ...e5, ...Nbd7, ...Re8 then ...f5 and a kingside pawn storm against White\'s queenside play.', 'Count tempi: White attacks on the queenside (c5), you attack on the kingside.', 'Dark squares around White\'s king are the targets; keep the Bg7 alive.'], themes: ['sacrifice', 'discovered', 'mate'], lessons: [['middlegames', 'kingside-attack'], ['middlegames', 'opposite-castling'], ['strategy', 'king-safety']] },
  'nimzo-indian': { fam: 'indian', themes: ['pin', 'discovered', 'hangingPiece'] },
  grunfeld: { fam: 'indian', themes: ['pin', 'discovered', 'sacrifice'] },
  pirc: { fam: 'semi', themes: ['sacrifice', 'fork', 'defensive'] },
  dutch: { fam: 'indian', themes: ['sacrifice', 'fork', 'mate'] },
  qga: { fam: 'closed', themes: ['hangingPiece', 'pin', 'fork'] },
  english: { fam: 'flank', themes: ['pin', 'fork', 'discovered'] },
};
/** which family an unlisted course falls in: by its first moves */
function familyOf(course) {
  const first = (course.lines[0] ? course.lines[0].moves : '').replace(/\{[^}]*\}/g, ' ').trim().split(/\s+/).slice(0, 4).join(' ');
  if (/^e4 e5/.test(first) || /^e4 e5/.test(course.id)) return 'open';
  if (/^e4 (c5|e6|c6|d5|d6|g6)/.test(first)) return 'semi';
  if (/^d4 d5/.test(first)) return 'closed';
  if (/^d4 Nf6/.test(first) || /^d4 (f5|g6)/.test(first)) return 'indian';
  if (/^(c4|Nf3|g3|b3|f4)/.test(first)) return 'flank';
  return course.side === 'w' ? 'open' : 'semi';
}

/** The middlegame content for one opening: three ideas, tactical themes for puzzles, lessons to study. */
export function middlegameFor(course) {
  const e = BY_ID[course.id] || {};
  const fam = FAMILY[e.fam || familyOf(course)] || FAMILY.open;
  const ideas = (e.ideas || fam.ideas).slice(0, 3);
  const themes = (e.themes || fam.themes).slice(0, 3);
  const lessons = (e.lessons || fam.lessons).map(([track, id]) => ({ track, id }));
  return { ideas, themes, lessons, family: e.fam || familyOf(course) };
}

/* ---------------------------------------------------------------- the endgames every tournament player needs */
export const ENDGAME_KEY = [
  { id: 'kq-mate', why: 'Never fail to mate with a queen: the clock is your only enemy.' },
  { id: 'kr-mate', why: 'The box method. Winning a rook ending starts here.' },
  { id: 'key-squares', why: 'Decides every king-and-pawn ending: reach the key squares and the pawn queens.' },
  { id: 'opp-hold', why: 'The opposition: the most useful single idea in pawn endings.' },
  { id: 'square-rule', why: 'Count whether a passed pawn can be caught, in two seconds.' },
  { id: 'lucena', why: 'The winning rook ending: build the bridge.' },
  { id: 'philidor', why: 'The drawing rook ending: keep the rook on the third rank.' },
  { id: 'rook-pawn', why: 'The rook pawn draws in many "winning" endings: know when.' },
];

/* ---------------------------------------------------------------- saved state */
const root = () => { const s = store.get(); if (!s.prep) s.prep = { picks: { w: [], b: [] }, date: null, log: {}, session: null, sessions: 0 }; return s.prep; };
export const getPrep = () => root();
export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The openings in tournament prep. Until the player picks, it is the first openings of their repertoire (1 White, 2 Black). */
export function tournamentOpenings() {
  const p = root();
  const pick = (side, n) => {
    const chosen = (p.picks[side] || []).map(courseById).filter((c) => c && c.side === side).slice(0, n);
    if (chosen.length) return chosen;
    return repertoireCourses().filter((c) => c.side === side).slice(0, n);
  };
  return { w: pick('w', 1), b: pick('b', 2) };
}
export const tournamentList = () => { const t = tournamentOpenings(); return [...t.w, ...t.b]; };
export function setPicks(side, ids) { store.update((s) => { const p = s.prep || (s.prep = { picks: { w: [], b: [] }, date: null, log: {}, session: null, sessions: 0 }); p.picks[side] = ids.slice(0, side === 'w' ? 1 : 2); }); store.flush(); }
export function setDate(d) { store.update((s) => { (s.prep || (s.prep = { picks: { w: [], b: [] }, date: null, log: {}, session: null, sessions: 0 })).date = d || null; }); store.flush(); }

/* ---------------------------------------------------------------- readiness */
/** How well you know the Key 5 of one opening (0..1) and how many are known / due / new. */
export function openingReadiness(course, now = Date.now()) {
  const { keys } = keysOf(course);
  const five = keyFive(course);
  const out = { total: five.length, known: 0, due: 0, new: 0, learning: 0, pct: 0 };
  let sum = 0;
  for (const k of five) {
    const st = lineState(course.id, keys[k.li], now); out[st]++;
    const t = statOf(course.id, keys[k.li]);
    sum += t && t.n ? Math.min(1, t.box / KNOWN_BOX) * (st === 'due' ? 0.7 : 1) : 0;
  }
  out.pct = five.length ? sum / five.length : 0;
  return out;
}
export function overallOpenings() {
  const list = tournamentList(); if (!list.length) return 0;
  return list.reduce((a, c) => a + openingReadiness(c).pct, 0) / list.length;
}
const lessonOf = (track, id) => (store.get().lessons[track] || {})[id] || {};
export function endgameReadiness() {
  const done = ENDGAME_KEY.filter((e) => lessonOf('endgames', e.id).done || lessonOf('academy', e.id).done).length;
  return done / ENDGAME_KEY.length;
}
export function middlegameReadiness() {
  const list = tournamentList(); if (!list.length) return 0;
  const th = store.get().puzzles.themes || {};
  let sum = 0;
  for (const c of list) {
    const m = middlegameFor(c);
    const les = m.lessons.length ? m.lessons.filter((l) => lessonOf(l.track === 'middlegames' ? 'middlegames' : l.track, l.id).done).length / m.lessons.length : 0;
    const acc = m.themes.map((t) => (th[t] && th[t].attempts >= 3 ? th[t].solved / th[t].attempts : 0));
    sum += 0.5 * les + 0.5 * (acc.reduce((a, b) => a + b, 0) / Math.max(1, acc.length));
  }
  return sum / list.length;
}
export const readiness = () => { const o = overallOpenings(), m = middlegameReadiness(), e = endgameReadiness(); return { openings: o, middlegame: m, endgame: e, total: 0.5 * o + 0.3 * m + 0.2 * e }; };

/* ---------------------------------------------------------------- today's session */
const myrepToday = () => ((store.get().myrep || {}).log || {})[store.today()] || 0;
const puzzlesTotal = () => store.get().puzzles.attempts || 0;
/** Start (or continue) today's session: remember the counters so progress is measured from now. */
export function beginSession() {
  store.update((s) => {
    const p = s.prep || (s.prep = { picks: { w: [], b: [] }, date: null, log: {}, session: null, sessions: 0 });
    const d = ymd();
    if (!p.session || p.session.day !== d) p.session = { day: d, start: Date.now(), open0: myrepToday(), puz0: puzzlesTotal(), done: { open: false, mid: false, end: false } };
  });
  store.flush();
}
/** Stage progress for the running session, derived from what was actually done. */
export function sessionState() {
  const p = root(); const s = p.session;
  if (!s || s.day !== ymd()) return { active: false, open: 0, mid: 0, end: 0, done: { open: false, mid: false, end: false } };
  const open = Math.max(0, myrepToday() - s.open0);
  const puz = Math.max(0, puzzlesTotal() - s.puz0);
  const lessonsSince = (track) => Object.values(store.get().lessons[track] || {}).filter((l) => l.last && l.last >= s.start && l.done).length;
  const prepDone = (id) => { const l = lessonOf('prep', id); return !!(l.done && l.last >= s.start); };
  const done = { open: open >= 10 || s.done.open, mid: prepDone('prep-mid') || (puz >= 6 && lessonsSince('middlegames') + lessonsSince('academy') >= 1) || s.done.mid, end: prepDone('prep-end') || s.done.end };
  return { active: true, open, mid: puz, end: lessonsSince('endgames') + lessonsSince('academy'), done, start: s.start };
}
export function markStage(stage) { store.update((s) => { const p = s.prep; if (p && p.session) p.session.done[stage] = true; }); store.flush(); }
/** Called when the whole session is finished: remember it so the schedule can tell you when to come back. */
export function finishSession() {
  store.update((s) => { const p = s.prep; if (!p) return; const d = ymd(); p.log[d] = (p.log[d] || 0) + 1; p.sessions = (p.sessions || 0) + 1; p.last = Date.now(); });
  store.flush();
}

/* ---------------------------------------------------------------- when to come back */
export function daysUntil(dateStr, now = new Date()) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(y, m - 1, d).getTime(), n = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((t - n) / DAY);
}
/**
 * The recommendation for today, from the tournament date and the last session.
 * Far away: one full prep every few days. Close: shorter and more often. Last day: only a light warm-up.
 */
export function schedule(now = new Date()) {
  const p = root();
  const left = daysUntil(p.date, now);
  const since = p.last ? Math.floor((now.getTime() - p.last) / DAY) : null;
  const gap = (n) => (since == null || since >= n);
  if (left != null && left < 0) return { kind: 'past', title: 'Tournament over: how did it go?', text: 'Set a new date when the next event is on the calendar. Add the openings that surprised you to your repertoire.', mode: 'full', left };
  if (left === 0) return { kind: 'warmup', title: 'Tournament day: 10-minute warm-up', text: 'Do not learn anything new today. Replay your Key 5, solve five easy tactics and go.', mode: 'warmup', left };
  if (left === 1) return { kind: 'light', title: 'Tomorrow: a light review', text: 'Run through your Key 5 once and stop. Sleep is worth more than another line.', mode: 'warmup', left };
  if (left != null && left <= 3) return { kind: 'sharp', title: `${left} days to go: sharpen`, text: 'A quick session every day: Key 5 on repeat plus a few tactics from your openings.', mode: gap(1) ? 'quick' : 'warmup', left };
  if (left != null && left <= 10) return { kind: 'build', title: `${left} days to go: full prep every other day`, text: 'Cover all three stages. Fix the weakest line each time.', mode: gap(2) ? 'full' : 'quick', left };
  if (left != null) return { kind: 'early', title: `${left} days to go: learn first, polish later`, text: 'Learn the Key 5 of each opening, then the middlegame ideas. One full prep every three days is plenty.', mode: gap(3) ? 'full' : 'quick', left };
  if (since == null) return { kind: 'first', title: 'Your first tournament prep', text: 'Pick your openings, then work through the three stages. Come back every week, and every other day before an event.', mode: 'full', left: null };
  if (since >= 14) return { kind: 'stale', title: 'Time for a refresher', text: `It has been ${since} days since your last prep. A quick pass keeps your lines sharp.`, mode: 'quick', left: null };
  if (since >= 7) return { kind: 'due', title: 'Weekly prep is due', text: 'One quick pass this week keeps everything in your memory.', mode: 'quick', left: null };
  return { kind: 'ok', title: 'You are on schedule', text: `Last prep ${since === 0 ? 'today' : since + ' day' + (since === 1 ? '' : 's') + ' ago'}. Come back in a few days, or set your tournament date for a countdown plan.`, mode: 'quick', left: null };
}

/** Keys of every Key-5 line of the tournament openings, for a single drill link. */
export function drillLinks(mode = 'full') {
  const list = tournamentList();
  const keys = list.flatMap((c) => keyFive(c).map((k) => k.key));
  const reps = mode === 'warmup' ? 1 : mode === 'quick' ? 2 : 3;
  if (!list.length) return null;
  return `#/repertoire/drill?mode=repeat&c=${list.map((c) => c.id).join(',')}&line=${keys.join(',')}&reps=${reps}&from=prep`;
}
export { OPENINGS };
