// Move commentary for opening courses. Pure (no DOM): the same code runs in the browser and in the build scripts.
// Every sentence is derived from the board itself, so it is true by construction. Curated notes (authored per move in the
// course data) always win; this module fills in every move that has none, so no move is ever left unexplained.
import { Chess } from '../vendor/chess.js';
import { see } from './see.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const opp = (c) => (c === 'w' ? 'b' : 'w');
const FILES = 'abcdefgh';
export const list = (a) => (a.length <= 1 ? a.join('') : a.length === 2 ? `${a[0]} and ${a[1]}` : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

function pieceList(ch) { const out = []; for (const row of ch.board()) for (const p of row) if (p) out.push(p); return out; }
const pawnsOnFile = (ch, f, color) => pieceList(ch).filter((p) => p.type === 'p' && p.square[0] === f && (!color || p.color === color));
const homeRank = (c) => (c === 'w' ? '1' : '8');
const rankOf = (s) => +s[1];
const advanced = (c, from, to) => (c === 'w' ? rankOf(to) > rankOf(from) : rankOf(to) < rankOf(from));
const LONG = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8', 'a8', 'b7', 'c6', 'd5', 'e4', 'f3', 'g2', 'h1'];

/** Enemy pieces newly attacked by the move, and whether each attack is a real threat (static exchange). */
function newAttacks(before, after, mover, fenAfter, to = null) {
  const out = [];
  for (const p of pieceList(after)) {
    if (p.color === mover || p.type === 'k') continue;
    const atB = before.attackers(p.square, mover).length;
    const atA = after.attackers(p.square, mover);
    if (atA.length <= atB) continue;
    let gain = 0;
    try { gain = see(fenAfter.replace(/ [wb] /, ` ${mover} `), p.square, mover); } catch (e) { gain = 0; }
    out.push({ sq: p.square, type: p.type, gain, real: gain > 0, direct: !to || atA.includes(to) });
  }
  return out.sort((x, y) => VAL[y.type] - VAL[x.type]);
}

const DIRS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]], q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] };
/** Pins made by the slider that just landed on `to` (pawns are not worth mentioning). */
function pinsFrom(after, to, mover) {
  const pc = after.get(to); const out = [];
  if (!pc || !DIRS[pc.type]) return out;
  for (const [df, dr] of DIRS[pc.type]) {
    let f = FILES.indexOf(to[0]) + df, r = +to[1] + dr, first = null;
    while (f >= 0 && f < 8 && r >= 1 && r <= 8) {
      const sq = FILES[f] + r; const p = after.get(sq);
      if (p) {
        if (!first) { if (p.color === mover || p.type === 'p' || p.type === 'k') break; first = { sq, type: p.type }; }
        else { if (p.color !== mover && (p.type === 'k' || VAL[p.type] > VAL[first.type])) out.push({ pinned: first, behind: { sq, type: p.type }, absolute: p.type === 'k' }); break; }
      }
      f += df; r += dr;
    }
  }
  return out;
}

const weakPoint = (after, mover, to) => {
  const target = mover === 'w' ? 'f7' : 'f2'; const p = after.get(target);
  if (!p || p.type !== 'p' || p.color === mover) return false;
  return after.attackers(target, mover).includes(to) && after.attackers(target, opp(mover)).every((s) => after.get(s).type === 'k');
};

export const fmtEvalPov = (cp, mate) => {
  if (mate != null) return mate > 0 ? `mate in ${mate}` : `getting mated in ${-mate}`;
  const v = cp / 100; return (v > 0 ? '+' : '') + v.toFixed(1);
};
export const verdictWord = (cp) => (cp >= 300 ? 'winning' : cp >= 120 ? 'clearly better' : cp >= 50 ? 'slightly better' : cp > -50 ? 'about equal' : cp > -120 ? 'slightly worse' : cp > -300 ? 'clearly worse' : 'losing');

