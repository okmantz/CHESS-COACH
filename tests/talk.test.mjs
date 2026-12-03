// "Play together": parsing what the player types, matching plans to moves, verdicts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { parseTalk, movesInText, planMenu, movesForPlan, verdict, evalWords, passFen, GENERAL_PLANS } from '../js/talklogic.js';

const MID = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 8';

test('moves typed in many ways are understood', () => {
  assert.equal(parseTalk('what about e4', MID).move.san, 'e4');
  assert.equal(parseTalk('knight to e5', MID).move.san, 'Ne5');
  assert.equal(parseTalk('ne5!', MID).move.san, 'Ne5');
  assert.equal(parseTalk('dxc5?', MID).move.san, 'dxc5');
  const c = parseTalk('is Qe2 better than dxc5?', MID);
  assert.equal(c.type, 'compare'); assert.deepEqual(c.moves.map((m) => m.san), ['Qe2', 'dxc5']);
  assert.equal(parseTalk('why not Nf5?', MID).type, 'illegal');
});

test('pushback is detected', () => {
  assert.equal(parseTalk('I still think e4 is good', MID).pushback, true);
  assert.equal(parseTalk('e4', MID).pushback, false);
});

test('questions map to intents', () => {
  assert.equal(parseTalk('what does he want?', MID).type, 'threat');
  assert.equal(parseTalk('can I attack his king?', MID).planId, 'attack-king');
  assert.equal(parseTalk('should I trade pieces', MID).planId, 'trade');
  assert.equal(parseTalk("I'm stuck", MID).type, 'steps');
  assert.equal(parseTalk('what are the plans', MID).type, 'plans');
  assert.equal(parseTalk('am I winning?', MID).type, 'eval');
  assert.equal(parseTalk('hello', MID).type, 'help');
});

test('every plan in the menu is legal to discuss and its moves are legal', () => {
  for (const fen of [MID, new Chess().fen(), 'r2q1rk1/pp2bppp/2n1bn2/3p4/3P4/2NBBN2/PP3PPP/R2Q1RK1 w - - 4 11', '8/5pk1/6p1/8/3K4/8/5PPP/8 w - - 0 40']) {
    const color = fen.split(' ')[1];
    const menu = planMenu(fen, color);
    assert.ok(menu.length >= 1, fen);
    const legal = new Set(new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || '')));
    for (const p of menu) for (const m of movesForPlan(fen, color, p)) assert.ok(legal.has(m.uci), `${p.id} ${m.uci}`);
  }
  for (const g of GENERAL_PLANS) movesForPlan(MID, 'w', { id: g.id, title: g.title, squares: [], arrows: [] });
});

test('a pawn-break plan starts with the break itself', () => {
  const p = planMenu(MID, 'w').find((x) => x.id === 'break');
  if (p) assert.equal(movesForPlan(MID, 'w', p)[0].uci, p.squares[0] + p.squares[1]);
});

test('castling plan offers castling when it is legal', () => {
  const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  assert.equal(movesForPlan(fen, 'w', { id: 'castle', squares: [], arrows: [] })[0].san, 'O-O');
});

test('verdicts and evaluation words', () => {
  assert.equal(verdict(0).tone, 'agree');
  assert.equal(verdict(5).tone, 'close');
  assert.equal(verdict(10).tone, 'doubt');
  assert.equal(verdict(30).tone, 'disagree');
  assert.match(evalWords({ cp: 20 }, 'w'), /about equal/);
  assert.match(evalWords({ cp: -150 }, 'b'), /you are clearly better/);
  assert.match(evalWords({ mate: -3 }, 'w'), /mated/);
});

test('passFen gives the move to the other side, never when in check', () => {
  assert.equal(passFen(MID).split(' ')[1], 'b');
  assert.equal(passFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'), null);
  assert.deepEqual(movesInText('O-O', 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4').map((m) => m.san), ['O-O']);
});
