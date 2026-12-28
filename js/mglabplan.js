// Middlegame Lab planning: decks, spaced repetition and the positions made on the fly. No DOM; tested in tests/mglab.test.mjs.
import { Chess } from '../vendor/chess.js';
import { MODULES, LESSONS, STRUCTURE_READS } from './data/mglab.js';
import { hangingPieces } from './insight.js';

const DAY = 86400000;
const BOXES = [0, 1, 3, 7, 14, 30];
export const TACTIC_THEMES = [['fork', 'Forks'], ['pin', 'Pins'], ['skewer', 'Skewers'], ['discovered', 'Discovered']];

export const fenOfLine = (line) => { const c = new Chess(); for (const san of line.split(' ')) c.move(san); return c.fen(); };

const shuffle = (a, rand = Math.random) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

/** The fixed (hand-written) items of a module. */
export function fixedItems(mod) {
  if (mod === 'structure') return STRUCTURE_READS.map((s) => ({ ...s, type: 'read', mod: 'structure' }));
  return LESSONS.filter((l) => l.mod === mod);
}

export function labState(state) {
  const m = state.mglab || (state.mglab = {});
  m.items = m.items || {};
  m.mods = m.mods || {};
  return m;
}

/** First-try result of one item: it moves up a box when right and starts again when wrong. */
export function grade(state, id, mod, ok, now = Date.now()) {
  const m = labState(state);
  if (id) {
    const it = m.items[id] || (m.items[id] = { box: 0, due: now, ok: 0, miss: 0 });
    if (ok) { it.ok++; it.box = Math.min(BOXES.length - 1, it.box + 1); } else { it.miss++; it.box = 0; }
    it.due = now + BOXES[it.box] * DAY;
    it.seen = now;
  }
  const md = m.mods[mod] || (m.mods[mod] = { recent: [], total: 0 });
  md.total++;
  md.recent = [...md.recent, ok ? 1 : 0].slice(-12);
  md.at = now;
}

/** Due misses first, then new ones, then whatever was seen longest ago. */
export function order(items, state, now = Date.now()) {
  const seen = labState(state).items;
  const rank = (i) => { const s = seen[i.id]; if (!s) return 1; if (s.due <= now) return s.box === 0 ? 0 : 2; return 3; };
  return items.slice().sort((a, b) => rank(a) - rank(b) || ((seen[a.id] || {}).seen || 0) - ((seen[b.id] || {}).seen || 0));
}

export function moduleStats(state, mod, now = Date.now()) {
  const m = labState(state);
  const items = fixedItems(mod);
  const learned = items.filter((i) => m.items[i.id] && m.items[i.id].box > 0).length;
  const due = items.filter((i) => m.items[i.id] && m.items[i.id].due <= now).length;
  const recent = (m.mods[mod] && m.mods[mod].recent) || [];
  const rate = recent.length ? recent.filter(Boolean).length / recent.length : null;
  return { total: items.length, learned, due, tries: (m.mods[mod] && m.mods[mod].total) || 0, rate };
}

/** The module to work on: lowest recent score, untouched ones next. */
export function weakestModules(state) {
  const score = (id) => { const s = moduleStats(state, id); return s.rate == null ? 0.6 : s.rate; };
  return MODULES.map((m) => m.id).sort((a, b) => score(a) - score(b));
}

/* ------------------------------------------------------------------ positions made from real puzzle positions */
const NONPAWN = /[nbrq]/;
function boardPieces(chess) {
  const out = [];
  for (const row of chess.board()) for (const p of row) if (p) out.push(p);
  return out;
}
export const isMiddlegame = (fen) => { try { const p = boardPieces(new Chess(fen)); return p.length >= 18 && p.filter((x) => x.type === 'q').length === 2; } catch (e) { return false; } };

/** Every knight, bishop, rook or queen (either colour) that nothing of its own side defends. */
export function undefended(fen) {
  const chess = new Chess(fen);
  return boardPieces(chess).filter((p) => NONPAWN.test(p.type) && !chess.attackers(p.square, p.color).filter((s) => s !== p.square).length).map((p) => p.square);
}

