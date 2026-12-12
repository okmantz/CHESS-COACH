import test from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';
import { analyze, recordMiss, result, noteTraining, shakyLines } from '../js/adapt.js';
import { buildToday } from '../js/brain.js';
import { recordAttempt, keysOf } from '../js/myrep.js';
import { courseById } from '../js/data/openings.js';

store.load();
const today = () => buildToday(store.get(), { date: store.today() });
const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('a wrong move in a drill becomes a position to train, once', () => {
  const m = { source: 'gym', fen: FEN, best: 'e2e4', played: 'a2a3', san: 'a3', bestSan: 'e4' };
  recordMiss(m); recordMiss(m);
  assert.equal(store.get().mistakes.length, 1);
  assert.ok(today().some((s) => s.kind === 'mistake'));
});

test('a weak area reaches Today with a link that trains it, and leaves once you fix it', () => {
  const meta = { label: 'Spot the threat drills', href: '#/learn/middlegames/gym?kind=threat' };
  for (let i = 0; i < 3; i++) result('gym:threat', false, meta);
  let step = today().find((s) => s.id === 'fix:gym:threat');
  assert.equal(step.href, meta.href);
  assert.equal(step.done, false);
  for (let i = 0; i < 4; i++) noteTraining('gym:threat');
  assert.equal(today().find((s) => s.id === 'fix:gym:threat').done, true);
  result('gym:threat', true, meta); result('gym:threat', true, meta);
  assert.ok(!today().some((s) => s.id === 'fix:gym:threat'), 'two right in a row clears it');
});

test('puzzle themes you miss are picked up', () => {
  for (let i = 0; i < 4; i++) store.recordPuzzle(['pin'], false, `p${i}`, 1000);
  assert.ok(analyze(store.get()).weak.some((w) => w.id === 'puzzle:pin' && w.href.includes('theme=pin')));
});

test('opening lines you keep missing are drilled from memory', () => {
  const c = courseById('italian');
  const { keys } = keysOf(c);
  recordAttempt(c.id, keys[0], 'slips');
  assert.equal(shakyLines(store.get()).length, 1);
  const w = analyze(store.get()).weak.find((x) => x.id === 'openings');
  assert.ok(w.href.startsWith('#/repertoire/drill') && w.href.includes('from=today'));
  recordAttempt(c.id, keys[0], 'clean'); recordAttempt(c.id, keys[0], 'clean');
  assert.equal(shakyLines(store.get()).length, 0);
});

test('Today stays short and always ends with a real game', () => {
  const steps = today();
  assert.ok(steps.length <= 5);
  assert.equal(steps[steps.length - 1].kind, 'play');
});
