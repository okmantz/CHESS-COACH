// "Why is this the best move?" — the coach's full answer, DOM-free so it can be tested in Node.
//
// Four parts, each built from the board and from real engine searches (never from canned text):
//   1. what the move does                    (js/visual.js whyMove)
//   2. the line it starts, move by move      (narrateLine)
//   3. natural-looking moves that are WORSE, with the reply that punishes them (alternativesTo)
//   4. the other defences the opponent has, and how to answer each            (defencesTo)
import { Chess } from '../vendor/chess.js';
import { moveInsight, narrateInsight } from './insight.js';
import { lineOutcome } from './visual.js';
import { effectiveLoss, fmtEval, povWin } from './evalmath.js';
import { VAL, NAMES, phaseOf } from './themes.js';
import { parsePv } from './pvutil.js';
import { engineSafe } from './chessutil.js';

const uciOf = (m) => m.from + m.to + (m.promotion || '');
const asMove = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const pts = (n) => `${n} point${n === 1 ? '' : 's'} of material`;

/** "Takes back" wording for a capture that answers a capture on the same square (never a "free" gain). */
export function recapture(prev, m) {
  if (!prev || !prev.captured || !m.captured || prev.to !== m.to) return '';
  const diff = VAL[m.captured] - VAL[prev.captured];
  return `It takes back on ${m.to}${diff >= 2 ? `, getting a ${NAMES[m.captured]} for a ${NAMES[prev.captured]}` : ''}.`;
}
function verbose(fen, uci) { try { return new Chess(fen).move(asMove(uci)); } catch (e) { return null; } }

/** Each move of a line with one plain sentence about what it does. `mine` = played by the side that starts the line. */
export function narrateLine(fen, ucis, { max = 6 } = {}) {
  const moves = parsePv(fen, ucis, max);
  const out = [];
  let before = fen;
  const me = moves.length ? moves[0].color : 'w';
  let prev = null;
  moves.forEach((m) => {
    const full = verbose(before, m.uci);
    const mine = m.color === me;
    let text = '';
    try {
      const only = new Chess(before).moves().length === 1;
      const ins = moveInsight(before, m.uci);
      text = (ins && narrateInsight(ins, { phase: phaseOf(before), max: 1, mine })[0]) || '';
      text = (full && recapture(prev, full)) || text;
      if (!mine && only) text = 'Forced: it is the only legal move.';
    } catch (e) { text = ''; }
    out.push({ ...m, mine, text, fenBefore: before });
    before = m.fen; prev = full;
  });
  return out;
}

/** One sentence on what the line is worth to the side that starts it. */
export function payoff(fen, ucis) {
  const o = lineOutcome(fen, ucis, 10);
  if (o.mate) return o.plies % 2 === 1 ? 'The payoff: checkmate.' : '';
  if (o.settled >= 1 && o.delta >= 1) return `The payoff: you come out ${pts(o.delta)} ahead.`;
  if (o.settled >= 1 && o.delta <= -1) return `You give up ${pts(-o.delta)}, and get an attack or activity that is worth more.`;
  return 'The payoff is positional: material comes out level over these moves, and the gain is in where the pieces and king end up.';
}

/**
 * Moves a player would be tempted by: checks, captures, attacks, the right idea in the wrong order, and the right piece on the
 * wrong square. Ordered by how tempting they are.
 * @param later later moves of the solution (playing one of them first is the classic move-order mistake)
 * @returns [{uci, san, why}]
 */
