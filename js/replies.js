// Questions about the OPPONENT'S answer: "why can't Black play Nxe4?", "can't he just take my knight?",
// "what if they check me?", "what is their best reply?". DOM-free and tested (tests/replies.test.mjs).
//
// The move being talked about is the "focus". A reply is looked for in the position AFTER that move (where the opponent
// is to move), then further down the engine's line, then as "what if it were their turn". parseReply() decides what was
// asked; analyzeReply() asks Stockfish what really happens; replyText() says it in plain words.
import { Chess } from '../vendor/chess.js';
import { movesInText, passFen, evalWords } from './talklogic.js';
import { effectiveLoss } from './evalmath.js';
import { moveInsight, narrateInsight } from './insight.js';
import { engineSafe } from './chessutil.js';
import { evaluateMove, topMoves, DEEP } from './deepjudge.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const LETTER = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SIDE = { w: 'White', b: 'Black' };
const other = (c) => (c === 'w' ? 'b' : 'w');
const uciOf = (m) => m.from + m.to + (m.promotion || '');
const obj = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const load = (fen) => { try { return new Chess(fen); } catch (e) { return null; } };
const bare = (s) => String(s).replace(/[+#]$/, '');

/** Apply UCI moves; null if any is illegal. Returns {fen, moves}. */
export function play(fen, ucis = []) {
  const c = load(fen); if (!c) return null;
  const moves = [];
  for (const u of ucis.filter(Boolean)) { try { moves.push(c.move(obj(u))); } catch (e) { return null; } }
  return { fen: c.fen(), moves, chess: c };
}

/** Legal captures of the piece on `square` for the side to move. */
export function capturesOn(fen, square) {
  const c = load(fen); if (!c) return [];
  return c.moves({ verbose: true }).filter((m) => m.captured && m.to === square && (!m.promotion || m.promotion === 'q'))
    .sort((a, b) => VAL[a.piece] - VAL[b.piece])
    .map((m) => ({ uci: uciOf(m), san: m.san, piece: m.piece, victim: m.captured, square: m.to }));
}

const REPLY_WORDS = /\b(respond|responds|responding|response|reply|replies|replying|answer|answers|recapture|recaptures|react|counter|counters|take (it|that) back|takes? back)\b/i;
const CAPTURE_WORDS = /\b(take|takes|taking|took|taken|capture|captures|captured|capturing|grab|grabs|snatch|eat|eats)\b/i;
/** "doesn't this hang?", "won't I lose my knight?", "isn't it just taken?" */
const HANG_WORDS = /\b(lose|losing|drop|dropping|hang|hangs|hanging)\b.*\bmy (pawn|knight|bishop|rook|queen)\b|\bmy (pawn|knight|bishop|rook|queen)\b.*\b(hang|hangs|hanging|taken|captured|lost|en prise)\b|\b(does ?n'?t|won'?t|isn'?t|will|does|is)\b.{0,12}\b(this|that|it|i)\b.{0,16}\b(hang|hanging|lose|drop|blunder|taken|en prise|free)\b|\b(recapture|recaptured|recaptures|taken back|be taken|get taken)\b/i;

/** Who does the question talk about? `mover` made the focus move; `learner` is the player asking (defaults to the mover). */
function aboutOpponent(text, mover, learner) {
  const t = text.toLowerCase();
  const opp = other(mover);
  const colour = opp === 'w' ? /\bwhite\b/ : /\bblack\b/;
  if (colour.test(t)) return true;
  if (learner === mover) return /\b(they|them|their|he|him|his|she|her|opponent|opp|enemy|bot|computer)\b/.test(t) || /\btake (it|that)\b.*\bback\b/.test(t) || /\b(take|capture|win|grab)s? my\b/.test(t);
  // the focus is the opponent's move: then "I / we" are the ones replying
  return /\b(can'?t i|can i|why (can'?t|don'?t|not|didn'?t) (i|we)|if i|i (respond|reply|take|capture|answer)|we)\b/.test(t);
}

/** Every move-like token typed ("Nxe4", "exd5", "O-O", "knight takes e4"). */
export function moveTokens(text) {
  const out = [];
  const t = String(text || '');
  for (const m of t.matchAll(/\b(knight|bishop|rook|queen|king|pawn)s?\s+(?:to|on|takes|captures|x|into|onto|goes to)?\s*([a-h][1-8])\b/gi)) out.push({ piece: LETTER[m[1].toLowerCase()], to: m[2].toLowerCase(), raw: m[0] });
  for (const m of t.matchAll(/\b(O-O-O|O-O|0-0-0|0-0|[KQRBNkqrn][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8])(?:=?[QRBN])?(?![a-z0-9])/g)) {
    let tok = m[1].replace(/0/g, 'O');
    if (tok.startsWith('O')) { out.push({ castle: tok, raw: tok }); continue; }
    const piece = /^[KQRBNkqrn]/.test(tok) ? tok[0].toLowerCase() : 'p';
    out.push({ piece, to: tok.slice(-2).toLowerCase(), raw: tok, capture: tok.includes('x') });
  }
  return out;
}

/** Why can't the side to move in `fen` play this? Returns a sentence. */
export function whyIllegal(fen, token) {
  const c = load(fen); if (!c) return 'That move is not possible here.';
  if (c.isCheckmate()) return 'It is checkmate, so they have no legal move at all.';
  const col = c.turn(), who = SIDE[col];
  if (token.castle) return `${who} cannot castle here: the king or rook has moved, the squares between are occupied, or the king is in check or would cross an attacked square.`;
  const { piece, to } = token;
  const at = c.get(to);
  if (at && at.color === col) return `${who} already has a ${NAME[at.type]} on ${to}, so nothing of theirs can move there.`;
  const mine = [];
  for (const row of c.board()) for (const p of row) if (p && p.color === col && p.type === piece) mine.push(p.square);
  if (!mine.length) return `${who} has no ${NAME[piece]} on the board.`;
  if (c.moves({ verbose: true }).some((m) => m.piece === piece && m.to === to)) return `That move is possible: ask about it again with the piece and square.`;
  // a pawn "attacks" squares it can only move to when there is something there to take
  const reaching = piece === 'p' && !at ? [] : c.attackers(to, col).filter((s) => mine.includes(s));
  if (reaching.length) {
    const from = reaching[0];
    if (c.inCheck()) return `${who} is in check, so they have to deal with the check first. The ${NAME[piece]} on ${from} going to ${to} does not do that.`;
    return `The ${NAME[piece]} on ${from} is pinned: if it moves to ${to}, the ${who} king would be in check, so the move is illegal.`;
  }
  // a slider whose path is blocked
  if ('brq'.includes(piece)) {
    for (const from of mine) {
      const df = to.charCodeAt(0) - from.charCodeAt(0), dr = +to[1] - +from[1];
      const line = df === 0 || dr === 0 ? 'rq' : Math.abs(df) === Math.abs(dr) ? 'bq' : '';
      if (!line.includes(piece)) continue;
      const sf = Math.sign(df), sr = Math.sign(dr);
      for (let k = 1; k < Math.max(Math.abs(df), Math.abs(dr)); k++) {
        const sq = String.fromCharCode(from.charCodeAt(0) + sf * k) + (+from[1] + sr * k);
        const b = c.get(sq);
        if (b) return `The ${NAME[piece]} on ${from} cannot get to ${to}: the ${NAME[b.type]} on ${sq} is in the way.`;
      }
    }
  }
  if (piece === 'p') return `No ${who} pawn can make that move: pawns move straight forward and only capture one square diagonally.`;
  return `No ${who} ${NAME[piece]} can reach ${to} from ${mine.join(' or ')}.`;
}

/**
 * Is this a question about the other side's answer, and which answer?
 * @param contexts [{fen, uci, pv?}] moves under discussion, most relevant first (fen = before the move)
 * @returns null (not such a question) or
 *   {kind:'reply', fen, prefix, uci, reply, replySan}  a specific legal answer to check
 *   {kind:'nocapture', fen, prefix, uci, square, piece}  "can't they take it?" and they cannot
 *   {kind:'illegal', fen, uci, token, why}
 *   {kind:'options', fen, prefix, uci}                 "what is their best reply?"
 */
export function parseReply(text, contexts, { learner = null } = {}) {
  // typed on a phone, "bxb7" means the bishop: a b-pawn can only capture onto the a or c file
  text = String(text || '').replace(/\bbx([bd-h][1-8])/g, 'Bx$1');
  const ctx = (contexts || []).filter((c) => c && c.fen && c.uci && play(c.fen, [c.uci]));
  if (!ctx.length) return null;
  const t = String(text || '').trim();
  const me = learner || ctx[0].fen.split(' ')[1];

  // "what if they play d5 after Nf3?": the move after "after" is ours, whatever the coach was talking about before
  const aft = t.match(/\bafter\s+(?:i\s+(?:play|move)\s+|my\s+)?([KQRBNkqrn]?[a-h]?[1-8]?x?[a-h][1-8]|O-O(?:-O)?)[+#]?/);
  if (aft) for (const c of ctx) {
    const mine = movesInText(aft[1], c.fen)[0];
    if (!mine) continue;
    const rest = t.replace(aft[0], ' ').trim();
    return parseReplyOne(rest, [{ fen: c.fen, uci: mine.uci }], me);
  }
  return parseReplyOne(t, ctx, me);
}

function parseReplyOne(t, ctx, me) {
  const first = ctx[0];
  const mover = first.fen.split(' ')[1];
  const opponent = aboutOpponent(t, mover, me);
  const replyish = opponent || REPLY_WORDS.test(t) || /\b(after (that|this|it)|then)\b/i.test(t);
  const tokens = moveTokens(t);
  const out = (c, prefix, reply) => {
    const pos = play(c.fen, [...prefix, c.uci]);
    const m = play(pos.fen, [reply.uci]);
    return { kind: 'reply', fen: c.fen, prefix, uci: c.uci, reply: reply.uci, replySan: m.moves[0].san };
  };
  // bare squares count as moves too ("what if they play d5?")
  const bareSquare = /\b[a-h][1-8]\b/i.test(t) && opponent;

  // "after Nf5 why can't black play gxf5?": the first move named is ours, the second is theirs
  if (tokens.length >= 2) {
    for (const c of ctx) {
      const mine = movesInText(tokens[0].raw, c.fen)[0];
      if (!mine) continue;
      const after = play(c.fen, [mine.uci]);
      const rep = movesInText(t.replace(tokens[0].raw, ' '), after.fen)[0];
      if (rep) return out({ fen: c.fen, uci: mine.uci }, [], rep);
    }
  }
  // is what was typed simply a move for the side to move? Then it is a question about our move, unless they say otherwise.
  const ownMove = ctx.some((c) => movesInText(t, c.fen).length);
  const named = tokens.length || ctx.some((c) => movesInText(t, play(c.fen, [c.uci]).fen).length);
  if ((named || bareSquare) && (replyish || !ownMove)) {
    for (const c of ctx) {
      const after = play(c.fen, [c.uci]);
      const rep = movesInText(t, after.fen)[0];
      if (rep) return out(c, [], rep);
      // later in the engine's line: positions where they are to move again
      const pv = c.pv && c.pv[0] === c.uci ? c.pv : null;
      if (pv) for (let k = 2; k + 1 <= pv.length && k <= 6; k += 2) {
        const pos = play(c.fen, pv.slice(0, k + 1));
        const deeper = pos && movesInText(t, pos.fen)[0];
        if (deeper) return out({ fen: c.fen, uci: pv[k] }, pv.slice(0, k), deeper);
      }
    }
    if (tokens.length && (opponent || !ownMove)) {
      const after = play(first.fen, [first.uci]);
      return { kind: 'illegal', fen: first.fen, prefix: [], uci: first.uci, token: tokens[0].raw, why: whyIllegal(after.fen, tokens[0]) };
    }
  }
  if (named) return null;

  const after = play(first.fen, [first.uci]);
  const moved = after.moves[0];
  // "can't he just take it / my bishop?", "why didn't the queen recapture?"
  if ((CAPTURE_WORDS.test(t) && opponent) || HANG_WORDS.test(t)) {
    const victim = (t.match(/\bmy\s+(pawn|knight|bishop|rook|queen)\b/i) || t.match(/\b(?:take|takes|capture|win|grab)\s+(?:the|that|this)\s+(pawn|knight|bishop|rook|queen)\b/i) || [])[1];
    const attacker = (t.match(/\b(?:his|her|their|with the|with his|with their)\s+(pawn|knight|bishop|rook|queen|king)\b/i) || t.match(/\b(pawn|knight|bishop|rook|queen|king)\s+(?:just\s+)?(?:takes|take|captures|capture)\b/i) || [])[1];
    let squares = [moved.to];
    if (victim && LETTER[victim.toLowerCase()] !== (moved.promotion || moved.piece)) {
      squares = [];
      for (const row of after.chess.board()) for (const p of row) if (p && p.color === mover && p.type === LETTER[victim.toLowerCase()]) squares.push(p.square);
    }
    let caps = squares.flatMap((s) => capturesOn(after.fen, s));
    if (attacker) {
      // "why can't they play pawn takes?": the named piece's captures, on that piece if it can, else anywhere
      const letter = LETTER[attacker.toLowerCase()];
      const only = caps.filter((c) => c.piece === letter);
      const any = only.length ? only : after.chess.moves({ verbose: true }).filter((m) => m.captured && m.piece === letter && (!m.promotion || m.promotion === 'q'))
        .sort((a, b) => VAL[b.captured] - VAL[a.captured]).map((m) => ({ uci: uciOf(m), san: m.san }));
      if (any.length) caps = any;
    }
    if (caps.length) return out(first, [], caps[0]);
    const square = squares[0] || moved.to;
    const p = after.chess.get(square);
    return { kind: 'nocapture', fen: first.fen, prefix: [], uci: first.uci, square, piece: p ? p.type : null, attacker: attacker ? LETTER[attacker.toLowerCase()] : null };
  }
  if ((opponent && /\b(best|reply|respond|response|answer|do|play|react|threat|check|stop|punish|refute|happen)\w*\b/i.test(t)) || (REPLY_WORDS.test(t) && /\b(what|how|which)\b/i.test(t)) || /\b(refute|refutation|punish(es|ed)? (this|that|it|my))\b/i.test(t)) {
    if (/\bcheck/i.test(t)) {
      const chk = after.chess.moves({ verbose: true }).filter((m) => m.san.includes('+') || m.san.includes('#'))[0];
      if (chk) return out(first, [], { uci: uciOf(chk) });
    }
    return { kind: 'options', fen: first.fen, prefix: [], uci: first.uci };
  }
  return null;
}

/** Material balance (pawns) from `color`'s point of view. */
export function material(fen, color) {
  let d = 0;
  for (const row of load(fen).board()) for (const p of row) if (p) d += p.color === color ? VAL[p.type] : -VAL[p.type];
  return d;
}

/** Play a line and report the material change for the mover, stopping at the first quiet moment after the exchanges. */
export function lineSwing(fen, ucis, { max = 9 } = {}) {
  const color = fen.split(' ')[1];
  const c = load(fen);
  const start = material(fen, color);
  const diffs = [0], caps = [];
  let mate = false;
  for (const u of ucis.slice(0, max)) {
    let m; try { m = c.move(obj(u)); } catch (e) { break; }
    caps.push(!!m.captured || !!m.promotion); diffs.push(material(c.fen(), color) - start);
    if (c.isCheckmate()) { mate = true; break; }
  }
  let i = diffs.length - 1;
  // a line cut off right after a capture is not settled: the recapture was never looked at
  if (!mate && i > 1 && caps[i - 1] && ucis.length > i) i--;
  return { delta: diffs[i], plies: i, mate };
}

const sanList = (fen, ucis, n = 8) => { const c = load(fen); const out = []; for (const u of ucis.slice(0, n)) { try { out.push(c.move(obj(u)).san); } catch (e) { break; } } return out; };
function lineText(fen, ucis, n = 7) {
  const p = fen.split(' '); let no = +p[5], white = p[1] === 'w';
  const parts = [];
  sanList(fen, ucis, n).forEach((s, i) => { if (white) parts.push(`${no}.${s}`); else { parts.push(i === 0 ? `${no}…${s}` : s); no++; } white = !white; });
  return parts.join(' ');
}

/** Each move of the line after our focus move, said from the player's side. `pos` = position where they are to move. */
function walk(pos, pv, n = 6) {
  const out = [];
  let fen = pos;
  pv.slice(0, n).forEach((u, i) => {
    const m = play(fen, [u]); if (!m) return;
    let text = '';
    try { const ins = moveInsight(fen, u); text = (ins && narrateInsight(ins, { max: 1, mine: i % 2 === 1 })[0]) || ''; } catch (e) { text = ''; }
    out.push({ san: m.moves[0].san, theirs: i % 2 === 0, text });
    fen = m.fen;
  });
  return out;
}

/**
 * Stockfish's verdict on one reply.
 * @returns {{status:'best'|'fine'|'bad', myUci, mySan, replySan, pos, line, pv, bestSan, bestPv, eval, bestEval, swing, steps, captured}}
 */
export async function analyzeReply(engine, { fen, prefix = [], uci, reply }, { depth = DEEP.depth, movetime = DEEP.movetime } = {}) {
  const before = play(fen, prefix);
  const mine = before && play(before.fen, [uci]);
  if (!mine || !engineSafe(mine.fen)) return null;
  const pos = mine.fen, them = pos.split(' ')[1], me = other(them);
  const answered = play(pos, [reply]); if (!answered) return null;
  // their best answer and the one asked about are each played out and searched on their own, to the same depth
  const top = await topMoves(engine, pos, { depth: Math.max(8, depth - 3), movetime, multipv: 1 });
  let best = await evaluateMove(engine, pos, top[0].uci, { depth, movetime });
  const asked = reply === top[0].uci ? best : await evaluateMove(engine, pos, reply, { depth, movetime });
  if (!best || !asked) return null;
  const povOf = (e) => effectiveLoss(best.eval, e, them);
  let loss = asked === best ? 0 : povOf(asked.eval).loss;
  // the move asked about can turn out to be the stronger one
  if (asked !== best && effectiveLoss(asked.eval, best.eval, them).loss > 0.5) { best = asked; loss = 0; }
  loss = Math.max(0, loss);
  const status = loss <= 2.8 ? 'best' : loss <= 6 ? 'fine' : 'bad';
  const pv = asked.pv;
  // material from before OUR move, so that what our move captured counts too
  const sw = lineSwing(before.fen, [uci, ...pv]);
  return { status, loss: Math.round(loss), me, them, myUci: uci, mySan: mine.moves[0].san, replySan: answered.moves[0].san, reply,
    pos, fen: before.fen, pv, fullPv: [uci, ...pv], line: lineText(pos, pv), eval: asked.eval, bestEval: best.eval,
    bestUci: best.uci, bestSan: play(pos, [best.uci]).moves[0].san, bestPv: best.pv, bestLine: lineText(pos, best.pv),
    swing: sw, steps: walk(pos, pv), captured: answered.moves[0].captured || null, movedTaken: answered.moves[0].captured && answered.moves[0].to === mine.moves[0].to ? mine.moves[0].piece : null };
}

const points = (n) => `${n} point${n === 1 ? '' : 's'}`;
function materialWords(sw) {
  if (sw.mate) return 'it ends in checkmate';
  if (sw.delta > 0) return `you come out ${points(sw.delta)} of material ahead`;
  if (sw.delta < 0) return `you are ${points(-sw.delta)} of material down`;
  return 'material comes out level';
}

/** Plain words for an analyzeReply() result: {title, tone:'good'|'warn'|'bad', paragraphs:[]} */
export function replyText(r, { learner = null } = {}) {
  if (!r) return { title: 'No answer', tone: 'warn', paragraphs: ['The engine could not check that reply just now.'] };
  const mineMove = !learner || learner === r.me;
  const they = mineMove ? SIDE[r.them] : 'you';
  const you = mineMove ? 'you' : SIDE[r.me];
  const next = r.steps[1];
  const P = [];
  const evalYou = evalWords(r.eval, r.me);
  const goodForMe = r.swing.mate ? (r.eval.mate != null && (r.eval.mate > 0) === (r.me === 'w')) : evalYou.startsWith('you ') && !evalYou.includes('trouble') && !evalYou.includes('mated');
  if (r.movedTaken) P.push(`Yes, ${they === 'you' ? 'you' : they} can take the ${NAME[r.movedTaken]} with ${r.replySan}. The question is what happens next.`);
  if (r.status === 'bad') {
    P.push(`${r.replySan} is legal, but it is a mistake for ${they}: ${next ? `${you} answer ${next.san}${next.text ? ` (${next.text.replace(/\.$/, '')})` : ''}` : `${you} have a strong answer`}.`);
    P.push(`Follow it through: ${r.line}. At the end ${materialWords(r.swing)}, and ${evalYou}.`);
    P.push(`That is why ${they} should not play it. Their best answer to ${r.mySan} is ${r.bestSan} instead: ${r.bestLine}.`);
    return { title: `${r.replySan} does not work`, tone: 'good', paragraphs: P };
  }
  const lead = r.status === 'best' ? (r.replySan === r.bestSan ? `${r.replySan} is in fact their best answer to ${r.mySan}.` : `${r.replySan} is as good as anything they have.`) : `${r.replySan} is playable for them, though ${r.bestSan} is a bit better.`;
  P.push(lead);
  P.push(`The line: ${r.line}. At the end ${materialWords(r.swing)}, and ${evalYou}.`);
  if (goodForMe) P.push(`So ${r.mySan} still works: ${r.swing.delta < 0 ? 'the material is paid back by attack or activity' : r.swing.delta > 0 ? 'the reply does not win anything back' : 'their reply only keeps material level, and you stand better'}.`);
  else if (/about equal/.test(evalYou)) P.push(`So ${r.mySan} is fine: their reply only keeps the game balanced.`);
  else P.push(`So your worry is right: after ${r.replySan} ${r.mySan} does not come out well. Look for a move that does not allow it.`);
  return { title: r.status === 'best' ? `Yes, ${r.replySan} is possible` : `${r.replySan}: playable`, tone: goodForMe || /about equal/.test(evalYou) ? 'good' : 'warn', paragraphs: P };
}

/** The opponent's main candidate answers to a move, each with its line. */
export async function replyOptionsFor(engine, { fen, prefix = [], uci }, { depth = DEEP.depth, movetime = DEEP.movetime, n = 3 } = {}) {
  const before = play(fen, prefix);
  const mine = before && play(before.fen, [uci]);
  if (!mine || !engineSafe(mine.fen)) return null;
  const pos = mine.fen, me = before.fen.split(' ')[1], them = pos.split(' ')[1];
  const short = await topMoves(engine, pos, { depth: Math.max(8, depth - 3), movetime, multipv: n });
  const lines = [];
  for (const l of short) { const x = await evaluateMove(engine, pos, l.uci, { depth, movetime }); if (x) lines.push({ pv: x.pv, white: x.eval }); }
  const value = (e) => { const v = e.mate != null ? Math.sign(e.mate) * (100000 - Math.abs(e.mate)) : e.cp; return them === 'w' ? v : -v; };
  lines.sort((a, b) => value(b.white) - value(a.white));
  const r = { lines };
  return { pos, mySan: mine.moves[0].san, me, options: r.lines.filter(Boolean).map((l) => ({ uci: l.pv[0], san: play(pos, [l.pv[0]]).moves[0].san, pv: l.pv, line: lineText(pos, l.pv), eval: l.white, words: evalWords(l.white, me) })) };
}
