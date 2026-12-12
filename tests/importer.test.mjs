import test from 'node:test';
import assert from 'node:assert/strict';
import { recordFromPgn } from '../js/importer.js';

const pgn = (extra = '') => `[Event "Live Chess"]\n[White "Owen"]\n[Black "Rival"]\n[Result "0-1"]\n[UTCDate "2026.12.01"]\n[UTCTime "18:00:00"]\n[WhiteElo "1300"]\n[BlackElo "1600"]\n${extra}\n1. e4 {[%clk 0:09:59]} e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 0-1`;

test('an imported game knows your side, result and rating', () => {
  const g = recordFromPgn(pgn(), 'owen', 'chesscom');
  assert.equal(g.color, 'w');
  assert.equal(g.outcome, 'loss');
  assert.equal(g.myElo, 1300);
  assert.equal(g.id, recordFromPgn(pgn(), 'owen', 'chesscom').id);
});

test('other people\'s games and variants are skipped', () => {
  assert.equal(recordFromPgn(pgn(), 'somebody', 'chesscom'), null);
  assert.equal(recordFromPgn(pgn('[Variant "Chess960"]'), 'owen', 'chesscom'), null);
});
