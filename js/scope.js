// SCOPE: the pure (DOM-free, engine-free) half of the SCOPE trainer. Tested in tests/scope.test.mjs.
//
// CCTA tells you WHICH moves to look at. SCOPE tells you WHAT to look for, in the order strong players do it:
//   S  Safety       Is my king safe, are my pieces safe? What are they threatening?
//   C  CCTA         Every check, capture and threat, then piece activity. This is where forks, pins, skewers,
//                   discoveries, removing the defender and trapped pieces come from.
//   O  Objective    No tactic? Pick a target: a weak pawn, a square, a file or the king.
//                   In endgames two more questions: can my king get more active? can I make a passed pawn?
//   P  Piece        Improve your worst piece, or prepare a pawn break toward the target.
//   E  Enemy reply  Before you let go of the piece: what is their best answer?
//
// This module builds the questions and the answers from the board (and grades them against the engine's moves the
// screen passes in), keeps the record, and runs the course: five stages from about 1200 to 2000.
import { Chess } from '../vendor/chess.js';
import { checksIn, capturesIn, threatsIn, leastActive } from './ccta.js';
import { moveInsight, hangingPieces } from './insight.js';
import { analyzePosition, attacksFrom, moveIdeas, routeFor, pawnBreaksFor, listSquares } from './ideas.js';
import { moveFeatures, NAMES, VAL } from './themes.js';
import { see } from './see.js';

const opp = (c) => (c === 'w' ? 'b' : 'w');
const FILES = 'abcdefgh';
const fOf = (s) => FILES.indexOf(s[0]);
const rOf = (s) => +s[1] - 1;
const rel = (color, s) => (color === 'w' ? rOf(s) : 7 - rOf(s));
const centrality = (s) => 3.5 - Math.max(Math.abs(fOf(s) - 3.5), Math.abs(rOf(s) - 3.5));
const uciOf = (m) => m.from + m.to + (m.promotion || '');
const safeChess = (fen) => { try { return new Chess(fen); } catch (e) { return null; } };
const nm = (t) => NAMES[t] || 'piece';

/* ------------------------------------------------------------------ the method */

export const LETTERS = ['safety', 'ccta', 'objective', 'piece', 'enemy'];

export const SCOPE = {
  safety: {
    letter: 'S', name: 'Safety', short: 'Is my king safe, are my pieces safe? What are they threatening?',
    why: 'Most games between 1200 and 1600 are decided by a piece left loose or a threat nobody looked at. Strong players are not better at finding brilliant moves first; they are better at never skipping this question.',
    how: ['Look at their last move: what does it attack, what line did it open, what does it threaten next?', 'Count every one of your pieces that is attacked: is it defended as many times as it is attacked, and by cheaper pieces?', 'Check your king: open files or diagonals toward it, a back rank with no escape square, checks they can give.', 'Ask: if it were their move right now, what would they play?'],
    trap: 'Seeing their threat and then forgetting it because your own idea looks exciting.',
    master: 'Anatoly Karpov and Tigran Petrosian built whole careers on this question: their first thought was what the opponent wanted, and their moves often stopped it before it started (prophylaxis).',
  },
  ccta: {
    letter: 'C', name: 'CCTA', short: 'Every check, every capture, every threat, then piece activity.',
    why: 'Tactics do not appear because you are talented; they appear because you looked at every forcing move. Forks, pins, skewers, discoveries, removing the defender and trapped pieces are all found by this scan.',
    how: ['Checks first, even silly ones. Most mating ideas and many forks start with a check.', 'Then every capture, and count it: what do you take, what do they take back?', 'Then threats: moves that attack something undefended, attack a piece with a cheaper one, or threaten mate.', 'Then activity: which piece is doing the least?', 'When a forcing move fails, ask why: often removing one defender or adding one attacker makes it work.'],
    trap: 'Stopping at the first forcing move that looks good and not checking the others, or skipping checks that "cannot work".',
    master: 'Alexander Alekhine was famous for attacks built on long forcing lines; the habit behind them is the same scan you run here, done on every move.',
  },
  objective: {
    letter: 'O', name: 'Objective', short: 'No tactic? Pick a target: a weak pawn, a square, a file or the king.',
    why: 'This is where club players get stuck: no tactic, so they make a "normal" move with no point. A target turns a quiet position into a plan: every move after that either attacks the target or prepares to.',
    how: ['Weak pawns: isolated, backward or doubled pawns that cannot be defended by another pawn.', 'Squares: an outpost in their half that no enemy pawn can ever attack, especially for a knight.', 'Files: an open or half-open file for your rooks, and the 7th rank behind it.', 'The king: their king if it is exposed or the shield is broken.', 'Endgames: two extra questions. Can my king get more active? Can I make a passed pawn?'],
    trap: 'Choosing a target the opponent can defend easily, or attacking where you have fewer pieces than they have defenders.',
    master: 'José Raúl Capablanca and Magnus Carlsen are known for winning "equal" positions this way: pick one small target, bring everything to it, and keep pressing until something gives.',
    endgame: ['Can my king get more active?', 'Can I make a passed pawn?'],
  },
  piece: {
    letter: 'P', name: 'Piece', short: 'Improve your worst piece, or prepare a pawn break toward the target.',
    why: 'An attack with four pieces beats a defence with three. Before you strike, the piece doing the least has to join, or a pawn break has to open the line your pieces need.',
    how: ['Find the piece doing the least: a bishop blocked by its own pawns, a knight on the rim, a rook with no open file.', 'Find a better square for it, close to the target, and the route to get there.', 'If the pieces are ready, look for the pawn break that opens lines toward the target.', 'One improving move at a time. Ask after each one whether the target is now attacked more often than it is defended.'],
    trap: 'Moving the same good piece again while a bad one sits at home.',
    master: 'Grandmasters talk about "the worst piece" constantly. Carlsen in particular will spend several moves rerouting one piece before doing anything else.',
  },
  enemy: {
    letter: 'E', name: 'Enemy reply', short: 'Before you let go of the piece: what is their best answer?',
    why: 'This is the blunder check. Your move changes the position, so their checks, captures and threats change too. Most "I did not see that" moments come from skipping this one question.',
    how: ['Put the move on the board in your head. Now run their CCTA: their checks, their captures, their threats.', 'Which of your pieces did your move leave loose? What did the moved piece stop defending?', 'Do not assume the reply you want. Assume their best reply.', 'If their best reply is bad for you, go back and choose another candidate. That is the whole point of the question.'],
    trap: 'Checking the reply you hope for instead of the reply that hurts.',
    master: 'Strong players calculate the opponent\'s best answer, not the one they hope for. It is the reason a 2000 player rarely loses a piece in one move.',
  },
};

