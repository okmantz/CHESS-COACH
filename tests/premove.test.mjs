import test from 'node:test';
import assert from 'node:assert/strict';
import { premoveTargets, applyPremoves } from '../js/premove.js';

test('premove targets ignore blockers, so recaptures can be lined up', () => {
  const map = { a1: 'wr', a2: 'wp', e1: 'wk', h1: 'wr' };
  assert.ok(premoveTargets(map, 'a1').includes('a8'));
  assert.ok(premoveTargets(map, 'a1').includes('a2'));
  assert.deepEqual(premoveTargets(map, 'a2').sort(), ['a3', 'a4', 'b3']);
  assert.ok(premoveTargets(map, 'e1').includes('g1'));
  assert.ok(premoveTargets(map, 'e1').includes('c1'), 'queen-side castling while the a1 rook is home');
  assert.deepEqual(premoveTargets(map, 'd4'), []);
});

test('queued premoves are drawn: castling brings the rook, pawns promote', () => {
  const next = applyPremoves({ e1: 'wk', h1: 'wr', b7: 'wp' }, [{ from: 'e1', to: 'g1' }, { from: 'b7', to: 'b8' }]);
  assert.deepEqual(next, { g1: 'wk', f1: 'wr', b8: 'wq' });
});
