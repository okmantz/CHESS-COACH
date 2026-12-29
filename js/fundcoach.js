// The brain of the Fundamentals course (Learn > Fundamentals). DOM-free so the screens, the position generator
// (scripts/gen-fundbank.mjs) and the tests all use exactly the same rules:
//   - board facts: who defends what, what hangs, pawn weaknesses, piece activity, material
//   - for every concept: a test that says whether a move (or a tapped square) actually practises the idea, and why
//   - explainMove(): the detailed feedback shown after EVERY move, right or wrong
// Stockfish decides whether a move is sound. These rules decide whether it shows the skill being trained.
import { Chess } from '../vendor/chess.js';
import { see } from './see.js';
import { boardMap, pieceTargets, fileOf, rankOf, sq as mkSq } from './themes.js';
import { moveInsight, narrateInsight, threatsAgainst, hangingPieces, asSideToMove } from './insight.js';

export const PV = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const SIDE = { w: 'White', b: 'Black' };
const FILES = 'abcdefgh';
export const opp = (c) => (c === 'w' ? 'b' : 'w');
export const uciOf = (m) => m.from + m.to + (m.promotion || '');
const HOME = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };

export const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

export function play(fen, uci) {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { chess: c, move: m, fen: c.fen() };
  } catch (e) { return null; }
}
export function sanOf(fen, uci) { const r = play(fen, uci); return r ? r.move.san : uci; }
export function sanLine(fen, ucis = [], n = 6) {
  const c = new Chess(fen), out = [];
  for (const u of ucis.slice(0, n)) {
    const no = c.fen().split(' ')[5], turn = c.turn();
    let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { break; }
    out.push(turn === 'w' ? `${no}.${m.san}` : out.length ? m.san : `${no}…${m.san}`);
  }
  return out.join(' ');
}

/* ------------------------------------------------------------------ board facts */

export function piecesOf(map, color, { pawns = true, king = false } = {}) {
  return Object.keys(map).filter((s) => map[s].color === color && (pawns || map[s].type !== 'p') && (king || map[s].type !== 'k')).sort();
}
export const defendersOf = (chess, square) => { const p = chess.get(square); return p ? chess.attackers(square, p.color).filter((x) => x !== square) : []; };
export const attackersOf = (chess, square) => { const p = chess.get(square); return p ? chess.attackers(square, opp(p.color)) : []; };
const named = (map, s) => `${PN[map[s].type]} on ${s}`;
export const namedList = (map, squares) => list(squares.map((s) => `the ${named(map, s)}`));

/** Pieces with no defender at all (kings excluded; pawns only when asked). */
export function undefended(fen, color, { pawns = false } = {}) {
  const c = new Chess(fen), map = boardMap(c);
  return piecesOf(map, color, { pawns }).filter((s) => !defendersOf(c, s).length);
}
/** Pieces the opponent can win by capturing, counted through every recapture. */
export const hanging = (fen, color) => hangingPieces(fen, color).map((x) => x.square);

export function materialOf(fen, color) {
  const map = boardMap(new Chess(fen));
  return Object.values(map).reduce((a, p) => a + (p.color === color && p.type !== 'k' ? PV[p.type] : 0), 0);
}
export const materialLead = (fen, color) => materialOf(fen, color) - materialOf(fen, opp(color));

/** Squares a piece can move to (as if it were its owner's turn). */
export function mobility(fen, square) {
  const p = new Chess(fen).get(square);
  if (!p) return 0;
  try { return new Chess(asSideToMove(fen, p.color)).moves({ square }).length; } catch (e) { return 0; }
}

/** How little each of `color`'s pieces is doing. Higher = worse. Rooks and queens at home early are not counted. */
export function worstPieces(fen, color) {
  const map = boardMap(new Chess(fen));
  const out = [];
  for (const s of piecesOf(map, color, { pawns: false })) {
    const t = map[s].type;
    if (t !== 'n' && t !== 'b') continue;
    const mob = mobility(fen, s), home = HOME[color].includes(s), rim = t === 'n' && (s[0] === 'a' || s[0] === 'h');
    out.push({ square: s, type: t, mob, home, rim, score: (home ? 5 : 0) + (rim ? 2 : 0) + Math.max(0, (t === 'n' ? 6 : 8) - mob) });
  }
  return out.sort((a, b) => b.score - a.score || a.mob - b.mob);
}

