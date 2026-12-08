// Grow a verified variation tree for each opening course with Stockfish.
//   node scripts/build-repertoire.mjs vienna dragon ...      (no ids = all courses)  [--target 58] [--out work/trees] [--fresh]
// The tree is written to <out>/<id>.json. scripts/render-repertoire.mjs turns trees into js/data/repertoire.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from '../vendor/chess.js';
import { makeAnalyzer } from './lib/analyze.mjs';
import { materialOf } from '../js/openingnotes.js';
import { CONFIG, SEEDS, DEFAULT_TARGET, FOCUS_TARGET } from './repertoire/config.mjs';
import { BASE_COURSES, parseLine } from '../js/data/openings.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const ids = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--'));
const OUT = path.resolve(flag('out', path.join(here, '..', 'work', 'trees')));
const CACHE = path.resolve(flag('cache', path.join(here, '..', 'work', 'engine-cache.json')));
fs.mkdirSync(OUT, { recursive: true });
const A = makeAnalyzer({ cacheFile: CACHE, depth: 11, movetime: 250, multipv: 8 });
const DEEP = +flag('deep', 13);
const AL = makeAnalyzer({ cacheFile: CACHE.replace('.json', DEEP === 13 ? '-deep.json' : `-deep${DEEP}.json`), depth: DEEP, movetime: DEEP >= 14 ? 600 : 450, multipv: 6 });

const key4 = (fen) => fen.split(' ').slice(0, 4).join(' ');
const opp = (c) => (c === 'w' ? 'b' : 'w');
const MATE = 90000;

function moveFromUci(ch, uci) { return ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); }
function sanOfUci(fen, uci) { try { const ch = new Chess(fen); return moveFromUci(ch, uci).san; } catch (e) { return null; } }

