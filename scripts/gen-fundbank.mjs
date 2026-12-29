// Builds js/data/fundbank.js: practice positions for every Fundamentals concept.
// Sources are real-looking positions (the Lichess puzzle pack, the model games, and engine self-play with deliberate
// sloppiness, which produces the loose pieces and odd structures of club games). Each position is filtered by the same
// rules the app grades with (js/fundcoach.js) and move drills are then checked with Stockfish.
// Run:  node scripts/gen-fundbank.mjs [games]        (takes a while)
import fs from 'node:fs';
import { Chess } from '../vendor/chess.js';
import { nodeEngine } from './node-engine.mjs';
import { MASTER_GAMES } from '../js/data/mastergames.js';
import { CONCEPTS, kindOf } from '../js/data/fundamentals.js';
import * as F from '../js/fundcoach.js';
import { engineSafe } from '../js/chessutil.js';
import { effectiveLoss } from '../js/evalmath.js';

const GAMES = +(process.argv[2] || 160);
const PART = +(process.argv[3] || 0), PARTS = +(process.argv[4] || 1);   // split the slow move drills over several processes
const PER = 30;                     // positions kept per concept
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const engine = nodeEngine();
const positions = [];               // {fen, last: the move that led here}
const seen = new Set();
const add = (fen, last = null) => {
  const key = fen.split(' ').slice(0, 2).join(' ');
  if (seen.has(key) || !engineSafe(fen)) return;
  const c = new Chess(fen);
  if (c.isGameOver()) return;
  seen.add(key); positions.push({ fen, last });
};

/* ---- sources ---- */
for (const g of Object.values(MASTER_GAMES)) {
  const c = new Chess();
  for (const san of g.moves.split(/\s+/)) { let m; try { m = c.move(san); } catch (e) { break; } if (+c.fen().split(' ')[5] > 4) add(c.fen(), m); }
}
const pack = JSON.parse(fs.readFileSync(new URL('../data/puzzle-pack.json', import.meta.url))).puzzles;
for (const p of shuffle(pack.slice()).slice(0, 1400)) {
  const c = new Chess(p.f);
  add(p.f);
  for (const u of p.m.slice(0, 2)) { let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { break; } add(c.fen(), m); }
}
const OPENERS = ['e4 e5', 'e4 c5', 'd4 d5', 'd4 Nf6 c4', 'e4 e6 d4 d5', 'e4 c6 d4 d5', 'c4 e5', 'Nf3 d5 g3', 'e4 d5', 'd4 f5'];
for (let g = 0; g < GAMES; g++) {
  const c = new Chess();
  for (const s of OPENERS[g % OPENERS.length].split(' ')) c.move(s);
  let last = null;
  for (let ply = 0; ply < 90 && !c.isGameOver(); ply++) {
    const r = await engine.go({ fen: c.fen(), depth: 6, multipv: 4 });
    const ls = r.lines.filter(Boolean);
    if (!ls.length) break;
    const x = rand();
    let u = ls[0].pv[0];
    if (x < 0.30 && ls[1]) u = ls[1].pv[0];
    else if (x < 0.42 && ls[2]) u = ls[2].pv[0];
    else if (x < 0.50 && ls[3]) u = ls[3].pv[0];
    else if (x < 0.56) { const all = c.moves({ verbose: true }); u = F.uciOf(all[Math.floor(rand() * all.length)]); }
    last = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (ply > 4) add(c.fen(), last);
  }
  if (g % 20 === 0) console.log(`self-play ${g}/${GAMES}: ${positions.length} positions`);
}
// king and pawn endings
for (let i = 0; i < 4000; i++) {
  const sqs = [];
  const pick = (ranks) => { let s; do s = 'abcdefgh'[Math.floor(rand() * 8)] + ranks[Math.floor(rand() * ranks.length)]; while (sqs.includes(s)); sqs.push(s); return s; };
  const c = new Chess(); c.clear();
  c.put({ type: 'k', color: 'w' }, pick([2, 3, 4, 5]));
  c.put({ type: 'k', color: 'b' }, pick([5, 6, 7, 8]));
  c.put({ type: 'p', color: 'w' }, pick([2, 3, 4, 5]));
  const fen = c.fen().replace(/ [wb] .*/, ' w - - 0 50');
  if (engineSafe(fen) && !seen.has(fen.split(' ').slice(0, 2).join(' '))) { seen.add(fen.split(' ').slice(0, 2).join(' ')); positions.push({ fen, kp: true }); }
}
shuffle(positions);
console.log('positions', positions.length);

