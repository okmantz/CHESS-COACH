// Builds js/data/trainbank.js: engine-verified positions for the assessment and the drills.
//   node scripts/gen-trainbank.mjs [workers]
// Sources: the grandmaster model games, positions played on PAST the end of each opening's main lines, and the endgame lessons.
// Every item has one engine-checked best move, any near-equal alternatives, a category and an approximate difficulty.
import fs from 'node:fs';
import { Chess } from '../vendor/chess.js';
import { nodeEngine } from './node-engine.mjs';
import { MASTER_GAMES } from '../js/data/mastergames.js';
import { OPENINGS, parseLine } from '../js/data/openings.js';
import { ENDGAMES } from '../js/data/endgames.js';
import { keyFive } from '../js/keylines.js';
import { winPct } from '../js/evalmath.js';
import { phaseOf, VAL } from '../js/themes.js';
import { see } from '../js/see.js';
import { engineSafe } from '../js/chessutil.js';

const WORKERS = +process.argv[2] || 2;
const DEPTH = 13;
const out = [], seen = new Set();
let seedState = 12345;
const rand = () => ((seedState = (seedState * 48271) % 2147483647) / 2147483647);
const uciOf = (m) => m.from + m.to + (m.promotion || '');
const move = (ch, u) => ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const key = (fen) => fen.split(' ').slice(0, 4).join(' ');

async function analyse(engine, fen) {
  const byDepth = {};
  const r = await engine.go({ fen, depth: DEPTH, multipv: 4, onInfo: (i) => { if (i.multipv === 1 && i.pv) byDepth[i.depth] = i.pv[0]; } });
  const best = r.lines[0] && r.lines[0].pv[0];
  if (!best) return null;
  let stable = DEPTH;
  for (let d = DEPTH; d >= 1; d--) { if (byDepth[d] === undefined) continue; if (byDepth[d] !== best) break; stable = d; }
  const side = fen.split(' ')[1];
  const wp = r.lines.map((l) => { const w = winPct(l.white); return side === 'w' ? w : 100 - w; });
  return { r, best, stable, wp, side };
}

function difficulty(fen, a) {
  const ch = new Chess(fen);
  const m = move(ch, a.best);
  const d = a.stable;
  let r = d <= 1 ? 800 : d <= 2 ? 1000 : d <= 4 ? 1250 : d <= 6 ? 1550 : d <= 8 ? 1850 : d <= 10 ? 2150 : d <= 12 ? 2400 : 2600;
  const quiet = !m.captured && !ch.inCheck() && !m.promotion;
  if (quiet) r += 200; else r -= 120;
  let lost = 0; try { lost = see(ch.fen(), m.to, a.side === 'w' ? 'b' : 'w'); } catch (e) { /* ignore */ }
  if (lost - (m.captured ? VAL[m.captured] : 0) >= 2) r += 300;                 // a sacrifice is hard to find
  if (m.captured && VAL[m.captured] >= 3 && d <= 2) r -= 200;                   // simply taking a loose piece is easy
  return Math.round(Math.max(600, Math.min(2800, r)) / 50) * 50;
}

/** Turn an analysed position into a bank item, or null when it does not test anything clear. */
function item(fen, a, { src, course = null, forceCat = null }) {
  const gap = a.wp.length > 1 ? a.wp[0] - a.wp[1] : 100;
  const ok = [a.best];
  for (let i = 1; i < a.r.lines.length; i++) if (a.wp[0] - a.wp[i] <= 3.5) ok.push(a.r.lines[i].pv[0]);
  if (ok.length >= 4 || a.r.lines.length < 2) return null;                      // anything goes (or only one legal move): no test
  const ch = new Chess(fen), inCheck = ch.inCheck();
  const m = move(ch, a.best);
  const forcing = !!(m.captured || ch.inCheck() || m.promotion);
  const mine = a.wp[0];
  if (mine < 8 || (mine > 97 && !forcing)) return null;
  const moveNo = +fen.split(' ')[5];
  let cat = forceCat;
  if (!cat) {
    const phase = phaseOf(fen);
    if (phase === 'endgame') cat = 'endgame';
    else if (gap >= 14 && forcing) cat = a.stable >= 6 ? 'calculation' : 'tactics';
    else if (gap >= 10 && !forcing && (inCheck || mine < 45)) cat = 'defence';
    else if (gap >= 10 && ch.inCheck()) cat = 'attack';
    else if (mine >= 72 && mine < 96 && gap >= 4) cat = 'conversion';
    else if (mine < 35 && gap >= 6) cat = 'defence';
    else if (gap >= 10) cat = a.stable >= 6 ? 'calculation' : 'attack';
    else if (gap >= 3 && !forcing && moveNo >= 8) cat = 'positional';
    else return null;
  }
  return { f: fen, b: a.best, a: ok.slice(1), c: cat, r: difficulty(fen, a), s: src, ...(course ? { o: course } : {}) };
}

