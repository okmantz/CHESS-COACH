// "Why this move and not that one?" — facts read straight off the board (no engine, no DOM, unit-tested).
//
// compareMoves() lines two candidate moves up against each other and says, for each: what it GAINS, what it GIVES UP (a piece it
// stopped defending, squares near the king it stopped guarding, a file it left) and what it LEAVES BEHIND (when two pieces of the
// same kind could go to the same square — Rfc8 or Rac8? Nbd7 or Nfd7? — the piece that stays keeps its job, and the answer is
// usually "move the one with the fewer duties"). Every sentence is derived from the position, so it is true by construction.
import { Chess } from '../vendor/chess.js';
import { moveInsight, hangingPieces, asSideToMove } from './insight.js';
import { boardMap, NAMES, VAL } from './themes.js';
import { listSquares } from './ideas.js';

const FILES = 'abcdefgh';
const opp = (c) => (c === 'w' ? 'b' : 'w');
const name = (t) => NAMES[t] || 'piece';
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const uciOf = (m) => m.from + m.to + (m.promotion || '');
const safe = (fen) => { try { return new Chess(fen); } catch (e) { return null; } };

/** Legal moves of the SAME kind of piece that reach the same square (the ones SAN has to disambiguate: Rfc8 / Rac8). */
export function rivalsOf(fen, uci) {
  const ch = safe(fen); if (!ch) return [];
  const legal = ch.moves({ verbose: true });
  const m = legal.find((x) => uciOf(x) === uci);
  if (!m || m.piece === 'p' || m.piece === 'k') return [];
  return legal.filter((x) => x.piece === m.piece && x.to === m.to && x.from !== m.from && (x.promotion || '') === (m.promotion || '')).map((x) => ({ uci: uciOf(x), san: x.san, from: x.from }));
}

/** Squares directly in front of and around a king: the squares whose guarding keeps it safe. */
function kingZone(ch, color) {
  const map = boardMap(ch);
  const ks = Object.keys(map).find((s) => map[s].type === 'k' && map[s].color === color);
  if (!ks) return { king: null, zone: [] };
  const f = FILES.indexOf(ks[0]), r = +ks[1];
  const zone = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    if (!df && !dr) continue;
    const nf = f + df, nr = r + dr;
    if (nf < 0 || nf > 7 || nr < 1 || nr > 8) continue;
    zone.push(FILES[nf] + nr);
  }
  return { king: ks, zone };
}

function fileState(map, file, color) {
  const pawns = Object.keys(map).filter((s) => s[0] === file && map[s].type === 'p');
  if (!pawns.length) return 'open';
  if (!pawns.some((s) => map[s].color === color)) return 'half-open';
  return 'closed';
}

/** What the piece on `sq` is doing for its side right now. */
export function jobsOf(fen, sq) {
  const ch = safe(fen); if (!ch) return null;
  const p = ch.get(sq); if (!p) return null;
  const map = boardMap(ch);
  const color = p.color;
  const defends = [], attacks = [];
  for (const s in map) {
    const q = map[s]; if (s === sq || q.type === 'k') continue;
    if (!ch.attackers(s, color).includes(sq)) continue;
    if (q.color === color) { if (q.type !== 'p' || ch.attackers(s, opp(color)).length) defends.push({ square: s, type: q.type }); } else attacks.push({ square: s, type: q.type });
  }
  const { king, zone } = kingZone(ch, color);
  const guards = zone.filter((z) => !map[z] || map[z].color !== color).filter((z) => ch.attackers(z, color).includes(sq));
  const mch = safe(asSideToMove(fen, color)) || ch;
  const mob = mch.moves({ square: sq, verbose: true }).length;
  const file = p.type === 'r' || p.type === 'q' ? fileState(map, sq[0], color) : null;
  return { square: sq, type: p.type, color, defends, attacks, guards, king, mobility: mob, file };
}

/** The pieces that are loose (can be won) for `color`, as a set of squares. */
const looseSet = (fen, color) => { try { return new Set(hangingPieces(fen, color).map((x) => x.square)); } catch (e) { return new Set(); } };

