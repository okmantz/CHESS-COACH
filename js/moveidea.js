// "What is this move FOR?" — the coach's answer to moves like a random-looking ...a5, or a free pawn left on the board.
//
// Two kinds of evidence, never invented text:
//   1. board facts about a pawn move (pawnIdeas): which squares it takes away, which enemy pawn it stops, the space it gains,
//      the rook path it opens, the hole it leaves behind;
//   2. null-move searches with Stockfish (moveIdea): what the opponent would do if this move were skipped (= what it PREVENTS)
//      and what the mover would do with a second move in a row (= what it PREPARES or threatens).
// whyNotTake() answers "why didn't they take the free pawn?" by searching the capture and the move that was played side by side.
import { evaluateMove, topMoves, DEEP } from './deepjudge.js';
import { Chess } from '../vendor/chess.js';
import { see, pieceValue } from './see.js';
import { passFen } from './talklogic.js';
import { engineSafe } from './chessutil.js';
import { povWin, effectiveLoss } from './evalmath.js';
import { moveFacts } from './explaindiff.js';
import { refutation, narrateLine } from './explain.js';
import { pvToSan } from './coach.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SIDE = { w: 'White', b: 'Black' };
const other = (c) => (c === 'w' ? 'b' : 'w');
const uciOf = (m) => m.from + m.to + (m.promotion || '');
const fileIdx = (sq) => sq.charCodeAt(0) - 97;
const rankOf = (sq) => +sq[1];
const sqAt = (f, r) => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? String.fromCharCode(97 + f) + r : null);
const fwd = (c) => (c === 'w' ? 1 : -1);
/** Rank counted from the side's own back rank (1..8). */
const relRank = (sq, c) => (c === 'w' ? rankOf(sq) : 9 - rankOf(sq));
const wing = (sq) => (fileIdx(sq) <= 2 ? 'queenside' : fileIdx(sq) >= 5 ? 'kingside' : 'centre');
const load = (fen) => { try { return new Chess(fen); } catch (e) { return null; } };
const sanOf = (fen, uci) => { const c = load(fen); if (!c) return uci; try { return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch (e) { return uci; } };
const evalStr = (e, color) => {
  if (!e) return '';
  if (e.mate != null) return `${(e.mate > 0) === (color === 'w') ? '' : '-'}#${Math.abs(e.mate)}`;
  const v = (color === 'w' ? e.cp : -e.cp) / 100;
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
};

/** Squares a pawn of `color` on `sq` attacks. */
function pawnAttacks(sq, color) {
  const f = fileIdx(sq), r = rankOf(sq) + fwd(color);
  return [sqAt(f - 1, r), sqAt(f + 1, r)].filter(Boolean);
}
function pieces(ch, color, type) {
  const out = [];
  for (const row of ch.board()) for (const p of row) if (p && p.color === color && (!type || p.type === type)) out.push(p);
  return out;
}
/** Can any pawn of `color` ever attack `sq` (a pawn on an adjacent file that is still behind it)? */
function pawnCanCover(ch, sq, color) {
  const f = fileIdx(sq);
  return pieces(ch, color, 'p').some((p) => Math.abs(fileIdx(p.square) - f) === 1 && relRank(p.square, color) < relRank(sq, color));
}
function withTurn(fen, color) {
  const p = fen.split(' ');
  if (p[1] === color) return fen;
  p[1] = color; p[3] = '-';
  return p.join(' ');
}

/**
 * Captures the side to move can make that win material by static exchange (a "free" pawn or piece).
 * @returns [{uci, san, gain, captured, square}] best first
 */
export function freeCaptures(fen, { exclude = [] } = {}) {
  const ch = load(fen); if (!ch) return [];
  const me = ch.turn();
  const out = [];
  for (const m of ch.moves({ verbose: true })) {
    if (!m.captured || m.flags.includes('e') || exclude.includes(uciOf(m))) continue;
    let gain = 0;
    try { gain = see(fen, m.to, me, { from: m.from }); } catch (e) { gain = 0; }
    if (gain >= 1) out.push({ uci: uciOf(m), san: m.san, gain, captured: m.captured, square: m.to });
  }
  return out.sort((a, b) => b.gain - a.gain || pieceValue(b.captured) - pieceValue(a.captured));
}

/**
 * Plain board facts about a pawn move: what it takes away from the opponent and what it gives up.
 * @returns {{does: string[], costs: string[]}} empty lists for a non-pawn move
 */
export function pawnIdeas(fen, uci) {
  const ch = load(fen); if (!ch) return { does: [], costs: [] };
  let mv; try { mv = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { mv = null; }
  if (!mv || mv.piece !== 'p' || mv.promotion) return { does: [], costs: [] };
  const me = mv.color, them = other(me);
  const after = new Chess(fen); after.move({ from: mv.from, to: mv.to });
  const does = [], costs = [];
  const newly = pawnAttacks(mv.to, me).filter((s) => !pawnAttacks(mv.from, me).includes(s));

  // 1. enemy pawns that can no longer advance for free
  for (const s of newly) {
    const p = pieces(after, them, 'p').find((x) => x.square[0] === s[0] && relRank(x.square, them) < relRank(s, them));
    if (!p) continue;
    const steps = relRank(s, them) - relRank(p.square, them);
    const start = relRank(p.square, them) === 2;
    let clear = true;
    for (let k = 1; k < steps; k++) if (after.get(sqAt(fileIdx(s), rankOf(p.square) + k * fwd(them)))) clear = false;
    if (after.get(s)) clear = false;
    if (clear && (steps === 1 || (steps === 2 && start))) {
      does.push(`it stops ${SIDE[them]}'s ${s[0]}-pawn from advancing to ${s}: there it would just be taken (${mv.to[0]}x${s})`);
    }
  }
  // 2. squares taken away from enemy knights and bishops (they could jump there right now)
  const theirTurn = load(withTurn(after.fen(), them));
  if (theirTurn) {
    const minor = theirTurn.moves({ verbose: true }).filter((m) => (m.piece === 'n' || m.piece === 'b') && newly.includes(m.to) && !m.captured);
    const seen = new Set();
    for (const m of minor) {
      if (seen.has(m.to)) continue; seen.add(m.to);
      does.push(`it takes the ${m.to} square away from the ${NAME[m.piece]} on ${m.from}`);
    }
  }
  // 3. a pawn lever: it now attacks an enemy pawn, to open a file
  const hits = pawnAttacks(mv.to, me).filter((s) => { const p = after.get(s); return p && p.color === them && p.type === 'p'; });
  if (hits.length) does.push(`it challenges the pawn on ${hits[0]}, so a file can open (a pawn lever)`);
  // 4. a blocked enemy pawn
  const ahead = sqAt(fileIdx(mv.to), rankOf(mv.to) + fwd(me));
  const blocked = ahead && after.get(ahead);
  if (blocked && blocked.color === them && blocked.type === 'p') does.push(`it fixes the enemy pawn on ${ahead}, which can no longer move`);
  // 5. space
  if (relRank(mv.to, me) >= 5 && relRank(mv.from, me) < 5) does.push(`it gains space ${wing(mv.to) === 'centre' ? 'in the centre' : `on the ${wing(mv.to)}`}`);
  // 6. a pawn storm toward their king
  const theirKing = pieces(after, them, 'k')[0];
  if (theirKing && wing(theirKing.square) !== 'centre' && wing(theirKing.square) === wing(mv.to) && relRank(mv.to, me) >= 4 && (relRank(theirKing.square, them) === 1)) {
    does.push(`it starts a pawn storm toward ${SIDE[them]}'s king on ${theirKing.square}`);
  }
  // 7. a rook lift: the pawn moved off a file where its own rook stands behind it
  const rookBehind = pieces(after, me, 'r').find((r) => r.square[0] === mv.from[0] && relRank(r.square, me) < relRank(mv.from, me));
  if (rookBehind && (mv.from[0] === 'a' || mv.from[0] === 'h')) {
    let path = true;
    for (let rr = relRank(rookBehind.square, me) + 1; rr < relRank(mv.from, me); rr++) if (after.get(sqAt(fileIdx(mv.from), me === 'w' ? rr : 9 - rr))) path = false;
    if (path) does.push(`it opens a path for the rook on ${rookBehind.square} to come up the ${mv.from[0]}-file`);
  }
  // 8. luft: a pawn in front of its own castled king
  const myKing = pieces(after, me, 'k')[0];
  if (myKing && relRank(myKing.square, me) === 1 && Math.abs(fileIdx(myKing.square) - fileIdx(mv.from)) <= 1 && relRank(mv.from, me) === 2 && wing(myKing.square) !== 'centre') {
    does.push(`it gives the king on ${myKing.square} an escape square, so a back-rank check is no longer mate`);
  }

  // costs: squares no pawn of ours can ever cover again (a hole an enemy piece can settle on)
  const before = load(fen);
  const passed = [];
  for (let rr = relRank(mv.from, me) + 1; rr <= relRank(mv.to, me); rr++) {
    for (const df of [-1, 1]) {
      const s = sqAt(fileIdx(mv.from) + df, me === 'w' ? rr : 9 - rr);
      if (s) passed.push(s);
    }
  }
  const holes = passed.filter((s) => relRank(s, me) >= 3 && relRank(s, me) <= 6 && pawnCanCover(before, s, me) && !pawnCanCover(after, s, me));
  if (holes.length) costs.push(`no pawn can cover ${holes.slice(0, 2).join(' or ')} any more, so an enemy piece could settle there`);
  if (myKing && Math.abs(fileIdx(myKing.square) - fileIdx(mv.from)) <= 1 && relRank(myKing.square, me) <= 2 && relRank(mv.to, me) - relRank(mv.from, me) >= 1 && wing(myKing.square) !== 'centre' && relRank(mv.from, me) === 2 && relRank(mv.to, me) >= 4) {
    costs.push('it loosens the pawns in front of your own king');
  }
  return { does, costs };
}

/** One sentence for what a move does, from the board (no engine). */
function doesWhat(fen, uci) {
  let f = null; try { f = moveFacts(fen, uci); } catch (e) { f = null; }
  if (f && f.gains.length) return f.gains[0];
  const p = pawnIdeas(fen, uci);
  if (p.does.length) return p.does[0].replace(/^it /, '');
  return '';
}

/**
 * What a move prevents and what it prepares, from three short searches.
 * @returns {{prevents, prepares, reply, afterEval, quiet}}  prevents/prepares are {san, uci, text, line} or null;
 *          reply = the opponent's best answer to the move; quiet = nothing concrete either way (say so honestly)
 */
export async function moveIdea(engine, fen, uci, { movetime = 900, depth = 14 } = {}) {
  const me = fen.split(' ')[1], them = other(me);
  const ch = load(fen); if (!ch) return null;
  let mv; try { mv = ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { return null; }
  const afterFen = ch.fen();
  const out = { prevents: null, prepares: null, reply: null, afterEval: null, quiet: false, san: mv.san };
  if (!engineSafe(fen)) return out;
  const go = (f) => engine.go({ fen: f, depth, movetime, multipv: 1 });

  // the position after the move, with the opponent to move: their best answer and the evaluation
  let after = null;
  if (!ch.isGameOver() && engineSafe(afterFen)) { const r = await go(afterFen); after = r.lines[0] || null; }
  if (after) { out.reply = { uci: after.pv[0], san: sanOf(afterFen, after.pv[0]), line: pvToSan(afterFen, after.pv, 6) }; out.afterEval = after.white; }
  const themAfter = after ? povWin(after.white, them) : null;

  // PREVENTS: the same position as if the mover had passed: what would the opponent have done?
  const pass = passFen(fen);
  if (pass && engineSafe(pass) && themAfter != null) {
    const r = await go(pass); const t = r.lines[0];
    if (t && t.pv && t.pv[0]) {
      const swing = povWin(t.white, them) - themAfter;
      const sameIdea = after && t.pv[0] === after.pv[0];
      if (swing >= 8 && !sameIdea) {
        const what = doesWhat(pass, t.pv[0]);
        out.prevents = { uci: t.pv[0], san: sanOf(pass, t.pv[0]), text: what, line: pvToSan(pass, t.pv, 5), swing: Math.round(swing), eval: evalStr(t.white, them) };
      }
    }
  }
  // PREPARES: the mover gets a second move in a row: what would it be, and is it worth something?
  const pass2 = after ? passFen(afterFen) : null;
  if (pass2 && engineSafe(pass2) && themAfter != null) {
    const r = await go(pass2); const f = r.lines[0];
    if (f && f.pv && f.pv[0]) {
      const meWith = povWin(f.white, me), meWithout = 100 - themAfter;
      const gain = meWith - meWithout;
      if (gain >= 7) {
        const what = doesWhat(pass2, f.pv[0]);
        out.prepares = { uci: f.pv[0], san: sanOf(pass2, f.pv[0]), text: what, line: pvToSan(pass2, f.pv, 5), gain: Math.round(gain), eval: evalStr(f.white, me) };
      }
    }
  }
  out.quiet = !out.prevents && !out.prepares;
  return out;
}

/** Sentences for a moveIdea() result, from the point of view of the side that made the move. */
export function ideaSentences(fen, uci, idea) {
  const me = fen.split(' ')[1], them = other(me);
  const out = [];
  if (!idea) return out;
  if (idea.prevents) out.push(`It stops ${SIDE[them]}'s idea ${idea.prevents.san}${idea.prevents.text ? `, which ${idea.prevents.text}` : ''}. If ${SIDE[me]} had passed instead, the engine's line for ${SIDE[them]} was ${idea.prevents.line}.`);
  if (idea.prepares) out.push(`It prepares ${idea.prepares.san}${idea.prepares.text ? `, which ${idea.prepares.text}` : ''}. If ${SIDE[them]} ignores it, ${SIDE[me]} follows with ${idea.prepares.line}.`);
  if (idea.quiet) out.push('It does not stop or threaten anything concrete in the next few moves: it is a quiet move, and its value is positional (where the pieces and pawns stand), not tactical.');
  if (idea.reply) out.push(`${SIDE[them]}'s best answer is ${idea.reply.san} (line: ${idea.reply.line}).`);
  return out;
}

/**
 * "Why didn't they take on X?" The capture and the move that was actually played, searched side by side.
 * @returns {{capture, played, better, loss, verdict, reply, replyDoes, steps}} better = 'played' | 'capture' | 'same'
 */
export async function whyNotTake(engine, fen, captureUci, playedUci, { depth = DEEP.depth, movetime = DEEP.movetime } = {}) {
  if (!engineSafe(fen)) return null;
  const color = fen.split(' ')[1];
  // each move is played out and searched on its own, to the same depth
  const look = async (u) => { const x = u ? await evaluateMove(engine, fen, u, { depth, movetime }) : null; return x ? { pv: x.pv, white: x.eval } : null; };
  const cap = await look(captureUci);
  let other = playedUci;
  if (!other) other = ((await topMoves(engine, fen, { depth: Math.max(8, depth - 3), movetime, multipv: 2 })).find((l) => l.uci !== captureUci) || {}).uci;
  const pl = await look(other);
  if (!cap) return null;
  const out = { capture: { uci: captureUci, san: sanOf(fen, captureUci), eval: evalStr(cap.white, color), line: pvToSan(fen, cap.pv, 8), pv: cap.pv },
    played: pl ? { uci: pl.pv[0], san: sanOf(fen, pl.pv[0]), eval: evalStr(pl.white, color), line: pvToSan(fen, pl.pv, 8), pv: pl.pv } : null };
  if (!pl) { out.better = 'capture'; return out; }
  const L = effectiveLoss(pl.white, cap.white, color);
  const back = effectiveLoss(cap.white, pl.white, color);
  if (L.loss >= 4) {
    out.better = 'played'; out.loss = Math.round(L.loss);
    const ref = refutation(fen, cap.pv, { bestEval: pl.white, playedEval: cap.white, bestPv: pl.pv });
    out.verdict = ref.verdict; out.reply = ref.reply; out.replyDoes = ref.replyDoes;
    try { out.steps = narrateLine(fen, cap.pv, { max: 6 }).map((m) => ({ san: m.san, text: m.text, mine: m.mine })); } catch (e) { out.steps = []; }
  } else if (back.loss >= 4) {
    out.better = 'capture'; out.loss = Math.round(back.loss);
  } else out.better = 'same';
  return out;
}

/** The sentence a coach would say about a whyNotTake() result. `who` names the side that could take ("you", "Black"). */
export function whyNotTakeText(r, who = 'they') {
  if (!r) return 'The engine could not check that capture just now.';
  const c = r.capture, p = r.played;
  if (r.better === 'played') {
    return `${c.san} looks free, but it is a trap: ${r.reply ? `after ${c.san} comes ${r.reply}${r.replyDoes ? ` (${r.replyDoes.replace(/\.$/, '').replace(/^./, (x) => x.toLowerCase())})` : ''}` : 'the reply punishes it'}. ${r.verdict} The engine rates ${c.san} ${c.eval}, against ${p.eval} for ${p.san}.`;
  }
  if (r.better === 'capture') return `Honestly, ${c.san} was better: the engine rates it ${c.eval}${p ? `, against ${p.eval} for ${p.san}` : ''}. ${who === 'you' ? 'You' : who.charAt(0).toUpperCase() + who.slice(1)} could have taken it.`;
  return `Taking with ${c.san} is about as good (${c.eval}) as ${p.san} (${p.eval}), so not taking was a choice, not a mistake. Step through both lines to see what each one leads to.`;
}
