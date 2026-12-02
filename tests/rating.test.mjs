import test from 'node:test';
import assert from 'node:assert/strict';
import { updateRating, gainFactor } from '../js/rating.js';

const up = (r, opp, score) => updateRating(r, 40, opp, score);

test('rating: beating a much weaker bot earns nothing, losing to it still costs', () => {
  assert.equal(gainFactor(1200, 800), 0);
  const win = up(1200, 800, 1);
  assert.ok(Math.abs(win.delta) < 0.5, `win delta ${win.delta}`);
  const loss = up(1200, 800, 0);
  assert.ok(loss.delta < -10, `loss delta ${loss.delta}`);
});

test('rating: a fair opponent still moves the rating normally', () => {
  assert.equal(gainFactor(1200, 1200), 1);
  assert.ok(up(1200, 1200, 1).delta > 8);
  assert.ok(up(1200, 1500, 1).delta > up(1200, 1200, 1).delta);
});

test('rating: the gain fades smoothly between 100 and 250 points of gap', () => {
  const f = [100, 150, 200, 250].map((g) => gainFactor(1200, 1200 - g));
  assert.equal(f[0], 1); assert.equal(f[3], 0);
  assert.ok(f[0] > f[1] && f[1] > f[2] && f[2] > f[3]);
});
