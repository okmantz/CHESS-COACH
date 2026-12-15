// Tournament prep: a short, repeatable routine that readies you for an event.
//   1. Openings   — the Key 5 variations of your tournament openings (usually 1 as White, 2 as Black), drilled on repeat.
//   2. Middlegame — the plans, positions, lessons and tactics that those openings lead to.
//   3. Endgames   — the key endings you must be able to play without thinking (Lucena, Philidor, opposition ...).
// A "run" (Warm-up, Quick or Full) walks through all three stages in order; each stage can also be practised on its own.
// DOM-free: the screens are js/pages/prep.js (plus js/learn/shuffle.js and js/learn/gym.js). Everything is a checklist: an item
// is ticked automatically when you actually did it (line drilled, position played, puzzles solved, lesson finished, endgame won)
// and can always be ticked by hand.
import * as store from './store.js';
import { Chess } from '../vendor/chess.js';
import { OPENINGS, courseById, parseLine } from './data/openings.js';
import { ENDGAMES } from './data/endgames.js';
import { FASTTRACK } from './data/fasttrack.js';
import { MASTERCLASS } from './data/masterclass.js';
import { MIDDLEGAMES } from './data/middlegames.js';
import { ACADEMY } from './data/academy.js';
import { STRATEGY, TACTICS } from './data/tactics.js';
import { repertoireCourses, keysOf, lineState, statOf, KNOWN_BOX } from './myrep.js';
import { keyFive } from './keylines.js';
import { stagePlan } from './learn/stageplan.js';

export const DAY = 86400000;