/** Plain facts for one move: gains, costs, and what stays behind. */
export function moveFacts(fen, uci) {
  const ch = safe(fen); if (!ch) return null;
  const mv = ch.moves({ verbose: true }).find((x) => uciOf(x) === uci);
  if (!mv) return null;
  const mover = ch.turn();
  const ins = moveInsight(fen, uci);
  const after = new Chess(fen); after.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
  const afterFen = after.fen();
  const before = jobsOf(fen, mv.from), here = jobsOf(afterFen, mv.to);
  const gains = [], costs = [], keeps = [];

  // gains
  if (mv.captured) gains.push(`wins the ${name(mv.captured)} on ${mv.to}`);
  if (ins) {
    if (ins.themes.includes('check') && !after.isCheckmate()) gains.push('gives check');
    if (ins.develops) gains.push(`develops the ${name(mv.piece)}`);
    if (ins.castled) gains.push('tucks the king away and brings a rook toward the centre');
    if (ins.openFile) gains.push(`puts the ${name(mv.piece)} on the open ${ins.openFile}-file`);
    else if (ins.semiOpenFile) gains.push(`puts the ${name(mv.piece)} on the half-open ${ins.semiOpenFile}-file, against their pawn`);
    if (ins.seventh) gains.push('reaches the seventh rank');
    if (ins.connectsRooks) gains.push('connects the rooks');
    const real = ins.attacks.filter((a) => a.wins || a.undefended).map((a) => `the ${name(a.type)} on ${a.square}`);
    if (real.length) gains.push(`attacks ${listSquares(real)}`);
    if (ins.controlsCenter.length) gains.push(`now eyes ${listSquares(ins.controlsCenter)} in the centre`);
    if (ins.threatsMate || ins.threatensMate) gains.push('threatens mate');
  }
  if (before && here && here.mobility - before.mobility >= 3) gains.push(`frees the ${name(mv.piece)}: ${before.mobility} → ${here.mobility} squares`);

  // costs: duties the piece had on its old square and no longer has
  if (before && here) {
    const stillDefends = new Set(here.defends.map((d) => d.square));
    const dropped = before.defends.filter((d) => !stillDefends.has(d.square) && d.square !== mv.to);
    const nowLoose = looseSet(afterFen, mover), wasLoose = looseSet(fen, mover);
    const newlyLoose = [...nowLoose].filter((s) => !wasLoose.has(s));
    if (newlyLoose.length) costs.push(`leaves the ${listSquares(newlyLoose.map((s) => `${name(after.get(s).type)} on ${s}`))} without enough protection`);
    else if (dropped.length) {
      // only mention pieces that matter (not pawns that nothing attacks)
      const shown = dropped.filter((d) => d.type !== 'p' || after.attackers(d.square, opp(mover)).length).slice(0, 3);
      if (shown.length) costs.push(`stops defending ${listSquares(shown.map((d) => `the ${name(d.type)} on ${d.square}`))}`);
    }
    const stillGuards = new Set(here.guards);
    const guardsLost = before.guards.filter((g) => !stillGuards.has(g));
    if (guardsLost.length && before.king) costs.push(`stops guarding ${listSquares(guardsLost)} next to your king`);
    if (before.file && before.file !== 'closed' && mv.from[0] !== mv.to[0]) costs.push(`gives up the ${before.file} ${mv.from[0]}-file`);
  }
  if (ins) {
    if (ins.losesCastling) costs.push('gives up castling');
    if (ins.queenOutEarly) costs.push('brings the queen out early, where it can be hit with tempo');
    if (!ins.safe) costs.push(`puts the ${name(mv.piece)} where it can be won (${ins.attackedBy.map((a) => `${name(a.type)} on ${a.square}`).slice(0, 2).join(', ')} attack it)`);
  }

  // what the rest of the army looks like: the sister piece (same kind, same colour) after the move
  const map = boardMap(after);
  const sisters = Object.keys(map).filter((s) => s !== mv.to && map[s].color === mover && map[s].type === mv.piece && mv.piece !== 'p' && mv.piece !== 'k');
  for (const s of sisters.slice(0, 1)) {
    const j = jobsOf(afterFen, s);
    if (!j) continue;
    const bits = [];
    if (j.guards.length) bits.push(`guards ${listSquares(j.guards)}`);
    const d = j.defends.filter((x) => x.type !== 'p' && x.type !== j.type).slice(0, 2);
    if (d.length) bits.push(`defends ${listSquares(d.map((x) => `the ${name(x.type)} on ${x.square}`))}`);
    if (j.file && j.file !== 'closed') bits.push(`holds the ${j.file} ${s[0]}-file`);
    keeps.push(`the ${name(mv.piece)} on ${s} stays and ${bits.length ? bits.join(' and ') : `has ${j.mobility} square${j.mobility === 1 ? '' : 's'} to use`}`);
  }
  return { uci, san: mv.san, mover, piece: mv.piece, from: mv.from, to: mv.to, captured: mv.captured || null, gains, costs, keeps, before, here, ins };
}

