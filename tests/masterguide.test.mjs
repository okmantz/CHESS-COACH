import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { MASTERS } from '../js/data/masters.js';
import { MASTER_GAMES } from '../js/data/mastergames.js';
import { briefing, hintLadder, explainReveal, explainWrong, explainReply } from '../js/learn/masterguide.js';

const GENERIC = /pawn move to|cannot go back|^a quiet move/i;
const uci = (m) => m.from + m.to + (m.promotion || '');

test('masterguide: every sampled master move gets a briefing, 4 hints, a real explanation and a wrong-guess reply', () => {
  let n = 0;
  for (const m of MASTERS) {
    const g = MASTER_GAMES[m.id]; if (!g) continue;
    const moves = g.moves.split(' '), c = new Chess();
    for (let i = 0; i < moves.length; i++) {
      const fen = c.fen(), turn = c.turn(), mv = c.move(moves[i]);
      if (turn !== g.side || i < 12 || (i % 7)) continue;      // a sample of the guessing positions
      const u = uci(mv);
      const b = briefing(fen, turn, m);
      assert.ok(b.headline && b.lines.length, `${m.id} ${i} briefing`);
      const hl = hintLadder(fen, u, m);
      assert.equal(hl.length, 4);
      assert.ok(hl[2].moves.some((x) => x.uci === u), 'the shortlist contains the answer');
      assert.equal(hl[3].text.includes(mv.san), true);
      const r = explainReveal(fen, u, m);
      assert.ok(r.points.length >= 1, `${m.id} ${i} reveal`);
      assert.ok(!r.points.some((p) => GENERIC.test(p.text)), `${m.id} ${i} generic filler: ${r.points.map((p) => p.text)}`);
      const other = new Chess(fen).moves({ verbose: true }).find((x) => uci(x) !== u);
      const w = explainWrong(fen, uci(other), u, m);
      assert.ok(w.points.length >= 1 && w.text.startsWith('Not '));
      assert.ok(explainReply(fen, u).length > 0);
      n++;
    }
  }
  assert.ok(n >= 8, `sampled ${n}`);
});