/* ---------------------------------------------------------------- what each opening leads to */
const FAMILY = {
  open: { ideas: ['Fight for the centre with d4 (or f4) at the right moment: that break opens lines for your pieces.', 'Keep every piece protected; most open-game tactics are forks and pins on loose pieces.', 'Castle early. The e-file and the f7/f2 squares decide many games.'], themes: ['fork', 'pin', 'hangingPiece'], lessons: [['middlegames', 'pawn-breaks'], ['tactics', 'forks'], ['tactics', 'pins']] },
  semi: { ideas: ['Know your pawn break (c5 or e5, f6): it is the freeing move of the whole opening.', 'Watch the pawn structure: it tells you where the pieces belong.', 'Trade your bad piece for their good one.'], themes: ['pin', 'defensive', 'fork'], lessons: [['middlegames', 'read-structure'], ['middlegames', 'pawn-breaks'], ['strategy', 'pawn-structure']] },
  closed: { ideas: ['Pressure the centre with pieces first, then break with c4/e4 when you are ready.', 'The minority attack (b4-b5) and the e4 break are the two big plans.', 'Keep the bishops active: do not lock them behind your pawns.'], themes: ['pin', 'discovered', 'hangingPiece'], lessons: [['middlegames', 'minority'], ['middlegames', 'pawn-breaks'], ['strategy', 'outposts']] },
  indian: { ideas: ['The fianchetto bishop is your best piece: open the long diagonal or trade the opponent\'s.', 'With opposite plans, count tempi: whose attack is faster?', 'Meet a flank attack with a central counter-strike.'], themes: ['sacrifice', 'discovered', 'defensive'], lessons: [['middlegames', 'kingside-attack'], ['middlegames', 'attack-king'], ['strategy', 'king-safety']] },
  flank: { ideas: ['Flank openings are flexible: choose your central pawn move once you see their setup.', 'Control the centre from the side, then strike with d4 or e4.', 'Long-diagonal bishops make pins and back-rank tricks.'], themes: ['pin', 'fork', 'hangingPiece'], lessons: [['middlegames', 'pawn-breaks'], ['strategy', 'piece-activity'], ['strategy', 'weak-squares']] },
};
// `fam` picks the defaults above; ideas / themes / lessons override them for this opening. Lessons are [track, id] pairs and
// tests/prep.test.mjs fails if one points at a lesson that does not exist.
const BY_ID = {
  principles: { fam: 'open', ideas: ['Take the centre with pawns, develop knights before bishops, and castle by about move ten.', 'Do not move a piece twice or bring the queen out early unless it wins something.', 'Before every move ask two questions: what does it threaten, and what does it leave loose?'], themes: ['hangingPiece', 'fork', 'pin'], lessons: [['middlegames', 'method'], ['strategy', 'piece-activity'], ['tactics', 'hanging-pieces']] },
  italian: { fam: 'open', ideas: ['Play c3 and d4 to build a big centre, or d3 and Nbd2-f1-g3 for a slow squeeze.', 'The f7 and f2 squares are the targets: watch Ng5, Bxf7+ and ...Bxf2+ tactics.', 'Castle, then open the centre: pieces beat pawns in open lines.'], themes: ['fork', 'pin', 'sacrifice'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'kingside-attack'], ['tactics', 'pins']] },
  'ruy-lopez': { fam: 'open', ideas: ['Pressure on c6 is pressure on e5: the Bb5 pin is the engine of the opening.', 'The d4 break (after Re1, c3, h3) is the main plan; know when e5 can be captured.', 'Bb3/Bc2 retreats keep the bishop on the b3-g8 diagonal; a slow build-up wins.'], themes: ['pin', 'discovered', 'defensive'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'prophylaxis'], ['strategy', 'prophylaxis']] },
  scotch: { fam: 'open', ideas: ['After d4 and Nxd4 the centre is open: develop quickly and castle before the lines fully open.', 'The knight on d4 is a target for ...Nf6, ...Bc5 and ...Qh4 ideas: keep it supported or trade it on your terms.', 'Black\'s freeing break is ...d5: know when to take on d5 and when to keep the centre closed.'], themes: ['fork', 'pin', 'discovered'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'tactics-radar'], ['tactics', 'pins']] },
  vienna: { fam: 'open', ideas: ['The f4 break is the point of the Vienna: play it when e4 is supported and your king is safe.', 'Develop Nc3 and Bc4 and aim at f7; the knight on c3 also backs up e4 and d5.', 'Castle before you open the f-file: your own king must be safe first.'], themes: ['sacrifice', 'fork', 'pin'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'kingside-attack'], ['tactics', 'forks']] },
  'vienna-gambit': { fam: 'open', ideas: ['With pawns on e4 and f4 against e5, push e5 to kick the Nf6 and gain space.', 'The lines open fast: use your lead in development before Black consolidates.', 'Your king is exposed on the e1-h4 diagonal: watch ...Qh4+ and castle early.'], themes: ['sacrifice', 'fork', 'mate'], lessons: [['middlegames', 'kingside-attack'], ['middlegames', 'initiative'], ['tactics', 'sacrifices']] },
  'kings-gambit': { fam: 'open', ideas: ['You trade a pawn for fast development and an open f-file: use it before the opponent consolidates.', 'King safety is the price: know when to castle and when to keep the king in the centre.', 'Most traps are tactics on f7/f2 and the e-file.'], themes: ['sacrifice', 'fork', 'mate'], lessons: [['middlegames', 'initiative'], ['middlegames', 'kingside-attack'], ['tactics', 'sacrifices']] },
  evans: { fam: 'open', ideas: ['After c3 and d4 your pawn centre grows fast: the gambit pawn buys development and the centre.', 'Keep the bishop on the a2-g8 diagonal aimed at f7: it is your main asset.', 'If Black gives the pawn back, keep the better development and the central space.'], themes: ['sacrifice', 'fork', 'pin'], lessons: [['middlegames', 'initiative'], ['middlegames', 'pawn-breaks'], ['tactics', 'sacrifices']] },
  petroff: { fam: 'open', ideas: ['It is a trading opening: simplify safely, then outplay in the endgame.', 'Know the symmetrical structure: whoever finishes development first gets the initiative.', 'Beware the e-file pins when the kings are still in the centre.'], themes: ['pin', 'defensive', 'discovered'], lessons: [['middlegames', 'petroff-initiative'], ['middlegames', 'trades'], ['tactics', 'pins']] },
  'two-knights': { fam: 'open', ideas: ['After 4.Ng5 the thematic reply is ...d5: give back material if you must, but keep your pieces active.', 'Know the tactics around f7 and f2: knight forks and pins on the e-file decide most games.', 'Develop quickly and castle: your compensation is activity, so do not waste time.'], themes: ['fork', 'sacrifice', 'pin'], lessons: [['middlegames', 'tactics-radar'], ['tactics', 'forks'], ['tactics', 'sacrifices']] },
  london: { fam: 'closed', ideas: ['Build the same setup every time: d4, Nf3, Bf4, e3, c3, Bd3, Nbd2, then O-O.', 'The e4 break (after Nbd2, Re1) is the freeing move; look for Ne5 and Bxh7+ ideas too.', 'Do not let ...c5 and ...Qb6 hit b2 without a plan.'], themes: ['pin', 'discovered', 'fork'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'kingside-attack'], ['strategy', 'outposts']] },
  'queens-gambit': { fam: 'closed', ideas: ['The Carlsbad structure (after cxd5 exd5): attack with the minority attack b4-b5.', 'Or break in the centre with e4 when pieces are ready.', 'Keep an eye on the isolated d-pawn lines: activity versus weakness.'], themes: ['pin', 'discovered', 'hangingPiece'], lessons: [['middlegames', 'minority'], ['middlegames', 'iqp'], ['strategy', 'pawn-structure']] },
  catalan: { fam: 'closed', ideas: ['The bishop on g2 rakes the long diagonal: keep d4 and c4 in place so it stays strong.', 'Regain the c4 pawn calmly (Qc2/Nbd2 or Qa4+): the pressure does not go away.', 'Aim for a small, lasting edge: pressure on the c- and b-files and the bishop on the diagonal.'], themes: ['pin', 'discovered', 'hangingPiece'], lessons: [['middlegames', 'catalan-diagonal'], ['middlegames', 'weak-squares'], ['strategy', 'piece-activity']] },
  colle: { fam: 'closed', ideas: ['Build d4, Nf3, e3, Bd3, Nbd2 and c3, castle, then break with e4.', 'The e4 break opens the centre and often the b1-h7 diagonal for Bxh7+ ideas.', 'Do not play it on autopilot: if Black takes on c4 or pins with ...Bg4, adjust.'], themes: ['sacrifice', 'pin', 'fork'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'kingside-attack'], ['tactics', 'sacrifices']] },
  english: { fam: 'flank', ideas: ['Control d5 from the flank (c4, Nc3), then strike with d4 or expand with b4.', 'Keep the bishop on g2 on the long diagonal: it supports the queenside and eyes b7.', 'Often it is a Sicilian with an extra tempo: play for e4 and f4 breaks when they fit.'], themes: ['pin', 'fork', 'discovered'], lessons: [['middlegames', 'english-reversed'], ['middlegames', 'pawn-breaks'], ['strategy', 'weak-squares']] },
  sicilian: { fam: 'semi', ideas: ['The ...d5 break (or ...b5 and ...Bb7) frees Black; know when it is ready.', 'Opposite castling means a pawn race: count attackers and defenders on the king.', 'Black gets counterplay on the c-file and with ...Qb6/...Qa5: always check your loose pieces.'], themes: ['sacrifice', 'fork', 'pin'], lessons: [['middlegames', 'opposite-castling'], ['middlegames', 'tactics-radar'], ['middlegames', 'kingside-attack']] },
  dragon: { fam: 'indian', ideas: ['A pawn race: White attacks on the kingside with h4-h5, you on the c-file and the long diagonal.', 'The exchange sacrifice ...Rxc3 is a thematic resource: know when it works.', 'Your Bg7 is your best piece: do not let it be traded without a reason.'], themes: ['sacrifice', 'mate', 'discovered'], lessons: [['middlegames', 'dragon-race'], ['middlegames', 'opposite-castling'], ['middlegames', 'kingside-attack']] },
  french: { fam: 'semi', ideas: ['Your plan is ...c5 (and ...f6): attack the base of White\'s pawn chain.', 'The light-squared bishop is your problem piece: trade it or reroute it.', 'White attacks with e5-pawn space; you counter in the centre and on the queenside.'], themes: ['pin', 'fork', 'defensive'], lessons: [['middlegames', 'read-structure'], ['middlegames', 'pawn-breaks'], ['strategy', 'pawn-structure']] },
  'caro-kann': { fam: 'semi', ideas: ['Solid structure, good bishop outside the pawn chain: aim for a safe endgame edge.', 'Break with ...c5 or ...e5 when your pieces are ready.', 'Avoid the traps in the early queen moves and the Bxf6 ideas.'], themes: ['defensive', 'pin', 'hangingPiece'], lessons: [['middlegames', 'read-structure'], ['middlegames', 'trades'], ['strategy', 'pawn-structure']] },
  scandinavian: { fam: 'semi', ideas: ['Your queen comes out early: do not lose time, develop with ...Nf6, ...c6 or ...e6 and castle.', 'Bring the light-squared bishop out (...Bf5) before you close it in with ...e6.', 'Expect attacks on your queen to gain tempi: keep it safe and never leave it loose.'], themes: ['hangingPiece', 'pin', 'fork'], lessons: [['middlegames', 'worst-piece'], ['strategy', 'piece-activity'], ['tactics', 'hanging-pieces']] },
  qgd: { fam: 'closed', ideas: ['Defend the Carlsbad structure: counter the minority attack with ...a5 or ...Ne4, and prepare ...c5.', 'Free your game with ...c5 or ...e5; trade your bad light-squared bishop.', 'Watch Bg5 and Qb3 pins against your knight on f6.'], themes: ['pin', 'defensive', 'hangingPiece'], lessons: [['middlegames', 'minority'], ['middlegames', 'iqp'], ['strategy', 'trading']] },
  slav: { fam: 'closed', ideas: ['The c6 pawn guards d5 and keeps the light-squared bishop free: bring it out before ...e6.', 'Break with ...c5 or ...e5 once your pieces are developed.', 'White\'s Qb3 and Ne5 ideas hit b7 and f7: keep them covered.'], themes: ['pin', 'fork', 'defensive'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'read-structure'], ['strategy', 'pawn-structure']] },
  qga: { fam: 'closed', ideas: ['You take c4 to give it back later: use the time to build a healthy centre with ...e6, ...c5 and ...Nc6.', 'Do not cling to the pawn; return it when needed and finish development.', 'White gets the e4/d4 centre: undermine it with ...c5 and piece pressure.'], themes: ['hangingPiece', 'pin', 'fork'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'iqp'], ['strategy', 'piece-activity']] },
  'kings-indian': { fam: 'indian', ideas: ['Typical plan: ...e5, ...Nbd7, ...Re8 then ...f5 and a kingside pawn storm against White\'s queenside play.', 'Count tempi: White attacks on the queenside (c5), you attack on the kingside.', 'Dark squares around White\'s king are the targets; keep the Bg7 alive.'], themes: ['sacrifice', 'discovered', 'mate'], lessons: [['middlegames', 'kingside-attack'], ['middlegames', 'opposite-castling'], ['strategy', 'king-safety']] },
  'nimzo-indian': { fam: 'indian', ideas: ['Pin the knight on c3 and take it if White allows doubled pawns: that structure is your target.', 'Control e4 with pieces, then choose ...d5 or ...c5 depending on how White builds.', 'Giving up the bishop for doubled pawns costs you the bishop pair: make sure the weaknesses are real.'], themes: ['pin', 'discovered', 'hangingPiece'], lessons: [['middlegames', 'nimzo-centre'], ['middlegames', 'weak-squares'], ['strategy', 'pawn-structure']] },
  grunfeld: { fam: 'indian', ideas: ['Strike at the centre with ...c5 and ...Nc6: White\'s big pawn centre is the target.', 'The Bg7 and a rook on the c- or d-file are your attackers: keep the long diagonal open.', 'Open lines quickly: if you wait, the white centre simply rolls forward.'], themes: ['pin', 'discovered', 'sacrifice'], lessons: [['middlegames', 'gruenfeld-centre'], ['middlegames', 'breaks-advanced'], ['strategy', 'piece-activity']] },
  pirc: { fam: 'semi', ideas: ['Let White build a big centre, then hit it with ...c5 or ...e5 at the right moment.', 'The Bg7 is your best piece: keep its diagonal open.', 'Expect Be3, Qd2 and h4-h5: the Pirc often becomes a race, so know your counterplay in the centre.'], themes: ['sacrifice', 'fork', 'defensive'], lessons: [['middlegames', 'pawn-breaks'], ['middlegames', 'kingside-attack'], ['strategy', 'king-safety']] },
  dutch: { fam: 'indian', ideas: ['...f5 fights for e4: follow with ...Nf6, ...d6 (or ...d5) and the ...e5 break.', 'The e8-h5 diagonal and e6 are weakened: be careful with queen checks and Bg5/Qd3 ideas.', 'Once your pieces are out you can attack on the kingside with ...Qe8-h5, ...Ng4 and rook lifts.'], themes: ['sacrifice', 'fork', 'mate'], lessons: [['middlegames', 'kingside-attack'], ['middlegames', 'prophylaxis'], ['strategy', 'king-safety']] },
  // ---- the "answer everything else" courses
  alapin: { fam: 'semi', ideas: ['Build the centre with c3 and d4: after ...cxd4 recapture cxd4 and enjoy the pawn centre.', 'Do not let ...d5 and ...Nf6 trade off your central space for free: support e4 and keep developing.', 'Know the typical queen pins and the d4-d5 ideas against the isolated pawn.'], themes: ['pin', 'fork', 'hangingPiece'] },
  'french-advance': { fam: 'semi', ideas: ['The e5 pawn gives you space: support it and d4 with Nf3, c3 and Be3.', 'Black hits d4 with ...c5, ...Nc6 and ...Qb6: keep d4 well defended and watch b2.', 'Use your space for a kingside attack once Black\'s pieces are tied to the queenside.'], themes: ['pin', 'fork', 'hangingPiece'] },
  'caro-advance': { fam: 'semi', ideas: ['The e5 pawn gives you space: develop quickly and support d4 with c3 and Nf3.', 'Black will challenge with ...c5 and ...e6: be ready to keep the centre solid.', 'Trade Black\'s active bishop when you can; space matters most when the pieces stay on.'], themes: ['pin', 'defensive', 'hangingPiece'] },
  'scandi-white': { fam: 'open', ideas: ['Take the queen\'s tempi: after ...Qxd5 Nc3 gains time, so develop with threats.', 'Aim for a lead in development and a comfortable centre: Bc4/Nf3 and castle.', 'Look for loose pieces: the early queen leaves the centre exposed to forks and pins.'], themes: ['hangingPiece', 'fork', 'pin'] },
  'pirc-white': { fam: 'open', ideas: ['Build the big centre (e4, d4, Nf3, Be2/Bc4 or f3 and Be3) and keep it protected.', 'The 150 Attack: Be3, Qd2, f3 or Nf3 and a kingside storm with h4-h5.', 'Black\'s counter is ...c5 or ...e5: keep your pieces coordinated before opening the centre.'], themes: ['sacrifice', 'fork', 'pin'] },
  'alekhine-white': { fam: 'open', ideas: ['Black\'s knight is kicked around: use the space gained with e5, d4 and c4.', 'Keep the pawn chain protected; overextended pawns need support, not more pushes.', 'Watch for the ...d6 and ...Bg4 counters aimed at your centre.'], themes: ['fork', 'pin', 'hangingPiece'] },
  'e4-rare-white': { fam: 'open', ideas: ['Take the centre with e4 and d4 and develop normally: unusual replies do not change the plan.', 'Punish early queen and edge-pawn moves by developing with tempo.', 'Keep your king safe and wait for Black to over-extend.'], themes: ['hangingPiece', 'fork', 'pin'] },
  'london-rare': { fam: 'closed', ideas: ['Keep the London setup but adjust to ...c5, ...f5 or ...g6: know which move order works.', 'Break with c3 or e4 and keep the bishop on f4 protected.', 'Do not let Black take over the centre with ...c5 and ...Qb6 unanswered.'], themes: ['pin', 'discovered', 'fork'] },
  'english-rare': { fam: 'flank', ideas: ['Keep control of d5 and the centre whatever Black plays; adapt your pawn breaks.', 'Use the g2 bishop on the long diagonal against b7.', 'Strike with d4 or e4 once the structure tells you which side to open.'], themes: ['pin', 'fork', 'discovered'] },
  'anti-sicilian': { fam: 'semi', ideas: ['Against White\'s sidelines keep your ...d5 or ...e5 break ready.', 'Do not copy the main Sicilian: adjust to the early c3, Bb5 or f4 plans.', 'Trade your bad piece and keep the c-file ideas alive.'], themes: ['pin', 'fork', 'sacrifice'] },
  'french-sidelines': { fam: 'semi', ideas: ['Hit the centre with ...c5 and ...d5 as soon as your pieces are ready.', 'Develop the light-squared bishop actively where the line allows.', 'Watch for early pins and tactics on the e-file.'], themes: ['pin', 'fork', 'defensive'] },
  'caro-sidelines': { fam: 'semi', ideas: ['Meet White\'s sidelines with the usual ...d5 and a solid structure.', 'Bring the light-squared bishop out before ...e6.', 'Break with ...c5 or ...e5 when your pieces are ready.'], themes: ['pin', 'defensive', 'hangingPiece'] },
  'open-game-black': { fam: 'open', ideas: ['Meet each White idea with sound development and ...d5 or ...d6 at the right moment.', 'Keep the e5 pawn protected and your pieces coordinated.', 'Look for tactics on f2 and the e-file when White\'s king stays in the centre.'], themes: ['pin', 'fork', 'discovered'] },
  'd4-d5-sidelines': { fam: 'closed', ideas: ['Meet London and Colle setups with ...c5 and ...Nc6 to pressure d4.', 'Develop the light-squared bishop outside the chain before locking it in.', 'Break with ...c5 or ...e5 once your pieces are ready.'], themes: ['pin', 'discovered', 'fork'] },
  'd4-nf6-sidelines': { fam: 'indian', ideas: ['Against quiet systems take the centre with ...d5 or ...c5 and develop fast.', 'The Trompowsky bishop on g5 is a target: do not let it hit f6 for free.', 'Keep your pieces active and choose a central break early.'], themes: ['pin', 'fork', 'discovered'] },
  'flank-black': { fam: 'flank', ideas: ['Take the centre with pawns on e5 or d5 and develop with ease.', 'Challenge the long diagonal bishop and the c4 pawn with ...c5 and ...Nc6.', 'Break in the centre once your pieces are ready.'], themes: ['pin', 'fork', 'hangingPiece'] },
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

