import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { MODULES, LESSONS, STRUCTURE_READS, WINGS } from '../js/data/mglab.js';
import * as P from '../js/mglabplan.js';
import { PUZZLES } from '../js/data/puzzles.js';

test('mglab: every line is legal, every lesson move exists and ids are unique', () => {
  const ids = [...LESSONS, ...STRUCTURE_READS].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const l of LESSONS) {
    const fen = P.fenOfLine(l.line);
    assert.ok(MODULES.some((m) => m.id === l.mod), l.id);
    if (l.type === 'move') for (const san of l.answers) assert.doesNotThrow(() => new Chess(fen).move(san), `${l.id} ${san}`);
    else assert.ok(l.squares.length, l.id);
  }
});

test('mglab: structure reads are complete and the reading side is stated correctly', () => {
  for (const s of STRUCTURE_READS) {
    P.fenOfLine(s.line);
    assert.ok(s.breaks.length >= 2 && s.tap.squares.length && WINGS.includes(s.wing) && ['w', 'b'].includes(s.side), s.id);
  }
});

test('mglab: a "weak square" can never be covered by a pawn of the side that owns it', () => {
  // the outpost lessons: [lesson id, colour that can no longer defend the square]
  for (const [id, color] of [['sq-svesh-tap', 'b'], ['sq-najdorf', 'b'], ['sq-french-b3', 'w'], ['sq-stone-tap', 'b']]) {
    const l = LESSONS.find((x) => x.id === id);
    const chess = new Chess(P.fenOfLine(l.line));
    const sq = l.squares[0], file = sq.charCodeAt(0), rank = +sq[1];
    for (const f of [file - 1, file + 1]) for (let r = 1; r <= 8; r++) {
      const p = chess.get(String.fromCharCode(f) + r);
      if (!p || p.type !== 'p' || p.color !== color) continue;
      const canArrive = color === 'b' ? r > rank : r < rank;
      assert.ok(!canArrive, `${id}: a pawn on ${String.fromCharCode(f)}${r} can still cover ${sq}`);
    }
  }
});

test('mglab: the loose pieces in the Italian lesson really are the undefended ones', () => {
  const l = LESSONS.find((x) => x.id === 'sa-tap-loose');
  assert.deepEqual(P.undefended(P.fenOfLine(l.line)).filter((s) => !['a1', 'h1', 'a8', 'h8'].includes(s)).sort(), [...l.squares].sort());
});

test('mglab: decks are built for every module and the workout', () => {
  const state = {};
  for (const m of [...MODULES.map((x) => x.id), 'workout']) {
    const deck = P.buildDeck(state, m, PUZZLES);
    assert.ok(deck.length >= 4, `${m}: ${deck.length}`);
    for (const d of deck) assert.ok(d && d.type && d.title !== '' && (d.fen || d.line), m);
  }
});

test('mglab: a miss comes back first, a clean answer waits', () => {
  const state = {};
  const items = P.fixedItems('breaks');
  P.grade(state, items[3].id, 'breaks', false, 1000);
  P.grade(state, items[0].id, 'breaks', true, 1000);
  const next = P.order(items, state, 2000);
  assert.equal(next[0].id, items[3].id);
  assert.equal(next[next.length - 1].id, items[0].id);
});
