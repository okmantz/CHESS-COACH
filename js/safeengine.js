// Helpers that keep training screens moving when the engine is slow or has crashed:
// every engine wait gets a time limit, and the opponent can always answer with a sensible move.
import { Chess } from '../vendor/chess.js';
import { see, pieceValue } from './see.js';

/** Resolve like `p`, or reject after `ms` so the caller can carry on instead of waiting forever. */
export function withTimeout(p, ms, label = 'engine') {
  let timer = null;
  return Promise.race([
    Promise.resolve(p).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} took too long`)), ms); }),
  ]);
}

const uci = (m) => m.from + m.to + (m.promotion || '');

/**
 * A reasonable move chosen without the engine (used only when the engine is unavailable):
 * mate in one, else the best safe capture or promotion, else a move that does not hang a piece.
 * Returns a UCI string, or null when the side to move has no legal move.
 */
export function fallbackMove(fen, rand = Math.random) {
  let c;
  try { c = new Chess(fen); } catch (e) { return null; }
  const moves = c.moves({ verbose: true });
  if (!moves.length) return null;
  let bestScore = -Infinity, best = [];
  for (const m of moves) {
    const p = new Chess(fen); p.move(m);
    if (p.isCheckmate()) return uci(m);
    let s = 0;
    if (m.promotion) s += pieceValue(m.promotion) - 1;
    if (m.captured) s += pieceValue(m.captured);
    // what the opponent can win on the square we moved to (SEE from their side)
    const them = p.turn();
    try { const lose = see(p.fen(), m.to, them); if (lose > 0) s -= Math.min(lose, pieceValue(m.piece) || lose); } catch (e) { /* ignore */ }
    if (p.isStalemate() || p.isDraw()) s -= 3;
    if (p.inCheck()) s += 0.2;
    s += rand() * 0.15; // small variety between equal moves
    if (s > bestScore + 1e-9) { bestScore = s; best = [m]; } else if (Math.abs(s - bestScore) < 1e-9) best.push(m);
  }
  return uci(best[0]);
}