const mainLineCache = new Map();
/**
 * What the position at the end of this opening's main line is actually about (read from the board, so it is always true of the
 * line you drilled). The opening checklist items (castle, develop, connect rooks) are dropped: this is the middlegame view.
 */
export function mainLinePlans(course) {
  if (mainLineCache.has(course.id)) return mainLineCache.get(course.id);
  let out = [];
  try {
    const k = keyFive(course)[0];
    const sans = parseLine(course.lines[k.li].moves).map((x) => x.san);
    const ch = new Chess(); let n = 0;
    for (const s of sans) { if (n >= 24) break; try { ch.move(s); n++; } catch (e) { break; } }
    // read the plan for the side the player has (White courses: White; Black courses: Black)
    const sp = stagePlan(ch.fen(), course.side, { max: 8 });
    const keep = new Set(['worst-piece', 'bad-bishop', 'their-bad-bishop', 'outpost', 'keep-outpost', 'target-isolated', 'target-doubled', 'target-backward', 'break', 'prophylaxis-break', 'prophylaxis-outpost', 'file', 'double', 'seventh', 'bishop-pair', 'pawn-storm', 'attack-king', 'trade-down']);
    out = sp.plan.filter((p) => keep.has(p.id)).slice(0, 2).map((p) => ({ head: p.head, text: p.text }));
    out = out.map((p) => ({ ...p, plies: n }));
  } catch (e) { out = []; }
  mainLineCache.set(course.id, out);
  return out;
}

