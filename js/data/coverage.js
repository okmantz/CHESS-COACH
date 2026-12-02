// The repertoire map: which course answers which first reply, so a player can see at a glance whether they are ready for anything.
//
//   White tracks  : you choose the first move; every GROUP is one of Black's replies (or a family of replies).
//   Black tracks  : White chooses the first move; every GROUP is a defence you can choose, with the sidelines that go with it.
//
// `main`  : alternatives that answer the group's main line (learning ONE of them is enough, the best-learned one counts).
// `also`  : courses that must be learned too (the sidelines that complete a Black defence, the "rest" course of a White track).
// Course ids refer to js/data/openings*.js. tests/coverage.test.mjs checks that every id exists and that nothing is left out.

export const TRACKS = [
  {
    id: 'w-e4', side: 'w', title: 'White: 1.e4', short: '1.e4',
    intro: 'Play 1.e4 and have a plan against every reply. Pick one weapon against 1…e5 (or start with Opening Principles), then learn one answer to each other reply.',
    groups: [
      { name: '1…e5 · Open Game', main: ['italian', 'ruy-lopez', 'scotch', 'vienna', 'vienna-gambit', 'kings-gambit', 'evans'], also: [], hint: 'Choose one. New to chess? Opening Principles teaches the ideas first.' , starter: 'principles' },
      { name: '1…c5 · Sicilian', main: ['alapin'], also: [] },
      { name: '1…e6 · French', main: ['french-advance'], also: [] },
      { name: '1…c6 · Caro-Kann', main: ['caro-advance'], also: [] },
      { name: '1…d5 · Scandinavian', main: ['scandi-white'], also: [] },
      { name: '1…d6 · Pirc', main: ['pirc-white'], also: [] },
      { name: '1…Nf6 · Alekhine', main: ['alekhine-white'], also: [] },
      { name: '1…g6, 1…Nc6, 1…b6, 1…a6 and every other reply', main: ['e4-rare-white'], also: [] },
    ],
  },
  {
    id: 'w-d4', side: 'w', title: 'White: 1.d4', short: '1.d4',
    intro: 'The London System works against almost anything; the Queen\'s Gambit, Colle and Catalan are alternatives against specific replies. The "rest" course fills every remaining first reply.',
    groups: [
      { name: '1…d5', main: ['london', 'queens-gambit', 'colle'], also: [] },
      { name: '1…Nf6', main: ['london', 'catalan'], also: [] },
      { name: '1…e6 and 1…c6', main: ['london'], also: [] },
      { name: '1…c5, 1…f5, 1…g6, 1…d6, 1…Nc6 and the rest', main: ['london-rare'], also: [] },
    ],
  },
  {
    id: 'w-c4', side: 'w', title: 'White: 1.c4', short: '1.c4',
    intro: 'The English: flexible and strategic. The main course covers Black\'s four big replies; the second course covers all the others.',
    groups: [
      { name: '1…e5, 1…c5, 1…Nf6, 1…e6', main: ['english'], also: [] },
      { name: '1…c6, 1…d5, 1…g6, 1…f5 and every other reply', main: ['english-rare'], also: [] },
    ],
  },
  {
    id: 'b-e4', side: 'b', title: 'Black vs 1.e4', short: 'vs 1.e4',
    intro: 'Choose ONE defence. Its main course teaches the critical line; the sidelines course teaches the other things White can try, so nothing catches you out.',
    groups: [
      { name: 'Sicilian (1…c5)', main: ['sicilian', 'dragon'], also: ['anti-sicilian'], hint: 'Najdorf or Dragon, plus the sidelines.' },
      { name: 'French (1…e6)', main: ['french'], also: ['french-sidelines'] },
      { name: 'Caro-Kann (1…c6)', main: ['caro-kann'], also: ['caro-sidelines'] },
      { name: 'Scandinavian (1…d5)', main: ['scandinavian'], also: [], hint: 'One course covers every White reply.' },
      { name: 'Open Game (1…e5)', main: ['two-knights', 'petroff'], also: ['open-game-black'], hint: 'Two Knights goes with 2…Nc6, Petroff with 2…Nf6. The extra course answers Ruy Lopez, Scotch, Vienna and the rest.' },
      { name: 'Pirc (1…d6)', main: ['pirc'], also: [] },
    ],
  },
  {
    id: 'b-d4', side: 'b', title: 'Black vs 1.d4', short: 'vs 1.d4',
    intro: 'After 1.d4 you choose 1…d5 or 1…Nf6 (or 1…f5). Each has its main-line courses for 2.c4 and a sidelines course for everything else.',
    groups: [
      { name: '1…d5', main: ['qgd', 'slav', 'qga'], also: ['d4-d5-sidelines'], hint: 'One of the three answers to 2.c4, plus the sidelines (London, Colle, Torre…).' },
      { name: '1…Nf6', main: ['kings-indian', 'nimzo-indian', 'grunfeld'], also: ['d4-nf6-sidelines'], hint: 'One of the three answers to 2.c4, plus Trompowsky and the quiet systems.' },
      { name: '1…f5 · Dutch', main: ['dutch'], also: [] },
    ],
  },
  {
    id: 'b-flank', side: 'b', title: 'Black vs everything else', short: 'vs 1.Nf3 & co.',
    intro: '1.Nf3, 1.c4, 1.g3, 1.b3, 1.f4, 1.Nc3… one course gives you a sound answer to each.',
    groups: [
      { name: '1.Nf3, 1.c4, 1.g3, 1.b3, 1.f4, 1.Nc3, 1.b4 and more', main: ['flank-black'], also: [] },
    ],
  },
];

export const trackById = (id) => TRACKS.find((t) => t.id === id) || null;

/** Every [track, group] that mentions a course (as a main alternative, a required companion or a starter). */
export function placesOf(courseId) {
  const out = [];
  for (const t of TRACKS) for (const g of t.groups) {
    if (g.main.includes(courseId)) out.push({ track: t, group: g, role: 'main' });
    else if (g.also.includes(courseId)) out.push({ track: t, group: g, role: 'also' });
    else if (g.starter === courseId) out.push({ track: t, group: g, role: 'starter' });
  }
  return out;
}

/**
 * How ready a group is, 0..1, given a function course-id -> progress (0..1).
 * The best main course counts once; every required companion counts fully, so "learned the Najdorf but not the sidelines" shows as half done.
 */
export function groupProgress(group, progressOf) {
  const parts = [Math.max(...group.main.map(progressOf))];
  for (const id of group.also) parts.push(progressOf(id));
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

export function trackProgress(track, progressOf) {
  return track.groups.reduce((a, g) => a + groupProgress(g, progressOf), 0) / track.groups.length;
}

/** All course ids the map refers to. */
export const mappedCourseIds = () => [...new Set(TRACKS.flatMap((t) => t.groups.flatMap((g) => [...g.main, ...g.also, ...(g.starter ? [g.starter] : [])])))];
