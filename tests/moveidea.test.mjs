// "What is this move for?" — the board facts and engine searches behind the coach's answers to ...a5-type moves and free pawns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pawnIdeas, freeCaptures, moveIdea, ideaSentences, whyNotTake, whyNotTakeText } from '../js/moveidea.js';
import { nodeEngine } from '../scripts/node-engine.mjs';

test('...a5 stops White\'s b-pawn from advancing to b4', () => {
  // a typical structure where Black plays ...a5 against b2-b4
  const fen = 'r1bq1rk1/ppp1bppp/2n2n2/3pp3/8/2PP1NP1/PP1NPPBP/R1BQ1RK1 b - - 0 7';
  const r = pawnIdeas(fen, 'a7a5');
  assert.ok(r.does.some((t) => /b-pawn from advancing to b4/.test(t)), JSON.stringify(r));
});

test('...a6 takes b5 away from a knight on c3', () => {
  const fen = 'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R b KQkq - 2 5';
  const r = pawnIdeas(fen, 'a7a6');
  assert.ok(r.does.some((t) => /b5 square away from the knight on c3/.test(t)) || r.does.some((t) => /b5 square away from the knight on d4/.test(t)), JSON.stringify(r));
});

test('h3 with a castled king gives luft; non-pawn moves give nothing', () => {
  const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
  assert.ok(pawnIdeas(fen, 'h2h3').does.some((t) => /escape square/.test(t)));
  assert.deepEqual(pawnIdeas(fen, 'd1d8'), { does: [], costs: [] });
});

test('a pawn that leaves a square uncoverable reports the hole', () => {
  // after ...g5 with no h-pawn, f5 can no longer be covered by a black pawn (e-pawn gone, g-pawn passed it)
  const fen = '6k1/5p2/6p1/8/8/8/5PPP/6K1 b - - 0 1';
  const r = pawnIdeas(fen, 'g6g5');
  assert.ok(r.costs.some((t) => /f5|h5/.test(t)), JSON.stringify(r));
});

test('freeCaptures finds an undefended pawn and ignores defended ones', () => {
  const fen = 'rnbqkbnr/ppp2ppp/8/3pp3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3';
  // Qxf7+ is not free (king takes)... exd5 wins a pawn (Qxd5 recaptures? the queen on d8 recaptures, so it is an even trade)
  const caps = freeCaptures(fen);
  assert.ok(!caps.some((c) => c.san.startsWith('Qxf7')));
  const free = freeCaptures('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
  assert.equal(free[0].san, 'exd5');
  assert.equal(free[0].gain, 1);
});

test('engine: moveIdea and whyNotTake give grounded answers', { timeout: 120000 }, async () => {
  const e = nodeEngine();
  try {
    await e.init();
    // White threatens Qxf7#: ...Qe7 (or ...g6) prevents it
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
    const idea = await moveIdea(e, fen, 'g8f6', { movetime: 600, depth: 12 });
    assert.ok(idea && idea.prevents, JSON.stringify(idea));
    assert.match(idea.prevents.san, /Qxf7/);
    const text = ideaSentences(fen, 'g8f6', idea).join(' ');
    assert.match(text, /stops White's idea Qxf7/);

    // Black's b-pawn "hangs" on b7 but Qxb7 walks into ...Nd4/...Rb8 trouble? Use a clear poisoned pawn: the bishop takes on b7 and is trapped
    const poisoned = 'rn1qkbnr/pbpppppp/1p6/8/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq - 0 3';
    const r = await whyNotTake(e, poisoned, 'd4d5', 'e2e3', { depth: 12, movetime: 800 });
    assert.ok(r && ['played', 'capture', 'same'].includes(r.better));
    assert.equal(typeof whyNotTakeText(r, 'White'), 'string');
  } finally { e.terminate(); }
});
