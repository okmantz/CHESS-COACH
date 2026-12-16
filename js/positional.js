// Reading the RESULTING position: what a move (and the line that follows it) changes, in words and squares.
// Used by the Opening → Middlegame trainer and by the best-move verdict. DOM-free and engine-free, tested in
// tests/positional.test.mjs.
import { Chess } from '../vendor/chess.js';
import { analyzePosition, listSquares } from './ideas.js';
import { narrateLine } from './explain.js';
import { moveInsight, narrateInsight } from './insight.js';
import { see } from './see.js';
import { passFen } from './talklogic.js';
import { evalToCp } from './evalmath.js';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const CENTRE = ['d4', 'e4', 'd5', 'e5'];
const opp = (c) => (c === 'w' ? 'b' : 'w');
const move = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** The position after playing `ucis` from `fen`, stopping at the first move that does not fit. */
export function fenAfter(fen, ucis = []) {
  const c = new Chess(fen);
  for (const u of ucis) { try { c.move(move(u)); } catch (e) { break; } }
  return c.fen();
}

/** How an evaluation feels from `color`'s side: 'good' (about +0.7 or more), 'bad' (-0.7 or less) or 'level'. */
export function readOf(evalWhite, color) {
  if (!evalWhite) return null;
  const v = evalToCp(evalWhite) * (color === 'w' ? 1 : -1);
  return v >= 70 ? 'good' : v <= -70 ? 'bad' : 'level';
}
export const READ_WORDS = { good: 'good for you', level: 'about level', bad: 'worse for you' };

/**
 * How many moves of `pv` to follow before judging the position: at least `min`, ending with the learner to move, and never
 * in the middle of an exchange or with a king in check (a material count taken there would lie).
 */
export function settledLength(fen, pv, { min = 4, max = 10 } = {}) {
  const c = new Chess(fen);
  let last = 0;
  for (let i = 0; i < Math.min(pv.length, max); i++) {
    let m; try { m = c.move(move(pv[i])); } catch (e) { break; }
    last = i + 1;
    if (last < min || last % 2 !== 0 || c.inCheck()) continue;
    let next = null;
    if (pv[i + 1]) { try { next = new Chess(c.fen()).move(move(pv[i + 1])); } catch (e) { next = null; } }
    if (next && next.captured && m.captured) continue;
    if (next && next.captured && next.to === m.to) continue;
    return last;
  }
  return last;
}

/** Everything about one position that a positional judgement rests on, from `color`'s point of view. */
export function snapshot(fen, color) {
  const A = analyzePosition(fen);
  const ch = new Chess(fen);
  const them = opp(color);
  const side = (c) => {
    const s = A.side[c];
    const loose = [];
    for (const sq in A.map) {
      const p = A.map[sq];
      if (p.color !== c || p.type === 'k') continue;
      let gain = 0;
      try { gain = see(fen, sq, opp(c)); } catch (e) { gain = 0; }
      if (gain > 0) loose.push({ sq, type: p.type });
    }
    return {
      material: s.material,
      activity: (s.pieces || []).reduce((a, p) => a + p.safeMob, 0),
      centre: CENTRE.reduce((a, sq) => a + ch.attackers(sq, c).length + (A.map[sq] && A.map[sq].color === c && A.map[sq].type === 'p' ? 2 : 0), 0),
      kingSquare: s.king.square,
      attackers: s.king.zoneAttackers || [],
      shield: s.king.shield,
      castled: s.king.castled,
      isolated: s.pawns.isolated, doubled: s.pawns.doubled, backward: s.pawns.backward, passed: s.pawns.passed,
      pair: !!s.bishops.pair,
      openRooks: s.rooks.open, seventh: s.rooks.seventh,
      outposts: s.outposts.filter((o) => o.occupiedBy && o.occupiedBy.color === c && o.supported && /[nb]/.test(o.occupiedBy.type)).map((o) => o.square),
      worst: s.worst && s.worst.ratio < 0.5 ? s.worst : null,
      loose,
    };
  };
  return { me: side(color), them: side(them), queens: A.queens, phase: A.phase };
}

const added = (a, b) => b.filter((x) => !a.includes(x));

