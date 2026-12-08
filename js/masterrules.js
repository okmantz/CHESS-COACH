// The grandmaster "rules", checked against the board. DOM-free. Each check answers: did this move follow the rule?
//   status 'yes' | 'no' | null (null = the rule had nothing to say about this move)
// These are habits, not laws: the coach always puts the engine's verdict first.
import { Chess } from '../vendor/chess.js';
import { moveInsight, hangingPieces, threatsAgainst, positionFacts } from './insight.js';
import { countAttack } from './attackcount.js';
import { leastActive, activityScore } from './ccta.js';
import { see } from './see.js';
import { phaseOf, VAL, NAMES, boardMap } from './themes.js';

const opp = (c) => (c === 'w' ? 'b' : 'w');
const yes = (text) => ({ status: 'yes', text });
const no = (text) => ({ status: 'no', text });
const NA = { status: null, text: '' };

const material = (fen, color) => Object.values(boardMap(new Chess(fen))).reduce((a, p) => a + (p.type === 'k' ? 0 : (p.color === color ? 1 : -1) * VAL[p.type]), 0);
function pawnWeaknesses(fen, color) {
  const files = {};
  for (const [s, p] of Object.entries(boardMap(new Chess(fen)))) if (p.type === 'p' && p.color === color) files[s[0]] = (files[s[0]] || 0) + 1;
  let n = 0;
  for (const [f, count] of Object.entries(files)) {
    if (count > 1) n += count - 1;
    const i = f.charCodeAt(0);
    if (!files[String.fromCharCode(i - 1)] && !files[String.fromCharCode(i + 1)]) n += count;
  }
  return n;
}
export function passedPawns(fen, color) {
  const map = boardMap(new Chess(fen));
  const enemy = Object.entries(map).filter(([, p]) => p.type === 'p' && p.color !== color).map(([s]) => s);
  return Object.entries(map).filter(([s, p]) => p.type === 'p' && p.color === color && !enemy.some((e) => Math.abs(e.charCodeAt(0) - s.charCodeAt(0)) <= 1 && (color === 'w' ? +e[1] > +s[1] : +e[1] < +s[1]))).map(([s]) => s);
}
const centreDist = (s) => Math.max(Math.abs(s.charCodeAt(0) - 100.5), Math.abs(+s[1] - 4.5));

/** Everything the checks need, computed once per move. */
function context(fen, uci) {
  const ins = moveInsight(fen, uci);
  if (!ins) return null;
  const ch = new Chess(fen);
  const mv = ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const after = ch.fen();
  const me = ins.mover;
  // net material of the move itself: what it takes, minus what they can win back on that square
  let net = 0;
  try { net = (mv.captured ? VAL[mv.captured] : 0) - see(after, mv.to, opp(me)); } catch (e) { net = 0; }
  const sacrifice = net <= -2 && !ch.isCheckmate();
  const forcing = ch.inCheck() || ins.threatensMate || ins.attacks.some((a) => a.wins || a.undefended);
  return { fen, uci, ins, mv, after, me, net, sacrifice, forcing, phase: phaseOf(fen), moveNo: +fen.split(' ')[5], check: ch.inCheck() };
}