export function temptingMoves(fen, bestUci, { later = [], max = 6 } = {}) {
  let ch;
  try { ch = new Chess(fen); } catch (e) { return []; }
  const out = [];
  for (const m of ch.moves({ verbose: true })) {
    const u = uciOf(m);
    if (u === bestUci || (m.promotion && m.promotion !== 'q')) continue;
    let score = 0, why = '';
    if (later.includes(u)) { score = 100; why = 'the right idea, in the wrong order'; }
    if (m.san.includes('+') || m.san.includes('#')) { if (score < 80) why = why || 'a tempting check'; score = Math.max(score, 80); }
    if (m.captured) { const s = 50 + VAL[m.captured] * 3; if (!why) why = 'a tempting capture'; score = Math.max(score, s); }
    if (u.slice(0, 2) === bestUci.slice(0, 2)) { if (!why) why = 'the right piece, the wrong square'; score = Math.max(score, 45); }
    else if (u.slice(2, 4) === bestUci.slice(2, 4)) { if (!why) why = 'the right square, the wrong piece'; score = Math.max(score, 55); }
    if (!score) {
      try { const ins = moveInsight(fen, u); if (ins && ins.safe && ins.attacks.some((a) => a.value >= 3)) { score = 40; why = 'a natural attacking move'; } } catch (e) { /* ignore */ }
    }
    if (score) out.push({ uci: u, san: m.san, why, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max).map(({ score, ...x }) => x);
}

/** In words: why the line `pv` (starting with the weaker move) is worse than the best line. */
export function refutation(fen, pv, { bestEval, playedEval, bestPv }) {
  const color = fen.split(' ')[1];
  const moves = parsePv(fen, pv, 8);
  const reply = moves[1];
  const mine = lineOutcome(fen, pv, 8);
  const best = lineOutcome(fen, bestPv || [], 8);
  const mateOf = (e) => (e && e.mate != null ? (color === 'w' ? e.mate : -e.mate) : null);
  const mp = mateOf(playedEval), mb = mateOf(bestEval);
  const after = reply ? `after ${reply.san}` : 'after their best reply';
  let replyDoes = '';
  if (reply) {
    try {
      const ins = moveInsight(moves[0].fen, reply.uci);
      replyDoes = recapture(verbose(fen, pv[0]), verbose(moves[0].fen, reply.uci) || {}) || (ins && narrateInsight(ins, { max: 1, mine: false })[0]) || '';
    } catch (e) { replyDoes = ''; }
  }
  let verdict;
  if (mp != null && mp < 0) verdict = `It walks into a forced mate ${after}.`;
  else if (mb != null && mb > 0 && !(mp != null && mp > 0)) verdict = `It lets the forced mate slip: ${after} their king gets out.`;
  else if (mine.settled >= 1 && mine.delta <= -1) verdict = `It loses material: ${after} you end up ${pts(-mine.delta)} down.`;
  else if (best.delta >= 1 && best.delta > mine.delta) verdict = `It misses the win of material: ${after} you get ${mine.delta > 0 ? `only ${pts(mine.delta)}` : 'nothing'}, while the best move wins ${pts(best.delta)}.`;
  else {
    const drop = povWin(bestEval, color) - povWin(playedEval, color);
    verdict = `${after.charAt(0).toUpperCase() + after.slice(1)} ${drop >= 20 ? 'your advantage is gone' : 'you get noticeably less out of the position'} (${fmtEval(playedEval)} instead of ${fmtEval(bestEval)}).`;
  }
  return { verdict, reply: reply ? reply.san : '', replyDoes };
}

/** Engine-check one alternative against the best move inside one search depth. */
export async function checkAlternative(engine, fen, uci, best, { depth = 14, movetime = 1200 } = {}) {
  const color = fen.split(' ')[1];
  const r = await engine.go({ fen, depth, movetime, multipv: 1, searchmoves: [uci] });
  const line = r.lines[0];
  if (!line) return null;
  const L = effectiveLoss(best.white, line.white, color);
  const san = parsePv(fen, [uci], 1)[0];
  return { uci, san: san ? san.san : uci, pv: line.pv, ev: line.white, loss: L.loss, cpLoss: L.cpLoss, ...refutation(fen, line.pv, { bestEval: best.white, playedEval: line.white, bestPv: best.pv }) };
}

/**
 * @returns {{worse:[], fine:[]}} worse = tempting moves that really are weaker (with their punishment);
 *          fine = tempting moves that are about as good, so the coach never calls a good move bad.
 */
export async function alternativesTo(engine, fen, best, { later = [], max = 3, isAlive = () => true } = {}) {
  const worse = [], fine = [];
  if (!engineSafe(fen)) return { worse, fine };
  for (const c of temptingMoves(fen, best.pv[0], { later })) {
    if (!isAlive() || worse.length >= max) break;
    const x = await checkAlternative(engine, fen, c.uci, best);
    if (!x) continue;
    if (x.loss >= 5 || x.cpLoss >= 90) worse.push({ ...x, why: c.why });
    else fine.push({ ...x, why: c.why });
  }
  return { worse, fine };
}

/** The best line from `fen`. If the caller already knows the line (a puzzle solution) it is kept and only extended. */
export async function bestLine(engine, fen, { known = null, depth = 15, movetime = 1800 } = {}) {
  if (known && known.length) {
    const first = await engine.go({ fen, depth, movetime, multipv: 1, searchmoves: [known[0]] });
    const l = first.lines[0];
    if (!l) return { pv: known, white: null };
    const agrees = known.every((u, i) => !l.pv[i] || l.pv[i] === u);
    const pv = agrees && l.pv.length > known.length ? l.pv : known;
    return { pv, white: l.white };
  }
  const r = await engine.go({ fen, depth, movetime, multipv: 1 });
  return r.lines[0] ? { pv: r.lines[0].pv, white: r.lines[0].white } : null;
}

/** The opponent's other replies to the best move, and the answer to each. */
export async function defencesTo(engine, fen, bestUci, mainReply, { depth = 14, movetime = 1500, max = 2 } = {}) {
  let ch;
  try { ch = new Chess(fen); ch.move(asMove(bestUci)); } catch (e) { return []; }
  if (ch.isGameOver() || !engineSafe(ch.fen()) || ch.moves().length < 2) return [];
  const after = ch.fen();
  const r = await engine.go({ fen: after, depth, movetime, multipv: max + 1 });
  const out = [];
  for (const l of r.lines) {
    if (!l.pv || l.pv[0] === mainReply || out.length >= max) continue;
    const m = parsePv(after, l.pv, 2);
    if (!m.length) continue;
    out.push({ reply: m[0].san, answer: m[1] ? m[1].san : '', ev: l.white, pv: [bestUci, ...l.pv.slice(0, 4)] });
  }
  return out;
}