/* ---- filters ---- */
const nonPawns = (fen) => Object.values(new Chess(fen).board().flat()).filter((p) => p && p.type !== 'p' && p.type !== 'k').length;
const lead = (fen) => F.materialLead(fen, fen.split(' ')[1]);
const moves = (fen) => new Chess(fen).moves({ verbose: true });
const opening = (fen) => +fen.split(' ')[5] <= 12;

// cheap tests that decide whether a position is worth an engine search for this concept
const PRE = {
  take: (p) => Math.abs(lead(p.fen)) <= 4 && moves(p.fen).some((m) => m.captured && F.captureGain(p.fen, F.uciOf(m)) >= 2 && !(p.last && p.last.captured && p.last.to === m.to)),
  safe: (p) => Math.abs(lead(p.fen)) <= 3 && !new Chess(p.fen).inCheck() && F.hanging(p.fen, p.fen.split(' ')[1]).length >= 1,
  double: (p) => Math.abs(lead(p.fen)) <= 4 && moves(p.fen).some((m) => F.MOVE_TESTS.double(p.fen, F.uciOf(m)).ok),
  connect: (p) => Math.abs(lead(p.fen)) <= 2 && !new Chess(p.fen).inCheck() && F.undefended(p.fen, p.fen.split(' ')[1]).length >= 2 && !F.hanging(p.fen, p.fen.split(' ')[1]).length,
  worst: (p) => { const w = F.worstPieces(p.fen, p.fen.split(' ')[1]); return Math.abs(lead(p.fen)) <= 2 && !new Chess(p.fen).inCheck() && w.length >= 2 && w[0].score - w[1].score >= 3 && !F.hanging(p.fen, p.fen.split(' ')[1]).length; },
  pile: (p) => Math.abs(lead(p.fen)) <= 2 && !opening(p.fen) && !new Chess(p.fen).inCheck(),
  rooks: (p) => Math.abs(lead(p.fen)) <= 2 && !new Chess(p.fen).inCheck() && moves(p.fen).some((m) => m.piece === 'r' && !m.captured && F.MOVE_TESTS.rooks(p.fen, F.uciOf(m)).ok),
  threat: (p) => Math.abs(lead(p.fen)) <= 3 && !new Chess(p.fen).inCheck() && F.realThreats(p.fen, p.fen.split(' ')[1]).some((t) => t.severity >= 50),
  forcing: (p) => Math.abs(lead(p.fen)) <= 3 && !new Chess(p.fen).inCheck(),
  develop: (p) => opening(p.fen) && Math.abs(lead(p.fen)) <= 1 && !new Chess(p.fen).inCheck() && F.worstPieces(p.fen, p.fen.split(' ')[1]).filter((x) => x.home).length >= 2,
  castle: (p) => Math.abs(lead(p.fen)) <= 2 && moves(p.fen).some((m) => m.flags.includes('k') || m.flags.includes('q')) && !new Chess(p.fen).inCheck(),
  push: (p) => !new Chess(p.fen).inCheck() && F.pawnFacts(p.fen, p.fen.split(' ')[1]).passed.length > 0 && Math.abs(lead(p.fen)) <= 3,
  break: (p) => Math.abs(lead(p.fen)) <= 2 && !new Chess(p.fen).inCheck() && moves(p.fen).some((m) => m.piece === 'p' && F.isBreak(p.fen, F.uciOf(m))),
  endgame: (p) => !!p.kp,
  tradeAhead: (p) => lead(p.fen) >= 2 && lead(p.fen) <= 7 && nonPawns(p.fen) >= 3 && moves(p.fen).some((m) => m.captured && m.captured !== 'p' && m.piece !== 'p' && F.captureGain(p.fen, F.uciOf(m)) === 0),
  keep: (p) => lead(p.fen) <= -2 && lead(p.fen) >= -6 && !new Chess(p.fen).inCheck() && moves(p.fen).some((m) => m.captured && m.captured !== 'p' && F.captureGain(p.fen, F.uciOf(m)) === 0),
  recapture: (p) => p.last && p.last.captured && moves(p.fen).filter((m) => m.to === p.last.to).length >= 2 && !new Chess(p.fen).inCheck(),
};

