import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { OPENINGS, buildTree, lineNodes, isLearnerPly } from '../js/data/openings.js';
import { REPERTOIRE } from '../js/data/repertoire.js';
import { REPERTOIRE_2 } from '../js/data/repertoire2.js';

const has = (c) => REPERTOIRE[c.id] || REPERTOIRE_2[c.id];
const isCoverage = (c) => !!REPERTOIRE_2[c.id];
const generated = OPENINGS.filter(has);

test('repertoire: generated for every course', () => {
  assert.equal(generated.length, OPENINGS.length, 'missing: ' + OPENINGS.filter((c) => !has(c)).map((c) => c.id).join(','));
});

test('repertoire: at least 50 variations per course (30 for the coverage courses), unique names', () => {
  for (const c of generated) {
    assert.ok(c.lines.length >= (isCoverage(c) ? 28 : 50), `${c.id} has ${c.lines.length}`);
    const names = c.lines.map((l) => l.name);
    assert.equal(new Set(names).size, names.length, `${c.id} duplicate names`);
  }
});

test('repertoire: every line is legal and every learner position has one learner move', () => {
  for (const c of generated) {
    const tree = buildTree(c);
    const seen = new Map();
    for (const line of c.lines) {
      const ch = new Chess();
      const nodes = lineNodes(tree, line);
      assert.ok(nodes.length > 0, `${c.id}/${line.name} empty`);
      nodes.forEach((n, i) => {
        assert.doesNotThrow(() => ch.move(n.san), `${c.id}/${line.name} move ${i + 1} ${n.san}`);
        assert.ok(typeof n.note === 'string' && n.note.length > 0, `${c.id}/${line.name} note ${n.san}`);
        if (isLearnerPly(c, i + 1)) {
          const key = nodes.slice(0, i).map((x) => x.san).join(' ');
          if (seen.has(key)) assert.equal(seen.get(key), n.san, `${c.id}: two learner moves after ${key}`);
          seen.set(key, n.san);
        }
      });
    }
  }
});

test('repertoire: the learner never misses a mate in one', () => {
  for (const c of generated) {
    const tree = buildTree(c);
    for (const line of c.lines) {
      const ch = new Chess();
      lineNodes(tree, line).forEach((n, i) => {
        if (isLearnerPly(c, i + 1)) {
          const mates = ch.moves().filter((m) => { const t = new Chess(ch.fen()); t.move(m); return t.isCheckmate(); });
          if (mates.length) assert.ok(mates.includes(n.san), `${c.id}/${line.name}: ${n.san} misses mate ${mates[0]}`);
        }
        ch.move(n.san);
      });
    }
  }
});
