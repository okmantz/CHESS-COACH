// Premoves: moves lined up while the opponent is still thinking. Pure helpers (no DOM), so they can be tested in Node.
// A position here is a plain map { e2: 'wp', g8: 'bn', ... }.
const FILES = 'abcdefgh';
const at = (f, r) => (f < 0 || f > 7 || r < 0 || r > 7 ? null : FILES[f] + (r + 1));

const STEPS = {
  n: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
  k: [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]],
};
const RAYS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
RAYS.q = [...RAYS.b, ...RAYS.r];

/**
 * Every square the piece on `from` could possibly be premoved to. The opponent has not moved yet, so blockers are
 * ignored on purpose: a recapture onto your own piece, or a rook move through a piece that is about to leave, are
 * both valid premoves. Real legality is checked at the moment the premove is played.
 */
export function premoveTargets(map, from) {
  const piece = map[from];
  if (!piece) return [];
  const color = piece[0], type = piece[1];
  const f = FILES.indexOf(from[0]), r = +from[1] - 1;
  const out = [];
  const add = (df, dr) => { const sq = at(f + df, r + dr); if (sq) out.push(sq); };
  if (type === 'p') {
    const dir = color === 'w' ? 1 : -1;
    add(0, dir); add(-1, dir); add(1, dir);
    if (r === (color === 'w' ? 1 : 6)) add(0, 2 * dir);
  } else if (STEPS[type]) {
    for (const [df, dr] of STEPS[type]) add(df, dr);
    const home = color === 'w' ? 0 : 7;
    if (type === 'k' && f === 4 && r === home) {
      if (map[at(7, home)] === color + 'r') add(2, 0);
      if (map[at(0, home)] === color + 'r') add(-2, 0);
    }
  } else {
    for (const [df, dr] of RAYS[type] || []) for (let i = 1; i < 8; i++) add(df * i, dr * i);
  }
  return out;
}

/** The position as it will look once the queued premoves have been played (used only for drawing and picking). */
export function applyPremoves(map, queue) {
  const next = { ...map };
  for (const { from, to, promotion } of queue) {
    const piece = next[from];
    if (!piece) continue;
    delete next[from];
    next[to] = piece[1] === 'p' && (to[1] === '8' || to[1] === '1') ? piece[0] + (promotion || 'q') : piece;
    // castling: bring the rook across too
    if (piece[1] === 'k' && from[0] === 'e' && (to[0] === 'g' || to[0] === 'c')) {
      const rank = from[1], rookFrom = (to[0] === 'g' ? 'h' : 'a') + rank, rookTo = (to[0] === 'g' ? 'f' : 'd') + rank;
      if (next[rookFrom] === piece[0] + 'r') { next[rookTo] = next[rookFrom]; delete next[rookFrom]; }
    }
  }
  return next;
}
