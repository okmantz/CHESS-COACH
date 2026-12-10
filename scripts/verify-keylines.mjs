// Engine check of the Key 5 lines of every opening: every move YOU play must be within tolerance of the engine's best
// (or still clearly winning), and every opponent reply must be a sound move (not a blunder) so the key lines are never
// teaching a refuted line. Usage: node scripts/verify-keylines.mjs [part 0|1] [of 2] [movetimeMs=800] [learnerTolCp=40] [oppTolCp=120]
import { Chess } from '../vendor/chess.js';
import { nodeEngine } from './node-engine.mjs';
import { OPENINGS, parseLine, isLearnerPly } from '../js/data/openings.js';
import { keyFive } from '../js/keylines.js';
import { CONFIG } from './repertoire/config.mjs';
const part = +(process.argv[2] || 0), of = +(process.argv[3] || 1), MT = +(process.argv[4] || 800), TOL = +(process.argv[5] || 40), OTOL = +(process.argv[6] || 120);
const eng = nodeEngine();
const score = (l) => (l.white.mate != null ? Math.sign(l.white.mate) * 10000 : l.white.cp);
let n = 0, bad = 0; const seen = new Set();
for (const [ci, c] of OPENINGS.entries()) {
  if (ci % of !== part) continue;
  const P = CONFIG[c.id] && CONFIG[c.id].premise ? CONFIG[c.id].premise.split(' ').length : 0;
  for (const k of keyFive(c)) {
    const line = c.lines[k.li];
    const ch = new Chess();
    for (const [i, mv] of parseLine(line.moves).entries()) {
      const ply = i + 1, fen = ch.fen();
      const learner = isLearnerPly(c, ply);
      const m = ch.move(mv.san); const u = m.from + m.to + (m.promotion || '');
      const id = fen + u; if (seen.has(id)) continue; seen.add(id);
      if (ply <= P || ply <= 2 && !learner) continue;      // the premise moves define the opening
      n++;
      const r = await eng.go({ fen, depth: 40, movetime: MT, multipv: 6 });
      const side = fen.split(' ')[1]; const pov = (l) => (side === 'w' ? score(l) : -score(l));
      const bestS = pov(r.lines[0]);
      let ln = r.lines.find((l) => l.pv[0] === u);
      if (!ln) ln = (await eng.go({ fen, depth: 40, movetime: MT, multipv: 1, searchmoves: [u] })).lines[0];
      const d = ln ? bestS - pov(ln) : null;
      const still = ln && pov(ln) >= 300 && d < 150;
      const tol = learner ? TOL : OTOL;
      if (d == null || (d > tol && !still)) { bad++; console.log(JSON.stringify({ course: c.id, line: line.name, ply, who: learner ? 'you' : 'opp', san: mv.san, cpBelowBest: d, best: r.lines[0].pv[0], fen })); }
    }
  }
}
console.log(`DONE part ${part}: checked ${n} positions, ${bad} flagged`);
process.exit(0);
