// Accuracy audit for the coach's board commentary. Generates thousands of positions (opening lines, master games, random
// play-outs), asks the coach what it says about each move, and checks every checkable claim with an INDEPENDENT brute-force
// implementation (legal-move exchange search, ray walking) rather than the coach's own helpers.
//   node scripts/audit-coach.mjs [randomGames=120] [--show=15]
import { Chess } from '../vendor/chess.js';
import { OPENINGS, parseLine } from '../js/data/openings.js';
import { MASTER_GAMES } from '../js/data/mastergames.js';
import { moveInsight, narrateInsight, hangingPieces, threatsAgainst } from '../js/insight.js';
import { describeMove } from '../js/openingnotes.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const TYPE = Object.fromEntries(Object.entries(NAME).map(([k, v]) => [v, k]));
const opp = (c) => (c === 'w' ? 'b' : 'w');
const FILES = 'abcdefgh';

/** Brute-force: best material the side to move can win by capturing on `sq` (it may stop at any time). Legal moves only. */
function exch(ch, sq, depth = 14) {
  if (depth <= 0) return 0;
  let best = 0;
  for (const m of ch.moves({ verbose: true })) {
    if (m.to !== sq || !m.captured) continue;
    ch.move(m);
    const g = VAL[m.captured] + (m.promotion ? VAL[m.promotion] - 1 : 0) - exch(ch, sq, depth - 1);
    ch.undo();
    if (g > best) best = g;
  }
  return best;
}
const flipTurn = (fen, color) => { const p = fen.split(' '); p[1] = color; p[3] = '-'; return p.join(' '); };
const gainFor = (fen, sq, by) => { try { return exch(new Chess(flipTurn(fen, by)), sq); } catch (e) { return NaN; } };
const attacks = (ch, from, to) => ch.attackers(to, ch.get(from).color).includes(from);

const fails = new Map(); const checks = new Map();
const show = +(process.argv.find((a) => a.startsWith('--show=')) || '--show=12').split('=')[1];
function check(kind, ok, info) {
  checks.set(kind, (checks.get(kind) || 0) + 1);
  if (ok) return;
  const l = fails.get(kind) || []; l.push(info); fails.set(kind, l);
}

