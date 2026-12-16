// Study order for openings, the CCTA scan, grandmaster rules and data, and the move explanations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { OPENINGS, courseById, parseLine } from '../js/data/openings.js';
import { CONFIG } from '../scripts/repertoire/config.mjs';
import { THEORY } from '../js/data/openingorder.js';
import { studyPlan } from '../js/openingorder.js';
import { checksIn, capturesIn, threatsIn, leastActive, grade, moveUses } from '../js/ccta.js';
import { MASTERS } from '../js/data/masters.js';
import { MASTER_GAMES, EXTRA_GAMES, gamesOf } from '../js/data/mastergames.js';
import { CHECKS, checkMove, styleScore } from '../js/masterrules.js';
import { temptingMoves, narrateLine, payoff, alternativesTo, bestLine, defencesTo } from '../js/explain.js';
import { nodeEngine } from '../scripts/node-engine.mjs';

const sans = (l) => parseLine(l.moves).map((x) => x.san);
const play = (list) => { const c = new Chess(); for (const s of list) c.move(s); return c; };

test('every opening course teaches its own opening', () => {
  for (const c of OPENINGS) {
    const premise = CONFIG[c.id] && CONFIG[c.id].premise;
    if (!premise) continue;
    const need = premise.split(' ');
    for (const l of c.lines) assert.deepEqual(sans(l).slice(0, need.length), need, `${c.id}: ${l.name}`);
  }
});

test('study order: every line exactly once, main line first, theory is legal', () => {
  for (const c of OPENINGS) {
    assert.ok(THEORY[c.id], `no study order for ${c.id}`);
    for (const t of THEORY[c.id]) play(t.split(' '));
    const p = studyPlan(c);
    assert.equal(p.sequence.length, c.lines.length, c.id);
    assert.equal(new Set(p.sequence).size, c.lines.length, c.id);
    assert.equal(p.sequence[0], p.main);
    assert.equal(p.tierOf(p.main), 1);
    for (const i of p.tiers[1]) assert.ok(p.branch(i), `${c.id}: key line ${i} says where it branches`);
  }
  const it = courseById('italian');
  assert.equal(sans(it.lines[studyPlan(it).main]).slice(0, 8).join(' '), 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6');
});

test('CCTA finds checks, captures, threats and the idle piece', () => {
  // after 1.e4 e5 2.Qh5 Nc6 3.Bc4 Black must see the mate threat on f7
  const fen = play(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4']).fen();
  assert.ok(threatsIn(fen).mate, 'mate threat seen');
  const white = play(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6']).fen();
  assert.ok(checksIn(white).some((m) => m.san === 'Qxf7#' && m.mate));
  const cap = capturesIn(white);
  assert.ok(cap.some((m) => m.san === 'Qxf7#'));
  assert.ok(cap.some((m) => m.san === 'Qxe5+'));
  assert.deepEqual(leastActive(new Chess().fen()).squares.sort(), ['b1', 'c1', 'f1', 'g1']);
  assert.deepEqual(grade(['a', 'b'], ['b', 'c']), { hit: ['b'], missed: ['c'], extra: ['a'] });
  assert.ok(moveUses(new Chess().fen(), 'g1f3').includes('Activate'));
});

test('grandmasters: unique profiles, real rules, real courses, legal games', () => {
  assert.equal(new Set(MASTERS.map((m) => m.id)).size, MASTERS.length);
  assert.equal(MASTERS.filter((m) => m.group === 'World champions').length, 18);
  for (const m of MASTERS) {
    assert.ok(m.rules.length >= 4, m.id);
    for (const r of m.rules) assert.ok(CHECKS[r.check], `${m.id}: ${r.check}`);
    for (const id of m.courses) assert.ok(courseById(id), `${m.id}: ${id}`);
    const g = MASTER_GAMES[m.id];
    if (!g) { assert.equal(m.id, 'gukesh'); continue; }
    play(g.moves.split(' '));
    // run every rule over the whole game: none may throw
    const c = new Chess();
    for (const [k, s] of g.moves.split(' ').entries()) {
      const before = c.fen(); const mv = c.move(s);
      if (k % 5) continue;
      const res = checkMove(before, mv.from + mv.to + (mv.promotion || ''), m.rules.map((r) => r.check));
      assert.equal(res.length, m.rules.length);
    }
  }
});

test('every extra grandmaster game replays legally and ends as recorded', () => {
  for (const [id, list] of Object.entries(EXTRA_GAMES)) {
    assert.ok(MASTERS.some((m) => m.id === id), id);
    assert.equal(gamesOf(id).length, list.length + (MASTER_GAMES[id] ? 1 : 0));
    for (const g of list) {
      const c = play(g.moves.split(' '));
      assert.deepEqual(c.history(), g.moves.split(' '), `${g.white} - ${g.black}`);
      if (c.isCheckmate()) assert.equal(g.result, c.turn() === 'w' ? '0-1' : '1-0');
    }
  }
});

test('rule checks say what they should', () => {
  const start = new Chess().fen();
  assert.equal(checkMove(start, 'g1f3', ['develop'])[0].status, 'yes');
  // an even pawn trade releases the tension
  const f = play(['e4', 'd5']).fen();
  assert.equal(checkMove(f, 'e4d5', ['tension'])[0].status, 'no');
  assert.equal(checkMove(f, 'b1c3', ['tension'])[0].status, 'yes');
  assert.equal(styleScore([{ status: 'yes' }, { status: 'no' }, { status: null }]), 50);
});

test('explanations: tempting moves, line narration and engine-checked alternatives', async () => {
  // Scholar's mate position: Qxf7# is best; grabbing on e5 or checking with the bishop are the temptations
  const fen = play(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6']).fen();
  const t = temptingMoves(fen, 'h5f7');
  assert.ok(t.some((m) => m.san.startsWith('Bxf7')) && t.some((m) => m.san.startsWith('Qxe5')));
  assert.ok(!t.some((m) => m.uci === 'h5f7'));
  assert.equal(narrateLine(fen, ['h5f7'])[0].san, 'Qxf7#');
  assert.match(payoff(fen, ['h5f7']), /checkmate/);
  const engine = nodeEngine();
  try {
    const best = await bestLine(engine, fen, { known: ['h5f7'] });
    const { worse } = await alternativesTo(engine, fen, best, { max: 2 });
    assert.ok(worse.length >= 1, 'a mate in one makes the other temptations worse');
    for (const w of worse) assert.ok(w.verdict.length > 10 && w.pv.length);
    assert.deepEqual(await defencesTo(engine, fen, 'h5f7'), [], 'no defence to mate');
  } finally { engine.terminate(); }
});
