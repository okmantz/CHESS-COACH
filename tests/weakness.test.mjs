import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { logSkill, weakSpots, addRetry, gradeRetry, dueRetries, BOXES } from '../js/weakness.js';
import { moveKind, diagnose, checkMove, compareCandidates } from '../js/calclogic.js';
import { nodeEngine } from '../scripts/node-engine.mjs';

test('weakness: the skills you keep missing come first, and improving removes them', () => {
  const s = {};
  for (let i = 0; i < 6; i++) logSkill(s, 'reply-capture', false);
  for (let i = 0; i < 6; i++) logSkill(s, 'choice', true);
  assert.equal(weakSpots(s)[0].id, 'reply-capture');
  assert.ok(!weakSpots(s).some((x) => x.id === 'choice'));
  for (let i = 0; i < 12; i++) logSkill(s, 'reply-capture', true);
  assert.deepEqual(weakSpots(s), []);
});

test('weakness: a missed position comes back until it has been solved several times', () => {
  const s = {}, t0 = 1000;
  addRetry(s, { fen: 'x', best: 'e2e4' }, t0);
  addRetry(s, { fen: 'x', best: 'e2e4' }, t0);
  assert.equal(dueRetries(s, t0).length, 1);
  gradeRetry(s, 'x', true, t0);
  assert.equal(dueRetries(s, t0).length, 0);
  assert.equal(dueRetries(s, t0 + 2 * 86400000).length, 1);
  gradeRetry(s, 'x', false, t0);
  assert.equal(dueRetries(s, t0).length, 1);
  for (let i = 0; i < BOXES.length; i++) gradeRetry(s, 'x', true, t0);
  assert.equal(s.retry.length, 0);
});

test('calc: move kinds and why the best move was missed', () => {
  const c = new Chess(); for (const m of ['e4', 'e5', 'Bc4', 'Nc6']) c.move(m);
  assert.equal(moveKind(c.fen(), 'c4f7'), 'check');
  assert.equal(moveKind(c.fen(), 'g1f3'), 'quiet'); // it looks at e5, but e5 is defended: nothing is threatened
});

test('calc: diagnosis separates choosing badly from never seeing the move', () => {
  const rows = [{ uci: 'd2d4', ok: true, loss: 0 }, { uci: 'g1f3', ok: false, loss: 12 }];
  const fen = new Chess().fen();
  assert.equal(diagnose(fen, rows, 'd2d4', ['d2d4']).type, 'right');
  assert.equal(diagnose(fen, rows, 'g1f3', ['g1f3', 'd2d4']).type, 'chose');
  const u = diagnose(fen, rows, 'g1f3', ['g1f3']);
  assert.equal(u.type, 'unseen'); assert.equal(u.kind, 'quiet');
});

test('calc: the engine accepts the best reply and rejects a blunder, candidates compared in one search', async () => {
  const e = nodeEngine();
  try {
    await e.init();
    const c = new Chess(); for (const m of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6']) c.move(m);
    const good = await checkMove(e, c.fen(), 'h5f7', { depth: 10, movetime: 800 });
    assert.ok(good.ok && good.loss === 0);
    const bad = await checkMove(e, c.fen(), 'h5h4', { depth: 10, movetime: 800 });
    assert.ok(!bad.ok && bad.best === 'h5f7');
    const rows = await compareCandidates(e, c.fen(), ['h5h4', 'c4f7'], { depth: 10, movetime: 800 });
    assert.equal(rows[0].uci, 'h5f7');
    assert.equal(rows.length, 3);
    assert.equal(rows.filter((r) => r.mine).length, 2);
  } finally { e.terminate(); }
});
