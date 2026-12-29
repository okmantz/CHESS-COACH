import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import * as F from '../js/fundcoach.js';
import * as P from '../js/fundplan.js';
import { UNITS, CONCEPTS, conceptById, unitById, kindOf } from '../js/data/fundamentals.js';
import { FUND_BANK } from '../js/data/fundbank.js';

test('course: five units, unique ids, every concept complete', () => {
  assert.equal(UNITS.length, 5);
  const ids = new Set();
  for (const c of CONCEPTS) {
    assert.ok(unitById(c.unit), c.id);
    assert.ok(!ids.has(c.id) && !unitById(c.id), `id clash ${c.id}`);
    ids.add(c.id);
    assert.ok(c.idea && c.trap && c.habit && c.steps.length >= 2, c.id);
    if (c.tap) assert.ok(F.TAP_TESTS[c.tap], c.id);
    else if (c.choice) assert.ok(F.CHOICE_TESTS[c.choice], c.id);
    else assert.ok(F.MOVE_TESTS[c.move], c.id);
  }
  for (const u of UNITS) assert.match(u.video, /youtube\.com\/watch\?v=/);
});

test('bank: enough positions per concept and every one is answerable', () => {
  for (const c of CONCEPTS) {
    const items = FUND_BANK[c.id] || [];
    assert.ok(items.length >= 8, `${c.id} has only ${items.length}`);
    for (const item of items) {
      const chess = new Chess(item.f);            // throws on a bad FEN
      if (kindOf(c) === 'tap') {
        const ans = F.TAP_TESTS[c.tap].answers(item.f);
        assert.ok(ans.length, `${c.id} ${item.f}`);
        for (const s of ans) assert.ok(F.TAP_TESTS[c.tap].why(item.f, s).length > 10);
      } else if (kindOf(c) === 'choice') {
        const q = F.CHOICE_TESTS[c.choice](item.f, item);
        assert.equal(q.options.filter((o) => o.correct).length, 1, `${c.id} ${item.f}`);
        for (const o of q.options) assert.ok(o.why.length > 10, `${c.id} ${item.f}`);
      } else {
        assert.ok(item.a.includes(item.b), c.id);
        for (const u of item.a) {
          assert.ok(F.play(item.f, u), `${c.id} illegal ${u} ${item.f}`);
          assert.ok(F.MOVE_TESTS[c.move](item.f, u, item).ok, `${c.id} ${u} ${item.f}`);
        }
        assert.ok(chess.moves().length > 1);
      }
    }
  }
});

test('board facts: loose, hanging, pawn weaknesses, chain base', () => {
  const fen = '4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 1';
  assert.deepEqual(F.undefended(fen, 'b'), ['d5']);
  assert.deepEqual(F.hanging(fen, 'b'), ['d5']);
  const pf = F.pawnFacts('4k3/8/8/8/8/P1P5/P7/4K3 w - - 0 1', 'w');
  assert.deepEqual(pf.doubled, ['a2', 'a3']);
  assert.ok(pf.isolated.includes('c3'));
  assert.deepEqual(F.chainBases('4k3/8/8/3pP3/2pP4/2P5/8/4K3 b - - 0 1', 'w'), ['c3']);
});

test('feedback: a right move and a wrong move both get a full explanation', () => {
  const fen = '4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 1';
  const concept = conceptById('take');
  const good = F.explainMove({ fen, uci: 'd2d5', concept, item: { a: ['d2d5'], b: 'd2d5' } });
  assert.equal(good.verdict, 'right');
  assert.match(good.lead, /wins the knight/);
  assert.ok(good.facts.length);
  const bad = F.explainMove({ fen, uci: 'd2a2', concept, item: { a: ['d2d5'], b: 'd2d5' } });
  assert.equal(bad.ok, false);
  assert.match(bad.lead, /takes nothing/);
  assert.equal(bad.better.san, 'Rxd5');
});

test('mastery: test passed once, then again on a later day; a failed review takes it away', () => {
  const s = {};
  const t0 = new Date(2026, 0, 10, 12).getTime(), day = 86400000;
  assert.equal(P.levelOf(s, 'spot'), 0);
  for (let i = 0; i < 8; i++) P.answer(s, 'spot', { f: `${i} w` }, true, { now: t0 });
  assert.equal(P.levelOf(s, 'spot'), 2);
  assert.equal(P.finishTest(s, 'spot', 7, 10, t0), 'failed');
  assert.equal(P.finishTest(s, 'spot', 9, 10, t0), 'passed');
  assert.equal(P.finishTest(s, 'spot', 9, 10, t0 + 1000), 'passed');
  assert.equal(P.levelOf(s, 'spot'), 3);
  assert.equal(P.reviewDue(s, t0 + 2 * day).length, 1);
  assert.equal(P.finishTest(s, 'spot', 10, 10, t0 + 2 * day), 'mastered');
  assert.equal(P.levelOf(s, 'spot'), 4);
  assert.equal(P.finishTest(s, 'spot', 2, 10, t0 + 9 * day), 'lapsed');
  assert.ok(P.levelOf(s, 'spot') < 3);
});

test('tailoring: missed positions come back first and game mistakes steer practice', () => {
  const s = { mistakes: [] };
  const items = Array.from({ length: 12 }, (_, i) => ({ f: `pos${i} w`, d: 2 }));
  P.answer(s, 'take', items[4], false, { now: 1000 });
  assert.equal(P.pickPositions(s, 'take', items, 3, { now: 1000 + 3600000 })[0], items[4]);
  s.mistakes = Array.from({ length: 4 }, () => ({ fen: '4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 30', played: 'd2a2', best: 'd2d5' }));
  const ev = P.gameEvidence(s);
  assert.equal(ev.take, 4);
  assert.equal(P.needScores(s, ev)[0].id, 'take');
  assert.ok(P.smartMix(s, 10, { rand: () => 0.01 }).length === 10);
  assert.ok(P.nextStep(s));
});