export function scanItems(pool, n, rand = Math.random) {
  const out = [];
  for (const p of shuffle(pool, rand)) {
    if (out.length >= n) break;
    if (!isMiddlegame(p.f)) continue;
    const squares = undefended(p.f);
    if (squares.length < 2 || squares.length > 5) continue;
    out.push({ id: null, mod: 'safety', type: 'scan', title: 'Loose-piece scan', fen: p.f, squares,
      q: `Tap every undefended knight, bishop, rook and queen, both colours. There are ${squares.length}.`,
      hint: 'Go file by file. A piece is undefended when no piece or pawn of its own colour could recapture.',
      why: 'These are the targets. A fork, pin or skewer usually starts with one of them.', plan: 'Do this scan before every move in slow games.' });
  }
  return out;
}

/** Positions where one of your knights, bishops, rooks or queen is attacked and can be won. */
export function guardItems(pool, n, rand = Math.random) {
  const out = [];
  for (const p of shuffle(pool, rand)) {
    if (out.length >= n) break;
    if (!isMiddlegame(p.f)) continue;
    const chess = new Chess(p.f);
    if (chess.inCheck()) continue;
    const me = chess.turn();
    const hang = hangingPieces(p.f, me).filter((x) => NONPAWN.test(x.type) && x.gain >= 2);
    if (hang.length !== 1) continue;
    out.push({ id: null, mod: 'safety', type: 'guard', title: 'Save the loose piece', fen: p.f, answers: [], target: hang[0].square,
      q: `Your piece on ${hang[0].square} can be won. Save it: defend it, move it, or find something stronger.`,
      hint: 'Three options: add a defender, move it to a safe square, or make a bigger threat.',
      why: 'Spotting this before your opponent does is what stops one-move blunders.', plan: 'After choosing, check the square you moved to as well.' });
  }
  return out;
}

export function tacticItems(pool, theme, n, rand = Math.random, level = 1200) {
  const themes = theme ? [theme] : TACTIC_THEMES.map((t) => t[0]);
  const all = pool.filter((p) => p.t.some((t) => themes.includes(t)) && isMiddlegame(p.f));
  const near = all.filter((p) => Math.abs((p.r || 1200) - level) <= 250);
  const src = near.length >= n ? near : all;
  return shuffle(src, rand).slice(0, n).map((p) => {
    const t = p.t.find((x) => themes.includes(x));
    const label = TACTIC_THEMES.find((x) => x[0] === t)[1];
    return { id: null, mod: 'tactics', type: 'tactic', title: label, fen: p.f, line: p.m,
      q: 'Find the tactic. Look at every check, capture and threat.',
      hint: { fork: 'Which of your moves attacks two things at once?', pin: 'Which of their pieces cannot move without losing something behind it?', skewer: 'Line up on a valuable piece with another one behind it.', discovered: 'Which piece, if it moved, would open a line?' }[t],
      why: { fork: 'A fork: one move, two targets.', pin: 'A pin: the pinned piece is a frozen target.', skewer: 'A skewer: the front piece moves and the one behind falls.', discovered: 'A discovered attack: two threats from one move.' }[t] };
  });
}

/** Build a session. `mod` is a module id or 'workout' (a mix, weakest first). */
export function buildDeck(state, mod, pool, { theme = null, rand = Math.random, level = 1200, now = Date.now() } = {}) {
  if (mod === 'tactics') return tacticItems(pool, theme, 8, rand, level);
  if (mod === 'safety') {
    const fixed = order(fixedItems('safety'), state, now).slice(0, 3);
    const scans = scanItems(pool, 4, rand), guards = guardItems(pool, 3, rand);
    const out = [];
    for (let i = 0; i < 4; i++) out.push(...[scans[i], guards[i], fixed[i]].filter(Boolean));
    return out;
  }
  if (mod === 'workout') {
    const weak = weakestModules(state);
    const out = [];
    for (const id of weak.filter((x) => x !== 'tactics' && x !== 'safety').slice(0, 4)) out.push(order(fixedItems(id), state, now)[0]);
    out.push(...scanItems(pool, 1, rand), ...guardItems(pool, 1, rand), ...tacticItems(pool, null, 2, rand, level));
    return out.filter(Boolean);
  }
  return order(fixedItems(mod), state, now).slice(0, 8);
}
