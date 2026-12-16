import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeMoves, judgeWords, readFits, gradeOf } from '../js/deepjudge.js';
import { nodeEngine } from '../scripts/node-engine.mjs';

// the position where the trainer used to call a move more than a pawn worse "just as good"
const FEN = 'r1r3k1/pp1b1pbp/4pnp1/4R3/Pq1B4/6PP/NPP2PB1/R2Q2K1 b - - 1 16';

test('grades: a pawn gap is never "just as good"', () => {
  assert.equal(gradeOf(0, 0, true), 'best');
  assert.equal(gradeOf(2, 20, false), 'equal');
  assert.notEqual(gradeOf(2, 80, false), 'equal');
});

test('words and reads agree about where the borders are', () => {
  assert.match(judgeWords({ cp: 30 }, 'b'), /about level/);
  assert.equal(readFits({ cp: 30 }, 'b', 'level'), true);
  assert.equal(readFits({ cp: 30 }, 'b', 'bad'), false);
  assert.equal(readFits({ cp: -300 }, 'b', 'good'), true);
  assert.equal(readFits({ cp: -65 }, 'b', 'good'), true);
  assert.equal(readFits({ cp: -65 }, 'b', 'level'), true);
  assert.equal(readFits({ mate: -3 }, 'b', 'good'), true);
});

test('the screenshot position: Qd6 is best, Qe7 and Qxa4 are clearly worse', { timeout: 120000 }, async () => {
  const e = await nodeEngine();
  try {
    const rows = await judgeMoves(e, FEN, ['b4a4', 'b4e7']);
    assert.equal(rows[0].uci, 'b4d6');
    for (const u of ['b4a4', 'b4e7']) {
      const r = rows.find((x) => x.uci === u);
      assert.equal(r.ok, false, u);
      assert.ok(r.gap >= 40, `${u} gap ${r.gap}`);
      assert.ok(r.pv.length > 1, 'their reply is known');
    }
  } finally { e.terminate(); }
});

test('a mating move is found and rated as mate', { timeout: 60000 }, async () => {
  const e = await nodeEngine();
  try {
    const rows = await judgeMoves(e, '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ['d1d7']);
    assert.equal(rows[0].uci, 'd1d8');
    assert.deepEqual(rows[0].eval, { mate: 1 });
    assert.equal(rows.find((r) => r.uci === 'd1d7').ok, false);
  } finally { e.terminate(); }
});
