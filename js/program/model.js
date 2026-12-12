// The coaching model: the skills the program measures, how a rating is estimated from answers, and the road from 0 to 2800+.
// Pure (no DOM, no storage) so it is tested in Node (tests/program.test.mjs).

/** Every skill the program measures and trains. `masters` are the players whose games and rules are used for it. */
export const SKILLS = [
  { id: 'safety', name: 'Board safety', short: 'Safety', weight: 0.17, masters: ['petrosian', 'lasker'], themes: ['hangingPiece'],
    what: 'Seeing what can be taken before you move.', habit: 'Before every move: what are their checks, captures and threats after it?',
    lessons: [['tactics', 'hanging-pieces'], ['basics', 'values']] },
  { id: 'tactics', name: 'Tactical vision', short: 'Tactics', weight: 0.17, masters: ['morphy', 'anderssen', 'polgar'], themes: ['fork', 'pin', 'skewer', 'discovered', 'mate', 'mateIn1'],
    what: 'Spotting forks, pins, skewers and mating patterns.', habit: 'Look at every check, then every capture, then every threat.',
    lessons: [['tactics', 'forks'], ['tactics', 'pins'], ['tactics', 'skewers'], ['tactics', 'discovered']] },
  { id: 'calculation', name: 'Calculation', short: 'Calculation', weight: 0.15, masters: ['alekhine', 'kasparov', 'anand'], themes: ['mateIn2', 'mateIn3', 'promotion'],
    what: 'Working several moves ahead without moving the pieces.', habit: 'Name two or three candidate moves, then follow each forcing line to a quiet position.',
    lessons: [['strategy', 'candidate-moves']] },
  { id: 'attack', name: 'Attack and initiative', short: 'Attack', weight: 0.08, masters: ['tal', 'kasparov', 'spassky'], themes: ['sacrifice'],
    what: 'Building pressure on the king and keeping the move that asks questions.', habit: 'Count attackers against defenders before you sacrifice.',
    lessons: [['middlegames', 'attack-king'], ['strategy', 'initiative']] },
  { id: 'defence', name: 'Defence and prevention', short: 'Defence', weight: 0.09, masters: ['petrosian', 'korchnoi', 'karpov'], themes: ['defensive'],
    what: 'Stopping their idea before it starts and holding bad positions.', habit: 'Ask what they would play if it were their move again.',
    lessons: [['strategy', 'prophylaxis'], ['middlegames', 'defend-king']] },
  { id: 'positional', name: 'Positional judgement', short: 'Positional', weight: 0.12, masters: ['karpov', 'capablanca', 'nimzowitsch', 'botvinnik'], themes: [],
    what: 'Quiet moves: outposts, weak squares, pawn structure, your worst piece.', habit: 'When nothing is forcing, improve your worst piece.',
    lessons: [['strategy', 'outposts'], ['strategy', 'pawn-structure'], ['strategy', 'open-files']] },
  { id: 'openings', name: 'Opening play', short: 'Openings', weight: 0.06, masters: ['morphy', 'kasparov', 'caruana'], themes: [],
    what: 'Centre, development, king safety and knowing your lines.', habit: 'Centre, develop, castle, connect the rooks.',
    lessons: [['openings', 'principles']] },
  { id: 'conversion', name: 'Converting advantages', short: 'Converting', weight: 0.05, masters: ['carlsen', 'capablanca', 'fischer'], themes: [],
    what: 'Turning a better position into a win without letting them back in.', habit: 'When ahead, remove counterplay first and trade pieces, not pawns.',
    lessons: [['strategy', 'converting'], ['endgames', 'convert-rook']] },
  { id: 'endgame', name: 'Endgame technique', short: 'Endgames', weight: 0.11, masters: ['carlsen', 'rubinstein', 'smyslov', 'capablanca'], themes: [],
    what: 'King activity, passed pawns and the key theoretical positions.', habit: 'Activate the king and count the pawn race before pushing.',
    lessons: [['endgames', 'key-squares'], ['endgames', 'opp-hold'], ['endgames', 'lucena'], ['endgames', 'philidor']] },
];
export const skillById = (id) => SKILLS.find((s) => s.id === id);