/**
 * What is different for `color` between two positions, most important first.
 * @returns {{tone:'good'|'bad', text:string, squares:string[], weight:number}[]}
 */
export function positionChanges(startFen, endFen, color, { max = 6 } = {}) {
  const a = snapshot(startFen, color), b = snapshot(endFen, color);
  const out = [];
  const add = (tone, weight, text, squares = []) => out.push({ tone, weight, text, squares });

  const mat = (b.me.material - b.them.material) - (a.me.material - a.them.material);
  if (mat >= 1) add('good', 100 + mat, `You come out ${plural(mat, 'point')} of material ahead of where you started.`);
  if (mat <= -1) add('bad', 100 - mat, `You come out ${plural(-mat, 'point')} of material behind where you started.`);

  if (b.queens) {
    const mine = b.me.attackers.length - a.me.attackers.length;
    if (mine > 0 && b.me.attackers.length >= 2) add('bad', 80, `Your king is under more pressure: ${plural(b.me.attackers.length, 'enemy piece')} now eye the squares around it.`, [b.me.kingSquare, ...b.me.attackers]);
    if (mine < 0 && a.me.attackers.length >= 2) add('good', 60, 'Your king is safer: there are fewer enemy pieces aimed at it.', [b.me.kingSquare]);
    if (b.me.castled && b.me.shield < a.me.shield) add('bad', 55, 'The pawn shield in front of your king is weaker.', [b.me.kingSquare]);
    const theirs = b.them.attackers.length - a.them.attackers.length;
    if (theirs > 0 && b.them.attackers.length >= 2) add('good', 75, `Your pieces press their king: ${plural(b.them.attackers.length, 'attacker')} around it now.`, [b.them.kingSquare, ...b.them.attackers]);
    if (b.them.castled && b.them.shield < a.them.shield) add('good', 45, 'Their king has lost pawn cover.', [b.them.kingSquare]);
  }

  for (const [key, word] of [['isolated', 'isolated'], ['backward', 'backward']]) {
    const mine = added(a.me[key], b.me[key]); if (mine.length) add('bad', 40, `You are left with an ${word === 'isolated' ? 'isolated' : 'awkward, backward'} pawn on ${listSquares(mine)}: a lasting target.`, mine);
    const theirs = added(a.them[key], b.them[key]); if (theirs.length) add('good', 42, `They are left with ${word === 'isolated' ? 'an isolated' : 'a backward'} pawn on ${listSquares(theirs)}: something to aim at.`, theirs);
  }
  if (added(a.me.doubled, b.me.doubled).length) add('bad', 32, 'Your pawns get doubled.');
  if (added(a.them.doubled, b.them.doubled).length) add('good', 32, 'Their pawns get doubled.');
  if (added(a.me.passed, b.me.passed).length) add('good', 50, `You gain a passed pawn on ${listSquares(added(a.me.passed, b.me.passed))}.`, added(a.me.passed, b.me.passed));
  if (added(a.them.passed, b.them.passed).length) add('bad', 52, `They gain a passed pawn on ${listSquares(added(a.them.passed, b.them.passed))}.`, added(a.them.passed, b.them.passed));
  if (a.me.pair && !b.me.pair) add('bad', 25, 'You give up the bishop pair.');
  if (a.them.pair && !b.them.pair) add('good', 27, 'They give up the bishop pair.');
  if (b.me.outposts.length > a.me.outposts.length) add('good', 48, `You get a piece onto a secure outpost (${listSquares(b.me.outposts)}).`, b.me.outposts);
  if (b.them.outposts.length > a.them.outposts.length) add('bad', 49, `Their piece settles on an outpost (${listSquares(b.them.outposts)}) that your pawns cannot chase.`, b.them.outposts);
  if (b.me.openRooks.length > a.me.openRooks.length) add('good', 30, 'Your rook gets an open file.', b.me.openRooks);
  if (b.them.openRooks.length > a.them.openRooks.length) add('bad', 30, 'Their rook gets an open file.', b.them.openRooks);
  if (b.me.seventh.length > a.me.seventh.length) add('good', 46, 'Your rook reaches the 7th rank.', b.me.seventh);
  if (b.them.seventh.length > a.them.seventh.length) add('bad', 46, 'Their rook reaches your 2nd rank.', b.them.seventh);

  // mobility: say whose changed, so the numbers always agree with the sentence
  if (b.me.activity - a.me.activity >= 5) add('good', 35, `Your pieces gain scope: ${b.me.activity} safe squares, up from ${a.me.activity}.`);
  if (a.me.activity - b.me.activity >= 5) add('bad', 36, `Your pieces get more cramped: ${b.me.activity} safe squares, down from ${a.me.activity}.`);
  if (a.them.activity - b.them.activity >= 5) add('good', 34, `Their pieces get more cramped: ${b.them.activity} safe squares, down from ${a.them.activity}.`);
  if (b.them.activity - a.them.activity >= 5) add('bad', 33, `Their pieces gain scope: ${b.them.activity} safe squares, up from ${a.them.activity}.`);
  const cen = (b.me.centre - b.them.centre) - (a.me.centre - a.them.centre);
  if (cen >= 3) add('good', 28, 'You gain control of the centre.');
  if (cen <= -3) add('bad', 29, 'You lose control of the centre.');

  for (const l of b.me.loose.filter((x) => x.type !== 'p').slice(0, 1)) add('bad', 70, `Your ${NAME[l.type]} on ${l.sq} is left where it can be won.`, [l.sq]);
  if (b.me.worst && (!a.me.worst || a.me.worst.square !== b.me.worst.square)) add('bad', 20, `Your ${NAME[b.me.worst.type]} on ${b.me.worst.square} ends up with almost nothing to do.`, [b.me.worst.square]);

  return out.sort((x, y) => y.weight - x.weight).slice(0, max);
}

