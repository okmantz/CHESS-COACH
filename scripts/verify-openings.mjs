// Engine check of repertoire: every learner move must be within a tolerance of the engine's best (so we never teach a blunder).
// Usage: node scripts/verify-openings.mjs [courseId] [movetimeMs=1500] [toleranceCp=40]
// The moves that define a course (its premise in scripts/repertoire/config.mjs, e.g. the f4 of the King's Gambit) are not judged.
// Learner moves that the engine does not rank in its top 6 are searched on their own (searchmoves) so every move gets a number.
import { Chess } from '../vendor/chess.js';
import { nodeEngine } from './node-engine.mjs';
import { OPENINGS, buildTree, isLearnerPly } from '../js/data/openings.js';
import { CONFIG } from './repertoire/config.mjs';
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2] : null;
const MT = +(process.argv[3] || 1500), TOL = +(process.argv[4] || 40);
const eng = nodeEngine();
const score = (l) => (l.white.mate != null ? Math.sign(l.white.mate) * 10000 : l.white.cp);
let bad = 0, n = 0;
for (const c of OPENINGS) {
  if (only && c.id !== only) continue;
  const tree = buildTree(c);
  const todo = [];
  (function walk(node, ch) {
    for (const k of node.children) {
      const next = new Chess(ch.fen()); const fenBefore = ch.fen(); next.move(k.san);
      const P = CONFIG[c.id] && CONFIG[c.id].premise ? CONFIG[c.id].premise.split(' ').length : 0;
      if (isLearnerPly(c, k.ply) && k.ply > P) todo.push({ fen: fenBefore, san: k.san, ply: k.ply });
      walk(k, next);
    }
  })(tree, new Chess());
  const seen = new Set();
  for (const t of todo) {
    if (seen.has(t.fen + t.san)) continue; seen.add(t.fen + t.san); n++;
    const r = await eng.go({ fen: t.fen, depth: 40, movetime: MT, multipv: 6 });
    const side = t.fen.split(' ')[1];
    const pov = (l) => (side === 'w' ? score(l) : -score(l));
    const bestS = pov(r.lines[0]);
    const mv = new Chess(t.fen).move(t.san); const u = mv.from + mv.to + (mv.promotion || '');
    let ln = r.lines.find((l) => l.pv[0] === u);
    if (!ln) ln = (await eng.go({ fen: t.fen, depth: 40, movetime: MT, multipv: 1, searchmoves: [u] })).lines[0];
    const d = ln ? bestS - pov(ln) : null;
    const stillWinning = ln && pov(ln) >= 300 && d < 150;
    if (d == null || (d > TOL && !stillWinning)) { bad++; console.log(`${c.id} ply${t.ply} ${t.san}: ${d == null ? 'no score' : d + 'cp below best ' + r.lines[0].pv[0]}  ${t.fen}`); }
  }
}
console.log(`checked ${n} learner positions, ${bad} flagged`);
process.exit(0);