/* ------------------------------------------------------------ rating estimate */
// Each skill holds {mu, sd, n}: the estimated level and how sure we are. An answer to an item of difficulty b updates it with
// Bayes' rule on a grid, using a logistic (Elo-shaped) chance of success with a guessing floor and a small slip rate.
export const MIN_MU = 0, MAX_MU = 3100;
export const freshSkill = (mu = 800, sd = 450) => ({ mu, sd, n: 0 });
export const chanceOfSuccess = (theta, b, guess = 0.03) => guess + (0.97 - guess) / (1 + Math.pow(10, (b - theta) / 400));

export function updateSkill(skill, difficulty, score, { guess = 0.03, weight = 1 } = {}) {
  const y = Math.max(0, Math.min(1, score));
  let z = 0, m = 0, m2 = 0;
  for (let t = MIN_MU; t <= MAX_MU; t += 20) {
    const d = (t - skill.mu) / skill.sd;
    const p = chanceOfSuccess(t, difficulty, guess);
    const post = Math.exp(-0.5 * d * d) * Math.pow(Math.pow(p, y) * Math.pow(1 - p, 1 - y), weight);
    z += post; m += post * t; m2 += post * t * t;
  }
  if (!z) return { ...skill, n: skill.n + 1 };
  const mu = m / z;
  // a little drift is added back so the estimate can still move as you improve
  const sd = Math.sqrt(Math.max(0, m2 / z - mu * mu) + 20 * 20);
  return { mu: Math.round(mu), sd: Math.max(70, Math.round(sd)), n: skill.n + 1 };
}

/**
 * The overall estimate. `test` items are positions where you know there is something to find, which flatters the player a
 * little compared with a real game, so a small correction is applied; rated games against the app's opponents pull the number
 * toward how you actually play.
 */
export const TEST_OFFSET = 100;
export function overallEstimate(skills, games = null) {
  let w = 0, mu = 0, v = 0;
  for (const s of SKILLS) {
    const k = skills[s.id];
    if (!k || !k.n) continue;
    w += s.weight; mu += s.weight * k.mu; v += (s.weight * k.sd) ** 2;
  }
  if (!w) return null;
  let rating = Math.max(100, mu / w - TEST_OFFSET);
  let sd = Math.sqrt(v) / w + 90;
  if (games && games.count >= 3) {
    const share = Math.min(0.45, games.count / 30);
    rating = rating * (1 - share) + games.rating * share;
    sd *= 1 - share / 3;
  }
  return { rating: Math.round(rating / 10) * 10, range: Math.max(80, Math.round(sd / 10) * 10) };
}
export const showRating = (r) => (r >= 2600 ? '2600+' : String(Math.round(r)));

/** Skills from weakest to strongest (unmeasured ones count as slightly below average). */
export function rankSkills(skills) {
  const measured = SKILLS.map((s) => skills[s.id]).filter((k) => k && k.n);
  const avg = measured.length ? measured.reduce((a, k) => a + k.mu, 0) / measured.length : 800;
  return SKILLS.map((s) => {
    const k = skills[s.id] || freshSkill(avg - 50);
    return { ...s, mu: k.n ? k.mu : Math.round(avg - 50), sd: k.sd, n: k.n || 0, gap: Math.round((k.n ? k.mu : avg - 50) - avg) };
  }).sort((a, b) => a.gap - b.gap || b.weight - a.weight);
}

