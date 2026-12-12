// Builds data/puzzle-pack.json (stronger puzzles, up to ~2900) from the Lichess puzzle database, which is released under CC0.
// Reads the database CSV on stdin:  curl -L https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | node scripts/import-lichess.mjs
// The GitHub action "Build puzzle pack" does exactly that and commits the result.
import fs from 'node:fs';
import readline from 'node:readline';
import { Chess } from '../vendor/chess.js';

const PER_BAND = +(process.env.PER_BAND || 250), MIN = 1200, MAX = 2900, BAND = 100;
const KEEP = ['fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'sacrifice', 'promotion', 'mateIn1', 'mateIn2', 'mateIn3', 'defensiveMove', 'mate', 'endgame', 'quietMove'];
const RENAME = { discoveredAttack: 'discovered', defensiveMove: 'defensive' };
const bands = new Map();
let full = 0;
const total = Math.ceil((MAX - MIN) / BAND);
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const row of rl) {
  const [, fen, moves, rating, dev, pop, plays, themes] = row.split(',');
  const r = +rating;
  if (!(r >= MIN && r < MAX) || +dev > 90 || +pop < 85 || +plays < 300) continue;
  const band = Math.floor((r - MIN) / BAND);
  const list = bands.get(band) || bands.set(band, []).get(band);
  if (list.length >= PER_BAND) continue;
  const m = (moves || '').split(' ');
  if (m.length < 2 || m.length > 8) continue;
  let start;
  try { const c = new Chess(fen); c.move({ from: m[0].slice(0, 2), to: m[0].slice(2, 4), promotion: m[0][4] }); start = c.fen(); } catch (e) { continue; }
  const t = (themes || '').split(' ').filter((x) => KEEP.includes(x)).map((x) => RENAME[x] || x);
  list.push({ f: start, m: m.slice(1), t, r });
  if (list.length === PER_BAND && ++full === total) break;
}
const puzzles = [...bands.keys()].sort((a, b) => a - b).flatMap((k) => bands.get(k));
if (!puzzles.length) { console.error('No puzzles read. Is the input the Lichess puzzle CSV?'); process.exit(1); }
fs.mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../data/puzzle-pack.json', import.meta.url), JSON.stringify({ source: 'database.lichess.org (CC0)', puzzles }));
console.log(`Wrote ${puzzles.length} puzzles`);