/** Pawn weaknesses and strengths for one side. */
export function pawnFacts(fen, color) {
  const map = boardMap(new Chess(fen));
  const mine = piecesOf(map, color).filter((s) => map[s].type === 'p');
  const theirs = piecesOf(map, opp(color)).filter((s) => map[s].type === 'p');
  const dir = color === 'w' ? 1 : -1;
  const onFile = (arr, f) => arr.filter((s) => fileOf(s) === f);
  const isolated = mine.filter((s) => !onFile(mine, fileOf(s) - 1).length && !onFile(mine, fileOf(s) + 1).length);
  const doubled = mine.filter((s) => onFile(mine, fileOf(s)).length > 1);
  const passed = mine.filter((s) => !theirs.some((t) => Math.abs(fileOf(t) - fileOf(s)) <= 1 && (rankOf(t) - rankOf(s)) * dir > 0) && !mine.some((m) => m !== s && fileOf(m) === fileOf(s) && (rankOf(m) - rankOf(s)) * dir > 0));
  const backward = mine.filter((s) => {
    if (isolated.includes(s) || passed.includes(s)) return false;
    const f = fileOf(s), r = rankOf(s);
    const neighbours = mine.filter((m) => Math.abs(fileOf(m) - f) === 1);
    if (neighbours.some((m) => (rankOf(m) - r) * dir <= 0)) return false;      // a neighbour is level or behind: it can still be supported
    const stopR = r + dir;
    if (stopR < 0 || stopR > 7) return false;
    return theirs.some((t) => Math.abs(fileOf(t) - f) === 1 && rankOf(t) === stopR + dir);   // the square in front is covered by an enemy pawn
  });
  let islands = 0, prev = false;
  for (let f = 0; f < 8; f++) { const has = onFile(mine, f).length > 0; if (has && !prev) islands++; prev = has; }
  return { pawns: mine, isolated, doubled, backward, passed, islands };
}

/** The rearmost pawn of each enemy pawn chain of two or more (the pawn nothing else in the chain protects). */
export function chainBases(fen, color) {
  const map = boardMap(new Chess(fen));
  const mine = piecesOf(map, color).filter((s) => map[s].type === 'p');
  const back = color === 'w' ? -1 : 1;
  const has = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8 && mine.includes(mkSq(f, r));
  return mine.filter((s) => {
    const f = fileOf(s), r = rankOf(s);
    const protectedByPawn = has(f - 1, r + back) || has(f + 1, r + back);
    const protects = has(f - 1, r - back) || has(f + 1, r - back);
    return !protectedByPawn && protects;
  });
}

/** True when the pawn move touches an enemy pawn (a pawn break). */
export function isBreak(fen, uci) {
  const r = play(fen, uci);
  if (!r || r.move.piece !== 'p' || r.move.captured) return false;
  const map = boardMap(r.chess);
  return pieceTargets(map, r.move.to).some((t) => t.piece.color !== r.move.color && t.piece.type === 'p');
}

/** Threats that matter: mate, real material, a fork or a new queen. */
export const realThreats = (fen, victim) => threatsAgainst(fen, victim, { limit: 8 }).filter((t) => t.severity >= 28 && t.kind !== 'check');

/** Targets the piece on `square` now hits that cannot comfortably be ignored: the king, loose pieces or bigger pieces. */
export function forkTargets(fenAfter, square) {
  const c = new Chess(fenAfter), map = boardMap(c), me = map[square];
  if (!me) return [];
  return pieceTargets(map, square).filter((t) => t.piece.color !== me.color && t.piece.type !== 'p'
    && (t.piece.type === 'k' || PV[t.piece.type] > PV[me.type] || !defendersOf(c, t.square).length)).map((t) => t.square);
}

/** Material the mover nets from a capture once every recapture is counted. */
export function captureGain(fen, uci) {
  const r = play(fen, uci);
  if (!r || !r.move.captured) return 0;
  const back = see(r.fen, r.move.to, r.chess.turn());
  return PV[r.move.captured] - Math.max(0, back) + (r.move.promotion ? PV[r.move.promotion] - 1 : 0);
}

/* ------------------------------------------------------------------ move tests: does this move show the skill? */

const no = (why) => ({ ok: false, why });
const yes = (why) => ({ ok: true, why });