async function buildCourse(course, cfg) {
  const side = course.side;
  const target = +flag('target', cfg.target || (cfg.focus ? FOCUS_TARGET : DEFAULT_TARGET));
  const premise = cfg.premise ? cfg.premise.split(' ') : [];
  const P = premise.length;
  const focus = !!cfg.focus;
  const maxPly = focus ? Math.max(26, P + 18) : Math.max(22, P + 14);
  const chainLen = focus ? 14 : 12;
  const minEval = side === 'w' ? -45 : -85;           // the learner may stand slightly worse as Black, never as White
  const tight = !!cfg.tight;                          // new coverage courses: stricter learner tolerance
  const banned = new Set((cfg.ban || []).map((x) => x.trim()));   // paths the opponent never enters (other courses own them)
  const pathOf = (node) => { const a = []; for (let n = node; n && n.san; n = n.parent) a.unshift(n.san); return a.join(' '); };
  const isBanned = (node, san) => banned.size > 0 && banned.has((pathOf(node) + ' ' + san).trim());
  const prefer = new Set(cfg.prefer || []);
  const log = { seedsDropped: [], learnerFixed: [], rejected: 0, traps: 0 };

  const root = { san: null, ply: 0, kids: [], fen: key4(new Chess().fen()) };
  const seen = new Map(); seen.set(root.fen, root);
  const learnerAt = new Map(); // fen -> learner SAN (consistency across transpositions)

  /* ---------- seeds ---------- */
  const seedLines = [];
  if (SEEDS[course.id]) SEEDS[course.id].forEach((s) => seedLines.push({ sans: s.trim().split(/\s+/), notes: [] }));
  else (course.lines || []).forEach((l) => { const mv = parseLine(l.moves); seedLines.push({ sans: mv.map((x) => x.san), notes: mv.map((x) => x.note) }); });
  // premise line first so that its notes exist even if no seed spells it out
  seedLines.forEach((sl, si) => {
    const ch = new Chess(); let node = root; let ok = true;
    for (let i = 0; i < sl.sans.length; i++) {
      let m; try { m = ch.move(sl.sans[i]); } catch (e) { log.seedsDropped.push(`${si}: illegal ${sl.sans[i]} at ply ${i + 1}`); break; }
      if (i < P && sl.sans[i] !== premise[i]) { log.seedsDropped.push(`${si}: off-premise at ply ${i + 1}`); ok = false; break; }
      const learnerMove = (i % 2 === 0) === (side === 'w');
      let kid = node.kids.find((k) => k.san === m.san);
      if (!kid) {
        if (learnerMove && node.kids.length) { log.seedsDropped.push(`${si}: second learner move ${m.san} at ply ${i + 1} (have ${node.kids[0].san})`); break; }
        kid = { san: m.san, ply: i + 1, kids: [], fen: key4(ch.fen()), seed: true };
        node.kids.push(kid);
      }
      if (sl.notes[i] && !kid.note) kid.note = sl.notes[i];
      node = kid;
    }
  });
  // make sure the premise exists
  { const ch = new Chess(); let node = root; premise.forEach((san, i) => { ch.move(san); let kid = node.kids.find((k) => k.san === san); if (!kid) { kid = { san, ply: i + 1, kids: [], fen: key4(ch.fen()), seed: true }; node.kids.push(kid); } node = kid; }); }
  (function index(n, ch) { for (const k of n.kids) { const c = new Chess(ch.fen()); c.move(k.san); seen.set(k.fen, k); index(k, c); } })(root, new Chess());

  const chessAt = (node) => { const sans = []; for (let n = node; n.parent; n = n.parent) sans.unshift(n.san); const ch = new Chess(); sans.forEach((s) => ch.move(s)); return ch; };
  (function link(n) { for (const k of n.kids) { k.parent = n; link(k); } })(root);

  const povLearner = (score, mover) => (mover === side ? score : -score);

  /* ---------- choosing moves ---------- */
  function pickLearner(an, ch, ply) {
    const lines = an.lines; if (!lines.length) return null;
    const best = lines[0].score;
    if (best >= MATE - 2000) return lines[0];
    const tol = tight ? (best >= 250 ? 35 : best <= -250 ? 15 : 18) : (best >= 250 ? 55 : best <= -250 ? 20 : 28);
    let cands = lines.filter((l) => best - l.score <= tol);
    let top = null, topScore = -1e9;
    for (const l of cands) {
      let m; try { m = moveFromUci(new Chess(ch.fen()), l.uci); } catch (e) { continue; }
      let s = -(best - l.score) * 0.6;
      if (prefer.has(m.san)) s += 22;
      if (m.flags.includes('k') || m.flags.includes('q')) s += 10;
      if (['n', 'b'].includes(m.piece) && m.from[1] === (side === 'w' ? '1' : '8')) s += 5;
      if (m.piece === 'q' && ply < 10 && best - l.score > 4) s -= 18;
      if (m.piece === 'p' && (m.from[0] === 'a' || m.from[0] === 'h') && !prefer.has(m.san) && ply < 14) s -= 8;
      if (m.piece === 'k' && !m.flags.includes('k') && !m.flags.includes('q') && ply < 14) s -= 14;
      if (s > topScore) { topScore = s; top = l; }
    }
    return top || lines[0];
  }

  /* ---------- grow a chain from `node` (iterative) ---------- */
  async function chain(node, limit) {
    let ch = chessAt(node);
    let decisiveAt = null;
    while (node.ply < limit) {
      if (ch.isGameOver()) break;
      const turn = ch.turn(); const learnerTurn = turn === side; const fen = ch.fen();
      if (node.kids.length) { node = node.kids[0]; ch.move(node.san); continue; }
      const an = await (learnerTurn ? AL : A).analyse(fen);
      if (!an.lines.length) break;
      let line;
      const known = learnerTurn ? learnerAt.get(key4(fen)) : null;
      if (learnerTurn) {
        line = known ? an.lines.find((l) => sanOfUci(fen, l.uci) === known) : null;
        if (!line) line = pickLearner(an, ch, node.ply + 1);
      } else { line = an.lines.find((l) => { const sn = sanOfUci(fen, l.uci); return sn && !isBanned(node, sn); }); if (!line) break; }
      const m = moveFromUci(ch, line.uci);
      const kid = { san: m.san, ply: node.ply + 1, kids: [], fen: key4(ch.fen()), parent: node, ev: povLearner(line.score, turn) };
      if (seen.has(kid.fen)) { break; }   // a transposition: nothing new to learn here
      node.kids.push(kid); seen.set(kid.fen, kid); node = kid;
      if (learnerTurn) learnerAt.set(key4(fen), m.san);
      // decisive: stop shortly after the win is on the board
      if (kid.ev >= 9000 || ch.isCheckmate()) { if (ch.isCheckmate() || ch.isGameOver()) break; }
      else if (kid.ev >= 380) { if (decisiveAt == null) decisiveAt = node.ply; if (node.ply >= decisiveAt + 2) break; }
    }
    return node;
  }

  /* ---------- verify seeds and extend their leaves ---------- */
  async function verify(node) {
    const ch = chessAt(node); const turn = ch.turn(); const fen = ch.fen();
    if (!node.kids.length) { await chain(node, maxPly); return; }
    if (turn === side) {
      const an = await AL.analyse(fen);
      const kid = node.kids[0];
      const ln = an.lines.find((l) => sanOfUci(fen, l.uci) === kid.san);
      const best = an.lines[0] ? an.lines[0].score : 0;
      const loss = ln ? best - ln.score : null;
      const inPremise = kid.ply <= P;   // the premise DEFINES the course: never replace it, only record how it evaluates
      const kept = (cfg.keep || []).includes(kid.san);   // identity moves of the opening are never swapped out
      const bad = !inPremise && !kept && an.lines.length && (loss == null ? true : loss > (tight ? (best >= 250 ? 40 : 35) : (best >= 250 ? 60 : 70)));
      if (bad) {
        log.learnerFixed.push(`ply ${kid.ply} ${kid.san} -> ${sanOfUci(fen, pickLearner(an, ch, kid.ply).uci)} (${loss == null ? 'not in top 6' : loss + 'cp worse'})`);
        const r = pickLearner(an, ch, kid.ply); const m = moveFromUci(ch, r.uci);
        // drop the old subtree
        (function unsee(n) { seen.delete(n.fen); n.kids.forEach(unsee); })(kid);
        const nk = { san: m.san, ply: kid.ply, kids: [], fen: null, parent: node, ev: povLearner(r.score, turn) };
        const c2 = new Chess(fen); c2.move(m.san); nk.fen = key4(c2.fen());
        node.kids = [nk]; seen.set(nk.fen, nk); learnerAt.set(key4(fen), m.san);
        await chain(nk, maxPly); return;
      }
      kid.ev = povLearner(ln ? ln.score : best, turn);
      learnerAt.set(key4(fen), kid.san);
    }
    for (const k of node.kids.slice()) await verify(k);
  }
  await verify(root);

  /* ---------- widen: opponent alternatives, shallow plies first ---------- */
  const leaves = () => { let n = 0; (function w(x) { if (!x.kids.length) n++; x.kids.forEach(w); })(root); return n; };
  const opponentNodes = (ply) => { const out = []; (function w(x) { if (x.ply === ply) out.push(x); else if (x.ply < ply) x.kids.forEach(w); })(root); return out; };
  const rejected = new Set();
  let trapCount = 0;
  const trapCap = focus ? 10 : 6;
  for (const pass of [0, 1]) for (let ply = P; ply < maxPly - 4 && leaves() < target; ply++) {
    const nodes = opponentNodes(ply).filter((n) => chessAt(n).turn() !== side && !chessAt(n).isGameOver());
    for (const n of nodes) {
      if (leaves() >= target) break;
      const ch = chessAt(n); const fen = ch.fen();
      const an = await A.analyse(fen);
      if (an.lines.length < 2) continue;
      const best = an.lines[0].score;
      const early = ply <= P + 6;
      const altTol = (early ? 65 : 45) + pass * 35; const maxKids = (early ? 4 : 3) + pass;
      const cands = [];
      for (const l of an.lines.slice(1)) {
        const loss = best - l.score;
        let m; try { m = moveFromUci(new Chess(fen), l.uci); } catch (e) { continue; }
        if (n.kids.some((k) => k.san === m.san)) continue;
        if (isBanned(n, m.san)) continue;
        if (loss <= altTol && n.kids.length + cands.length < maxKids) cands.push({ l, m, loss, trap: false });
        else if (loss >= 140 && loss <= 800 && trapCount < trapCap && ply <= P + 10 && (m.captured || m.san.includes('+') || m.piece === 'p' && ['d', 'e', 'f', 'g'].includes(m.from[0])) && best < 150 && !cands.some((c) => c.trap)) cands.push({ l, m, loss, trap: true });
      }
      for (const c of cands) {
        if (leaves() >= target && !c.trap) break;
        const ch2 = new Chess(fen); ch2.move(c.m.san);
        const f4 = key4(ch2.fen());
        if (seen.has(f4) || rejected.has(f4)) continue;
        const kid = { san: c.m.san, ply: n.ply + 1, kids: [], fen: f4, parent: n, ev: povLearner(c.l.score, ch.turn()), trap: c.trap };
        n.kids.push(kid); seen.set(f4, kid);
        const end = await chain(kid, Math.min(maxPly, kid.ply + chainLen));
        // acceptance: where the line stops, the learner must be fine (or winning, for a trap)
        const ev = leafEval(end);
        const okLine = c.trap ? (ev != null && ev >= 150) : (ev == null || ev >= minEval);
        const shortLine = end.ply - kid.ply < 2 && !c.trap;
        if (!okLine || (shortLine && !end.kids.length && end.ply - kid.ply === 0 && false)) {
          n.kids = n.kids.filter((k) => k !== kid);
          (function unsee(x) { seen.delete(x.fen); x.kids.forEach(unsee); })(kid);
          rejected.add(f4); log.rejected++;
        } else if (c.trap) { trapCount++; log.traps++; }
      }
    }
    A.save(); AL.save();
  }
  function leafEval(node) { let n = node; while (n && n.ev == null) n = n.parent; return n ? n.ev : null; }

  /* ---------- trim: a line must not end with the learner clearly worse ---------- */
  (function trim() {
    let changed = true;
    while (changed) {
      changed = false;
      (function w(n) {
        for (const k of n.kids.slice()) {
          w(k);
          if (!k.kids.length && k.ply > P && k.ev != null && k.ev < minEval && !k.trap) {
            n.kids = n.kids.filter((x) => x !== k); seen.delete(k.fen); changed = true; log.rejected++;
          }
        }
      })(root);
    }
  })();

  /* ---------- final evaluations + "why not" warnings for learner moves ---------- */
  await annotate(root);
  async function annotate(node) {
    const ch = chessAt(node); const fen = ch.fen();
    if (node.kids.length && ch.turn() === side) {
      const an = await AL.analyse(fen);
      const kid = node.kids[0];
      const best = an.lines[0] ? an.lines[0].score : 0;
      const tempting = [];
      for (const l of an.lines) {
        const san = sanOfUci(fen, l.uci); if (!san || san === kid.san) continue;
        const loss = best - l.score;
        if (loss < 140) continue;
        const m = moveFromUci(new Chess(fen), l.uci);
        const lure = (m.captured ? 3 : 0) + (m.san.includes('+') ? 2 : 0) + (m.piece === 'p' ? 1 : 0);
        // what happens along the engine's line
        const c3 = new Chess(fen); const pvSan = []; const m0 = materialOf(c3, side);
        for (const u of l.pv.slice(0, 4)) { try { pvSan.push(moveFromUci(c3, u).san); } catch (e) { break; } }
        const swing = materialOf(c3, side) - m0;
        tempting.push({ san, loss, lure, pvSan, swing, mate: l.score <= -(MATE - 2000), ply: node.ply + 1 });
      }
      tempting.sort((a, b) => b.lure - a.lure || a.loss - b.loss);
      if (tempting[0] && tempting[0].lure > 0) kid.warn = tempting[0];
      const lnk = an.lines.find((l) => sanOfUci(fen, l.uci) === kid.san);
      kid.loss = lnk ? best - lnk.score : 0;
    }
    if (node.kids.length && ch.turn() !== side) {
      const an = await A.analyse(fen);
      const best = an.lines[0] ? an.lines[0].score : 0;
      for (const kid of node.kids) {
        const ln = an.lines.find((l) => sanOfUci(fen, l.uci) === kid.san);
        const loss = ln ? best - ln.score : (an.lines.length ? best - an.lines[an.lines.length - 1].score + 40 : 0);
        if (loss >= 110) { kid.mistake = loss; kid.bestAlt = an.lines[0] ? sanOfUci(fen, an.lines[0].uci) : null; }
      }
    }
    for (const k of node.kids) await annotate(k);
  }

  const out = { id: course.id, side, premise: cfg.premise, focus, tree: strip(root), log };
  function strip(n) { return { san: n.san, ply: n.ply, note: n.note, ev: n.ev, trap: n.trap || undefined, warn: n.warn, loss: n.loss, mistake: n.mistake, bestAlt: n.bestAlt, kids: n.kids.map(strip) }; }
  fs.writeFileSync(path.join(OUT, `${course.id}.json`), JSON.stringify(out));
  A.save(); AL.save();
  const lv = leaves();
  console.log(`${course.id}: ${lv} variations, ${log.traps} traps, ${log.rejected} rejected branches, fixed ${log.learnerFixed.length} learner moves, dropped ${log.seedsDropped.length} seed issues`);
  if (log.learnerFixed.length) console.log('   fixed:', log.learnerFixed.slice(0, 6).join(' | '));
  if (log.seedsDropped.length) console.log('   seeds:', log.seedsDropped.slice(0, 6).join(' | '));
}

const list = BASE_COURSES.filter((c) => !ids.length || ids.includes(c.id));
for (const c of list) {
  const cfg = CONFIG[c.id]; if (!cfg) { console.log('no config for', c.id); continue; }
  const t0 = Date.now();
  await buildCourse(c, cfg);
  console.log(`   (${Math.round((Date.now() - t0) / 1000)}s, cache ${A.stats()}+${AL.stats()})`);
}
A.close(); AL.close();
process.exit(0);
