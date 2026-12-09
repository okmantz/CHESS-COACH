import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import * as store from '../js/store.js';
import { createRecorder, resultOf, outcomeFor, countsAsGame, gameTitle } from '../js/gamelog.js';

const play = (sans) => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c; };

test('gamelog: a game is kept as unfinished after two plies, and finishing fills in the result', () => {
  const rec = createRecorder({ source: 'master', title: 'Playing like Lasker (White)', color: 'w', opp: 'Mara', level: 3 });
  assert.equal(rec.sync(['e4']), false);                      // one stray move is not a game
  assert.equal(rec.sync(['e4', 'e5']), true);
  let g = store.getGame(rec.id);
  assert.ok(g && g.unfinished && g.result === '*' && g.sans.length === 2);
  assert.equal(countsAsGame(g), false);
  const sans = ['f3', 'e5', 'g4', 'Qh4#'];
  const c = play(sans);
  rec.finish(sans, resultOf(c, 'w'));
  g = store.getGame(rec.id);
  assert.equal(g.unfinished, false); assert.equal(g.result, '0-1'); assert.equal(g.outcome, 'loss');
  assert.match(g.pgn, /Qh4#/);
  assert.equal(gameTitle(g), 'Playing like Lasker (White)');
  assert.equal(countsAsGame(g), false);                      // grandmaster practice never counts as a rated win/loss
});

test('gamelog: leaving keeps the moves, and results map to the player colour', () => {
  const rec = createRecorder({ source: 'play', color: 'b', opp: 'Bot' });
  rec.leave(['d4', 'd5', 'c4']);
  const g = store.getGame(rec.id);
  assert.ok(g.unfinished && g.sans.length === 3);
  assert.equal(outcomeFor('1-0', 'b'), 'loss'); assert.equal(outcomeFor('1/2-1/2', 'w'), 'draw'); assert.equal(outcomeFor('*', 'w'), undefined);
  const fin = createRecorder({ source: 'play', color: 'w', opp: 'Bot' });
  fin.finish(['e4', 'e5'], { result: '1-0' });
  assert.equal(countsAsGame(store.getGame(fin.id)), true);
});
