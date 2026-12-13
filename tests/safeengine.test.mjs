import test from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout, fallbackMove } from '../js/safeengine.js';
import { Chess } from '../vendor/chess.js';

test('withTimeout passes a fast result through', async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 50), 7);
});

test('withTimeout rejects a promise that never settles', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'search'), /search took too long/);
});

test('fallbackMove finds mate in one', () => {
  // back-rank mate: Re8#
  const fen = '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1';
  assert.equal(fallbackMove(fen, () => 0), 'e1e8');
});

test('fallbackMove takes a free queen and does not hang its own pieces', () => {
  const fen = '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1';
  assert.equal(fallbackMove(fen, () => 0), 'd2d5');
});

test('fallbackMove always returns a legal move, and null when there is none', () => {
  const fens = ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', '8/8/8/4k3/8/8/4P3/4K3 b - - 0 1', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'];
  for (const f of fens) {
    const u = fallbackMove(f);
    const c = new Chess(f);
    if (!c.moves().length) { assert.equal(u, null); continue; }
    assert.ok(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), `${u} legal in ${f}`);
  }
});