export const MOVE_TESTS = {
  take(fen, uci) {
    const r = play(fen, uci), before = boardMap(new Chess(fen));
    if (!r.move.captured) {
      const free = new Chess(fen).moves({ verbose: true }).filter((m) => m.captured && captureGain(fen, uciOf(m)) > 0);
      return no(free.length ? `${r.move.san} takes nothing, but material was there to be won. Look at ${namedList(before, [...new Set(free.map((m) => m.to))])}.` : `${r.move.san} takes nothing.`);
    }
    const g = captureGain(fen, uci);
    const t = `the ${PN[r.move.captured]} on ${r.move.to}`;
    const defs = defendersOf(new Chess(fen), r.move.to);
    if (g > 0) return yes(defs.length ? `${r.move.san} wins ${t}: it is defended by ${namedList(before, defs)}, but after all the recaptures you are still ${g} point${g === 1 ? '' : 's'} ahead.` : `${r.move.san} wins ${t}, which had no defender at all.`);
    return no(`${r.move.san} captures ${t}, but it is defended by ${namedList(before, defs)}. Counting every recapture you ${g === 0 ? 'only trade evenly' : `lose ${-g} point${g === -1 ? '' : 's'}`}.`);
  },
  safe(fen, uci) {
    const r = play(fen, uci), me = r.move.color, after = boardMap(r.chess);
    const h = hangingPieces(r.fen, me);
    const gain = r.move.captured ? captureGain(fen, uci) : 0;
    if (h.length && !(h.length === 1 && h[0].square === r.move.to && gain >= 0)) return no(`After ${r.move.san}, ${namedList(after, h.map((x) => x.square))} can be won by capturing.`);
    const t = realThreats(r.fen, me);
    if (t.length) return no(`After ${r.move.san} they still have ${t[0].san}: ${t[0].text}`);
    return yes(`After ${r.move.san} nothing of yours can be won by a capture.`);
  },
  double(fen, uci) {
    const r = play(fen, uci), map = boardMap(r.chess);
    const targets = forkTargets(r.fen, r.move.to);
    const back = r.move.captured ? 0 : see(r.fen, r.move.to, r.chess.turn());
    if (targets.length < 2) return no(`${r.move.san} attacks ${targets.length ? `only ${namedList(map, targets)}` : 'no loose or bigger piece'}. A double attack needs two targets at once.`);
    if (back > 0 && !targets.some((s) => map[s].type === 'k' && back < 3)) return no(`${r.move.san} does hit ${namedList(map, targets)}, but your ${PN[map[r.move.to].type]} can simply be captured on ${r.move.to}.`);
    return yes(`${r.move.san} attacks ${namedList(map, targets)} at the same time. They can only deal with one.`);
  },
  connect(fen, uci) {
    const r = play(fen, uci), me = r.move.color, after = boardMap(r.chess);
    const b = undefended(fen, me), a = undefended(r.fen, me);
    if (hanging(r.fen, me).length) return no(`After ${r.move.san}, ${namedList(after, hanging(r.fen, me))} can be won.`);
    if (a.length >= b.length) return no(a.length ? `After ${r.move.san} you still have ${namedList(after, a)} with no defender.` : `${r.move.san} does not improve how your pieces protect each other.`);
    return yes(`Before the move ${b.length} of your pieces had no defender. After ${r.move.san} ${a.length ? `only ${a.length} ${a.length === 1 ? 'is' : 'are'} left (${namedList(after, a)})` : 'every one of them is protected'}.`);
  },
  worst(fen, uci) {
    const r = play(fen, uci), me = r.move.color;
    const w = worstPieces(fen, me);
    if (r.move.flags.includes('k') || r.move.flags.includes('q')) return no(`Castling is useful, but the question is which minor piece is doing the least.`);
    const top = w.filter((x) => w[0] && x.score >= w[0].score - 1);
    const hit = top.find((x) => x.square === r.move.from);
    if (!hit) return no(w[0] ? `Your least active piece is the ${PN[w[0].type]} on ${w[0].square} (${w[0].mob} move${w[0].mob === 1 ? '' : 's'}${w[0].home ? ', still at home' : ''}). ${r.move.san} leaves it there.` : 'Look for the minor piece with the fewest squares.');
    const mob = mobility(r.fen, r.move.to);
    if (see(r.fen, r.move.to, r.chess.turn()) > 0) return no(`You picked the right piece, but on ${r.move.to} it can be captured.`);
    if (mob <= hit.mob && !hit.home && !hit.rim) return no(`You moved the right piece, but from ${r.move.to} it is no more active (${hit.mob} moves before, ${mob} now).`);
    const was = `The ${PN[hit.type]} was your least active piece (${hit.mob} moves${hit.home ? ', still on its start square' : ''}).`;
    return yes(mob > hit.mob ? `${was} On ${r.move.to} it has ${mob}.` : `${was} From ${r.move.to} it has joined the game and your pieces behind it are freer.`);
  },
  pile(fen, uci) {
    const r = play(fen, uci), me = r.move.color, before = new Chess(fen), map = boardMap(r.chess);
    const gained = piecesOf(map, opp(me)).filter((s) => before.get(s) && r.chess.attackers(s, me).length > before.attackers(s, me).length && r.chess.attackers(s, me).length >= 2);
    if (see(r.fen, r.move.to, r.chess.turn()) > 0 && !r.move.captured) return no(`${r.move.san} puts your piece where it can simply be captured.`);
    if (!gained.length) return no(`${r.move.san} does not add a second attacker to anything.`);
    const t = gained.sort((a, b) => PV[map[b].type] - PV[map[a].type])[0];
    const a = r.chess.attackers(t, me), d = r.chess.attackers(t, opp(me));
    return yes(`${r.move.san} brings another piece against ${namedList(map, [t])}: ${a.length} attackers (${namedList(map, a)}) against ${d.length} defender${d.length === 1 ? '' : 's'}.`);
  },
  develop(fen, uci) {
    const r = play(fen, uci), me = r.move.color;
    if (r.move.flags.includes('k') || r.move.flags.includes('q')) return yes('Castling puts your king in safety and brings a rook into play.');
    if (!(r.move.piece === 'n' || r.move.piece === 'b') || !HOME[me].includes(r.move.from)) {
      const left = HOME[me].filter((s) => { const p = new Chess(fen).get(s); return p && p.color === me && (p.type === 'n' || p.type === 'b'); });
      return no(`${r.move.san} does not bring a new piece into the game${left.length ? `; ${namedList(boardMap(new Chess(fen)), left)} ${left.length === 1 ? 'is' : 'are'} still at home` : ''}.`);
    }
    if (see(r.fen, r.move.to, r.chess.turn()) > 0 && !r.move.captured) return no(`You developed a piece, but it can be captured on ${r.move.to}.`);
    return yes(`${r.move.san} brings a new ${PN[r.move.piece]} into the game.`);
  },
  rooks(fen, uci) {
    const r = play(fen, uci), me = r.move.color;
    if (r.move.piece !== 'r') return no(`${r.move.san} is not a rook move. Find the file a rook can use.`);
    const map = boardMap(r.chess), f = r.move.to[0];
    const onFile = Object.keys(map).filter((s) => s[0] === f && map[s].type === 'p');
    const open = !onFile.length, semi = !open && !onFile.some((s) => map[s].color === me);
    const double = Object.keys(map).some((s) => s !== r.move.to && s[0] === f && map[s].color === me && map[s].type === 'r');
    if (see(r.fen, r.move.to, r.chess.turn()) > 0) return no(`The rook can be captured on ${r.move.to}.`);
    if (open || semi || double) return yes(`${r.move.san} puts the rook on ${open ? `the open ${f}-file` : semi ? `the half-open ${f}-file` : `the ${f}-file`}${double ? ', doubled with your other rook' : ''}.`);
    return no(`The ${f}-file is blocked by your own pawn, so the rook cannot do anything there.`);
  },
  threat(fen, uci) {
    const me = fen.split(' ')[1], r = play(fen, uci);
    const t = realThreats(fen, me), h = hanging(fen, me);
    const still = realThreats(r.fen, me);
    const gain = r.move.captured ? captureGain(fen, uci) : 0;
    const hang = hangingPieces(r.fen, me).filter((x) => !(x.square === r.move.to && gain >= 0));
    if (still.length && !r.chess.inCheck()) return no(`${r.move.san} ignores their idea: ${still[0].text}`);
    if (hang.length && !r.chess.inCheck()) return no(`After ${r.move.san}, ${namedList(boardMap(r.chess), hang.map((x) => x.square))} can be won.`);
    const what = t[0] ? t[0].text : h.length ? `they could win ${namedList(boardMap(new Chess(fen)), h)}.` : '';
    return yes(`Their threat was: ${what} ${r.move.san} deals with it.`);
  },
  forcing(fen, uci) {
    const r = play(fen, uci), me = r.move.color;
    if (r.chess.inCheck()) return yes(`${r.move.san} is a check, the most forcing kind of move.`);
    if (r.move.captured) return captureGain(fen, uci) >= 0 ? yes(`${r.move.san} is a capture that works.`) : no(`${r.move.san} is a capture, but it loses material after the recapture.`);
    const t = realThreats(r.fen, opp(me));
    if (t.length) return yes(`${r.move.san} creates a threat: ${t[0].san} next.`);
    return no(`${r.move.san} is a quiet move. Check every check, capture and threat first.`);
  },
  castle(fen, uci) {
    const r = play(fen, uci);
    return r.move.flags.includes('k') || r.move.flags.includes('q') ? yes(`${r.move.san} takes your king out of the centre.`) : no(`${r.move.san} leaves your king in the centre.`);
  },
  push(fen, uci) {
    const r = play(fen, uci), me = r.move.color;
    const f = pawnFacts(fen, me);
    if (r.move.piece !== 'p') return no(f.passed.length ? `${r.move.san} does not use your passed pawn on ${list(f.passed)}.` : `${r.move.san} is not a pawn move.`);
    if (!f.passed.includes(r.move.from) && !pawnFacts(r.fen, me).passed.includes(r.move.to)) return no(`That pawn is not passed and ${r.move.san} does not make it passed.`);
    return yes(f.passed.includes(r.move.from) ? `${r.move.san} pushes your passed pawn. No enemy pawn can stop it, only pieces.` : `${r.move.san} creates a passed pawn.`);
  },
  break(fen, uci) {
    const r = play(fen, uci);
    if (!isBreak(fen, uci)) {
      const br = new Chess(fen).moves({ verbose: true }).filter((m) => m.piece === 'p' && isBreak(fen, uciOf(m))).map((m) => m.san);
      return no(`${r.move.san} does not challenge any enemy pawn.${br.length ? ` The breaks available are ${list(br)}.` : ''}`);
    }
    const map = boardMap(r.chess);
    const hit = pieceTargets(map, r.move.to).filter((t) => t.piece.color !== r.move.color && t.piece.type === 'p').map((t) => t.square);
    return yes(`${r.move.san} hits their pawn${hit.length > 1 ? 's' : ''} on ${list(hit)} and forces them to decide.`);
  },
  endgame(fen, uci) {
    const r = play(fen, uci);
    return yes(`${r.move.san} is the ${r.move.piece === 'k' ? 'king move' : 'pawn move'} that keeps the advantage.`);
  },
  tradeAhead(fen, uci) {
    const r = play(fen, uci), lead = materialLead(fen, r.move.color);
    if (!r.move.captured) {
      const offers = r.move.piece !== 'p' && r.move.piece !== 'k' && r.chess.attackers(r.move.to, r.chess.turn()).some((s) => r.chess.get(s).type === r.move.piece) && r.chess.attackers(r.move.to, r.move.color).length;
      return offers ? yes(`${r.move.san} offers a trade of ${PN[r.move.piece]}s. You are ${lead} points up, so every trade helps.`) : no(`You are ${lead} points up and there is a piece trade available. ${r.move.san} keeps pieces on and gives them chances.`);
    }
    if (r.move.captured === 'p') return no(`${r.move.san} trades or takes a pawn. When ahead, trade pieces and keep pawns: pawns are what you win the ending with.`);
    if (captureGain(fen, uci) < 0) return no(`${r.move.san} gives up material.`);
    return yes(`You are ${lead} points up. ${r.move.san} takes a piece off the board, which shrinks their counterplay and makes your extra material matter more.`);
  },
  keep(fen, uci) {
    const r = play(fen, uci), lead = materialLead(fen, r.move.color);
    if (r.move.captured) {
      return captureGain(fen, uci) > 0 ? yes(`${r.move.san} actually wins material, which beats any rule about trading.`)
        : no(`You are ${-lead} points down. ${r.move.san} trades pieces, which brings them closer to a simple winning ending.`);
    }
    const h = hanging(r.fen, r.move.color);
    if (h.length) return no(`You avoided the trade, but ${namedList(boardMap(r.chess), h)} can now be won.`);
    return yes(`You are ${-lead} points down and ${r.move.san} keeps the pieces on, so you still have chances to create problems.`);
  },
  recapture(fen, uci, item = {}) {
    const r = play(fen, uci);
    if (item.sq && r.move.to !== item.sq) return no(`${r.move.san} does not take back on ${item.sq}.`);
    if (!r.move.captured) return no(`${r.move.san} is not a recapture.`);
    return yes(`${r.move.san} takes back.`);
  },
};

