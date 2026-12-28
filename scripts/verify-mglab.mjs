// Checks every Middlegame Lab lesson move against Stockfish.  node scripts/verify-mglab.mjs [depth]
import { Chess } from '../vendor/chess.js';
import { LESSONS, STRUCTURE_READS } from '../js/data/mglab.js';
import { nodeEngine } from './node-engine.mjs';
import { effectiveLoss } from '../js/evalmath.js';

const depth = +process.argv[2] || 16;
const fenOf = (line) => { const c = new Chess(); for (const san of line.split(' ')) c.move(san); return c.fen(); };
for (const s of STRUCTURE_READS) fenOf(s.line);
const engine = nodeEngine();
await engine.init();
let bad = 0;
for (const l of LESSONS) {
  let fen;
  try { fen = fenOf(l.line); } catch (e) { console.log('ILLEGAL', l.id, e.message); bad++; continue; }
  if (l.type !== 'move') continue;
  const color = fen.split(' ')[1];
  const root = await engine.go({ fen, depth, multipv: 1 });
  const best = root.lines[0];
  const out = [];
  for (const san of l.answers) {
    let m; try { m = new Chess(fen).move(san); } catch (e) { out.push(`${san}:ILLEGAL`); bad++; continue; }
    const r = await engine.go({ fen, depth, multipv: 1, searchmoves: [m.from + m.to + (m.promotion || '')] });
    const loss = effectiveLoss(best.white, r.lines[0].white, color).loss;
    if (loss > 6) bad++;
    out.push(`${san}:${loss.toFixed(1)}${loss > 6 ? ' !!' : ''}`);
  }
  console.log(l.id, color, 'best', new Chess(fen).move({ from: best.pv[0].slice(0, 2), to: best.pv[0].slice(2, 4) }).san, '|', out.join(' '));
}
console.log(bad ? `${bad} problem(s)` : 'all lesson moves check out');
engine.terminate();
process.exit(bad ? 1 : 0);
