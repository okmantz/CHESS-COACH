// Reading the resulting position (js/positional.js) and dealing variations (js/linesplan.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { settledLength, lineStory, positionChanges, compareEnds, whyWorse, mateThreats, threatsOf, kingIdea, readOf, fenAfter, captionOf } from '../js/positional.js';
import { nextLine, poolOf, sansOf, allCourses, startingCourses } from '../js/linesplan.js';
import { courseById } from '../js/data/openings.js';
import { keysOf } from '../js/myrep.js';

// Black to move: ...Re8 holds, ...d4 lets White's knights hit the one defender of h7.
const FEN = '2rq1rk1/1p2bp2/p1n1bn1Q/3p4/8/P1NB1N1P/1PP2PP1/3R1RK1 b - - 0 16';
const BAD = ['d5d4', 'c3e4', 'f8e8', 'f3g5', 'c8c7', 'f1e1'];
const GOOD = ['f8e8', 'f3g5', 'e7f8', 'd3h7', 'g8h8', 'h6h4'];

test('positional: names the move that hits the only defender beside your king', () => {
  const s = lineStory(FEN, BAD);
  const ne4 = s.steps.find((x) => x.san === 'Ne4');
  assert.match(ne4.text, /knight on f6.*h7/);
  assert.equal(kingIdea(FEN, 'd5d4', true), '', 'a pawn push is not described as a king attack');
});

test('positional: a quiet line is judged after a whole number of turns, never mid-check', () => {
  for (const pv of [BAD, GOOD]) {
    const n = settledLength(FEN, pv);
    assert.ok(n >= 4 && n % 2 === 0, String(n));
    assert.equal(new Chess(fenAfter(FEN, pv.slice(0, n))).inCheck(), false);
  }
});

test('positional: an exchange is not cut in half', () => {
  const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 2';
  const pv = ['g8f6', 'd2d3', 'b8c6', 'e4d5', 'f6d5', 'c3d5', 'd8d5'];
  assert.ok(settledLength(fen, pv) >= 6);
});

test('positional: mate threats and material threats are seen with a free move', () => {
  const scholar = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
  assert.deepEqual(mateThreats(scholar), ['Qxf7#']);
  assert.equal(threatsOf(scholar)[0].mate, true);
  assert.deepEqual(mateThreats(new Chess().fen()), []);
});

test('positional: changes are reported from the learner side and stay self-consistent', () => {
  const s = lineStory(FEN, BAD);
  const changes = positionChanges(FEN, s.endFen, 'b');
  assert.ok(changes.some((c) => c.tone === 'bad'));
  for (const c of changes) {
    const up = /(\d+) safe squares, up from (\d+)/.exec(c.text), down = /(\d+) safe squares, down from (\d+)/.exec(c.text);
    if (up) assert.ok(+up[1] > +up[2], c.text);
    if (down) assert.ok(+down[1] < +down[2], c.text);
  }
  assert.deepEqual(positionChanges(FEN, FEN, 'b').filter((c) => c.weight > 20 && c.weight !== 70), []);
  for (const t of compareEnds(lineStory(FEN, GOOD).endFen, s.endFen, 'b')) {
    const m = /active \((\d+) safe squares instead of (\d+)\)/.exec(t);
    if (m) assert.ok(+m[1] > +m[2], t);
  }
});

test('positional: there is always a reason in words, and every move gets a caption', () => {
  const why = whyWorse(FEN, BAD, GOOD);
  assert.ok(why.length >= 2);
  assert.match(why[0], /Their answer is Ne4/);
  assert.ok(captionOf(FEN, 'f8e8', true).length > 10);
});

test('positional: the read of a position follows the learner colour', () => {
  assert.equal(readOf({ cp: 150 }, 'w'), 'good');
  assert.equal(readOf({ cp: 150 }, 'b'), 'bad');
  assert.equal(readOf({ cp: -20 }, 'b'), 'level');
  assert.equal(readOf({ mate: -3 }, 'b'), 'good');
  assert.equal(readOf(null, 'w'), null);
});

test('lines: openings take turns and every variation comes round before a repeat', () => {
  const courses = [courseById('italian'), courseById('caro-kann')];
  const bags = {};
  const pool = poolOf(courses[0], 'core');
  const seen = [];
  let last = 'caro-kann';
  for (let i = 0; i < pool.length * 2; i++) {
    const x = nextLine(courses, { bags, last });
    assert.notEqual(x.course.id, last);
    last = x.course.id;
    if (x.course.id === 'italian') seen.push(x.key);
  }
  assert.equal(new Set(seen).size, seen.length);
});

test('lines: a chosen variation is kept, and every line of every course replays', () => {
  const c = courseById('italian');
  const key = keysOf(c).keys[7];
  assert.equal(nextLine([c], { pick: { italian: key } }).li, 7);
  assert.ok(startingCourses(null).length >= 1);
  for (const course of allCourses()) for (let i = 0; i < course.lines.length; i++) {
    const g = new Chess();
    for (const m of sansOf(course, i)) g.move(m.san);
  }
});