/* ------------------------------------------------------------------ tap tests: which squares answer the question, and why */

const describeDefence = (c, map, s) => {
  const d = defendersOf(c, s), a = attackersOf(c, s);
  return `${d.length ? `defended by ${namedList(map, d)}` : 'not defended by anything'}${a.length ? `, attacked by ${namedList(map, a)}` : ', not attacked'}`;
};

export const TAP_TESTS = {
  loose: {
    prompt: () => 'Tap every piece (either colour, pawns not needed) that has NO defender.',
    answers: (fen) => [...undefended(fen, 'w'), ...undefended(fen, 'b')],
    why(fen, s) {
      const c = new Chess(fen), map = boardMap(c);
      if (!map[s]) return `${s} is empty.`;
      if (map[s].type === 'k') return 'The king cannot be captured, so it is never counted.';
      if (map[s].type === 'p') return `That is a pawn. Loose pawns matter too, but this drill asks for pieces.`;
      return `The ${SIDE[map[s].color]} ${named(map, s)} is ${describeDefence(c, map, s)}.`;
    },
  },
  winnable: {
    prompt: (fen) => `${SIDE[fen.split(' ')[1]]} to move. Tap every enemy piece or pawn you could WIN by capturing (count the recaptures).`,
    answers: (fen) => hanging(fen, opp(fen.split(' ')[1])),
    why(fen, s) {
      const c = new Chess(fen), map = boardMap(c), me = fen.split(' ')[1];
      if (!map[s]) return `${s} is empty.`;
      if (map[s].color === me) return 'That is your own piece.';
      const a = attackersOf(c, s), d = defendersOf(c, s);
      if (!a.length) return `Nothing of yours attacks the ${named(map, s)}${d.length ? '' : ' (it is loose, so look for a move that hits it)'}.`;
      const net = see(fen, s, me);
      return `The ${named(map, s)}: ${a.length} attacker${a.length === 1 ? '' : 's'} (${namedList(map, a)}), ${d.length} defender${d.length === 1 ? '' : 's'}${d.length ? ` (${namedList(map, d)})` : ''}. Best exchange result for you: ${net > 0 ? `+${net}` : net}.`;
    },
  },
  worst: {
    prompt: (fen) => `Tap ${SIDE[fen.split(' ')[1]]}'s worst-placed knight or bishop.`,
    answers(fen) { const w = worstPieces(fen, fen.split(' ')[1]); return w.length ? [w[0].square] : []; },
    why(fen, s) {
      const map = boardMap(new Chess(fen)), me = fen.split(' ')[1];
      const x = worstPieces(fen, me).find((p) => p.square === s);
      if (!x) return map[s] ? `The question is about your own knights and bishops.` : `${s} is empty.`;
      return `The ${named(map, s)} has ${x.mob} move${x.mob === 1 ? '' : 's'}${x.home ? ' and is still on its start square' : ''}${x.rim ? ' and sits on the rim' : ''}.`;
    },
  },
  target: {
    prompt: (fen) => `${SIDE[fen.split(' ')[1]]} to move. What is under threat? Tap your pieces (or pawns) they could win if it were their turn.`,
    answers: (fen) => hanging(fen, fen.split(' ')[1]),
    why(fen, s) {
      const c = new Chess(fen), map = boardMap(c), me = fen.split(' ')[1];
      if (!map[s] || map[s].color !== me) return 'Tap one of your own pieces.';
      const a = attackersOf(c, s);
      if (!a.length) return `Nothing attacks the ${named(map, s)}.`;
      const net = see(fen, s, opp(me));
      return `The ${named(map, s)} is ${describeDefence(c, map, s)}. If they capture, they ${net > 0 ? `come out ${net} ahead` : 'gain nothing'}.`;
    },
  },
  weakpawns: {
    prompt: (fen) => `Tap every weak pawn of BOTH sides: isolated, doubled or backward.`,
    answers(fen) { const out = []; for (const c of ['w', 'b']) { const f = pawnFacts(fen, c); out.push(...f.isolated, ...f.doubled, ...f.backward); } return [...new Set(out)]; },
    why(fen, s) {
      const map = boardMap(new Chess(fen));
      if (!map[s] || map[s].type !== 'p') return 'Only pawns can be weak pawns.';
      const f = pawnFacts(fen, map[s].color), tags = [];
      if (f.isolated.includes(s)) tags.push(`isolated (no friendly pawn on the ${[FILES[fileOf(s) - 1], FILES[fileOf(s) + 1]].filter(Boolean).join(' or ')}-file)`);
      if (f.doubled.includes(s)) tags.push(`doubled (two ${SIDE[map[s].color]} pawns on the ${s[0]}-file)`);
      if (f.backward.includes(s)) tags.push('backward (its neighbours have gone ahead and the square in front is covered by an enemy pawn)');
      return `The pawn on ${s} is ${tags.length ? tags.join(' and ') : 'healthy: a neighbouring pawn can still support it'}.`;
    },
  },
  passed: {
    prompt: () => 'Tap every passed pawn (either colour).',
    answers: (fen) => [...pawnFacts(fen, 'w').passed, ...pawnFacts(fen, 'b').passed],
    why(fen, s) {
      const map = boardMap(new Chess(fen));
      if (!map[s] || map[s].type !== 'p') return 'Only pawns can be passed.';
      const c = map[s].color, dir = c === 'w' ? 1 : -1;
      if (pawnFacts(fen, c).passed.includes(s)) return `The pawn on ${s} is passed: no enemy pawn is ahead of it on its file or the files beside it.`;
      const stop = Object.keys(map).filter((t) => map[t].type === 'p' && map[t].color !== c && Math.abs(fileOf(t) - fileOf(s)) <= 1 && (rankOf(t) - rankOf(s)) * dir > 0);
      return `The pawn on ${s} is not passed: ${stop.length ? `the enemy pawn${stop.length > 1 ? 's' : ''} on ${list(stop)} can stop it` : 'your own pawn is in front of it'}.`;
    },
  },
  base: {
    prompt: (fen) => `${SIDE[fen.split(' ')[1]]} to move. Tap the BASE of every enemy pawn chain.`,
    answers: (fen) => chainBases(fen, opp(fen.split(' ')[1])),
    why(fen, s) {
      const map = boardMap(new Chess(fen)), e = opp(fen.split(' ')[1]);
      if (!map[s] || map[s].type !== 'p' || map[s].color !== e) return 'Tap an enemy pawn.';
      if (chainBases(fen, e).includes(s)) return `${s} is a base: it protects a pawn in front of it and no pawn protects it.`;
      return `${s} is not a base: ${new Chess(fen).attackers(s, e).some((x) => map[x] && map[x].type === 'p') ? 'another pawn protects it' : 'it does not protect another pawn, so it is not part of a chain'}.`;
    },
  },
};