function auditInsight(fen, mv, uci) {
  let ins; try { ins = moveInsight(fen, uci); } catch (e) { check('crash:moveInsight', false, { fen, san: mv.san, err: String(e) }); return; }
  if (!ins) return;
  let lines; try { lines = narrateInsight(ins, { phase: 'opening', max: 8, mine: true }); } catch (e) { check('crash:narrate', false, { fen, san: mv.san, err: String(e) }); return; }
  const before = new Chess(fen), after = new Chess(fen); after.move(mv.san);
  const mover = mv.color, enemy = opp(mover), to = mv.to;
  const afterFen = after.fen();
  for (const s of lines) {
    let m;
    if ((m = /^It captures the (\w+) on (\w\d)(.*)$/.exec(s))) {
      check('captures: victim and square', TYPE[m[1]] === mv.captured && m[2] === to, { fen, san: mv.san, s });
      if (/which was not protected/.test(s)) check('captures: "not protected" is true', after.attackers(to, enemy).length === 0, { fen, san: mv.san, s });
      if (/coming out ahead/.test(s)) check('captures: "comes out ahead" is true', VAL[mv.captured] - gainFor(afterFen, to, enemy) > 0, { fen, san: mv.san, s, gain: gainFor(afterFen, to, enemy) });
      if (/but the .* can be taken back/.test(s)) check('captures: "loses material" is true', VAL[mv.captured] - gainFor(afterFen, to, enemy) < 0, { fen, san: mv.san, s });
    }
    if ((m = /^Careful: the (\w+) can be won on (\w\d)/.exec(s))) check('"can be won" is true', gainFor(afterFen, to, enemy) > 0, { fen, san: mv.san, s, gain: gainFor(afterFen, to, enemy) });
    if (/^It gives check/.test(s)) check('"gives check" is true', after.inCheck(), { fen, san: mv.san, s });
    if ((m = /^It forks (.*)\.$/.exec(s))) {
      const t = [...m[1].matchAll(/the (\w+) on (\w\d)/g)];
      check('fork: all targets attacked, enemy', t.length >= 2 && t.every((x) => after.get(x[2]) && after.get(x[2]).color === enemy && TYPE[x[1]] === after.get(x[2]).type && attacks(after, to, x[2])), { fen, san: mv.san, s });
      // a fork must win something: at least two targets are either undefended or worth more than the forker
      const worth = t.filter((x) => { const p = after.get(x[2]); return p && (VAL[p.type] > VAL[mv.piece] || after.attackers(x[2], enemy).filter((a) => a !== to).length === 0); });
      check('fork: at least two targets are really in trouble', worth.length >= 2 || t.some((x) => after.get(x[2]).type === 'k'), { fen, san: mv.san, s });
    }
    if ((m = /^It pins the piece on (\w\d) against the one behind it on (\w\d)/.exec(s))) {
      const [a, b] = [m[1], m[2]]; const pa = after.get(a), pb = after.get(b);
      const col = (sq) => FILES.indexOf(sq[0]), row = (sq) => +sq[1];
      const dx = Math.sign(col(a) - col(to)), dy = Math.sign(row(a) - row(to));
      let ok = !!pa && !!pb && pa.color === enemy && pb.color === enemy && ['b', 'r', 'q'].includes(mv.piece === 'p' ? 'x' : mv.piece);
      if (ok) { // walk from `to` along the ray: first piece must be a, next piece must be b
        let f = col(to) + dx, r = row(to) + dy, seen = [];
        while (f >= 0 && f < 8 && r >= 1 && r <= 8 && seen.length < 2) { const sq = FILES[f] + r; if (after.get(sq)) seen.push(sq); f += dx; r += dy; }
        ok = seen[0] === a && seen[1] === b && (VAL[pb.type] > VAL[pa.type] || pb.type === 'k');
      }
      check('pin: geometry and values', ok, { fen, san: mv.san, s });
    }
    if ((m = /^It threatens checkmate on (\w\d)/.exec(s))) {
      const t = new Chess(flipTurn(afterFen, mover)); let mate = false;
      for (const x of t.moves({ verbose: true })) { t.move(x); if (t.isCheckmate()) mate = true; t.undo(); if (mate) break; }
      check('"threatens mate" is true', mate, { fen, san: mv.san, s });
    }
    if ((m = /^It attacks the (\w+) on (\w\d)(.*)\.$/.exec(s))) {
      const p = after.get(m[2]);
      check('attack: piece there and attacked by the mover', !!p && p.color === enemy && NAME[p.type] === m[1] && attacks(after, to, m[2]), { fen, san: mv.san, s });
      if (/which nothing protects/.test(s)) check('attack: "nothing protects" is true', after.attackers(m[2], enemy).filter((a) => a !== to).length === 0, { fen, san: mv.san, s });
      if (/would win material/.test(s)) check('attack: "would win material" is true', gainFor(afterFen, m[2], mover) > 0, { fen, san: mv.san, s, gain: gainFor(afterFen, m[2], mover) });
    }
    if ((m = /protects the (\w+) on (\w\d)\.$/.exec(s))) check('protects: really defends', after.attackers(m[2], mover).includes(to) && !!after.get(m[2]) && NAME[after.get(m[2]).type] === m[1], { fen, san: mv.san, s });
    if ((m = /takes the open (\w)-file/.exec(s))) check('open file: no pawns', ![...Array(8).keys()].some((r) => { const p = after.get(m[1] + (r + 1)); return p && p.type === 'p'; }), { fen, san: mv.san, s });
    if ((m = /takes the half-open (\w)-file/.exec(s))) check('half-open file: only enemy pawns', (() => { let mine = 0, theirs = 0; for (let r = 1; r <= 8; r++) { const p = after.get(m[1] + r); if (p && p.type === 'p') (p.color === mover ? mine++ : theirs++); } return mine === 0 && theirs > 0; })(), { fen, san: mv.san, s });
    if ((m = /It develops the (\w+)/.test(s))) check('develops: from the home rank', (mv.piece === 'n' || mv.piece === 'b') && mv.from[1] === (mover === 'w' ? '1' : '8'), { fen, san: mv.san, s });
    if (/The rooks are now connected/.test(s)) check('rooks connected: same rank, nothing between', (() => { const rs = []; for (const row of after.board()) for (const p of row) if (p && p.type === 'r' && p.color === mover) rs.push(p.square); if (rs.length !== 2 || rs[0][1] !== rs[1][1]) return false; const [a, b] = rs.map((x) => FILES.indexOf(x[0])).sort(); for (let f = a + 1; f < b; f++) if (after.get(FILES[f] + rs[0][1])) return false; return true; })(), { fen, san: mv.san, s });
    if (/gives up the right to castle/.test(s)) check('"gives up castling" is true', /[KQkq]/.test(before.fen().split(' ')[2].replace(mover === 'w' ? /[^KQ]/g : /[^kq]/g, '')), { fen, san: mv.san, s });
    if ((m = /now watches the central squares? (.*)\.$/.exec(s))) check('watches centre: really attacked', m[1].split(' and ').every((q) => after.attackers(q, mover).includes(to)), { fen, san: mv.san, s });
    if (/reaches the 7th rank/.test(s)) check('7th rank: relative rank', +to[1] === (mover === 'w' ? 7 : 2), { fen, san: mv.san, s });
    if (/^Castling puts the king behind its pawns/.test(s)) check('castling text: only for castling', mv.flags.includes('k') || mv.flags.includes('q'), { fen, san: mv.san, s });
    if (/^It delivers checkmate/.test(s)) check('"checkmate" is true', after.isCheckmate(), { fen, san: mv.san, s });
  }
}