const out = {};
const cpOf = (w, turn) => (w.mate != null ? (w.mate > 0 ? 10000 : -10000) : w.cp) * (turn === 'w' ? 1 : -1);
const push = (id, item) => { (out[id] = out[id] || []).push(item); };
const full = (id) => (out[id] || []).length >= PER;
const usedFen = new Map();          // a position serves at most two concepts
const free = (fen) => (usedFen.get(fen) || 0) < 2;
const use = (fen) => usedFen.set(fen, (usedFen.get(fen) || 0) + 1);

/* ---- tap drills: no engine needed, the answers are facts of the board ---- */
const TAP_PRE = {
  loose: (p) => { const n = F.TAP_TESTS.loose.answers(p.fen).length; return n >= 2 && n <= 5 && nonPawns(p.fen) >= 6; },
  winnable: (p) => { const n = F.TAP_TESTS.winnable.answers(p.fen).length; return n >= 1 && n <= 3 && !new Chess(p.fen).inCheck() && moves(p.fen).filter((m) => m.captured).length >= 2; },
  worst: (p) => { const w = F.worstPieces(p.fen, p.fen.split(' ')[1]); return w.length >= 2 && w[0].score - w[1].score >= 3 && +p.fen.split(' ')[5] >= 8; },
  target: (p) => { const n = F.TAP_TESTS.target.answers(p.fen).length; return n >= 1 && n <= 3 && !new Chess(p.fen).inCheck() && nonPawns(p.fen) >= 4; },
  weakpawns: (p) => { const n = F.TAP_TESTS.weakpawns.answers(p.fen).length; return n >= 2 && n <= 5; },
  passed: (p) => { const n = F.TAP_TESTS.passed.answers(p.fen).length; return n >= 1 && n <= 3 && !p.kp && nonPawns(p.fen) <= 6; },
  base: (p) => { const n = F.TAP_TESTS.base.answers(p.fen).length; return n >= 1 && n <= 3 && nonPawns(p.fen) >= 6; },
};
for (const concept of CONCEPTS.filter((c) => kindOf(c) === 'tap')) {
  for (const p of positions) {
    if (full(concept.id)) break;
    if (p.kp || !free(p.fen) || !TAP_PRE[concept.tap](p)) continue;
    use(p.fen);
    push(concept.id, { f: p.fen, d: Math.min(3, F.TAP_TESTS[concept.tap].answers(p.fen).length >= 3 ? 3 : nonPawns(p.fen) > 8 ? 2 : 1) });
  }
  console.log(concept.id, (out[concept.id] || []).length);
}

/* ---- choice drills ---- */
for (const p of positions) {       // counting exchanges
  if (full('math')) break;
  if (p.kp || new Chess(p.fen).inCheck() || !free(p.fen)) continue;
  const me = p.fen.split(' ')[1], c = new Chess(p.fen);
  const caps = [...new Set(moves(p.fen).filter((m) => m.captured && m.captured !== 'p').map((m) => m.to))].filter((s) => c.attackers(s, F.opp(me)).length >= 1 && c.attackers(s, me).length >= 1);
  if (!caps.length) continue;
  const s = caps.sort((a, b) => (c.attackers(b, me).length + c.attackers(b, F.opp(me)).length) - (c.attackers(a, me).length + c.attackers(a, F.opp(me)).length))[0];
  const n = c.attackers(s, me).length + c.attackers(s, F.opp(me)).length;
  if (n < 3) continue;
  const key = F.CHOICE_TESTS.count(p.fen, { sq: s }).options.findIndex((o) => o.correct);
  if ((out.math || []).filter((x) => x.k === key).length >= PER / 3) continue;
  use(p.fen); push('math', { f: p.fen, sq: s, k: key, d: n >= 5 ? 3 : n >= 4 ? 2 : 1 });
}
console.log('math', (out.math || []).length);