/* ------------------------------------------------------------------ multiple choice */

export const CHOICE_TESTS = {
  count: (fen, item) => {
    const map = boardMap(new Chess(fen)), me = fen.split(' ')[1], s = item.sq;
    const c = new Chess(fen), a = c.attackers(s, me), d = c.attackers(s, opp(me));
    const net = see(fen, s, me);
    const seq = `You have ${a.length} attacker${a.length === 1 ? '' : 's'} (${namedList(map, a)}); they have ${d.length} defender${d.length === 1 ? '' : 's'}${d.length ? ` (${namedList(map, d)})` : ''}. Capture with the cheapest piece first, and stop when carrying on would lose.`;
    const key = net > 0 ? 'win' : net < 0 ? 'lose' : 'even';
    const why = { win: `It wins ${net} point${net === 1 ? '' : 's'}. ${seq}`, even: `It is an even trade. ${seq}`, lose: `It loses ${-net} point${net === -1 ? '' : 's'}. ${seq}` }[key];
    return {
      question: `${SIDE[me]} to move. If you start capturing on ${s} (the ${PN[map[s].type]}), what happens?`,
      marks: [s],
      options: [['win', 'I win material'], ['even', 'An even trade'], ['lose', 'I lose material']].map(([k, label]) => ({ label, correct: k === key, why })),
    };
  },
  tension: (fen, item) => {
    const me = fen.split(' ')[1], take = sanOf(fen, item.take), quiet = sanOf(fen, item.keep);
    const takeBest = item.ans === 'take';
    const why = takeBest
      ? `Trading now is right: ${take} is at least ${(item.gap / 100).toFixed(1)} pawns better than the best quiet move (${quiet}). ${lineAfter(fen, item.takePv)}`
      : `Keep the tension: ${quiet} is about ${(item.gap / 100).toFixed(1)} pawns better than ${take}. Capturing releases the pressure and helps their pieces. ${lineAfter(fen, item.keepPv)}`;
    return {
      question: `${SIDE[me]} to move. You can play ${take}. Trade now, or keep the tension?`,
      arrows: [item.take],
      options: [{ label: `Trade now (${take})`, correct: takeBest, why }, { label: 'Keep the tension', correct: !takeBest, why }],
    };
  },
  unguard: (fen, item) => {
    const r = play(fen, item.m), me = fen.split(' ')[1];
    const before = boardMap(new Chess(fen));
    const newly = undefended(r.fen, me, { pawns: true }).filter((s) => s !== r.move.to && !undefended(fen, me, { pawns: true }).includes(s));
    const opts = [...newly.slice(0, 1), ...(item.decoys || [])].slice(0, 4).sort();
    const was = newly[0] ? defendersOf(new Chess(fen), newly[0]) : [];
    const why = newly[0] ? `After ${r.move.san} the ${named(before, newly[0])} has no defender. Before the move it was protected by ${namedList(before, was)}.` : '';
    return {
      question: `${SIDE[me]} is about to play ${r.move.san}. Which of your pieces or pawns loses its last defender?`,
      arrows: [item.m],
      options: opts.map((s) => ({ label: `The ${named(before, s)}`, correct: s === newly[0], why: s === newly[0] ? why : `The ${named(before, s)} is still defended after ${r.move.san}. ${why}` })),
    };
  },
};
function lineAfter(fen, pv) { return pv && pv.length ? `The line: ${sanLine(fen, pv, 6)}.` : ''; }