/** Mistake tags from your games, mapped to the SCOPE letter that would have caught them. */
export const TAG_LETTER = {
  'hung-piece': 'safety', 'king-safety': 'safety',
  'missed-mate': 'ccta', 'missed-fork': 'ccta', 'missed-pin': 'ccta', 'missed-skewer': 'ccta', 'missed-discovered': 'ccta', 'missed-capture': 'ccta',
  'allowed-mate': 'enemy', 'allowed-tactic': 'enemy', 'bad-sacrifice': 'enemy',
  positional: 'objective', 'endgame-technique': 'objective', conversion: 'objective', 'opening-principles': 'piece',
};

/** Is this an endgame for SCOPE's purposes (queens off or little material)? */
export function isEndgame(fen) {
  try { const A = analyzePosition(fen); return A.phase === 'endgame' || (!A.queens && A.np.total <= 30); } catch (e) { return false; }
}

/* ------------------------------------------------------------------ S: safety */

/** What is in danger for the side to move: pieces they can win now, a mate threat, and plain-language notes. */
export function safetyFacts(fen) {
  const t = threatsIn(fen);
  return { loose: t.squares, pieces: t.pieces, mate: !!t.mate, notes: t.notes };
}

/** Grade the tapped squares against the truly loose pieces (exact set; "none" when nothing is loose). */
export function gradeLoose(picked, loose) {
  const p = new Set(picked), l = new Set(loose);
  const missed = [...l].filter((x) => !p.has(x)), extra = [...p].filter((x) => !l.has(x));
  return { ok: !missed.length && !extra.length, missed, extra };
}

/* ------------------------------------------------------------------ C: CCTA, with the tactic names */

const MOTIF = { fork: 'fork', pin: 'pin', skewer: 'skewer', discovered: 'discovered attack', mate: 'mate', smothered: 'smothered mate', promotion: 'promotion', sacrifice: 'sacrifice' };

/** Can the piece on `sq` (side to move owns it) escape? True when every move it has loses it. */
export function isTrapped(fen, sq) {
  const ch = safeChess(fen);
  if (!ch) return false;
  const p = ch.get(sq);
  if (!p || p.type === 'p' || p.type === 'k' || p.color !== ch.turn()) return false;
  const mover = p.color, enemy = opp(mover);
  let stays = 0;
  try { stays = see(fen, sq, enemy); } catch (e) { stays = 0; }
  if (stays <= 0) return false;
  for (const m of ch.moves({ square: sq, verbose: true })) {
    const c2 = new Chess(fen); c2.move(m.san);
    let lost = 0; try { lost = see(c2.fen(), m.to, enemy); } catch (e) { lost = 0; }
    if (lost - (m.captured ? VAL[m.captured] : 0) <= 0) return false;
  }
  return true;
}