function auditOpeningNote(fen, mv) {
  let note; try { note = describeMove(new Chess(fen), mv); } catch (e) { check('crash:describeMove', false, { fen, san: mv.san, err: String(e) }); return; }
  const after = new Chess(fen); after.move(mv.san);
  const mover = mv.color, enemy = opp(mover), to = mv.to;
  const afterFen = after.fen();
  let m;
  if (/^Castles short/.test(note)) check('note: castles short only for O-O', mv.flags.includes('k'), { fen, san: mv.san, note });
  if (/^Castles long/.test(note)) check('note: castles long only for O-O-O', mv.flags.includes('q'), { fen, san: mv.san, note });
  if ((m = /Captures the (\w+) on (\w\d), and it cannot be recaptured/.exec(note))) check('note: "cannot be recaptured" is true', gainFor(afterFen, to, enemy) === 0 && after.attackers(to, enemy).length === 0, { fen, san: mv.san, note });
  if ((m = /comes out ahead in the exchanges/.test(note))) check('note: "comes out ahead" is true', VAL[mv.captured] - gainFor(afterFen, to, enemy) > 0, { fen, san: mv.san, note });
  for (const x of note.matchAll(/(?:attacking|hitting|eyeing) the (\w+) on (\w\d)/g)) { const p = after.get(x[2]); check('note: "attacking" is true', !!p && p.color === enemy && NAME[p.type] === x[1] && attacks(after, to, x[2]), { fen, san: mv.san, note }); }
  for (const x of note.matchAll(/(?:It threatens to win|Advances with tempo, attacking) the (\w+) on (\w\d)/g)) { const p = after.get(x[2]); check('note: "threatens to win" is true', !!p && p.color === enemy && NAME[p.type] === x[1] && (gainFor(afterFen, x[2], mover) > 0 || /attacking/.test(x[0])), { fen, san: mv.san, note }); }
  if ((m = /Develops the (\w+) to (\w\d)/.exec(note))) check('note: develops from the home rank', mv.from[1] === (mover === 'w' ? '1' : '8') && ['n', 'b'].includes(mv.piece) && m[2] === to, { fen, san: mv.san, note });
  if (/out of the attack/.test(note)) check('note: "out of the attack" the piece was attacked', before(fen).attackers(mv.from, enemy).length > 0, { fen, san: mv.san, note });
  if ((m = /It pins the (\w+) on (\w\d) (to the king|against the (\w+))/.exec(note))) { const pa = after.get(m[2]); check('note: pin target exists', !!pa && pa.color === enemy && NAME[pa.type] === m[1], { fen, san: mv.san, note }); }
  if (/It gives check\./.test(note)) check('note: "gives check" is true', after.inCheck(), { fen, san: mv.san, note });
  if (/Checkmate!/.test(note)) check('note: "Checkmate!" is true', after.isCheckmate(), { fen, san: mv.san, note });
  if ((m = /The rook takes the open (\w)-file/.exec(note))) check('note: open file really open', ![...Array(8).keys()].some((r) => { const p = after.get(m[1] + (r + 1)); return p && p.type === 'p'; }), { fen, san: mv.san, note });
  if ((m = /defending the e4 pawn/.test(note))) check('note: Re1 really defends e4', after.attackers('e4', 'w').includes('e1'), { fen, san: mv.san, note });
  if ((m = /backing up the e5 pawn/.test(note))) check('note: Re8 really defends e5', after.attackers('e5', 'b').includes('e8'), { fen, san: mv.san, note });
  if (/takes? .*g4 away from the enemy bishop|can no longer pin the knight/.test(note)) { const bad = !(before(fen).get('c8') && before(fen).get('c8').type === 'b'); check('note: h3 prophylaxis has a bishop to prevent', !bad, { fen, san: mv.san, note }); }
  if (/aims at f[27], which only the king defends/.test(note)) { const t = mover === 'w' ? 'f7' : 'f2'; check('note: "only the king defends" is true', after.attackers(t, enemy).every((s) => after.get(s).type === 'k'), { fen, san: mv.san, note }); }
  if (/^Opens the diagonal for the/.test(note)) check('note: opens diagonal for a piece that is there', (() => { const f = mv.from[0]; const sq = (f === 'e' ? 'f' : 'c') + (mover === 'w' ? '1' : '8'); const p = after.get(sq); return !!p && p.type === 'b' && p.color === mover; })(), { fen, san: mv.san, note });
  if (/^Prepares the fianchetto/.test(note)) check('note: fianchetto bishop still at home', (() => { const sq = 'f' + (mover === 'w' ? '1' : '8'); const sq2 = 'g' + (mover === 'w' ? '1' : '8'); const p = after.get(mv.to === 'g3' || mv.to === 'g6' ? 'f' + (mover === 'w' ? '1' : '8') : sq); return !!p && p.type === 'b'; })(), { fen, san: mv.san, note });
}
const before = (fen) => new Chess(fen);