/* ------------------------------------------------------------------ what exactly did my move change? */

/** Concrete, square-by-square facts about a move: defence gained and lost, targets, structure, activity. */
export function moveFacts(fen, uci) {
  const r = play(fen, uci);
  if (!r) return [];
  const me = r.move.color, them = opp(me);
  const before = new Chess(fen), after = r.chess, mb = boardMap(before), ma = boardMap(after);
  const out = [];
  const add = (tone, text) => out.push({ tone, text });
  const P = PN[r.move.promotion || r.move.piece];

  if (r.move.captured) {
    const g = captureGain(fen, uci);
    add(g > 0 ? 'good' : g < 0 ? 'bad' : 'info', `You captured the ${PN[r.move.captured]} on ${r.move.to}. Net after every recapture: ${g > 0 ? `+${g}` : g}.`);
  }
  const at = after.attackers(r.move.to, them), df = after.attackers(r.move.to, me);
  if (r.move.piece !== 'k') {
    const lost = see(r.fen, r.move.to, them);
    add(lost > 0 && !r.move.captured ? 'bad' : at.length && !df.length ? 'bad' : 'info',
      `Your ${P} on ${r.move.to} is ${df.length ? `defended by ${namedList(ma, df)}` : 'not defended'} and ${at.length ? `attacked by ${namedList(ma, at)}` : 'not attacked'}.`);
  }
  // defence lost and gained elsewhere
  for (const s of piecesOf(ma, me)) {
    if (s === r.move.to || !mb[s]) continue;
    const b = defendersOf(before, s), a = defendersOf(after, s);
    if (b.length && !a.length) {
      const gone = b.includes(r.move.from) ? `your ${PN[r.move.piece]} left ${r.move.from}` : `your ${P} now blocks the line`;
      add('bad', `The ${named(ma, s)} lost its last defender because ${gone}.`);
    } else if (!b.length && a.length) add('good', `The ${named(ma, s)} is now protected by ${namedList(ma, a)}.`);
  }
  const myThreat = Math.max(after.inCheck() ? 100 : 0, ...pieceTargets(ma, r.move.to).filter((t) => t.piece.color === them && t.piece.type !== 'k').map((t) => (PV[t.piece.type] > PV[r.move.piece] || !defendersOf(after, t.square).length ? PV[t.piece.type] : 0)));
  for (const h of hangingPieces(r.fen, me)) {
    if (h.square === r.move.to) continue;
    const later = myThreat > PV[h.type];
    add(later ? 'info' : 'bad', `The ${named(ma, h.square)} can be won: they attack it with ${namedList(ma, h.attackers)}.${later ? ' Your own threat is bigger, so they have to deal with that first.' : ''}`);
  }
  // what you attack now
  const hit = pieceTargets(ma, r.move.to).filter((t) => t.piece.color === them && t.piece.type !== 'k').map((t) => t.square);
  const juicy = hit.filter((s) => !defendersOf(after, s).length || PV[ma[s].type] > PV[r.move.piece]);
  if (juicy.length) add('good', `It now attacks ${namedList(ma, juicy)}${juicy.every((s) => !defendersOf(after, s).length) ? ', which nothing defends' : ''}.`);
  // activity
  if (r.move.piece !== 'p' && r.move.piece !== 'k') {
    const m0 = mobility(fen, r.move.from), m1 = mobility(r.fen, r.move.to);
    if (m1 - m0 >= 2) add('good', `Activity: your ${P} goes from ${m0} available squares to ${m1}.`);
    else if (m0 - m1 >= 2) add('bad', `Activity: your ${P} goes from ${m0} available squares to only ${m1}.`);
  }
  // structure
  if (r.move.piece === 'p' || r.move.captured === 'p') {
    for (const [c, who] of [[me, 'Your'], [them, 'Their']]) {
      const b = pawnFacts(fen, c), a = pawnFacts(r.fen, c);
      for (const k of ['isolated', 'doubled', 'backward', 'passed']) {
        const fresh = a[k].filter((s) => !b[k].includes(s) && !(s === r.move.to && b[k].includes(r.move.from)));
        if (!fresh.length) continue;
        const goodForMe = k === 'passed' ? c === me : c === them;
        add(goodForMe ? 'good' : 'bad', `${who} pawn${fresh.length > 1 ? 's' : ''} on ${list(fresh)} ${fresh.length > 1 ? 'are' : 'is'} now ${k}.`);
      }
    }
  }
  if (after.inCheck()) add('info', 'It gives check.');
  return out;
}