/** The middlegame content for one opening: three ideas, tactical themes for puzzles, lessons to study. */
export function middlegameFor(course) {
  const e = BY_ID[course.id] || {};
  const famId = e.fam || familyOf(course);
  const fam = FAMILY[famId] || FAMILY.open;
  const ideas = (e.ideas || fam.ideas).slice(0, 3);
  const themes = (e.themes || fam.themes).slice(0, 3);
  const lessons = (e.lessons || fam.lessons).map(([track, id]) => ({ track, id }));
  return { ideas, themes, lessons, family: famId };
}

/** Name and one-line summary of any lesson a prep item can point at. */
export function lessonInfo(track, id) {
  const pool = track === 'middlegames' ? [...FASTTRACK, ...MASTERCLASS, ...MIDDLEGAMES]
    : track === 'academy' ? ACADEMY : track === 'strategy' ? STRATEGY : track === 'tactics' ? TACTICS : track === 'endgames' ? ENDGAMES : [];
  const l = pool.find((x) => x.id === id);
  return l ? { name: l.name, summary: l.summary || '', time: l.time || '', icon: l.icon || '', exists: true } : { name: id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), summary: '', time: '', icon: '', exists: false };
}

/* ---------------------------------------------------------------- the endgames every tournament player needs */
// In priority order: Warm-up uses the first few, Quick the first five, Full all of them (every endgame lesson in the app).
export const ENDGAME_KEY = [
  { id: 'kq-mate', why: 'Never fail to mate with a queen: the clock is your only enemy.' },
  { id: 'kr-mate', why: 'The box method. Winning a rook ending starts here.' },
  { id: 'key-squares', why: 'Decides every king-and-pawn ending: reach the key squares and the pawn queens.' },
  { id: 'opp-hold', why: 'The opposition: the most useful single idea in pawn endings.' },
  { id: 'square-rule', why: 'Count whether a passed pawn can be caught, in two seconds.' },
  { id: 'lucena', why: 'The winning rook ending: build the bridge.' },
  { id: 'philidor', why: 'The drawing rook ending: keep the rook on the third rank.' },
  { id: 'rook-pawn', why: 'The rook pawn draws in many "winning" endings: know when.' },
  { id: 'two-rooks', why: 'The ladder: mate with two rooks in seconds, not minutes.' },
  { id: 'convert-rook', why: 'Convert a rook-against-pawns win without letting it slip.' },
  { id: 'bishop-hold', why: 'Same-coloured bishops: know the defence that saves half a point.' },
  { id: 'knight-hold', why: 'Knight endings: stay active, a passive knight loses.' },
];