export const CHECKS = {
  center(c) {
    if (c.phase !== 'opening' && c.moveNo > 15) return NA;
    if (c.ins.centerPawn || c.ins.occupiesCenter || c.ins.controlsCenter) return yes('It fights for the centre.');
    return c.moveNo <= 8 && !c.ins.develops && !c.ins.castled && !c.mv.captured && !c.check ? no('It does nothing for the centre.') : NA;
  },
  develop(c) {
    if (c.moveNo > 14) return NA;
    if (c.ins.develops) return yes(`A new piece joins the game (${NAMES[c.mv.piece]}).`);
    if (c.ins.castled) return yes('Castling brings the rook into play.');
    if (c.mv.captured || c.check || c.forcing) return NA;
    if (positionFacts(c.fen, c.me).homeLeft > 0 && ['n', 'b', 'q'].includes(c.mv.piece) && c.mv.from[1] !== (c.me === 'w' ? '1' : '8')) return no('It moves a piece twice while others are still at home.');
    return NA;
  },
  kingSafety(c) {
    if (c.phase === 'endgame') return NA;
    if (c.ins.castled) return yes('Your king is safe now.');
    if (c.mv.piece === 'k') return no('Walking the king gives up safety.');
    const f = positionFacts(c.fen, c.me);
    if (f.castled && c.mv.piece === 'p' && f.kingSquare && Math.abs(c.mv.from.charCodeAt(0) - f.kingSquare.charCodeAt(0)) <= 1 && !c.mv.captured) return no('It loosens the pawns in front of your king.');
    return NA;
  },
  attackers(c) {
    if (c.moveNo < 8 || c.phase === 'endgame') return NA;
    const a = countAttack(c.fen, opp(c.me)), b = countAttack(c.after, opp(c.me));
    if (!a || !b) return NA;
    const count = `${b.attackers.length} attackers against ${b.defenders.length} defenders around their king.`;
    if (b.attackers.length > a.attackers.length) return yes(`Another attacker joins: ${count}`);
    if (b.verdict === 'attack' && b.attackers.length >= 2 && b.defenders.length < a.defenders.length) return yes(`A defender is gone: ${count}`);
    if (b.attackers.length < a.attackers.length && !c.mv.captured) return no(`An attacker leaves: ${count}`);
    return NA;
  },
  sacrifice(c) {
    if (!c.sacrifice) return NA;
    const a = countAttack(c.after, opp(c.me));
    if (a && a.verdict === 'attack') return yes(`A sacrifice with the numbers behind it: ${a.attackers.length} attackers, ${a.defenders.length} defenders.`);
    if (c.forcing) return yes('You give material and they must respond to your threat.');
    return no('You give material without a threat or more attackers than defenders.');
  },
  initiative(c) {
    if (c.moveNo < 6) return NA;
    if (c.check) return yes('A check: they have no choice but to react.');
    if (c.forcing) return yes('It makes a threat they must answer, so you keep the initiative.');
    if (c.ins.develops) return yes('You gain time by bringing out another piece.');
    return no('No threat: they get a free move.');
  },
  tension(c) {
    const equal = c.mv.captured && Math.abs(VAL[c.mv.captured] - VAL[c.mv.piece]) <= 0.25 && c.net === 0;
    if (equal && !c.check) return no('An even trade releases the tension. Take only when it gains you something.');
    if (!c.mv.captured) {
      const could = new Chess(c.fen).moves({ verbose: true }).some((m) => m.captured && Math.abs(VAL[m.captured] - VAL[m.piece]) <= 0.25);
      if (could) return yes('You keep the tension and make them worry about it.');
    }
    return NA;
  },
  worstPiece(c) {
    if (c.moveNo < 8) return NA;
    if (leastActive(c.fen).squares.includes(c.mv.from)) return yes(`You improve your least active piece (from ${c.mv.from}).`);
    if (activityScore(c.after, c.me) >= activityScore(c.fen, c.me) + 3) return yes('Your pieces become noticeably more active.');
    return NA;
  },
  prophylaxis(c) {
    const before = threatsAgainst(c.fen, c.me, { limit: 4 }).length;
    if (before && threatsAgainst(c.after, c.me, { limit: 4 }).length < before) return yes('You stop their idea before doing your own thing.');
    if (c.moveNo >= 8 && !c.check && activityScore(c.after, opp(c.me)) <= activityScore(c.fen, opp(c.me)) - 3) return yes('You take squares away from their pieces.');
    if (hangingPieces(c.after, c.me).length > hangingPieces(c.fen, c.me).length && !c.forcing) return no('You did not check what they wanted: something is now loose.');
    return NA;
  },
  structure(c) {
    if (pawnWeaknesses(c.after, c.me) > pawnWeaknesses(c.fen, c.me)) return no('It leaves you a doubled or isolated pawn.');
    if (pawnWeaknesses(c.after, opp(c.me)) > pawnWeaknesses(c.fen, opp(c.me))) return yes('Their pawns are damaged for the rest of the game.');
    return NA;
  },
  openFile(c) {
    if (c.mv.piece !== 'r' && c.mv.piece !== 'q') return NA;
    if (c.ins.openFile || c.ins.semiOpenFile) return yes(`Heavy piece on the ${c.mv.to[0]}-file, where it has work to do.`);
    return NA;
  },
  simplify(c) {
    if (material(c.fen, c.me) < 2 || !c.mv.captured) return NA;
    return c.net >= 0 ? yes('Ahead in material, you trade and make the win simpler.') : NA;
  },
  passer(c) {
    const mine = passedPawns(c.after, c.me);
    if (!mine.length) return NA;
    if (c.mv.piece === 'p' && mine.includes(c.mv.to)) return yes(`The passed pawn on ${c.mv.to} advances.`);
    if ((c.mv.piece === 'r' || c.mv.piece === 'k') && mine.some((p) => p[0] === c.mv.to[0] || Math.abs(p.charCodeAt(0) - c.mv.to.charCodeAt(0)) <= 1 && c.mv.piece === 'k')) return yes('You support your passed pawn.');
    return NA;
  },
  activeKing(c) {
    if (c.phase !== 'endgame') return NA;
    if (c.mv.piece === 'k' && centreDist(c.mv.to) < centreDist(c.mv.from)) return yes('In the endgame the king is a fighting piece: it heads to the centre.');
    return NA;
  },
};

/** Check one move against a master's rules. @returns [{id,status,text}] in the same order as `ids`. */
export function checkMove(fen, uci, ids) {
  const c = context(fen, uci);
  if (!c) return [];
  return ids.map((id) => {
    let r = NA;
    try { r = CHECKS[id] ? CHECKS[id](c) : NA; } catch (e) { r = NA; }
    return { id, ...r };
  });
}

/** Style score from many checks: share of the rules that applied and were followed. */
export function styleScore(results) {
  const said = results.filter((r) => r.status);
  return said.length ? Math.round((100 * said.filter((r) => r.status === 'yes').length) / said.length) : null;
}