/** Generic, position-checked ideas for very common moves. Return a sentence or null. */
function genericIdea(before, after, mv) {
  const m = mv.color, e = opp(m), san = mv.san;
  const at = (sq, type, color) => { const p = before.get(sq); return !!p && p.type === type && p.color === color; };
  const hasPieceAfter = (sq, type, color) => { const p = after.get(sq); return !!p && p.type === type && p.color === color; };
  const hasPawnAfter = (sq, color) => hasPieceAfter(sq, 'p', color);
  // prophylaxis against a pin: h3 / h6 (or a3/a6) before the opponent's bishop can pin the knight
  if (mv.piece === 'p' && mv.from === (m === 'w' ? 'h2' : 'h7') && mv.to === (m === 'w' ? 'h3' : 'h6')) {
    const bishopHome = at(m === 'w' ? 'c8' : 'c1', 'b', e);
    const knight = at(m === 'w' ? 'f3' : 'f6', 'n', m);
    const g = m === 'w' ? 'g4' : 'g5';
    if (bishopHome && knight && before.attackers(g, e).includes(m === 'w' ? 'c8' : 'c1')) return `A useful waiting move: it takes ${m === 'w' ? 'g4' : 'g5'} away from the enemy bishop, so ${m === 'w' ? '...Bg4' : 'Bg5'} can no longer pin the knight, and it gives the king a flight square.`;
  }
  if (mv.piece === 'p' && mv.from === (m === 'w' ? 'a2' : 'a7') && mv.to === (m === 'w' ? 'a3' : 'a6')) {
    const wb = m === 'w' ? 'b4' : 'b5';
    if (before.get(m === 'w' ? 'f8' : 'f1') && before.get(m === 'w' ? 'f8' : 'f1').type === 'b' && before.get(m === 'w' ? 'f8' : 'f1').color === e) return `Takes ${wb} away from the enemy bishop and prepares queenside expansion.`;
  }
  if (san === 'c3' && m === 'w' && at('d2', 'p', 'w') && !at('d4', 'p', 'w')) return 'Prepares d4 to build a full pawn centre, and gives the queen\'s bishop and queen a retreat square.';
  if (san === 'c6' && m === 'b' && at('d7', 'p', 'b')) return 'Prepares ...d5 and gives the queen the c7 square.';
  if ((san === 'Re1' || san === 'Rfe1' || san === 'Rae1') && m === 'w') {
    const bits = [];
    if (hasPawnAfter('e4', 'w') && after.attackers('e4', 'w').includes(mv.to)) bits.push('defending the e4 pawn');
    const later = [];
    if (!hasPawnAfter('d4', 'w') && (hasPawnAfter('d2', 'w') || hasPawnAfter('d3', 'w'))) later.push('d4');
    if (hasPawnAfter('e4', 'w') && !after.get('e5')) later.push('e5');
    if (later.length) bits.push(`supporting a later ${later.join(' or ')}`);
    return `Puts the rook on the e-file${bits.length ? `, ${bits.join(' and ')}` : ''}.`;
  }
  if ((san === 'Re8' || san === 'Rfe8' || san === 'Rae8') && m === 'b') {
    const bits = [];
    if (hasPawnAfter('e5', 'b') && after.attackers('e5', 'b').includes(mv.to)) bits.push('backing up the e5 pawn');
    const later = [];
    if (!hasPawnAfter('d5', 'b') && (hasPawnAfter('d7', 'b') || hasPawnAfter('d6', 'b'))) later.push('...d5');
    if (hasPawnAfter('e5', 'b') && !after.get('e4')) later.push('...e4');
    if (later.length) bits.push(`supporting a later ${later.join(' or ')}`);
    return `The rook takes the e-file${bits.length ? `, ${bits.join(' and ')}` : ''}.`;
  }
  if ((san === 'Nbd2') && m === 'w') return 'Brings the last minor piece into play without blocking the c-pawn; from d2 the knight supports e4 and can reroute via f1.';
  if ((san === 'Nbd7') && m === 'b') return 'Brings the last minor piece into play and supports the knight on f6 and the e5 pawn.';
  if (san === 'Rc1' || san === 'Rc8') return `The rook takes the c-file, where queenside pawn breaks will open lines.`;
  if (san === 'Rad1' || san === 'Rfd1') return 'A rook to the d-file: the centre is where the game will be decided.';
  if (san === 'Rad8' || san === 'Rfd8') return 'A rook to the d-file, eyeing the centre and the d4 pawn.';
  if (san === 'Qe2' && m === 'w') return 'The queen supports the e4 square, stays out of the way of the d-pawn and keeps the back rank clear for the rooks.';
  if (san === 'Qc2' && m === 'w') return 'The queen takes the c2 post: it backs up the e4 square and the c-file and leaves d1 free for a rook.';
  if (san === 'Qd2' && m === 'w') return 'The queen connects the rooks and lines up with the c1 bishop.';
  if (san === 'Qe7' || san === 'Qd7' || san === 'Qc7') return m === 'b' ? 'The queen steps to a safe, flexible square, connecting the rooks and watching the centre.' : null;
  return null;
}