/* ---------------------------------------------------------------- run sizes */
// `per` = Key variations of EACH opening in that size. `lines` is kept as the total for the usual three openings.
export const MODES = {
  warmup: { id: 'warmup', label: 'Warm-up', min: 10, per: 2, lines: 6, reps: 1, gym: 1, think: 1, puzzles: 3, lessons: 0, endgames: 2, blurb: 'Two Key variations of each opening, a different pair each time.' },
  quick: { id: 'quick', label: 'Quick', min: 25, per: 3, lines: 9, reps: 2, gym: 2, think: 2, puzzles: 6, lessons: 1, endgames: 5, blurb: 'Three Key variations of each opening: the weekly routine.' },
  full: { id: 'full', label: 'Full', min: 45, per: 5, lines: 15, reps: 3, gym: 3, think: 3, puzzles: 10, lessons: 3, endgames: ENDGAME_KEY.length, blurb: 'All five Key variations of every opening, shuffled, and every endgame.' },
};
export const STAGES = ['open', 'mid', 'end'];
export const STAGE_INFO = {
  open: { n: 1, label: 'Openings', slug: 'openings', sub: 'Your Key lines, drilled from memory until the moves come without thinking.' },
  mid: { n: 2, label: 'Middlegame', slug: 'middlegame', sub: 'The plans, positions and tactics your openings lead to.' },
  end: { n: 3, label: 'Endgames', slug: 'endgames', sub: 'The endings that decide tournament games, shuffled so you cannot predict the next one.' },
};
export const stageBySlug = (slug) => STAGES.find((s) => STAGE_INFO[s].slug === slug) || null;
export const stageHref = (stage) => `#/prep/${STAGE_INFO[stage].slug}`;

/* ---------------------------------------------------------------- saved state */
const blank = () => ({ picks: { w: [], b: [] }, date: null, log: {}, session: null, sessions: 0 });
const root = () => { const s = store.get(); if (!s.prep) s.prep = blank(); return s.prep; };
export const getPrep = () => root();
export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const upd = (fn) => { store.update((s) => { fn(s.prep || (s.prep = blank())); }); store.flush(); };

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
export function setPicks(side, ids) { upd((p) => { p.picks[side] = ids.slice(0, side === 'w' ? 1 : 2); }); }
export function setDate(d) { upd((p) => { p.date = d || null; }); }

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
/** All-time practice positions played per opening (the Middlegame Gym rounds started from prep). */
export const gymTotals = () => root().gym || {};
export function middlegameReadiness() {
  const list = tournamentList(); if (!list.length) return 0;
  const th = store.get().puzzles.themes || {};
  const totals = gymTotals();
  let sum = 0;
  for (const c of list) {
    const m = middlegameFor(c);
    const les = m.lessons.length ? m.lessons.filter((l) => lessonOf(l.track, l.id).done).length / m.lessons.length : 0;
    const acc = m.themes.map((t) => (th[t] && th[t].attempts >= 3 ? th[t].solved / th[t].attempts : 0));
    const pos = Math.min(1, ((totals[c.id] || {}).rounds || 0) / 5);
    sum += 0.35 * les + 0.35 * (acc.reduce((a, b) => a + b, 0) / Math.max(1, acc.length)) + 0.3 * pos;
  }
  return sum / list.length;
}
export const readiness = () => { const o = overallOpenings(), m = middlegameReadiness(), e = endgameReadiness(); return { openings: o, middlegame: m, endgame: e, total: 0.5 * o + 0.3 * m + 0.2 * e }; };