/** What one of two same-square rivals was doing before the move: the case for NOT moving it. */
export function dutyLine(fen, sq) {
  const j = jobsOf(fen, sq); if (!j) return '';
  const bits = [];
  if (j.guards.length) bits.push(`guards ${listSquares(j.guards)} by the king`);
  const d = j.defends.filter((x) => x.type !== 'p' && x.type !== j.type).slice(0, 2);
  if (d.length) bits.push(`defends ${listSquares(d.map((x) => `the ${name(x.type)} on ${x.square}`))}`);
  if (j.attacks.length) bits.push(`pressures ${listSquares(j.attacks.slice(0, 2).map((x) => `the ${name(x.type)} on ${x.square}`))}`);
  if (j.file && j.file !== 'closed') bits.push(`controls the ${j.file} ${sq[0]}-file`);
  return `The ${name(j.type)} on ${sq} ${bits.length ? bits.join(', ') : `is doing little (${j.mobility} square${j.mobility === 1 ? '' : 's'})`}.`;
}

/** Weight of a piece's duties: used to say which of two rivals is the one to move. */
export function dutyWeight(fen, sq) {
  const j = jobsOf(fen, sq); if (!j) return 0;
  return j.defends.filter((d) => d.type !== j.type).reduce((a, d) => a + Math.max(1, VAL[d.type] || 1), 0) + j.guards.length * 1.5 + (j.file === 'open' ? 2 : j.file === 'half-open' ? 1 : 0) + j.attacks.reduce((a, d) => a + (VAL[d.type] || 1) * 0.5, 0);
}

/**
 * Side-by-side comparison of two moves.
 * @returns {{a:object,b:object,sameTarget:boolean,rule:string|null,lessBusy:string|null}}
 */
export function compareMoves(fen, uciA, uciB) {
  const a = moveFacts(fen, uciA), b = moveFacts(fen, uciB);
  if (!a || !b) return null;
  const sameTarget = a.piece === b.piece && a.to === b.to && a.from !== b.from && a.piece !== 'p' && a.piece !== 'k';
  let rule = null, lessBusy = null;
  if (sameTarget) {
    const wa = dutyWeight(fen, a.from), wb = dutyWeight(fen, b.from);
    if (Math.abs(wa - wb) >= 1) lessBusy = wa < wb ? a.uci : b.uci;
    // a rook or knight on the king's side usually stays to protect the king; the one on the far wing is the one to bring over
    const ch = safe(fen), map = ch ? boardMap(ch) : {};
    const ks = Object.keys(map).find((q) => map[q].type === 'k' && map[q].color === a.mover);
    const kingSide = ks ? FILES.indexOf(ks[0]) >= 5 : false, queenSide = ks ? FILES.indexOf(ks[0]) <= 2 : false;
    const near = (sq) => (kingSide ? FILES.indexOf(sq[0]) >= 4 : queenSide ? FILES.indexOf(sq[0]) <= 3 : false);
    const flank = (near(a.from) !== near(b.from) && (kingSide || queenSide))
      ? ` As a rule, the ${name(a.piece)} nearest your king (the one on ${near(a.from) ? a.from : b.from}) stays to guard it, and the one on the far wing (${near(a.from) ? b.from : a.from}) is the one you bring into the game.` : '';
    rule = `Both ${name(a.piece)}s can reach ${a.to}, so the real question is which one to take away from its post. ${lessBusy
      ? `The ${name(a.piece)} on ${lessBusy === a.uci ? a.from : b.from} has fewer jobs, so it is the one to move: move the piece that is doing less, keep the one that is protecting something.`
      : 'Their jobs are about equal here, so the choice comes down to which one you want to keep on its file.'}${flank}`;
  }
  return { a, b, sameTarget, rule, lessBusy, dutyA: dutyLine(fen, a.from), dutyB: dutyLine(fen, b.from) };
}
