import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { ACADEMY } from '../js/data/academy.js';
import { OPENINGS } from '../js/data/openings.js';
import { keyFive } from '../js/keylines.js';
import { middlegameFor, ENDGAME_KEY } from '../js/prep.js';
import { ENDGAMES } from '../js/data/endgames.js';
import { glyphParts } from '../js/icons.js';

test('academy: every FEN is legal and every answer is a legal move', () => {
  for (const l of ACADEMY) {
    assert.ok(l.steps.length >= 5, l.id);
    for (const s of l.steps) {
      if (s.fen) new Chess(s.fen);
      if (s.t === 'move') { const ms = new Chess(s.fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || '')); for (const a of s.answer) assert.ok(ms.includes(a), `${l.id} ${a}`); }
      if (s.t === 'quiz') { assert.ok(s.correct >= 0 && s.correct < s.options.length, l.id); }
    }
  }
});
test('key five: five distinct lines for every opening', () => {
  for (const c of OPENINGS) { const k = keyFive(c); assert.equal(k.length, 5, c.id); assert.equal(new Set(k.map((x) => x.li)).size, 5, c.id); }
});
test('prep: every opening has ideas and valid endgame ids', () => {
  for (const c of OPENINGS) { const m = middlegameFor(c); assert.ok(m.ideas.length >= 3 && m.themes.length, c.id); }
  for (const e of ENDGAME_KEY) assert.ok(ENDGAMES.some((x) => x.id === e.id), e.id);
});
test('icons: emoji are split into glyph parts', () => {
  const p = glyphParts('a 🏆 b');
  assert.ok(p.length >= 2);
});