/* ---------------------------------------------------------------- today's session */
const puzzlesTotal = () => store.get().puzzles.attempts || 0;
/* ---------------------------------------------------------------- which variations this time */
// Each opening has its own shuffled "bag" of Key variations. A session draws `per` of them from every bag; a variation
// does not come back until all the others of that opening have had their turn, and each new cycle is reshuffled.
// `bags` is { courseId: [keys still to come in this cycle] }, `prev` the order dealt last time.
const shuffle = (list, rand) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export function drawFromBag(all, bag, n, rand = Math.random, prev = []) {
  const want = Math.min(n, all.length);
  let rest = (bag || []).filter((k) => all.includes(k));
  if (!rest.length) rest = shuffle(all, rand);
  const take = rest.splice(0, want);
  if (take.length < want) {
    // the cycle ran out mid-session: finish it, then start a fresh shuffle. The lines just used still belong to the
    // new cycle, but go to the back of it.
    const tail = take.slice();
    const fresh = shuffle(all.filter((k) => !tail.includes(k)), rand);
    take.push(...fresh.splice(0, want - tail.length));
    rest = [...fresh, ...shuffle(tail, rand)];
  }
  // never the exact same order twice in a row
  if (take.length > 1 && take.join(' ') === (prev || []).join(' ')) take.push(take.shift());
  return { take, rest };
}
/** Deal the variations for one session. Updates `bags` and `prev` in place. Returns [{course, key}] grouped by opening. */
export function dealLines(mode, list = tournamentList(), bags = {}, prev = {}, rand = Math.random) {
  const cfg = MODES[mode] || MODES.quick;
  const out = [];
  for (const c of list) {
    const all = keyFive(c).map((k) => k.key);
    const d = drawFromBag(all, bags[c.id], cfg.per, rand, prev[c.id]);
    bags[c.id] = d.rest; prev[c.id] = d.take;
    out.push(...d.take.map((key) => ({ course: c.id, key })));
  }
  return out;
}
/** Give today's session its variations for `mode` (once), and remember that they have had their turn. */
function deal(mode, fresh = false) {
  const list = tournamentList();
  if (!list.length || !MODES[mode]) return;
  upd((p) => {
    const ss = p.session; if (!ss) return;
    const deals = ss.deals || (ss.deals = {});
    const have = deals[mode];
    // keep what was dealt unless it no longer matches the openings you picked (or the size of a run changed)
    const fits = have && have.length && have.every((d) => list.some((c) => c.id === d.course))
      && list.every((c) => have.filter((d) => d.course === c.id).length === Math.min(MODES[mode].per, keyFive(c).length));
    if (!fresh && fits) return;
    deals[mode] = dealLines(mode, list, p.bags || (p.bags = {}), p.lastDeal || (p.lastDeal = {}));
  });
}
/** New variations right now (used when you have drilled the whole set and go again). */
export function redeal(mode = currentMode()) {
  ensureSession(mode);
  const start = Date.now();
  upd((p) => { p.session.openSince = start; for (const id of Object.keys(p.session.checks || {})) if (id.startsWith('open:')) delete p.session.checks[id]; if (p.session.done) p.session.done.open = false; });
  deal(mode, true);
}

const newSession = (mode, run) => ({ day: ymd(), start: Date.now(), mode, run: !!run, checks: {}, gym: {}, puz0: puzzlesTotal(), done: { open: false, mid: false, end: false } });

/** Today's session (null when there is none yet). A session is one day long: checklists start fresh every day. */
export function session() { const s = root().session; return s && s.day === ymd() ? s : null; }
export const isRun = () => { const s = session(); return !!(s && s.run); };
/** Start a Warm-up / Quick / Full run: a fresh checklist that walks through the three stages in order. */
export function startRun(mode) { const m = MODES[mode] ? mode : 'quick'; upd((p) => { p.session = newSession(m, true); }); deal(m, true); }
/** Open a stage on its own (no run): keeps today's session if there is one. */
export function ensureSession(mode = 'quick') {
  if (!session()) upd((p) => { p.session = newSession(MODES[mode] ? mode : 'quick', false); });
  deal(session().mode);
  return session();
}
export function setMode(mode) { if (!MODES[mode]) return; ensureSession(mode); upd((p) => { p.session.mode = mode; }); deal(mode); }
export const currentMode = (fallback = 'quick') => { const s = session(); return s && MODES[s.mode] ? s.mode : fallback; };
export function toggleCheck(id) { ensureSession(); upd((p) => { const c = p.session.checks || (p.session.checks = {}); if (c[id]) delete c[id]; else c[id] = 1; }); }
export function setStageDone(stage, on) { ensureSession(); upd((p) => { (p.session.done || (p.session.done = {}))[stage] = !!on; }); }
/** A Middlegame Gym round finished on one of your openings. */
export function recordGym(courseId, score = 0) {
  ensureSession();
  upd((p) => {
    const g = p.session.gym || (p.session.gym = {}); g[courseId] = (g[courseId] || 0) + 1;
    const t = p.gym || (p.gym = {}); const x = t[courseId] || (t[courseId] = { rounds: 0, perfect: 0 });
    x.rounds++; if (score >= 3) x.perfect++; x.last = Date.now();
  });
}
/** One position of "Think it through" finished during today's prep. */
export function recordThink() {
  ensureSession();
  upd((p) => { p.session.think = (p.session.think || 0) + 1; });
}
/** Called when a run (or the day's practice) is finished: remember it so the schedule can tell you when to come back. */
export function finishSession() {
  upd((p) => { const d = ymd(); p.log[d] = (p.log[d] || 0) + 1; p.sessions = (p.sessions || 0) + 1; p.last = Date.now(); if (p.session) { p.session.run = false; p.session.finished = Date.now(); } });
}
export function endRun() { upd((p) => { if (p.session) p.session.run = false; }); }
/** Practising the three stages on their own still counts: once all three are complete today, log the day once. */
export function maybeFinish(list = tournamentList()) {
  const ss = session();
  if (!ss || ss.run || ss.finished || !list.length) return false;
  if (!STAGES.every((s) => stageStatus(s, ss.mode, list).complete)) return false;
  finishSession();
  return true;
}

/* ---------------------------------------------------------------- the checklists */
const drilledSince = (courseId, key, start) => { const t = statOf(courseId, key); return !!(t && t.last && t.last >= start); };
const lessonFinishedSince = (track, id, start) => { const l = lessonOf(track, id); return !!(l.done && l.last && l.last >= start); };

/** Every lesson on the Middlegame page for these openings, each opening represented before any repeats. */
export function lessonsFor(list) {
  const per = list.map((c) => middlegameFor(c).lessons.map((l) => ({ ...l, course: c.id })));
  const out = [];
  for (let k = 0; per.some((x) => k < x.length); k++) for (const x of per) if (k < x.length && !out.some((o) => o.track === x[k].track && o.id === x[k].id)) out.push(x[k]);
  return out;
}
export const themesFor = (list) => [...new Set(list.flatMap((c) => middlegameFor(c).themes))];
export const endgamePool = (mode) => ENDGAME_KEY.slice(0, (MODES[mode] || MODES.quick).endgames).map((e) => e.id);

/** The drill link for a set of Key lines of one or more openings. */
export function drillHref(courseIds, keys, reps) {
  if (!keys.length) return null;
  return `#/repertoire/drill?mode=repeat&c=${courseIds.join(',')}&line=${keys.join(',')}&reps=${reps}&from=prep`;
}

/**
 * The items of one stage for a run size. Each item: { id, group, label, sub, auto, manual, checked, required, href, need, have, ... }
 * `auto` = the app saw you do it; `manual` = you ticked it. checked = auto || manual.
 */