const jobs = [];
// 1. grandmaster games (both sides), from move 8 on
for (const [id, g] of Object.entries(MASTER_GAMES)) {
  const ch = new Chess(); let ply = 0;
  for (const san of g.moves.split(/\s+/)) {
    const fen = ch.fen();
    let mv; try { mv = ch.move(san); } catch (e) { break; }
    if (ply >= 14 && ply % 2 === (g.side === 'w' ? 0 : 1)) jobs.push({ fen, src: 'gm:' + id, played: uciOf(mv) });
    else if (ply >= 18 && ply % 6 === (g.side === 'w' ? 1 : 0)) jobs.push({ fen, src: 'gm:' + id, played: uciOf(mv) });
    ply++;
  }
}
// 2. endgame lessons
for (const e of ENDGAMES) jobs.push({ fen: e.fen, src: 'end:' + e.id, forceCat: 'endgame' });

let next = 0;
async function run(engine) {
  while (next < jobs.length) {
    const j = jobs[next++];
    if (seen.has(key(j.fen)) || !engineSafe(j.fen)) continue;
    seen.add(key(j.fen));
    const a = await analyse(engine, j.fen); if (!a) continue;
    const it = item(j.fen, a, j); if (it) out.push(it);
    if (next % 100 === 0) console.log(`games/endgames ${next}/${jobs.length}, kept ${out.length}`);
  }
}

// 3. middlegames that START where the opening preparation ends: play both sides on with sensible moves, then test
const courses = OPENINGS.filter((c) => c.id !== 'principles');
let ci = 0;
async function beyond(engine) {
  while (ci < courses.length) {
    const c = courses[ci++];
    let got = 0;
    const lines = keyFive(c).map((k) => c.lines[k.li]);
    for (let n = 0; n < 12 && got < 5; n++) {
      const line = lines[n % lines.length];
      const ch = new Chess();
      for (const { san } of parseLine(line.moves)) { try { ch.move(san); } catch (e) { break; } }
      const extra = 3 + Math.floor(rand() * 6);
      for (let k = 0; k < extra && !ch.isGameOver(); k++) {
        const r = await engine.go({ fen: ch.fen(), depth: 9, multipv: 3 });
        const side = ch.turn();
        const good = r.lines.filter((l) => { const x = winPct(l.white), y = winPct(r.lines[0].white); return (side === 'w' ? y - x : x - y) <= 5; });
        move(ch, good[Math.floor(rand() * good.length)].pv[0]);
      }
      if (ch.turn() !== c.side && !ch.isGameOver()) { const r = await engine.go({ fen: ch.fen(), depth: 9 }); move(ch, r.bestmove); }
      const fen = ch.fen();
      if (ch.isGameOver() || seen.has(key(fen)) || !engineSafe(fen)) continue;
      seen.add(key(fen));
      const a = await analyse(engine, fen); if (!a) continue;
      const it = item(fen, a, { src: 'op', course: c.id });
      if (it) { it.m = it.c; it.c = 'middlegame'; out.push(it); got++; }
    }
    console.log(`opening ${c.id}: ${got}`);
  }
}

const engines = Array.from({ length: WORKERS }, nodeEngine);
await Promise.all(engines.map(run));
await Promise.all(engines.map(beyond));
engines.forEach((e) => e.terminate());
out.sort((x, y) => x.r - y.r || x.f.localeCompare(y.f));
fs.writeFileSync(new URL('../js/data/trainbank.js', import.meta.url), `// AUTO-GENERATED by scripts/gen-trainbank.mjs (engine-verified, depth ${DEPTH}). f=FEN b=best a=also fine c=category r=difficulty s=source o=opening m=theme\nexport const TRAINBANK = [\n${out.map((x) => JSON.stringify(x)).join(',\n')}\n];\n`);
const by = {}; for (const x of out) by[x.c] = (by[x.c] || 0) + 1;
console.log('done', out.length, JSON.stringify(by));
process.exit(0);