/** "Their best reply is ..." with what it does, spoken about THEM. */
export function replyStory(fen, uci, pv) {
  const r = play(fen, uci);
  if (!r || !pv || pv.length < 2 || pv[0] !== uci) return null;
  const reply = pv[1];
  const rr = play(r.fen, reply);
  if (!rr) return null;
  let words = '';
  try { words = narrateInsight(moveInsight(r.fen, reply), { max: 2, mine: false }).join(' '); } catch (e) { words = ''; }
  return { uci: reply, san: rr.move.san, text: `${rr.move.san}. ${words}`.trim(), line: sanLine(r.fen, pv.slice(1), 5) };
}

export function moveWords(fen, uci, max = 2) {
  try { return narrateInsight(moveInsight(fen, uci), { max }).join(' '); } catch (e) { return ''; }
}

/** Win-percentage loss that still counts as a sound move in a drill. */
export const SOUND_LOSS = 7;

/**
 * Full feedback for one move in a concept drill or game.
 * @param o.fen, o.uci     the position and the move played
 * @param o.concept        {move: test name, habit, short}
 * @param o.item           the bank position ({a: accepted moves, b: best, pv})
 * @param o.judge          from judge.judgeMove, or null when the engine is unavailable
 * @returns {verdict:'right'|'partial'|'wrong', ok, title, lead, facts, reply, better, habit}
 */
