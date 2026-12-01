// Kasparov's test: do the attackers outnumber the defenders around the king?
// Pure module. countAttack(fen, kingColor) -> { king, zone, attackers:[sq], defenders:[sq], pawnShield, verdict, text }
import { Chess } from '../vendor/chess.js';

const FILES = 'abcdefgh';
const opp = (c) => (c === 'w' ? 'b' : 'w');

/** The king's zone: the king square, its neighbours, and the row of squares in front of it toward the attacker. */
export function kingZone(kingSq, kingColor) {
  const f = FILES.indexOf(kingSq[0]), r = +kingSq[1];
  const dir = kingColor === 'w' ? 1 : -1; // toward the attacker
  const zone = [];
  for (let df = -1; df <= 1; df++) for (const dr of [-1, 0, 1, 2]) {
    const ff = f + df, rank = r + dr * dir;
    if (ff < 0 || ff > 7 || rank < 1 || rank > 8) continue;
    zone.push(FILES[ff] + rank);
  }
  return zone;
}

/** The same position with `color` to move (no en passant), so we can ask what that side's pieces could do next. */
function withTurn(fen, color) {
  const p = fen.split(' ');
  p[1] = color; p[3] = '-';
  try { return new Chess(p.join(' ')); } catch (e) { return null; }
}

/** Does this piece bear on the zone now, or after one move of its own? (That is what "joining the attack" means.) */
function bearsOn(fen, square, color, zone) {
  const here = withTurn(fen, color);
  if (!here) return false;
  if (zone.includes(square) || zone.some((z) => here.attackers(z, color).includes(square))) return true;
  for (const m of here.moves({ square, verbose: true })) {
    if (zone.includes(m.to)) return true;
    const after = new Chess(here.fen()); try { after.move(m.san); } catch (e) { continue; }
    if (zone.some((z) => after.attackers(z, color).includes(m.to))) return true;
  }
  return false;
}

export function countAttack(fen, kingColor) {
  const ch = new Chess(fen);
  let king = null;
  const pieces = [];
  for (const row of ch.board()) for (const p of row) { if (!p) continue; if (p.type === 'k' && p.color === kingColor) king = p.square; pieces.push(p); }
  if (!king) return null;
  const zone = kingZone(king, kingColor);
  const att = opp(kingColor);
  const attackers = [], defenders = [];
  let shield = 0;
  for (const p of pieces) {
    if (p.type === 'k') continue;
    if (p.color === att) { if (p.type !== 'p' && bearsOn(fen, p.square, att, zone)) attackers.push(p.square); }
    else {
      if (p.type === 'p') { if (zone.includes(p.square)) shield++; continue; }
      if (bearsOn(fen, p.square, kingColor, zone)) defenders.push(p.square);
    }
  }
  const a = attackers.length, d = defenders.length;
  const verdict = a > d ? 'attack' : a === d ? 'even' : 'defend';
  const text = verdict === 'attack'
    ? `${a} attackers against ${d} defenders: the attackers outnumber the defenders, so a sacrifice can work — if you have calculated it.`
    : verdict === 'even'
      ? `${a} attackers against ${d} defenders: level. Bring one more piece into the attack first — or find a sacrifice that opens a line, because that adds attackers with tempo. Count again after it.`
      : `${a} attackers against ${d} defenders: the defence is stronger. Do not sacrifice — add attackers, or trade defenders.`;
  return { king, zone, attackers, defenders, pawnShield: shield, verdict, text };
}
