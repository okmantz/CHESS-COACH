// CCTA — Checks, Captures, Threats, Activate. The scan a strong player runs before every move, computed from the board so the
// coach can mark exactly what the learner saw and what they missed. DOM-free (tested in Node).
import { Chess } from '../vendor/chess.js';
import { hangingPieces, threatsAgainst, moveInsight } from './insight.js';
import { see } from './see.js';
import { NAMES, boardMap } from './themes.js';

export const STEPS = [
  { id: 'checks', letter: 'C', name: 'Checks', ask: 'Play every check you can give. Each one snaps back — you are only spotting them.' },
  { id: 'captures', letter: 'C', name: 'Captures', ask: 'Play every capture you can make, good or bad. Then we sort which ones actually pay.' },
  { id: 'threats', letter: 'T', name: 'Threats', ask: 'Tap every one of YOUR pieces that they can win if you do nothing.' },
  { id: 'activate', letter: 'A', name: 'Activate', ask: 'Tap your least active piece — the one doing the least right now.' },
];

const uciOf = (m) => m.from + m.to + (m.promotion || '');
const key = (m) => m.from + m.to;
const dedupe = (moves) => { const seen = new Set(); return moves.filter((m) => !seen.has(key(m)) && seen.add(key(m))); };

/** Every check available to the side to move. `safe` = the checking piece cannot be won back. */
export function checksIn(fen) {
  const ch = new Chess(fen);
  return dedupe(ch.moves({ verbose: true }).filter((m) => /[+#]/.test(m.san))).map((m) => {
    const after = new Chess(fen); after.move(m.san);
    const mate = after.isCheckmate();
    let lost = 0; try { lost = mate ? 0 : see(after.fen(), m.to, after.turn()); } catch (e) { lost = 0; }
    return { uci: uciOf(m), key: key(m), san: m.san, from: m.from, to: m.to, mate, safe: lost <= 0 };
  });
}

/** Every capture available to the side to move, sorted into wins / trades / losers. */
export function capturesIn(fen) {
  const ch = new Chess(fen);
  const me = ch.turn();
  return dedupe(ch.moves({ verbose: true }).filter((m) => m.captured)).map((m) => {
    let gain = 0;
    try { gain = m.flags.includes('e') ? 0 : see(fen, m.to, me, { from: m.from }); } catch (e) { gain = 0; }
    return { uci: uciOf(m), key: key(m), san: m.san, from: m.from, to: m.to, captured: m.captured, gain, verdict: gain > 0 ? 'wins' : gain < 0 ? 'loses' : 'trade' };
  });
}

/** What the opponent is threatening against the side to move. squares = your pieces they can win. */
export function threatsIn(fen) {
  const me = new Chess(fen).turn();
  const loose = hangingPieces(fen, me);
  const all = threatsAgainst(fen, me, { limit: 4 });
  const notes = all.filter((t) => t.kind !== 'material').map((t) => t.text);
  return { squares: loose.map((p) => p.square), pieces: loose, mate: all.find((t) => t.kind === 'mate') || null, notes, all };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const MAXMOB = { n: 8, b: 11, r: 13, q: 22 };
const HOME = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };

/** How much each of your pieces (not pawns or king) is doing: mobility as a share of that piece's usual best. */
export function activityOf(fen, color) {
  const p = fen.split(' ');
  if (p[1] !== color) { p[1] = color; p[3] = '-'; }
  let ch;
  try { ch = new Chess(p.join(' ')); } catch (e) { ch = new Chess(fen); }
  const map = boardMap(ch);
  const out = [];
  for (const s in map) {
    const pc = map[s];
    if (pc.color !== color || !MAXMOB[pc.type]) continue;
    const mobility = ch.moves({ square: s, verbose: true }).length;
    out.push({ square: s, type: pc.type, mobility, score: Math.min(1, mobility / MAXMOB[pc.type]), home: (pc.type === 'n' || pc.type === 'b') && HOME[color].includes(s) });
  }
  return out.sort((a, b) => a.score - b.score);
}

/**
 * The acceptable answers to "which is your least active piece?". Undeveloped minor pieces come first (in the opening rooks and
 * the queen are supposed to wait); otherwise every piece within a whisker of the worst counts.
 */
export function leastActive(fen) {
  const color = new Chess(fen).turn();
  const list = activityOf(fen, color);
  if (!list.length) return { squares: [], list, why: 'You only have pawns and the king: activate the king.' };
  const home = list.filter((x) => x.home);
  if (home.length) return { squares: home.map((x) => x.square), list, why: cap(`${home.map((x) => `the ${NAMES[x.type]} on ${x.square}`).join(', ')} ${home.length === 1 ? 'has' : 'have'} not been developed yet.`) };
  const pool = list.filter((x) => x.type !== 'q');
  const from = pool.length ? pool : list;
  const low = from[0].score;
  const worst = from.filter((x) => x.score <= low + 0.08);
  return { squares: worst.map((x) => x.square), list, why: cap(worst.map((x) => `the ${NAMES[x.type]} on ${x.square} has ${x.mobility} move${x.mobility === 1 ? '' : 's'}`).join(', ') + '.') };
}

/** Total activity of one side, for "did that move improve your position?". */
export const activityScore = (fen, color) => activityOf(fen, color).reduce((a, x) => a + x.mobility, 0);

/** Compare what the learner marked with what is really there. */
export function grade(found, truth) {
  const f = new Set(found), t = new Set(truth);
  return { hit: [...t].filter((x) => f.has(x)), missed: [...t].filter((x) => !f.has(x)), extra: [...f].filter((x) => !t.has(x)) };
}

/** Which CCTA letters a move used, in words. Used to praise good habits and to nudge when a move used none. */
export function moveUses(fen, uci) {
  const ins = moveInsight(fen, uci);
  if (!ins) return [];
  const me = ins.mover;
  const out = [];
  if (ins.themes.includes('check')) out.push('Check');
  if (ins.captured) out.push('Capture');
  if (ins.threatensMate || ins.attacks.some((a) => a.wins || a.undefended)) out.push('Threat');
  let after = null;
  try { after = new Chess(fen); after.move({ from: ins.from, to: ins.to, promotion: uci[4] }); } catch (e) { after = null; }
  if (after && (ins.develops || ins.castled || activityScore(after.fen(), me) >= activityScore(fen, me) + 2)) out.push('Activate');
  if (after && hangingPieces(fen, me).length > hangingPieces(after.fen(), me).length) out.push('Defend');
  return out;
}