function auditThreats(fen) {
  const ch = new Chess(fen); if (ch.isGameOver()) return;
  for (const color of ['w', 'b']) {
    let th, hang;
    try { th = threatsAgainst(fen, color); hang = hangingPieces(fen, color); } catch (e) { check('crash:threats', false, { fen, err: String(e) }); continue; }
    for (const t of th) {
      let m;
      if (t.kind === 'material' && (m = /would win your (\w+) on (\w\d)/.exec(t.text))) check('threat: "would win" is true', gainFor(fen, m[2], opp(color)) > 0, { fen, text: t.text, gain: gainFor(fen, m[2], opp(color)) });
      if (t.kind === 'mate') { const c = new Chess(flipTurn(fen, opp(color))); let ok = false; try { const mm = c.move(t.san); ok = c.isCheckmate(); } catch (e) { ok = false; } check('threat: mate is really mate', ok, { fen, text: t.text }); }
    }
    for (const hp of hang) check('hanging: capture really wins material', gainFor(fen, hp.square, opp(color)) > 0, { fen, square: hp.square, type: hp.type, gain: gainFor(fen, hp.square, opp(color)) });
  }
}

function* positions() {
  // 1. every move of every opening line (sampled), 2. master games, 3. random play-outs
  let n = 0;
  const STEP = +(process.env.OPEN_STEP || 14);
  for (const c of OPENINGS) for (let i = 0; i < c.lines.length; i += STEP) {
    const ch = new Chess();
    for (const mv of parseLine(c.lines[i].moves)) { const fen = ch.fen(); let m; try { m = ch.move(mv.san); } catch (e) { break; } yield { fen, mv: m, src: 'opening' }; n++; }
  }
  for (const g of Object.values(MASTER_GAMES)) { const ch = new Chess(); for (const san of g.moves.split(' ')) { const fen = ch.fen(); let m; try { m = ch.move(san); } catch (e) { break; } yield { fen, mv: m, src: 'master' }; } }
  const games = +(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 120);
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let g = 0; g < games; g++) {
    const ch = new Chess();
    for (let ply = 0; ply < 70 && !ch.isGameOver(); ply++) {
      const ms = ch.moves({ verbose: true });
      // random but capture- and check-hungry so tactics occur
      const pri = ms.filter((m) => m.captured || m.san.includes('+')); const m = rnd() < 0.55 && pri.length ? pri[Math.floor(rnd() * pri.length)] : ms[Math.floor(rnd() * ms.length)];
      const fen = ch.fen(); const mm = ch.move(m); yield { fen, mv: mm, src: 'random' };
    }
  }
}

let total = 0; const t0 = Date.now();
for (const { fen, mv, src } of positions()) {
  total++;
  const uci = mv.from + mv.to + (mv.promotion || '');
  auditInsight(fen, mv, uci);
  auditOpeningNote(fen, mv);
  if (total % 3 === 0) auditThreats(fen);
}
console.log(`audited ${total} moves in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${[...checks.values()].reduce((a, b) => a + b, 0)} claims checked`);
let bad = 0;
for (const [k, n] of [...checks.entries()].sort()) { const f = (fails.get(k) || []).length; bad += f; console.log(`${f ? '✗' : '✓'} ${k}: ${n - f}/${n}`); }
for (const [k, list] of fails) { console.log(`\n--- ${k}: ${list.length} failures`); for (const x of list.slice(0, show)) console.log(JSON.stringify(x)); }
process.exitCode = bad ? 1 : 0;
