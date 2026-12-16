import test from 'node:test';
import assert from 'node:assert/strict';
import { allPuzzles, addPack, nextLevel, choosePuzzle, MIN_LEVEL, MAX_LEVEL } from '../js/puzzlelevel.js';
import fs from 'node:fs';

test('built-in puzzles no longer share a few flat ratings', () => {
  const counts = {};
  for (const p of allPuzzles()) counts[p.r] = (counts[p.r] || 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) < 60);
});

test('the level climbs on clean solves and drops on misses, inside its limits', () => {
  assert.ok(nextLevel(800, { clean: true, seconds: 5 }) > nextLevel(800, { clean: true, seconds: 40 }));
  assert.ok(nextLevel(800, { clean: false }) < 800);
  assert.equal(nextLevel(MIN_LEVEL, { clean: false }), MIN_LEVEL);
  assert.equal(nextLevel(MAX_LEVEL, { clean: true, seconds: 1 }), MAX_LEVEL);
});

test('a run of solves reaches puzzles that match each new level', () => {
  addPack(JSON.parse(fs.readFileSync(new URL('../data/puzzle-pack.json', import.meta.url))).puzzles);
  const pool = allPuzzles(), seen = {};
  let level = 800, streak = 0;
  for (let i = 0; i < 20; i++) {
    const p = choosePuzzle(pool, level, seen);
    assert.ok(Math.abs(p.r - level) <= 150, `asked ${level}, got ${p.r}`);
    seen[p.id] = { t: i };
    level = nextLevel(level, { clean: true, seconds: 8, streak: ++streak });
  }
  assert.ok(level > 2000);
});
