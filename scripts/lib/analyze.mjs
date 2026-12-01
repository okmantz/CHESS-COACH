// Cached Stockfish analysis for the repertoire generator (Node only).
// analyse(fen) -> { lines:[{uci, score (side-to-move POV, cp; mate => +-100000/ply), mate, pv:[uci...]}], turn }
import fs from 'node:fs';
import { nodeEngine } from '../node-engine.mjs';

export function makeAnalyzer({ cacheFile, depth = 12, movetime = 350, multipv = 6 }) {
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch (e) { cache = {}; }
  let eng = null, dirty = 0;
  const key = (fen) => fen.split(' ').slice(0, 4).join(' ') + `|${depth}|${multipv}`;
  const norm = (r) => ({
    turn: r.turn,
    lines: r.lines.map((l) => ({ uci: l.pv[0], mate: l.mate ?? null, cp: l.cp ?? null, score: l.mate != null ? Math.sign(l.mate) * (100000 - Math.abs(l.mate) * 10) : l.cp, pv: l.pv.slice(0, 10), depth: l.depth })),
  });
  async function analyse(fen, opts = {}) {
    const k = key(fen);
    if (cache[k] && !opts.fresh) return cache[k];
    if (!eng) eng = nodeEngine();
    const r = await eng.go({ fen, depth, movetime, multipv });
    const out = norm(r);
    cache[k] = out; dirty++;
    if (dirty >= 40) save();
    return out;
  }
  function save() { dirty = 0; fs.writeFileSync(cacheFile, JSON.stringify(cache)); }
  function close() { save(); if (eng) eng.terminate(); }
  return { analyse, save, close, stats: () => Object.keys(cache).length };
}
