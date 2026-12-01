import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { MASTERCLASS } from '../js/data/masterclass.js';

const tryMove = (c, m) => /^[a-h][1-8][a-h][1-8]/.test(m) ? c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }) : c.move(m);

test('masterclass: every step has a legal position and legal answers', () => {
  assert.ok(MASTERCLASS.length >= 8);
  for (const l of MASTERCLASS) {
    assert.ok(l.id && l.name && l.summary && l.steps.length >= 4, l.id);
    for (const [i, st] of l.steps.entries()) {
      const where = `${l.id} step ${i + 1}`;
      if (st.t === 'puzzles') continue;
      if (st.fen) assert.doesNotThrow(() => new Chess(st.fen), where);
      if (st.t === 'move') {
        const c = new Chess(st.fen);
        const seq = st.line || st.answer;
        assert.ok(seq && seq.length, where);
        for (const m of seq) assert.doesNotThrow(() => tryMove(c, m), `${where}: ${m}`);
        if (st.line && st.line.at(-1).endsWith('#')) assert.ok(c.isCheckmate(), where + ' should end in mate');
      }
      if (st.t === 'say' && st.play) { const c = new Chess(st.fen); for (const m of st.play) assert.doesNotThrow(() => c.move(m), `${where}: ${m}`); }
      if (st.t === 'quiz') { assert.ok(st.options[st.correct], where); }
      if (st.t === 'tap') { const c = new Chess(st.fen); for (const a of st.answer) assert.ok(c.get(a), `${where} tap ${a}`); }
    }
  }
});
