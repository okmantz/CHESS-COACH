// Guards against the freeze on Learn > Fundamentals: analysing saved mistakes must never block the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import * as P from '../js/fundplan.js';

test('verbose moves still carry san, before and after when read, spread or saved', () => {
  const c = new Chess();
  c.move('e4'); c.move('e5'); c.move('Nf3');
  const list = c.moves({ verbose: true });
  c.move('Nc6'); // reading later must still describe the position the move came from
  const m = list.find((x) => x.from === 'b8' && x.to === 'c6');
  assert.equal(m.san, 'Nc6');
  assert.equal(m.after, c.fen());
  const copy = JSON.parse(JSON.stringify({ ...m }));
  for (const k of ['san', 'before', 'after', 'lan', 'flags']) assert.ok(copy[k], k);
});

test('saved mistakes are analysed in slices and remembered', async () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
  const state = { mistakes: [{ fen, played: 'g8f6', best: 'g7g6' }] };
  assert.equal(P.pendingMistakes(state).length, 1);
  assert.deepEqual(P.gameEvidence(state, { cachedOnly: true }), {});
  assert.equal(await P.studyMistakes(state), true);
  assert.equal(P.pendingMistakes(state).length, 0);
  assert.deepEqual(P.gameEvidence(state, { cachedOnly: true }), P.gameEvidence(state));
});

test('leaving the screen stops the background analysis', async () => {
  const state = { mistakes: [{ fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', played: 'e2e3', best: 'e2e4' }] };
  assert.equal(await P.studyMistakes(state, { shouldStop: () => true }), false);
  assert.equal(P.pendingMistakes(state).length, 1);
});