export function stageItems(stage, mode = currentMode(), list = tournamentList()) {
  const cfg = MODES[mode] || MODES.quick;
  const ss = session();
  const start = ss ? ss.start : Infinity;
  const checks = (ss && ss.checks) || {};
  const items = [];
  const push = (it) => { it.manual = !!checks[it.id]; it.checked = !!(it.auto || it.manual); it.stage = stage; items.push(it); };
  if (stage === 'open') {
    // with no session yet this is only a preview (the real, shuffled deal happens when the session starts)
    const dealt = (ss && ss.deals && ss.deals[mode] && ss.deals[mode].length) ? ss.deals[mode] : list.flatMap((c) => keyFive(c).slice(0, cfg.per).map((k) => ({ course: c.id, key: k.key })));
    const since = (ss && ss.openSince) || start;
    for (const c of list) {
      for (const d of dealt.filter((x) => x.course === c.id)) {
        const k = keyFive(c).find((x) => x.key === d.key);
        if (k) push({ id: `open:${c.id}:${k.key}`, group: c.id, course: c, label: k.label, sub: k.why, key: k.key, rank: k.rank, role: k.role, required: true, auto: !!ss && drilledSince(c.id, k.key, since) });
      }
    }
  } else if (stage === 'mid') {
    // first the thinking routine itself (where you get stuck), then drills, tactics and lessons
    const thought = (ss && ss.think) || 0, needT = cfg.think || 1;
    push({ id: 'think', group: 'thinking', label: `Think it through: ${needT} position${needT === 1 ? '' : 's'}`, sub: 'Threat check, plan, candidates, choice: the routine for positions with no tactic, on positions from your own games first.', need: needT, have: thought, required: true, auto: thought >= needT, href: '#/learn/middlegames/think?from=prep' });
    const have = (ss && ss.gym) || {};
    for (const c of list) {
      const n = have[c.id] || 0;
      push({ id: `gym:${c.id}`, group: 'positions', course: c, label: `${c.name}: ${cfg.gym} middlegame drill${cfg.gym === 1 ? '' : 's'}`, sub: 'Positions past your opening lines: threats, safety, best moves and plans.', need: cfg.gym, have: n, required: true, auto: n >= cfg.gym, href: `#/learn/middlegames/gym?c=${c.id}&from=prep` });
    }
    const themes = themesFor(list);
    const puz = Math.max(0, puzzlesTotal() - (ss ? ss.puz0 : puzzlesTotal()));
    push({ id: 'puz', group: 'tactics', label: `Solve ${cfg.puzzles} tactics from your openings`, sub: 'Puzzles on the themes your openings produce: ' + themes.join(', ') + '.', need: cfg.puzzles, have: puz, themes, required: true, auto: !!ss && puz >= cfg.puzzles, href: `#/train/puzzles?theme=${themes.join(',')}&n=${Math.max(3, cfg.puzzles - puz)}&from=prep` });
    lessonsFor(list).forEach((l, i) => {
      const info = lessonInfo(l.track, l.id);
      push({ id: `les:${l.track}/${l.id}`, group: 'lessons', label: info.name, sub: info.summary, track: l.track, lessonId: l.id, time: info.time, required: i < cfg.lessons, auto: !!ss && lessonFinishedSince(l.track, l.id, start), done: !!lessonOf(l.track, l.id).done, href: `#/learn/${l.track}/${l.id}`, course: courseById(l.course) });
    });
  } else if (stage === 'end') {
    for (const id of endgamePool(mode)) {
      const info = lessonInfo('endgames', id); const why = (ENDGAME_KEY.find((e) => e.id === id) || {}).why || '';
      push({ id: `end:${id}`, group: 'endgames', label: info.name, sub: why, lessonId: id, required: true, auto: !!ss && lessonFinishedSince('endgames', id, start), done: !!lessonOf('endgames', id).done, href: `#/learn/endgames/${id}` });
    }
  }
  return items;
}

/** Progress of one stage: { items, required, done, total, complete, manualDone }. */
export function stageStatus(stage, mode = currentMode(), list = tournamentList()) {
  const items = stageItems(stage, mode, list);
  const req = items.filter((i) => i.required);
  const done = req.filter((i) => i.checked).length;
  const ss = session();
  const manualDone = !!(ss && ss.done && ss.done[stage]);
  const complete = manualDone || (req.length > 0 && done === req.length);
  return { stage, items, required: req.length, done, total: items.length, complete, manualDone, pct: req.length ? done / req.length : manualDone ? 1 : 0 };
}
/** Where a run stands: which stages are done and which comes next. */
export function runStatus(list = tournamentList()) {
  const ss = session();
  if (!ss || !ss.run) return null;
  const stages = STAGES.map((s) => stageStatus(s, ss.mode, list));
  const next = stages.find((x) => !x.complete);
  return { mode: ss.mode, stages, next: next ? next.stage : null, complete: !next };
}
/** The stage after this one in a run (null after the last). */
export const nextStage = (stage) => STAGES[STAGES.indexOf(stage) + 1] || null;