/** The tactical motifs a move uses, in words ("fork", "pin", "removing the defender", "trapped piece" ...). */
export function motifsOf(fen, uci) {
  const out = [];
  let f = null;
  try { f = moveFeatures(fen, uci); } catch (e) { f = null; }
  if (f) for (const t of f.themes) if (MOTIF[t] && !out.includes(MOTIF[t])) out.push(MOTIF[t]);
  const ch = safeChess(fen);
  if (!ch) return out;
  const me = ch.turn(), them = opp(me);
  let mv; try { mv = ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { mv = null; }
  if (!mv) return out;
  const after = ch.fen();
  // removing the defender: the capture (or check) leaves another of their pieces loose that was safe before
  if (mv.captured || mv.san.includes('+')) {
    const before = new Set(hangingPieces(fen, them).map((x) => x.square));
    const now = hangingPieces(after, them).filter((x) => x.square !== mv.to && !before.has(x.square) && x.type !== 'p');
    if (now.length) out.push('removing the defender');
  }
  // trapped piece: the move attacks a piece that has no safe square left
  if (!mv.captured) {
    const map = {}; for (const row of ch.board()) for (const p of row) if (p) map[p.square] = p;
    for (const s of attacksFrom(map, mv.to)) {
      const q = map[s];
      if (q && q.color === them && q.type !== 'p' && q.type !== 'k' && VAL[q.type] >= 3 && isTrapped(after, s)) { out.push('trapped piece'); break; }
    }
  }
  return out;
}

/**
 * Every forcing move for the side to move: checks, captures and threats (quiet moves that attack something they cannot
 * keep), each with what it does and which tactic it is. `works` is true for the moves that win something by themselves.
 * @returns {{uci:string,key:string,san:string,from:string,to:string,kinds:string[],works:boolean,gain:number,mate:boolean,motifs:string[],text:string}[]}
 */
export function forcingMoves(fen, { motifs = true } = {}) {
  const ch = safeChess(fen);
  if (!ch) return [];
  const byKey = new Map();
  const get = (m) => {
    const key = m.from + m.to;
    if (!byKey.has(key)) byKey.set(key, { uci: uciOf(m), key, san: m.san, from: m.from, to: m.to, kinds: [], works: false, gain: 0, mate: false, motifs: [], text: '' });
    return byKey.get(key);
  };
  for (const c of checksIn(fen)) {
    const x = get(c); x.kinds.push('check'); if (c.mate) { x.mate = true; x.works = true; }
    if (!c.safe && !c.mate) x.text = 'check, but the checking piece can be taken';
  }
  for (const c of capturesIn(fen)) {
    const x = get(c); x.kinds.push('capture'); x.gain = Math.max(x.gain, c.gain);
    if (c.gain > 0) x.works = true;
    x.text = x.text || (c.verdict === 'wins' ? `wins material (+${c.gain})` : c.verdict === 'trade' ? 'an even trade' : 'loses material');
  }
  // threats: a cheap geometric filter first (does the moved piece newly hit a piece worth attacking, or the king's
  // neighbourhood?), then the exact check only for those moves
  const map = {}; for (const row of ch.board()) for (const p of row) if (p) map[p.square] = p;
  const them = opp(ch.turn());
  const ks = Object.keys(map).find((q) => map[q].type === 'k' && map[q].color === them);
  const kzone = ks ? new Set([ks, ...attacksFrom({ [ks]: { type: 'k', color: them } }, ks)]) : new Set();
  for (const m of ch.moves({ verbose: true })) {
    if (m.captured || /[+#]/.test(m.san)) continue;
    const m2 = { ...map }; delete m2[m.from]; m2[m.to] = { type: m.promotion || m.piece, color: m.color };
    const seen = attacksFrom(m2, m.to);
    const was = new Set(m.piece === 'p' ? [] : attacksFrom(map, m.from));
    const promising = seen.some((q) => !was.has(q) && ((m2[q] && m2[q].color === them && m2[q].type !== 'p' && m2[q].type !== 'k') || ((m.piece === 'q' || m.piece === 'r') && kzone.has(q))));
    if (!promising) continue;
    let ins = null; try { ins = moveInsight(fen, uciOf(m)); } catch (e) { ins = null; }
    if (!ins || !ins.safe) continue;
    const hits = ins.attacks.filter((a) => a.wins && a.type !== 'p');
    if (!hits.length && !ins.threatensMate) continue;
    const x = get(m); x.kinds.push('threat');
    x.text = ins.threatensMate ? 'threatens mate' : `attacks the ${hits.map((a) => `${nm(a.type)} on ${a.square}`).join(' and ')}`;
    // a threat on two things at once is a fork in practice: they can only answer one
    if (hits.length >= 2 || (hits.length && ins.threatensMate)) x.works = true;
  }
  const list = [...byKey.values()];
  if (motifs) for (const x of list) { try { x.motifs = motifsOf(fen, x.uci); } catch (e) { x.motifs = []; } if (x.motifs.includes('trapped piece')) x.works = true; }
  for (const x of list) if (x.mate) x.text = 'checkmate';
  return list.sort((a, b) => (b.works - a.works) || (b.mate - a.mate) || (b.gain - a.gain));
}

/**
 * The forcing moves you are graded on: the ones that win by themselves, plus the engine's best move when it is forcing.
 * `best`: the engine's move (uci) or null. Returns keys (from+to).
 */
export function keyForcing(list, best = null) {
  // a mate ends the game: finding it is the whole job, the other winning moves no longer matter
  const mates = list.filter((x) => x.mate);
  if (mates.length) return mates.map((x) => x.key);
  const keys = new Set(list.filter((x) => x.works).map((x) => x.key));
  if (best && list.some((x) => x.key === best.slice(0, 4))) keys.add(best.slice(0, 4));
  return [...keys];
}

/** Grade the CCTA scan: found every key forcing move (extras are fine: looking at a move is never wrong). */
export function gradeForcing(picked, keys, { saidNone = false } = {}) {
  const p = new Set(picked);
  const hit = keys.filter((k) => p.has(k)), missed = keys.filter((k) => !p.has(k));
  if (!keys.length) return { ok: saidNone || p.size > 0, hit, missed };
  return { ok: !missed.length, hit, missed };
}

/** Is the engine's best move a tactic (forcing and in the list of moves that work)? Then O and P can wait. */
export function bestIsTactic(list, best) {
  if (!best) return false;
  const x = list.find((y) => y.key === best.slice(0, 4));
  return !!(x && (x.works || x.mate));
}

/* ------------------------------------------------------------------ O: objective */

/**
 * Targets worth choosing for `color` (the side to move): weak enemy pawns, outpost squares, open files, the enemy king,
 * and in endgames the two extra questions (king activity, passed pawn).
 * @returns {{id:string, kind:'pawn'|'square'|'file'|'king'|'myking'|'passer', title:string, text:string, squares:string[]}[]}
 */
export function objectiveOptions(fen, color = null) {
  let A; try { A = analyzePosition(fen); } catch (e) { return []; }
  const me = color || A.turn, them = opp(me);
  const M = A.side[me], T = A.side[them];
  const end = A.phase === 'endgame' || (!A.queens && A.np.total <= 30);
  const out = [];
  const add = (o) => { if (!out.some((x) => x.id === o.id)) out.push(o); };
  // weak pawns
  const weak = [];
  for (const s of T.pawns.isolated) weak.push({ s, why: 'isolated: no pawn can ever defend it' });
  for (const s of T.pawns.backward) if (!weak.some((w) => w.s === s)) weak.push({ s, why: 'backward: it cannot advance safely and no pawn defends it' });
  const doubledFiles = new Set(T.pawns.doubled);
  for (const p of T.pawns.pawns) if (doubledFiles.has(p.s[0]) && !weak.some((w) => w.s === p.s)) { weak.push({ s: p.s, why: 'doubled: the pawns on that file cannot defend each other' }); }
  weak.sort((a, b) => (A.att.cnt[me][b.s] || 0) - (A.att.cnt[me][a.s] || 0));
  for (const w of weak.slice(0, 2)) add({ id: `pawn:${w.s}`, kind: 'pawn', title: `Their pawn on ${w.s}`, text: `It is ${w.why}. Attack it more times than it can be defended.`, squares: [w.s] });
  // squares: an outpost in their half, empty, supported by a pawn
  const outs = M.outposts.filter((o) => o.supported && (!o.occupiedBy || o.occupiedBy.color !== me) && rel(me, o.square) >= 4);
  const hasMinor = Object.values(A.map).some((p) => p.color === me && (p.type === 'n' || p.type === 'b'));
  if (hasMinor) for (const o of outs.slice(0, 1)) add({ id: `square:${o.square}`, kind: 'square', title: `The outpost on ${o.square}`, text: 'No enemy pawn can ever attack it, and your pawn supports it. A knight there is often worth a rook.', squares: [o.square] });
  // files for rooks and queens
  const heavy = Object.values(A.map).some((p) => p.color === me && (p.type === 'r' || p.type === 'q'));
  if (heavy) {
    const files = Object.entries(M.pawns.fileState).filter(([, st]) => st === 'open' || st === 'semi');
    files.sort((a, b) => (a[1] === 'open' ? 0 : 1) - (b[1] === 'open' ? 0 : 1) || Math.abs(fOf(a[0] + '1') - 3.5) - Math.abs(fOf(b[0] + '1') - 3.5));
    for (const [f, st] of files.slice(0, 2)) {
      const already = M.rooks.open.concat(M.rooks.semi).some((r) => r[0] === f);
      add({ id: `file:${f}`, kind: 'file', title: st === 'open' ? `The open ${f}-file` : `The half-open ${f}-file`, text: st === 'open' ? `Whoever controls it can reach the 7th rank.${already ? ' You are already on it: double rooks or go deeper.' : ''}` : `Only their pawn is on it, so your rook presses straight down at it.${already ? ' You are already on it: add a second attacker.' : ''}`, squares: [`${f}${me === 'w' ? 1 : 8}`, `${f}${me === 'w' ? 7 : 2}`] });
    }
  }
  // the enemy king
  if (A.queens && T.king.square && (!T.king.castled || T.king.shield < 2 || T.king.openNear.length || T.king.zoneAttackers.length >= 2)) {
    add({ id: 'king', kind: 'king', title: 'Their king', text: !T.king.castled ? 'It is still in the centre. Open lines toward it before it castles.' : T.king.shield < 2 ? 'Its pawn shield is broken. Bring pieces toward it.' : T.king.openNear.length ? `There is an open line near it (${T.king.openNear.join(', ')}-file).` : 'Several of your pieces already aim at it.', squares: [T.king.square] });
  }
  if (end) {
    add({ id: 'myking', kind: 'myking', title: 'Make my king more active', text: 'In the endgame the king is a strong piece: bring it to the centre, toward the pawns, in front of its own passed pawn.', squares: M.king.square ? [M.king.square] : [] });
    add({ id: 'passer', kind: 'passer', title: M.pawns.passed.length ? 'Push my passed pawn' : 'Make a passed pawn', text: M.pawns.passed.length ? `You have a passed pawn on ${listSquares(M.pawns.passed)}. Passed pawns must be pushed, with the king or a rook behind it.` : 'Where you have more pawns than they do, advance the pawn with no enemy pawn in front of it first.', squares: M.pawns.passed.slice(0, 2) });
  }
  return out;
}

/** Does `uci` work toward the objective `opt`? Geometric and from the move's own ideas; null-safe. */
export function servesObjective(fen, uci, opt) {
  const ch = safeChess(fen);
  if (!ch || !opt) return false;
  const me = ch.turn(), them = opp(me);
  let mv; try { mv = ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { return false; }
  if (!mv) return false;
  const map = {}; for (const row of ch.board()) for (const p of row) if (p) map[p.square] = p;
  const hits = attacksFrom(map, mv.to);
  let ideas = []; try { ideas = moveIdeas(fen, uci, { max: 6 }); } catch (e) { ideas = []; }
  const kinds = new Set(ideas.map((i) => i.kind));
  const ideaSquares = new Set(ideas.flatMap((i) => i.squares || []));
  if (opt.kind === 'pawn') {
    const sq = opt.squares[0];
    return mv.to === sq || hits.includes(sq) || ((mv.piece === 'r' || mv.piece === 'q') && mv.to[0] === sq[0] && mv.from[0] !== sq[0]) || (kinds.has('target') && ideaSquares.has(sq));
  }
  if (opt.kind === 'square') {
    const sq = opt.squares[0];
    return mv.to === sq || ((mv.piece === 'n' || mv.piece === 'b') && hits.includes(sq)) || ((kinds.has('outpost') || kinds.has('route')) && ideaSquares.has(sq));
  }
  if (opt.kind === 'file') {
    const f = opt.id.slice(5);
    return ((mv.piece === 'r' || mv.piece === 'q') && mv.to[0] === f) || ((kinds.has('open-file') || kinds.has('half-open') || kinds.has('seventh')) && [...ideaSquares].some((s) => s[0] === f));
  }
  if (opt.kind === 'king') {
    const ks = Object.keys(map).find((s) => map[s].type === 'k' && map[s].color === them);
    const zone = ks ? [ks, ...attacksFrom({ [ks]: { type: 'k', color: them } }, ks)] : [];
    return mv.san.includes('+') || ['king-attack', 'storm', 'king-hunts'].some((k) => kinds.has(k)) || hits.some((s) => zone.includes(s));
  }
  if (opt.kind === 'myking') {
    return mv.piece === 'k' && (centrality(mv.to) > centrality(mv.from) || ['king-active', 'king-leads', 'opposition', 'key-square', 'key-approach', 'square'].some((k) => kinds.has(k)));
  }
  if (opt.kind === 'passer') {
    if (['passed', 'push-passed', 'advance', 'break', 'trade-behind'].some((k) => kinds.has(k)) && (mv.piece === 'p' || mv.piece === 'r')) return true;
    if (mv.piece !== 'p') return false;
    try {
      const before = analyzePosition(fen).side[me].pawns.passed.length;
      const after = analyzePosition(ch).side[me].pawns.passed.length;
      if (after > before) return true;
      return analyzePosition(fen).side[me].pawns.passed.includes(mv.from);
    } catch (e) { return false; }
  }
  return false;
}

/**
 * Grade the objective you chose. `good` are the engine's best move and the moves about as good. Right when one of the
 * good moves serves your target. When no target is served by any good move, the position is concrete: not graded.
 */
export function gradeObjective(fen, pickedId, options, good) {
  const served = options.filter((o) => good.some((u) => servesObjective(fen, u, o))).map((o) => o.id);
  if (!served.length) return { ok: null, served };
  return { ok: served.includes(pickedId), served };
}

/* ------------------------------------------------------------------ P: piece */

/** Your worst piece(s), where each could go, and your pawn breaks. */
export function pieceFacts(fen) {
  const ch = safeChess(fen);
  if (!ch) return { worst: [], why: '', routes: [], breaks: [] };
  const me = ch.turn();
  const la = leastActive(fen);
  let A = null; try { A = analyzePosition(fen); } catch (e) { A = null; }
  const routes = [];
  if (A) for (const s of la.squares.slice(0, 2)) { try { const r = routeFor(A.map, A.att, me, s); if (r) routes.push({ from: s, to: r.to, via: r.via || null }); } catch (e) { /* no route */ } }
  let breaks = [];
  try { breaks = A ? pawnBreaksFor(A, me).filter((b) => b.safe).map((b) => ({ pawn: b.pawn, push: b.push, hits: b.hits })) : []; } catch (e) { breaks = []; }
  return { worst: la.squares, why: la.why, routes, breaks };
}

/**
 * Grade the piece you chose to improve. Right when it is one of the least active pieces, or the piece the engine's
 * quiet best move improves, or (a pawn) the pawn of a break the engine plays.
 */
export function gradePiece(fen, square, facts, best) {
  if (!square) return false;
  if (facts.worst.includes(square)) return true;
  if (best && best.slice(0, 2) === square) {
    const ch = safeChess(fen);
    const m = ch && ch.moves({ verbose: true }).find((x) => uciOf(x) === best);
    if (m && !m.captured && !m.san.includes('+')) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ E: the enemy reply */

/**
 * Choices for "what is their best answer to your move?": their best reply, then their most forcing other replies
 * (checks, captures, threats), up to four in all, shuffled. `fenAfter` has them to move.
 */
export function replyOptions(fenAfter, bestReply, { rand = Math.random, n = 4 } = {}) {
  const ch = safeChess(fenAfter);
  if (!ch) return [];
  const moves = ch.moves({ verbose: true });
  const out = [];
  const add = (m) => { if (m && out.length < n && !out.some((o) => o.uci === uciOf(m))) out.push({ uci: uciOf(m), san: m.san }); };
  if (bestReply) add(moves.find((m) => uciOf(m) === bestReply));
  const score = (m) => (m.san.includes('#') ? 100 : 0) + (m.captured ? 10 + VAL[m.captured] : 0) + (m.san.includes('+') ? 8 : 0) + rand();
  const forcing = moves.filter((m) => m.captured || m.san.includes('+')).sort((a, b) => score(b) - score(a));
  for (const m of forcing) add(m);
  if (out.length < n) {
    // quiet but natural: moves that attack something of yours
    const quiet = moves.filter((m) => !m.captured && !m.san.includes('+')).map((m) => {
      let ins = null; try { ins = moveInsight(fenAfter, uciOf(m)); } catch (e) { ins = null; }
      return { m, w: ins ? ins.attacks.length * 2 + (ins.safe ? 1 : 0) + rand() : rand() };
    }).sort((a, b) => b.w - a.w);
    for (const q of quiet) add(q.m);
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Right when you named their best reply or one about as good for them (`good` = their near-best replies). */
export const gradeReply = (choice, good) => !!choice && good.includes(choice);

/* ------------------------------------------------------------------ the record and the course */

export const emptyScope = () => ({ n: 0, letters: Object.fromEntries([...LETTERS, 'move'].map((k) => [k, { n: 0, ok: 0 }])), recent: [], seen: {}, stages: {}, lessons: {} });

/** Fold one position into the record. `res[letter]` is true/false/null. `stage` counts toward that stage. */
export function recordScope(rec, res, { id = null, stage = null, now = Date.now() } = {}) {
  const r = rec && rec.letters ? rec : emptyScope();
  r.n = (r.n || 0) + 1;
  for (const k of [...LETTERS, 'move']) {
    if (!r.letters[k]) r.letters[k] = { n: 0, ok: 0 };
    if (res[k] == null) continue;
    r.letters[k].n++; if (res[k]) r.letters[k].ok++;
  }
  r.recent = [...(r.recent || []), { ...Object.fromEntries([...LETTERS, 'move'].map((k) => [k, res[k] == null ? null : !!res[k]])), at: now, stage }].slice(-40);
  if (id) { r.seen = r.seen || {}; r.seen[id] = now; }
  if (stage) {
    r.stages = r.stages || {};
    const st = STAGES.find((s) => s.id === stage);
    const s = r.stages[stage] || (r.stages[stage] = { n: 0, focusN: 0, focusOk: 0 });
    s.n++;
    if (st) for (const k of st.focus) if (res[k] != null) { s.focusN++; if (res[k]) s.focusOk++; }
  }
  return r;
}

/** Success rate per letter over recent positions (all-time when there are fewer than 3 recent tries). */
export function letterRates(rec) {
  const out = {};
  const recent = (rec && rec.recent) || [];
  for (const k of [...LETTERS, 'move']) {
    const g = recent.filter((x) => x[k] != null);
    if (g.length >= 3) out[k] = { n: g.length, rate: g.filter((x) => x[k]).length / g.length };
    else { const s = (rec && rec.letters && rec.letters[k]) || { n: 0, ok: 0 }; out[k] = { n: s.n, rate: s.n ? s.ok / s.n : null }; }
  }
  return out;
}

/** The letter that costs you most (needs 3 graded tries and under 75%), else null. */
export function weakestLetter(rec) {
  const r = letterRates(rec);
  let worst = null;
  for (const k of LETTERS) { if (r[k].rate == null || r[k].n < 3) continue; if (!worst || r[k].rate < r[worst].rate) worst = k; }
  return worst && r[worst].rate < 0.75 ? worst : null;
}

/** Which SCOPE letter your own game mistakes point at most (from their tags), with counts. */
export function gameLeaks(mistakes = []) {
  const counts = Object.fromEntries(LETTERS.map((k) => [k, 0]));
  let n = 0;
  for (const m of mistakes) {
    if (!m || !m.gameId) continue;
    const k = TAG_LETTER[m.tag];
    if (!k) continue;
    counts[k] += m.cls === 'blunder' ? 2 : 1; n++;
  }
  const top = LETTERS.slice().sort((a, b) => counts[b] - counts[a])[0];
  return { counts, n, top: n && counts[top] ? top : null };
}

/**
 * The course. Each stage trains the letters that hold players back at that level, on positions a little above it.
 * You pass a stage with enough positions done and the focus letters right at least `pass` of the time.
 */
export const STAGES = [
  { id: 'blunderproof', band: '1200 → 1400', name: 'Blunder-proof', focus: ['safety', 'enemy'], need: 12, pass: 0.75, rating: [900, 1500], cats: ['tactics', 'defence', 'middlegame'],
    goal: 'Stop losing material for nothing. Every move: what do they threaten, and what is their best answer to my move?' },
  { id: 'vision', band: '1400 → 1600', name: 'Tactical vision', focus: ['ccta', 'safety'], need: 15, pass: 0.75, rating: [1100, 1700], cats: ['tactics', 'attack', 'calculation'],
    goal: 'See every check, capture and threat, and name the tactic: fork, pin, skewer, discovery, removing the defender, trapped piece.' },
  { id: 'targets', band: '1600 → 1800', name: 'Targets and plans', focus: ['objective', 'piece'], need: 15, pass: 0.7, rating: [1300, 1900], cats: ['positional', 'middlegame', 'conversion'],
    goal: 'When there is no tactic, pick a target and bring your worst piece to it. This is the stage that ends "I did not know what to do".' },
  { id: 'calc', band: '1800 → 2000', name: 'Calculation and prophylaxis', focus: ['enemy', 'ccta', 'objective'], need: 15, pass: 0.7, rating: [1600, 2300], cats: ['calculation', 'defence', 'attack', 'positional'],
    goal: 'Calculate their best reply, not the one you hope for, and stop their plan before it starts.' },
  { id: 'endgame', band: 'All levels', name: 'Endgame SCOPE', focus: ['objective', 'piece'], need: 12, pass: 0.7, rating: [800, 2200], cats: ['endgame', 'conversion'], endgame: true,
    goal: 'Same method, two extra questions under Objective: can my king get more active, and can I make a passed pawn?' },
];

/** Progress on one stage. */
export function stageProgress(rec, stageId) {
  const st = STAGES.find((s) => s.id === stageId);
  const s = (rec && rec.stages && rec.stages[stageId]) || { n: 0, focusN: 0, focusOk: 0 };
  const rate = s.focusN ? s.focusOk / s.focusN : null;
  return { n: s.n, need: st ? st.need : 0, rate, passed: !!st && s.n >= st.need && rate != null && rate >= st.pass };
}

/** The first middlegame stage not passed yet (the endgame stage runs alongside). */
export function currentStage(rec) {
  const main = STAGES.filter((s) => !s.endgame);
  return (main.find((s) => !stageProgress(rec, s.id).passed) || main[main.length - 1]).id;
}

const THEME_FOR = { safety: ['defence', 'tactics'], ccta: ['tactics', 'attack', 'calculation'], objective: ['positional', 'conversion', 'endgame'], piece: ['positional', 'middlegame', 'endgame'], enemy: ['calculation', 'defence', 'tactics'] };
const usable = (fen) => { const c = safeChess(fen); return !!c && !c.isGameOver() && !c.inCheck() && c.moves().length >= 2; };

/**
 * The next position for a stage: sometimes one of YOUR mistakes (matching the stage and your weak letter), otherwise an
 * engine-checked bank position in the stage's rating window and themes.
 */
export function pickScopePosition({ stage = 'blunderproof', bank = [], mistakes = [], rating = 1300, weak = null, seen = {}, rand = Math.random, lastId = null, letter = null } = {}) {
  const st = STAGES.find((s) => s.id === stage) || STAGES[0];
  const wantEnd = !!st.endgame;
  const focus = letter || weak;
  const own = mistakes.filter((m) => m && m.fen && m.best && usable(m.fen) && `own:${m.id}` !== lastId && (wantEnd ? m.phase === 'endgame' : m.phase !== 'endgame' && m.phase !== 'opening'));
  const ownFit = focus ? own.filter((m) => TAG_LETTER[m.tag] === focus) : own;
  const ownPool = (ownFit.length ? ownFit : own).map((m) => ({ m, w: (m.gameId ? 0 : 1) * 1e13 + (seen[`own:${m.id}`] || 0) })).sort((a, b) => a.w - b.w).map((x) => x.m);
  if (ownPool.length && (rand() < 0.4 || !bank.length)) {
    const pool = ownPool.slice(0, Math.min(6, ownPool.length));
    const m = pool[Math.floor(rand() * pool.length)];
    return { id: `own:${m.id}`, fen: m.fen, color: m.fen.split(' ')[1], best: m.best, also: [], own: true, played: m.played, san: m.san, endgame: wantEnd,
      source: m.gameId ? `From one of your games${m.moveNo ? `, move ${m.moveNo}` : ''}` : 'From a position you missed in training' };
  }
  const [lo, hi] = st.rating;
  const mid = Math.min(hi, Math.max(lo, rating + 150));
  let pool = bank.filter((x) => x.f && x.b && `bank:${x.f}` !== lastId && (wantEnd ? x.c === 'endgame' || x.m === 'endgame' || x.c === 'conversion' : x.c !== 'endgame' && x.m !== 'endgame') && usable(x.f));
  if (!pool.length) return null;
  const inCats = pool.filter((x) => st.cats.includes(x.c) || st.cats.includes(x.m));
  if (inCats.length >= 8) pool = inCats;
  const themes = focus ? THEME_FOR[focus] : null;
  if (themes) { const t = pool.filter((x) => themes.includes(x.c) || themes.includes(x.m)); if (t.length >= 6) pool = t; }
  const near = (x) => Math.abs((+x.r || 1000) - mid);
  pool.sort((a, b) => near(a) - near(b) || (seen[`bank:${a.f}`] || 0) - (seen[`bank:${b.f}`] || 0));
  const fresh = pool.filter((x) => !seen[`bank:${x.f}`]);
  const top = (fresh.length >= 6 ? fresh : pool).slice(0, 14);
  const x = top[Math.floor(rand() * top.length)];
  return { id: `bank:${x.f}`, fen: x.f, color: x.f.split(' ')[1], best: x.b, also: x.a || [], own: false, endgame: wantEnd || isEndgame(x.f), rating: +x.r || null,
    source: `An engine-checked position${x.r ? `, rated about ${x.r}` : ''}` };
}

/** Plain sentences on the record (empty while there is too little to say). */
export function scopeSummaryText(rec) {
  const r = letterRates(rec);
  const out = [];
  const weak = weakestLetter(rec);
  if (weak) {
    const x = r[weak];
    out.push(`${SCOPE[weak].letter}, ${SCOPE[weak].name}, is where most of your points go: right in ${Math.round(x.rate * x.n)} of your last ${x.n}.`);
    out.push(SCOPE[weak].how[0]);
  }
  const strong = LETTERS.filter((k) => r[k].n >= 3 && r[k].rate >= 0.8);
  if (strong.length) out.push(`Solid so far: ${strong.map((k) => SCOPE[k].name).join(', ')}.`);
  return out;
}

/** One line for the Train hub. */
export function scopeHubLine(state) {
  const rec = state && state.scope;
  if (!rec || !rec.n) return 'What to look for on every move';
  const st = STAGES.find((s) => s.id === currentStage(rec));
  const weak = weakestLetter(rec);
  return `${st.name}${weak ? ` · weak spot: ${SCOPE[weak].name}` : ''}`;
}