for (const p of positions) {       // what stops being defended
  if (full('unguard')) break;
  if (p.kp || new Chess(p.fen).inCheck() || !free(p.fen)) continue;
  const me = p.fen.split(' ')[1];
  const before = F.undefended(p.fen, me, { pawns: true });
  for (const m of shuffle(moves(p.fen))) {
    if (m.captured || m.piece === 'k') continue;
    const r = F.play(p.fen, F.uciOf(m));
    const newly = F.undefended(r.fen, me, { pawns: true }).filter((s) => s !== m.to && !before.includes(s));
    if (newly.length !== 1) continue;
    const map = Object.fromEntries(r.chess.board().flat().filter(Boolean).map((x) => [x.square, x]));
    const decoys = shuffle(F.piecesOf(map, me).filter((s) => s !== m.to && s !== newly[0] && r.chess.attackers(s, me).length && !before.includes(s))).slice(0, 3);
    if (decoys.length < 3) continue;
    use(p.fen); push('unguard', { f: p.fen, m: F.uciOf(m), decoys, d: new Chess(p.fen).attackers(newly[0], me).includes(m.from) ? 1 : 3 });
    break;
  }
}
console.log('unguard', (out.unguard || []).length);

let takeN = 0, keepN = 0;          // trade or keep the tension
for (const p of positions) {
  if (takeN >= PER / 2 && keepN >= PER / 2) break;
  if (p.kp || new Chess(p.fen).inCheck() || Math.abs(lead(p.fen)) > 1 || !free(p.fen) || (p.last && p.last.captured)) continue;
  const offers = moves(p.fen).filter((m) => m.captured && m.captured !== 'p' && F.PV[m.captured] === F.PV[m.piece] && F.captureGain(p.fen, F.uciOf(m)) === 0);
  if (!offers.length) continue;
  const take = F.uciOf(offers[0]);
  const all = moves(p.fen).filter((m) => !m.captured).map(F.uciOf);
  const t = (await engine.go({ fen: p.fen, depth: 13, searchmoves: [take] })).lines[0];
  const q = (await engine.go({ fen: p.fen, depth: 13, searchmoves: all })).lines[0];
  if (!t || !q) continue;
  const turn = p.fen.split(' ')[1], a = cpOf(t.white, turn), b = cpOf(q.white, turn);
  if (Math.abs(a) > 250 || Math.abs(b) > 250 || Math.abs(a - b) < 60) continue;
  const ans = a > b ? 'take' : 'keep';
  if (ans === 'take') { if (takeN >= PER / 2) continue; takeN++; } else { if (keepN >= PER / 2) continue; keepN++; }
  use(p.fen); push('tension', { f: p.fen, take, keep: q.pv[0], takePv: t.pv.slice(0, 6), keepPv: q.pv.slice(0, 6), ans, gap: Math.abs(a - b), d: Math.abs(a - b) > 150 ? 1 : Math.abs(a - b) > 90 ? 2 : 3 });
}
console.log('tension', (out.tension || []).length);