/** Link that drills the given opening lines (default: every unticked Key line of this run size). */
export function openingsDrillLink(mode = currentMode(), list = tournamentList(), onlyUnchecked = true) {
  const cfg = MODES[mode] || MODES.quick;
  let items = stageItems('open', mode, list);
  if (onlyUnchecked && items.some((i) => !i.checked)) items = items.filter((i) => !i.checked);
  const ids = [...new Set(items.map((i) => i.course.id))];
  return drillHref(ids, items.map((i) => i.key), cfg.reps);
}
/* ---------------------------------------------------------------- one button per stage */
// Each stage page has ONE start button. Behind it the stage is a short list of "flow steps" played one after another:
//   Openings   : one drill of every Key line of the run size
//   Middlegame : practice positions from all your openings, then the tactics, then the required lessons
//   Endgames   : one shuffle of every endgame of the run size
// A step ends on a "Continue" button that returns to the stage page with ?go=<step id>; the page then jumps straight into the next
// step that is not finished yet. (If the step it came from is still unfinished the page just shows itself, so Back can never loop.)
const FLOW = '&from=prep&flow=1';
/** The steps of one stage: [{ id, label, sub, href, checked }]. `href` always opens the step (even a finished one, to do it again). */
export function flowSteps(stage, mode = currentMode(), list = tournamentList()) {
  const cfg = MODES[mode] || MODES.quick;
  const items = stageItems(stage, mode, list);
  const steps = [];
  if (stage === 'open') {
    const left = items.filter((i) => !i.checked);
    const use = left.length ? left : items;
    const href = drillHref([...new Set(use.map((i) => i.course.id))], use.map((i) => i.key), cfg.reps);
    if (href) steps.push({ id: 'open', label: 'Drill your Key lines', sub: `${plural(use.length, 'line')}, ${cfg.reps} time${cfg.reps === 1 ? '' : 's'} each`, href: href + '&flow=1', checked: !left.length });
  } else if (stage === 'mid') {
    const think = items.find((i) => i.id === 'think');
    if (think) steps.push({ id: 'think', label: 'Think it through', sub: plural(Math.max(1, think.need - Math.min(think.have, think.need)), 'position'), href: `#/learn/middlegames/think?goal=${Math.max(1, think.need - Math.min(think.have, think.need))}${FLOW}`, checked: think.checked });
    const gymItems = items.filter((i) => i.group === 'positions');
    if (gymItems.length) {
      const left = gymItems.filter((i) => !i.checked);
      const use = left.length ? left : gymItems;
      const goal = use.reduce((a, i) => a + Math.max(1, i.need - Math.min(i.have, i.need)), 0);
      steps.push({ id: 'gym', label: 'Middlegame drills from your openings', sub: `${plural(goal, 'drill')}`, href: `#/learn/middlegames/gym?c=${use.map((i) => i.course.id).join(',')}${FLOW}&goal=${goal}`, checked: !left.length });
    }
    const puz = items.find((i) => i.id === 'puz');
    if (puz) steps.push({ id: 'puz', label: 'Tactics from your openings', sub: `${plural(puz.need, 'puzzle')}`, href: puz.href + '&flow=1', checked: puz.checked });
    for (const l of items.filter((i) => i.group === 'lessons' && i.required)) steps.push({ id: l.id, label: l.label, sub: 'Lesson', href: `${l.href}?flow=1&from=prep`, checked: l.checked });
  } else if (stage === 'end') {
    const left = items.filter((i) => !i.checked);
    const ids = (left.length ? left : items).map((i) => i.lessonId);
    steps.push({ id: 'end', label: 'Shuffle your endgames', sub: plural(ids.length, 'endgame'), href: shuffleHref(ids) + '&flow=1', checked: !left.length });
  }
  return steps;
}
/** The first step of a stage that is not finished (null when the stage is done). */
export const nextFlowStep = (stage, mode, list) => flowSteps(stage, mode, list).find((x) => !x.checked) || null;
/** Where the stage's one big button goes: the next unfinished step, or the first step again when everything is ticked. */
export function stageStartHref(stage, mode, list) {
  const steps = flowSteps(stage, mode, list);
  const s = steps.find((x) => !x.checked) || steps[0];
  return s ? s.href : null;
}
/** The stage page URL that continues a run after `stepId` is finished. */
export const continueHref = (stage, stepId) => `${stageHref(stage)}?go=${encodeURIComponent(stepId)}`;
/** What a run size contains for one stage, in one line. */
export function stageContents(stage, mode, list) {
  const c = MODES[mode] || MODES.quick;
  const n = list.length;
  if (stage === 'open') return `${plural(Math.min(c.per, 5) * n, 'Key line')} (${Math.min(c.per, 5)} per opening), ${c.reps} time${c.reps === 1 ? '' : 's'} each`;
  if (stage === 'mid') return [plural(c.think || 1, 'thinking position'), plural(c.gym * n, 'middlegame drill'), plural(c.puzzles, 'tactic'), c.lessons ? plural(c.lessons, 'lesson') : null].filter(Boolean).join(' · ');
  return plural(c.endgames, 'endgame');
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Endgame ids still to do in this run size (all of them once everything is ticked), for the shuffle. */
export function endgamesToShuffle(mode = currentMode(), list = tournamentList()) {
  const items = stageItems('end', mode, list);
  const left = items.filter((i) => !i.checked).map((i) => i.lessonId);
  return left.length ? left : items.map((i) => i.lessonId);
}
export const shuffleHref = (ids, from = 'prep') => `#/learn/endgames/shuffle?ids=${ids.join(',')}${from ? `&from=${from}` : ''}`;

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
  if (left === 0) return { kind: 'warmup', title: 'Tournament day: 10-minute warm-up', text: 'Do not learn anything new today. Replay your Key 5, solve a few easy tactics and go.', mode: 'warmup', left };
  if (left === 1) return { kind: 'light', title: 'Tomorrow: a light review', text: 'Run through your Key 5 once and stop. Sleep is worth more than another line.', mode: 'warmup', left };
  if (left != null && left <= 3) return { kind: 'sharp', title: `${left} days to go: sharpen`, text: 'A quick session every day: Key 5 on repeat plus a few tactics from your openings.', mode: gap(1) ? 'quick' : 'warmup', left };
  if (left != null && left <= 10) return { kind: 'build', title: `${left} days to go: full prep every other day`, text: 'Cover all three stages. Fix the weakest line each time.', mode: gap(2) ? 'full' : 'quick', left };
  if (left != null) return { kind: 'early', title: `${left} days to go: learn first, polish later`, text: 'Learn the Key 5 of each opening, then the middlegame ideas. One full prep every three days is plenty.', mode: gap(3) ? 'full' : 'quick', left };
  if (since == null) return { kind: 'first', title: 'Your first tournament prep', text: 'Pick your openings, then start a run. Come back every week, and every other day before an event.', mode: 'full', left: null };
  if (since >= 14) return { kind: 'stale', title: 'Time for a refresher', text: `It has been ${since} days since your last prep. A quick pass keeps your lines sharp.`, mode: 'quick', left: null };
  if (since >= 7) return { kind: 'due', title: 'Weekly prep is due', text: 'One quick pass this week keeps everything in your memory.', mode: 'quick', left: null };
  return { kind: 'ok', title: 'You are on schedule', text: `Last prep ${since === 0 ? 'today' : since + ' day' + (since === 1 ? '' : 's') + ' ago'}. Come back in a few days, or set your tournament date for a countdown plan.`, mode: 'quick', left: null };
}

/** Keys of every Key-5 line of the tournament openings, for a single drill link. */
export function drillLinks(mode = 'full') {
  const list = tournamentList();
  const keys = list.flatMap((c) => keyFive(c).map((k) => k.key));
  const reps = (MODES[mode] || MODES.full).reps;
  if (!list.length) return null;
  return `#/repertoire/drill?mode=repeat&c=${list.map((c) => c.id).join(',')}&line=${keys.join(',')}&reps=${reps}&from=prep`;
}
export { OPENINGS };