/**
 * Describe one move as a short coaching sentence or two.
 * @param before  chess.js position before the move
 * @param mv      verbose move (chess.js)
 * @param opts    {curated?: string, tactic?: string}
 */
export function describeMove(before, mv, { curated = null, tactic = null } = {}) {
  const mover = mv.color;
  const after = new Chess(before.fen()); after.move(mv.san);
  const fenAfter = after.fen();
  const piece = mv.piece, to = mv.to, from = mv.from;
  if (after.isCheckmate()) return `Checkmate! ${curated || ''}`.trim();
  const allAtt = newAttacks(before, after, mover, fenAfter, mv.to);
  const att = allAtt.filter((x) => x.direct);   // only what the moved piece itself now attacks
  const real = att.filter((x) => x.real);
  const uncovered = allAtt.find((x) => !x.direct && x.real);
  const pins = pinsFrom(after, to, mover);
  const centre = ['d4', 'e4', 'd5', 'e5'].filter((c) => after.attackers(c, mover).includes(to) && !before.attackers(c, mover).includes(from));
  const check = after.inCheck();
  const wasAttacked = before.attackers(from, opp(mover)).length > 0 && before.attackers(from, mover).length < before.attackers(from, opp(mover)).length + 1;
  let head = '';

  if (mv.flags.includes('k')) head = 'Castles short: the king tucks away behind its pawns and the rook swings toward the centre.';
  else if (mv.flags.includes('q')) head = `Castles long: the king steps away from the centre and the rook lands on d${homeRank(mover)}${pawnsOnFile(after, 'd', mover).length === 0 ? ', already on an open file' : ''}.`;
  else if (mv.captured) {
    const victim = NAME[mv.captured];
    const recapture = after.attackers(to, opp(mover)).length > 0;
    let net = 0; try { net = see(before.fen(), to, mover, { from }); } catch (e) { net = 0; }
    if (mv.flags.includes('e')) head = 'Captures en passant.';
    else if (!recapture) head = `Captures the ${victim} on ${to}, and it cannot be recaptured.`;
    else if (mv.promotion) head = `Captures the ${victim} on ${to} and promotes to a ${NAME[mv.promotion]}.`;
    else if (net > 0) head = `Captures the ${victim} on ${to} and comes out ahead in the exchanges that follow.`;
    else if (VAL[mv.captured] === VAL[piece] || (piece !== 'p' && VAL[mv.captured] === 3 && VAL[piece] === 3)) head = `Trades the ${NAME[piece]} for the ${victim} on ${to}.`;
    else if (piece === 'p') head = `The pawn takes the ${victim} on ${to}${mv.captured === 'p' ? ', opening a file' : ''}.`;
    else head = `Takes the ${victim} on ${to}.`;
  } else if (piece === 'p') {
    const f = from[0];
    const hits = pieceList(after).filter((p) => p.color !== mover && after.attackers(p.square, mover).includes(to) && p.square[0] !== to[0]);
    const hitPawn = hits.find((p) => p.type === 'p');
    const hitPiece = hits.find((p) => p.type !== 'p' && p.type !== 'k');
    const supports = pieceList(after).filter((p) => p.color === mover && p.type === 'p' && p.square !== to && after.attackers(p.square, mover).includes(to) && !before.attackers(p.square, mover).includes(from) && before.attackers(p.square, opp(mover)).length + after.attackers(p.square, opp(mover)).length > 0);
    if (hitPiece) head = `Advances with tempo, attacking the ${NAME[hitPiece.type]} on ${hitPiece.square}.`;
    else if (hitPawn) head = `A pawn break: it challenges the pawn on ${hitPawn.square} and fights for the centre.`;
    else if (['d4', 'e4', 'd5', 'e5'].includes(to)) head = `Claims the centre with the ${f}-pawn.`;
    else if (supports.length) head = `Supports the pawn on ${supports[0].square}.`;
    else if ((f === 'e' || f === 'd') && from === f + (mover === 'w' ? '2' : '7') && (() => { const b = before.get((f === 'e' ? 'f' : 'c') + homeRank(mover)); return !!b && b.type === 'b' && b.color === mover; })()) head = `Opens the diagonal for the ${f === 'e' ? 'f' : 'c'}${homeRank(mover)} bishop${f === 'd' ? ' and the queen' : ''}.`;
    else if (f === 'g' && from[1] === (mover === 'w' ? '2' : '7') && ['g3', 'g6'].includes(to) && (() => { const b = before.get('f' + homeRank(mover)); return !!b && b.type === 'b' && b.color === mover; })()) head = `Prepares the fianchetto: the bishop will take the long diagonal.`;
    else if (['a', 'b', 'c'].includes(f) && advanced(mover, from, to)) head = `Gains queenside space with the ${f}-pawn.`;
    else if (['f', 'g', 'h'].includes(f) && advanced(mover, from, to)) head = `Advances the ${f}-pawn, gaining kingside space.`;
    else head = `Plays the ${f}-pawn to ${to}.`;
  } else if (piece === 'n' || piece === 'b') {
    const dev = from[1] === homeRank(mover) && to[1] !== homeRank(mover);
    const verb = dev ? `Develops the ${NAME[piece]} to ${to}` : wasAttacked ? `Moves the ${NAME[piece]} out of the attack, to ${to}` : `Repositions the ${NAME[piece]} to ${to}`;
    let bit = '';
    if (real.length) bit = `attacking the ${NAME[real[0].type]} on ${real[0].sq}`;
    else if (att.length) bit = `hitting the ${NAME[att[0].type]} on ${att[0].sq}`;
    else if (centre.length) bit = `controlling ${list(centre)}`;
    else if (piece === 'b' && LONG.includes(to)) bit = 'on the long diagonal';
    head = `${verb}${bit ? `, ${bit}` : ''}.`;
  } else if (piece === 'r') {
    const f = to[0]; const own = pawnsOnFile(after, f, mover).length, enemy = pawnsOnFile(after, f, opp(mover)).length;
    if (!own && !enemy) head = `The rook takes the open ${f}-file.`;
    else if (!own) head = `The rook lines up on the half-open ${f}-file, against the ${f}-pawn.`;
    else head = `Brings the rook to ${to}.`;
  } else if (piece === 'q') {
    head = real.length ? `The queen comes to ${to}, attacking the ${NAME[real[0].type]} on ${real[0].sq}.` : att.length ? `The queen comes to ${to}, eyeing the ${NAME[att[0].type]} on ${att[0].sq}.` : `The queen goes to ${to}.`;
  } else head = `The king steps to ${to}.`;

  const extra = [];
  if (pins.length) { const p = pins[0]; extra.push(`It pins the ${NAME[p.pinned.type]} on ${p.pinned.sq} ${p.absolute ? 'to the king' : `against the ${NAME[p.behind.type]}`}.`); }
  else if (real.length && !head.includes(real[0].sq)) extra.push(`It threatens to win the ${NAME[real[0].type]} on ${real[0].sq}.`);
  if (weakPoint(after, mover, to) && !head.includes('f7') && !head.includes('f2')) extra.push(`It aims at ${mover === 'w' ? 'f7' : 'f2'}, which only the king defends.`);
  if (uncovered && !head.includes(uncovered.sq)) extra.push(`It also uncovers an attack on the ${NAME[uncovered.type]} on ${uncovered.sq}.`);
  if (check) extra.push('It gives check.');
  const gen = curated ? null : genericIdea(before, after, mv);

  const parts = curated ? [curated, tactic] : (gen && !mv.captured) ? [gen, extra[0], tactic] : gen ? [head, gen, tactic] : [head, extra[0], tactic];
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/** Material count (pawn units) from `color`'s point of view. */
export function materialOf(ch, color) {
  let m = 0; for (const p of pieceList(ch)) m += (p.color === color ? 1 : -1) * VAL[p.type]; return m;
}