/* ------------------------------------------------------------ the road */
// `floor` = the rating where the stage begins. Each stage: what matters, whose games to study, which bot to spar with,
// and the lessons that belong to it. A stage is passed when the overall estimate reaches the next floor, no skill lags far
// behind, and you have beaten the sparring opponent.
export const STAGES = [
  { floor: 0, name: 'First steps', goal: 'Know how everything moves and stop giving pieces away.', focus: ['safety', 'openings', 'tactics'], masters: ['morphy'], bot: 1,
    routine: 'Short sessions. One safety drill, one lesson, one slow game.', lessons: [['basics', 'values'], ['basics', 'checkmate'], ['basics', 'golden-develop'], ['basics', 'golden-center']] },
  { floor: 600, name: 'Beginner', goal: 'Win loose pieces and mate with queen and rook.', focus: ['safety', 'tactics', 'openings'], masters: ['morphy', 'anderssen'], bot: 2,
    routine: 'Daily tactics, then a game where you run the blunder check on every move.', lessons: [['basics', 'castling'], ['tactics', 'forks'], ['endgames', 'kq-mate'], ['endgames', 'kr-mate']] },
  { floor: 900, name: 'Improver', goal: 'See two-move tactics and finish developing every game.', focus: ['tactics', 'safety', 'endgame'], masters: ['morphy', 'tarrasch'], bot: 3,
    routine: 'Tactics every day, one opening as White and one against each of e4 and d4.', lessons: [['tactics', 'pins'], ['tactics', 'skewers'], ['tactics', 'back-rank'], ['endgames', 'square-rule']] },
  { floor: 1200, name: 'Club player', goal: 'Calculate candidate moves and play with a plan.', focus: ['calculation', 'tactics', 'positional', 'endgame'], masters: ['capablanca', 'tal'], bot: 4,
    routine: 'Think-first drills, annotate your own games before the engine does.', lessons: [['strategy', 'candidate-moves'], ['strategy', 'piece-activity'], ['endgames', 'key-squares'], ['endgames', 'opp-hold']] },
  { floor: 1500, name: 'Strong club player', goal: 'Understand pawn structures and the key rook endings.', focus: ['positional', 'calculation', 'endgame', 'defence'], masters: ['rubinstein', 'botvinnik', 'petrosian'], bot: 6,
    routine: 'One long game a week, reviewed in full. Drill your repertoire with spaced repetition.', lessons: [['strategy', 'pawn-structure'], ['strategy', 'outposts'], ['endgames', 'lucena'], ['endgames', 'philidor']] },
  { floor: 1800, name: 'Expert', goal: 'Prevent their play, take the initiative, convert small edges.', focus: ['defence', 'attack', 'conversion', 'calculation'], masters: ['karpov', 'kasparov', 'fischer'], bot: 7,
    routine: 'Play out winning and worse positions against the engine. Deepen your openings to move 12.', lessons: [['strategy', 'prophylaxis'], ['strategy', 'initiative'], ['strategy', 'converting'], ['strategy', 'weak-squares']] },
  { floor: 2100, name: 'Master track', goal: 'Precise calculation and deep preparation.', focus: ['calculation', 'positional', 'openings', 'conversion'], masters: ['kasparov', 'carlsen', 'anand'], bot: 9,
    routine: 'Calculation without moving pieces, opening files of your own, serious sparring.', lessons: [['endgames', 'convert-rook'], ['strategy', 'planning']] },
  { floor: 2400, name: 'Toward 2800', goal: 'Universal chess: no weak phase, and grind every edge.', focus: ['calculation', 'endgame', 'conversion', 'openings'], masters: ['carlsen', 'kasparov', 'caruana'], bot: 10,
    routine: 'Full strength sparring, long analysis of every loss, over-the-board tournaments and a human coach.', lessons: [] },
];
export function stageFor(rating) {
  let i = 0;
  STAGES.forEach((s, k) => { if (rating >= s.floor) i = k; });
  const next = STAGES[i + 1] || null;
  const cur = STAGES[i];
  return { ...cur, index: i, next, progress: next ? Math.max(0, Math.min(1, (rating - cur.floor) / (next.floor - cur.floor))) : 1 };
}
/** What still stands between you and the next stage. */
export function gate(skills, rating, botBeaten) {
  const st = stageFor(rating);
  if (!st.next) return [];
  const low = st.focus.map(skillById).filter((s) => !skills[s.id] || !skills[s.id].n || skills[s.id].mu < st.next.floor - 100);
  return [
    { done: false, text: `Overall estimate ${rating} of ${st.next.floor}` },
    { done: !low.length, text: low.length ? `Lift ${low.map((s) => s.short.toLowerCase()).join(', ')} to about ${st.next.floor}` : 'Focus skills are level with the next stage' },
    { done: botBeaten >= st.bot, text: `Beat the level ${st.bot} opponent in Play with Coach` },
  ];
}