/** Why the end of the best line is nicer than the end of yours: concrete differences, not just a number. */
export function compareEnds(bestEnd, mineEnd, color, { max = 4 } = {}) {
  const b = snapshot(bestEnd, color), m = snapshot(mineEnd, color);
  const out = [];
  const mat = (b.me.material - b.them.material) - (m.me.material - m.them.material);
  if (mat >= 1) out.push(`you have ${plural(mat, 'more point')} of material`);
  if (b.queens && m.queens && m.me.attackers.length - b.me.attackers.length >= 1 && m.me.attackers.length >= 2) out.push(`your king is safer (${b.me.attackers.length} attackers around it instead of ${m.me.attackers.length})`);
  if (b.queens && m.queens && b.them.attackers.length - m.them.attackers.length >= 2) out.push('you have more pieces aimed at their king');
  const weak = (s) => s.isolated.length + s.backward.length + s.doubled.length;
  if (weak(m.me) > weak(b.me)) out.push('your pawns are healthier');
  if (weak(b.them) > weak(m.them)) out.push('their pawns are weaker');
  if (b.me.activity - m.me.activity >= 4) out.push(`your pieces are more active (${b.me.activity} safe squares instead of ${m.me.activity})`);
  if (m.them.activity - b.them.activity >= 4) out.push(`their pieces are more restricted (${b.them.activity} safe squares instead of ${m.them.activity})`);
  if (b.me.centre - b.them.centre - (m.me.centre - m.them.centre) >= 3) out.push('you control more of the centre');
  return out.slice(0, max);
}

/** Mates the side NOT to move would have if it could move again: the threat you must answer. SAN list. */
export function mateThreats(fen) {
  const pf = passFen(fen);
  if (!pf) return [];
  return new Chess(pf).moves().filter((s) => s.endsWith('#'));
}

/**
 * What the side that just moved now threatens to do with another free move: mates, checks that win something, and
 * captures that win material. @returns {{san:string, to:string, from:string, piece:string, mate:boolean}[]} worst first
 */
