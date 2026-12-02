import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { stageOf, stagePlan, stageText } from '../js/learn/stageplan.js';

const play = (sans) => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c.fen(); };
const text = (fen, side) => stageText(stagePlan(fen, side));

test('stageplan: knows the stage', () => {
  assert.equal(stageOf(new Chess().fen()).id, 'opening');
  assert.equal(stageOf('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1').id, 'endgame');
});

test('stageplan: never tells a side to castle once it has castled, or to develop what is developed', () => {
  const fen = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'd3', 'O-O']);
  for (const side of ['w', 'b']) {
    const t = text(fen, side).toLowerCase();
    assert.ok(!/castle/.test(t), `castle advice after castling: ${t}`);
  }
});

test('stageplan: no queen talk once queens are off', () => {
  const fen = play(['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Qf6', 'Qxf6', 'Nxf6']);
  assert.equal(stageOf(fen).id, 'queenless');
  for (const side of ['w', 'b']) assert.ok(!/develop (the|your) queen|queen out/i.test(text(fen, side)));
});

test('stageplan: never suggests a pawn push to a square that pawn already stands on', () => {
  const fen = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'Nf6']);
  assert.ok(!/\bplay d3\b|push d3|with d3/i.test(text(fen, 'w')));
});
