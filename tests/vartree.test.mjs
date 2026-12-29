import test from 'node:test';
import assert from 'node:assert/strict';
import { createTree, pathTo, gameAt, tokens, lineEnd } from '../js/vartree.js';
import { Chess } from '../vendor/chess.js';

const start = new Chess().fen();

test('variation tree: both sides move, repeats reuse a node, illegal moves are refused', () => {
  const t = createTree(start);
  const e4 = t.add(t.root, 'e2e4');
  const e5 = t.add(e4, 'e7e5');
  const c5 = t.add(e4, 'c7c5');                 // a second try for the opponent
  assert.equal(t.add(t.root, 'e2e4'), e4);
  assert.equal(t.add(t.root, 'e2e5'), null);
  assert.deepEqual(pathTo(c5).map((n) => n.san), ['e4', 'c5']);
  assert.equal(lineEnd(t.root), e5);
  assert.equal(gameAt(c5).fen(), c5.fen);
  const text = tokens(t).map((x) => (x.type === 'move' ? `${x.num}${x.node.san}` : x.type === 'open' ? '(' : ')')).join(' ');
  assert.equal(text, '1.e4 e5 ( 1…c5 )');
});

test('variation tree: promote and delete', () => {
  const t = createTree(start);
  const e4 = t.add(t.root, 'e2e4');
  t.add(e4, 'e7e5');
  const c5 = t.add(e4, 'c7c5');
  t.addLine(c5, ['g1f3', 'd7d6']);
  t.promote(c5);
  assert.equal(e4.children[0], c5);
  assert.equal(lineEnd(t.root).san, 'd6');
  assert.equal(t.remove(c5), e4);
  assert.deepEqual(e4.children.map((n) => n.san), ['e5']);
});
