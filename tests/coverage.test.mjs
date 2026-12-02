import test from 'node:test';
import assert from 'node:assert/strict';
import { OPENINGS } from '../js/data/openings.js';
import { TRACKS, mappedCourseIds, groupProgress } from '../js/data/coverage.js';

test('coverage map: every referenced course exists', () => {
  const ids = new Set(OPENINGS.map((c) => c.id));
  for (const id of mappedCourseIds()) assert.ok(ids.has(id), `unknown course ${id}`);
});

test('coverage map: every group has at least one main course', () => {
  for (const t of TRACKS) for (const g of t.groups) assert.ok(g.main.length > 0, `${t.id}/${g.name}`);
});

test('coverage map: group progress counts the best main course plus every required companion', () => {
  const g = { main: ['a', 'b'], also: ['c'] };
  assert.equal(groupProgress(g, (id) => ({ a: 1, b: 0, c: 0 }[id])), 0.5);
  assert.equal(groupProgress(g, (id) => ({ a: 0.4, b: 1, c: 1 }[id])), 1);
});