export function explainMove({ fen, uci, concept, item = {}, judge = null }) {
  const test = MOVE_TESTS[concept.move] || (() => yes(''));
  const r = play(fen, uci);
  const accepted = (item.a || []).includes(uci);
  const best = (judge && judge.best) || item.b || (item.a || [])[0];
  const t = test(fen, uci, item);
  const loss = judge ? judge.loss : accepted ? 0 : uci === best ? 0 : null;
  const sound = accepted || (loss != null && loss <= SOUND_LOSS);
  // some drills are only about finding one of the engine-checked moves (king and pawn endings, recaptures)
  const strict = concept.move === 'endgame' || concept.move === 'recapture';
  const shows = accepted || (!strict && t.ok);
  const verdict = accepted || (shows && sound) ? 'right' : sound ? 'partial' : 'wrong';
  const san = r.move.san;
  const title = verdict === 'right' ? (uci === best ? `Excellent. ${san} is the move.` : `Correct. ${san} does the job.`)
    : verdict === 'partial' ? `${san} is playable, but it misses the point of this drill.`
      : shows ? `Right idea, but ${san} does not work.` : `Not ${san}.`;
  let lead = t.why;
  if (accepted && !t.ok) lead = `${san} passes the engine check for this position. ${moveWords(fen, uci)}`;
  if (strict && !accepted && t.ok) lead = concept.move === 'recapture' ? `${san} takes back, but with the wrong piece.` : `${san} lets the advantage slip.`;
  if (verdict === 'wrong' && shows && loss != null) lead = `${t.why} But the engine finds a flaw: it gives up about ${Math.round(loss)}% of your winning chances.`;
  const reply = judge ? replyStory(fen, uci, judge.playedPv) : null;
  let better = null;
  const target = verdict === 'right' && uci === best ? null : best;
  if (target && target !== uci) {
    const w = test(fen, target, item);
    const pv = (judge && judge.bestPv && judge.bestPv[0] === target) ? judge.bestPv : item.pv && item.pv[0] === target ? item.pv : [target];
    better = { uci: target, san: sanOf(fen, target), why: `${w.ok && !strict ? w.why : moveWords(fen, target, 3)}`, line: sanLine(fen, pv, 6) };
  }
  return { verdict, ok: verdict === 'right', title, lead, facts: moveFacts(fen, uci), reply, better, habit: concept.habit, loss };
}
