import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyThink, recordThink, weakestStep, patternText, pickPosition, threatIsReal, threatOptions, gradeThreat, plansThatFit, gradeCandidates, gradeChoice, choiceWords, stepRates } from '../js/thinking.js';
import { TRAINBANK } from '../js/data/trainbank.js';
import { passFen } from '../js/talklogic.js';

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('thinking: the record finds the step that costs the most points', () => {
  let t = emptyThink();
  assert.equal(weakestStep(t), null);
  assert.deepEqual(patternText(t), []);
  for (let i = 0; i < 6; i++) t = recordThink(t, { threat: i < 2, plan: true, candidates: i % 2 === 0, choice: true }, { id: `p${i}` });
  assert.equal(t.n, 6);
  assert.equal(t.steps.threat.n, 6);
  assert.equal(t.steps.threat.ok, 2);
  assert.equal(weakestStep(t), 'threat');
  const words = patternText(t).join(' ');
  assert.match(words, /Threat check is where most of your points go: right in 2 of your last 6/);
  assert.match(words, /Solid so far: plan, choice/);
  assert.ok(t.seen.p5);
});

test('thinking: ungraded steps do not count, and a good record has no weak step', () => {
  let t = emptyThink();
  for (let i = 0; i < 5; i++) t = recordThink(t, { threat: null, plan: true, candidates: true, choice: true });
  assert.equal(stepRates(t).threat.n, 0);
  assert.equal(weakestStep(t), null);
});

test('thinking: positions come from your own middlegame mistakes first, then the bank near your rating', () => {
  const mine = [
    { id: 'm1', gameId: 'g1', fen: 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 9', best: 'c4d5', played: 'a2a3', san: 'a3', phase: 'middlegame', moveNo: 9 },
    { id: 'm2', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', best: 'e2e4', played: 'a2a3', phase: 'opening' },
  ];
  const p = pickPosition({ mistakes: mine, bank: TRAINBANK, rating: 1300, rand: seq([0.1, 0]) });
  assert.equal(p.id, 'own:m1');
  assert.equal(p.own, true);
  assert.equal(p.color, 'w');
  assert.match(p.source, /your games, move 9/);
  const b = pickPosition({ mistakes: mine, bank: TRAINBANK, rating: 1300, rand: seq([0.9, 0]) });
  assert.equal(b.own, false);
  assert.ok(b.id.startsWith('bank:'));
  const raw = TRAINBANK.find((x) => x.f === b.fen);
  assert.ok(raw && raw.c !== 'endgame', 'no endgames in the middlegame trainer');
  // with nothing of your own, the bank is used; with nothing at all, null
  assert.ok(pickPosition({ mistakes: [], bank: TRAINBANK, rating: 1300, rand: seq([0.1, 0.3]) }));
  assert.equal(pickPosition({ mistakes: [], bank: [] }), null);
});

test('thinking: a weak threat check brings defence and tactics positions', () => {
  const p = pickPosition({ mistakes: [], bank: TRAINBANK, rating: 1300, weak: 'threat', rand: seq([0.5, 0.2]) });
  const raw = TRAINBANK.find((x) => x.f === p.fen);
  assert.ok(['defence', 'tactics'].includes(raw.c) || ['defence', 'tactics'].includes(raw.m), `${raw.c}/${raw.m}`);
});

test('thinking: threat grading', () => {
  assert.equal(threatIsReal({ cp: 30 }, { cp: 30 }, 'w'), false);
  assert.equal(threatIsReal({ cp: 30 }, { cp: -400 }, 'w'), true);
  assert.equal(threatIsReal({ cp: -30 }, { cp: 400 }, 'b'), true);
  // White to move; if Black could move, ...Qxf2 would be mate-ish: the options include it and "Nothing serious"
  const fen = 'r1b1k1nr/pppp1ppp/2n5/2b1p3/2B1P2q/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
  const pf = passFen(fen);
  const opts = threatOptions(pf, 'h4f2', seq([0.3, 0.7, 0.1, 0.5]));
  assert.ok(opts.some((o) => o.uci === 'h4f2'));
  assert.equal(opts[opts.length - 1].uci, 'none');
  assert.ok(opts.length >= 3 && opts.length <= 4);
  assert.equal(new Set(opts.map((o) => o.uci)).size, opts.length);
  assert.equal(gradeThreat('h4f2', 'h4f2'), true);
  assert.equal(gradeThreat('none', 'h4f2'), false);
  assert.equal(gradeThreat('none', null), true);
  assert.equal(gradeThreat('c5f2', null), false);
});

test('thinking: plans, candidates and the final choice', () => {
  const plans = [{ id: 'center' }, { id: 'rooks' }];
  const fit = plansThatFit(plans, ['d2d4'], (p) => (p.id === 'center' ? ['d2d4', 'c2c4'] : [{ from: 'a1', to: 'd1' }]));
  assert.deepEqual(fit.fits, ['center']);
  assert.equal(plansThatFit(plans, ['h2h4'], () => []).none, true);
  assert.deepEqual(gradeCandidates([{ uci: 'a', loss: 9 }, { uci: 'b', loss: 1.5 }]), { found: true, best: { uci: 'b', loss: 1.5 } });
  assert.equal(gradeCandidates([{ uci: 'a', loss: 12 }]).found, false);
  assert.equal(gradeCandidates([]).found, false);
  assert.equal(gradeChoice(3), true);
  assert.equal(gradeChoice(20), false);
  assert.equal(choiceWords(1).tone, 'good');
  assert.equal(choiceWords(30).tone, 'bad');
});
