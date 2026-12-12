// Adds harder tactics and calculation positions to js/data/trainbank.js: the engine plays uneven games from the opening lines
// (one side slips now and then) and keeps the positions where a single, hard-to-see move punishes it.
//   node scripts/gen-trainbank-hard.mjs [minutes] [workers]
import fs from 'node:fs';
import { Chess } from '../vendor/chess.js';
import { nodeEngine } from './node-engine.mjs';
import { OPENINGS, parseLine } from '../js/data/openings.js';
import { TRAINBANK } from '../js/data/trainbank.js';
import { winPct } from '../js/evalmath.js';
import { engineSafe } from '../js/chessutil.js';

const MINUTES = +process.argv[2] || 8, WORKERS = +process.argv[3] || 2;
const out = TRAINBANK.slice(), seen = new Set(out.map((x) => x.f.split(' ').slice(0, 4).join(' ')));
let s = 987654;
const rand = () => ((s = (s * 48271) % 2147483647) / 2147483647);
const end = Date.now() + MINUTES * 60000;
const courses = OPENINGS.filter((c) => c.id !== 'principles');
const move = (ch, u) => ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
let added = 0;

async function run(engine) {
  while (Date.now() < end) {
    const c = courses[Math.floor(rand() * courses.length)];
    const ch = new Chess();
    for (const { san } of parseLine(c.lines[Math.floor(rand() * c.lines.length)].moves)) { try { ch.move(san); } catch (e) { break; } }
    for (let k = 0; k < 40 && !ch.isGameOver() && Date.now() < end; k++) {
      const fen = ch.fen();
      if (!engineSafe(fen)) break;
      const q = await engine.go({ fen, depth: 6, multipv: 5 });
      if (!q.lines.length) break;
      const side = ch.turn(), dir = side === 'w' ? 1 : -1;
      const gap = q.lines.length > 1 ? (winPct(q.lines[0].white) - winPct(q.lines[1].white)) * dir : 0;
      const mine = side === 'w' ? winPct(q.lines[0].white) : 100 - winPct(q.lines[0].white);
      if (k > 3 && gap > 6 && mine > 30 && mine < 97 && !seen.has(fen.split(' ').slice(0, 4).join(' '))) {
        const byDepth = {};
        const r = await engine.go({ fen, depth: 14, multipv: 2, onInfo: (i) => { if (i.multipv === 1 && i.pv) byDepth[i.depth] = i.pv[0]; } });
        const best = r.lines[0].pv[0];
        const wp = r.lines.map((l) => (side === 'w' ? winPct(l.white) : 100 - winPct(l.white)));
        let stable = 14; for (let d = 14; d >= 1; d--) { if (byDepth[d] === undefined) continue; if (byDepth[d] !== best) break; stable = d; }
        if (wp.length > 1 && wp[0] - wp[1] >= 15 && stable >= 5) {
          seen.add(fen.split(' ').slice(0, 4).join(' '));
          const probe = new Chess(fen), m = move(probe, best);
          const quiet = !m.captured && !probe.inCheck() && !m.promotion;
          let rating = stable <= 6 ? 1600 : stable <= 8 ? 1900 : stable <= 10 ? 2200 : stable <= 12 ? 2450 : 2650;
          rating = Math.min(2800, rating + (quiet ? 150 : -100));
          out.push({ f: fen, b: best, a: [], c: quiet || stable >= 8 ? 'calculation' : 'tactics', r: Math.round(rating / 50) * 50, s: 'sim', o: c.id });
          added++;
        }
      }
      // mostly good moves, sometimes a slip: slips are what create tactics
      const l = q.lines[rand() < 0.15 ? q.lines.length - 1 : rand() < 0.3 ? Math.min(1, q.lines.length - 1) : 0];
      move(ch, l.pv[0]);
    }
  }
}
const engines = Array.from({ length: WORKERS }, nodeEngine);
await Promise.all(engines.map(run));
engines.forEach((e) => e.terminate());
out.sort((x, y) => x.r - y.r || x.f.localeCompare(y.f));
const head = fs.readFileSync(new URL('../js/data/trainbank.js', import.meta.url), 'utf8').split('\n')[0];
fs.writeFileSync(new URL('../js/data/trainbank.js', import.meta.url), `${head}\nexport const TRAINBANK = [\n${out.map((x) => JSON.stringify(x)).join(',\n')}\n];\n`);
console.log('added', added, 'total', out.length);
process.exit(0);