/* ---- move drills ---- */
const QUIET = ['pile', 'rooks', 'develop', 'connect', 'worst', 'castle', 'keep'];
const moveConcepts = CONCEPTS.filter((c) => c.move).filter((c, i) => i % PARTS === PART);
const budget = Date.now() + +(process.env.FUND_MINUTES || 40) * 60000;
const dump = () => fs.writeFileSync(`/tmp/fund-part${PART}.json`, JSON.stringify(out));
let searched = 0;
for (const p of positions) {
  if (Date.now() > budget) break;
  const want = moveConcepts.filter((c) => !full(c.id) && PRE[c.move](p));
  if (!want.length || !free(p.fen)) continue;
  if (moveConcepts.every((c) => full(c.id))) break;
  const turn = p.fen.split(' ')[1];
  const r = await engine.go({ fen: p.fen, depth: 12, multipv: 5 });
  searched++;
  if (searched % 50 === 0) dump();
  if (searched % 200 === 0) console.log('searched', searched, moveConcepts.map((c) => `${c.id}:${(out[c.id] || []).length}`).join(' '));
  const ls = r.lines.filter(Boolean);
  if (!ls.length) continue;
  const best = ls[0];
  const bestCp = cpOf(best.white, turn);
  // drills should be about a position that is still a game
  if (bestCp < -700 || (bestCp > 500 && !['endgame', 'take', 'double', 'tradeAhead', 'push'].some((m) => want.some((c) => c.move === m)))) continue;
  for (const concept of want) {
    if (bestCp < -350 && concept.move !== 'keep') continue;
    if (bestCp > 500 && !['endgame', 'take', 'double', 'tradeAhead', 'push'].includes(concept.move)) continue;
    if (QUIET.includes(concept.move) && new Chess(p.fen).moves({ verbose: true }).some((m) => F.uciOf(m) === best.pv[0] && m.captured)) continue;   // the point is not to grab something
    const item = concept.move === 'recapture' ? { sq: p.last.to } : {};
    // moves (nearly) as good as the best that also show the skill are accepted
    const okLines = ls.filter((l) => effectiveLoss(best.white, l.white, turn).loss <= (['endgame', 'recapture', 'take', 'safe', 'threat'].includes(concept.move) ? 4 : 5) && F.MOVE_TESTS[concept.move](p.fen, l.pv[0], item).ok);
    const ok = okLines.map((l) => l.pv[0]);
    if (QUIET.includes(concept.move) && ok.some((u) => new Chess(p.fen).get(u.slice(2, 4)))) continue;
    if (!ok.length) continue;
    const u = ok[0];
    // the drill must have something to find: some natural move is clearly worse
    const others = ls.filter((l) => !ok.includes(l.pv[0]));
    const gap = others.length ? bestCp - cpOf(others[0].white, turn) : 999;
    const legal = moves(p.fen).length;
    if (['take', 'double', 'safe', 'threat', 'forcing', 'recapture', 'endgame'].includes(concept.move) && ok.length > 2) continue;
    if (concept.move === 'forcing' && (gap < 120 || (new Chess(p.fen).moves({ verbose: true }).find((m) => F.uciOf(m) === u).captured && F.undefended(p.fen, F.opp(turn)).length))) continue;
    if (concept.move === 'endgame') {
      const drop = others.length ? effectiveLoss(best.white, others[0].white, turn).loss : 0;
      if (ok.length > 2 || drop < 12 || bestCp < 150 || legal < 4) continue;
    }
    if (concept.move === 'recapture' && (moves(p.fen).filter((m) => m.to === p.last.to).length <= ok.length || gap < 50)) continue;
    if (concept.move === 'threat' && gap < 60) continue;
    if (['break', 'pile', 'rooks', 'worst', 'connect', 'develop', 'castle', 'push'].includes(concept.move) && ok.length >= 4) continue;
    use(p.fen);
    push(concept.id, { f: p.fen, a: ok, b: u, pv: okLines[0].pv.slice(0, 7), ...item, d: gap >= 200 ? 1 : gap >= 80 ? 2 : 3 });
    break;                          // one move drill per position
  }
}

dump();
if (PARTS > 1) { console.log('part done'); engine.terminate(); process.exit(0); }
for (const k of Object.keys(out)) out[k].sort((a, b) => a.d - b.d);
fs.writeFileSync(new URL('../js/data/fundbank.js', import.meta.url), `// GENERATED by scripts/gen-fundbank.mjs. Practice positions for the Fundamentals course, one list per concept.\nexport const FUND_BANK = ${JSON.stringify(out)};\n`);
console.log('done', CONCEPTS.map((c) => `${c.id}:${(out[c.id] || []).length}`).join(' '));
engine.terminate();
process.exit(0);