export function threatsOf(fen) {
  const pf = passFen(fen);
  if (!pf) return [];
  const c = new Chess(pf);
  const by = c.turn();
  const out = [];
  for (const m of c.moves({ verbose: true })) {
    const mate = m.san.endsWith('#');
    let gain = 0;
    if (m.captured && !mate) { try { gain = see(pf, m.to, by, { from: m.from }); } catch (e) { gain = 0; } }
    // a rook that is only traded for a bishop or knight is "the exchange", not a whole rook
    let exchange = false;
    if (gain > 0 && m.captured === 'r' && (m.piece === 'n' || m.piece === 'b')) { const after = new Chess(pf); after.move({ from: m.from, to: m.to }); exchange = after.moves({ verbose: true }).some((x) => x.to === m.to); }
    if (mate || gain > 0) out.push({ san: m.san, from: m.from, to: m.to, piece: m.captured || '', mate, exchange, gain: mate ? 100 : gain });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

/** The threat a move creates that was not there before it, in words, or ''. */
function threatText(beforeFen, afterFen, mine) {
  const had = passFen(afterFen) ? threatsOf(afterFen) : [];
  if (!had.length) return '';
  // threats the same side already had before this move are old news
  const old = new Set(new Chess(beforeFen).moves({ verbose: true }).filter((m) => { if (!m.captured) return false; try { return see(beforeFen, m.to, m.color, { from: m.from }) > 0; } catch (e) { return false; } }).map((m) => m.to));
  const t = had.find((x) => x.mate || !old.has(x.to));
  if (!t) return '';
  const who = mine ? 'You now threaten' : 'They now threaten';
  if (t.mate) return `${who} ${t.san}, checkmate.`;
  return `${who} ${t.san}, winning ${t.exchange ? 'the exchange (bishop or knight for a rook)' : t.piece === 'p' ? 'a pawn' : `the ${NAME[t.piece]} on ${t.to}`}${t.san.includes('+') ? ' with check' : ''}.`;
}

const ringOf = (sq) => {
  const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1, out = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    if (!df && !dr) continue;
    if (f + df >= 0 && f + df < 8 && r + dr >= 0 && r + dr < 8) out.push('abcdefgh'[f + df] + (r + dr + 1));
  }
  return out;
};

/**
 * The attacking point of a move against the enemy king: a defender it hits, or the squares beside the king it now aims at.
 * Returns '' when the move has nothing to do with the king.
 */
export function kingIdea(beforeFen, uci, mine) {
  const before = new Chess(beforeFen);
  const me = before.turn(), foe = opp(me);
  if (!before.moves().length) return '';
  const after = new Chess(beforeFen);
  let mv; try { mv = after.move(move(uci)); } catch (e) { return ''; }
  if (mv.piece === 'p' || mv.piece === 'k') return '';
  if (!after.board().flat().some((p) => p && p.type === 'q' && p.color === me)) return '';
  const king = after.board().flat().find((p) => p && p.type === 'k' && p.color === foe).square;
  const ring = ringOf(king);
  const whose = mine ? 'their' : 'your';
  // does it hit a piece that is guarding a square beside the king which the attacker is already aiming at?
  for (const row of after.board()) for (const x of row) {
    if (!x || x.color !== foe || x.type === 'k' || !after.attackers(x.square, me).includes(mv.to)) continue;
    const queen = after.board().flat().find((p) => p && p.type === 'q' && p.color === me).square;
    // squares beside the king that the queen aims at, where this piece is the only defender apart from the king itself
    const held = ring.filter((q) => after.attackers(q, me).includes(queen) && after.attackers(q, foe).filter((d) => d !== king).join() === x.square);
    if (held.length) return `It hits the ${NAME[x.type]} on ${x.square}, the only piece besides the king guarding ${held[0]}.`;
  }
  const queenSq = after.board().flat().find((p) => p && p.type === 'q' && p.color === me).square;
  const aimed = ring.filter((q) => after.attackers(q, me).includes(mv.to) && !before.attackers(q, me).includes(mv.from) && !(after.get(q) && after.get(q).color === me));
  // one stray square is noise: it matters with two of them, or when the queen is already looking at the same one
  if (aimed.length >= 2 || aimed.some((q) => after.attackers(q, me).includes(queenSq))) return `It brings the ${NAME[mv.piece]} into the attack, aiming at ${listSquares(aimed.slice(0, 3))} beside ${whose} king.`;
  return '';
}

/** One move in words: what it does, what it now threatens, and whether it goes for the king. */
export function captionOf(fen, uci, mine = true) {
  let ins = null;
  try { ins = moveInsight(fen, uci); } catch (e) { ins = null; }
  if (!ins) return '';
  const base = narrateInsight(ins, { max: 2, mine }).join(' ');
  const extra = kingIdea(fen, uci, mine) || threatText(fen, fenAfter(fen, [uci]), mine);
  if (!extra) return base;
  return /^It (now watches|attacks|threatens)|^The [a-z]+ takes up|^A quiet/.test(base) ? extra : `${base} ${extra}`;
}

/**
 * The line that follows a candidate, one caption per move, plus the position it leads to.
 * @param pv engine line whose first move is the candidate
 */
export function lineStory(fen, pv, { min = 4, max = 10 } = {}) {
  const color = fen.split(' ')[1];
  const n = settledLength(fen, pv, { min, max }) || Math.min(pv.length, max);
  const steps = narrateLine(fen, pv.slice(0, n), { max: n });
  const said = new Set();
  for (const s of steps) {
    s.threat = threatText(s.fenBefore, s.fen, s.mine);
    if (said.has(s.threat)) s.threat = '';
    else if (s.threat) said.add(s.threat);
    s.mateThreat = mateThreats(s.fen)[0] || null;
    s.king = kingIdea(s.fenBefore, s.uci, s.mine);
    if (s.king) s.text = /^It (now watches|attacks|threatens|takes up)|^The [a-z]+ takes up|^A quiet/.test(s.text) ? s.king : `${s.text} ${s.king}`.trim();
    // a real threat says more than a vague remark about squares
    if (s.threat) s.text = /^It (now watches|attacks|threatens|takes up)|^The [a-z]+ takes up|^A quiet/.test(s.text) ? s.threat : `${s.text} ${s.threat}`.trim();
  }
  const endFen = steps.length ? steps[steps.length - 1].fen : fen;
  return { color, steps, endFen, changes: positionChanges(fen, endFen, color) };
}

/** The first moment in a line where their move creates real trouble (a mate threat, a mate, a check or a capture). */
export function keyMoment(story) {
  const theirs = story.steps.filter((s) => !s.mine);
  return theirs.find((s) => s.san.endsWith('#')) || theirs.find((s) => s.mateThreat) || theirs.find((s) => s.king) || theirs.find((s) => s.threat) || theirs.find((s) => s.san.includes('+')) || theirs.find((s) => s.san.includes('x')) || theirs[0] || null;
}

/**
 * Plain-English reasons a candidate is worse than the best move, built from both resulting positions.
 * @returns {string[]} empty when there is nothing concrete to add to the number
 */
export function whyWorse(fen, minePv, bestPv, { gap = null } = {}) {
  const mine = lineStory(fen, minePv), best = lineStory(fen, bestPv);
  const out = [];
  const reply = mine.steps[1];
  if (reply) out.push(`Their answer is ${reply.san}. ${reply.text}`.trim());
  const key = keyMoment(mine);
  if (key && reply && key !== reply && (key.mateThreat || key.threat || key.king || /[+#]/.test(key.san))) out.push(`Then comes ${key.san}. ${key.text}`.trim());
  // a line can stop in the middle of an exchange: only talk about material when the engine's gap backs it up
  const backed = (t) => gap == null || gap >= 150 || !/material/i.test(t);
  const diff = compareEnds(best.endFen, mine.endFen, mine.color).filter(backed);
  if (diff.length) out.push(`Compared with ${best.steps[0] ? best.steps[0].san : 'the best move'}, in the best line ${diff.join(', ')}.`);
  else {
    const bad = mine.changes.find((c) => c.tone === 'bad' && backed(c.text));
    const miss = best.changes.find((c) => c.tone === 'good' && backed(c.text) && !mine.changes.some((x) => x.text === c.text));
    if (bad) out.push(bad.text);
    else if (miss && best.steps[0]) out.push(`With ${best.steps[0].san} instead: ${miss.text.charAt(0).toLowerCase()}${miss.text.slice(1)}`);
    else out.push('The gap is small and positional. Play through both lines and compare where each of your pieces ends up.');
  }
  return out;
}
