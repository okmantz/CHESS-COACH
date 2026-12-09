import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import * as R from '../js/myrep.js';
import { repertoireVerdict } from '../js/repcheck.js';
import { easedElo, EASE, levelByN } from '../js/bot.js';
import { see } from '../js/see.js';
import { parseLine } from '../js/data/openings.js';

const T0 = Date.UTC(2026, 0, 10, 12);

test('myrep: add, scope and remove a course', () => {
  assert.equal(R.inRepertoire('vienna'), false);
  R.addToRepertoire('vienna');
  assert.equal(R.inRepertoire('vienna'), true);
  assert.ok(R.repertoireIds().includes('vienna'));
  R.removeFromRepertoire('vienna');
  assert.equal(R.inRepertoire('vienna'), false);
});

test('myrep: new lines are queued, a clean attempt schedules a review, slips bring it back sooner', () => {
  R.addToRepertoire('vienna');
  const course = R.repertoireCourses().find((c) => c.id === 'vienna');
  const lines = R.activeLines(course);
  assert.ok(lines.length > 3);
  const q = R.buildQueue({ mode: 'new', ids: ['vienna'], limit: 5, now: T0, rand: () => 0.5 });
  assert.ok(q.length > 0 && q.length <= 5);
  const key = R.keysOf(course).keys[lines[0]];
  R.recordAttempt('vienna', key, 'clean', T0);
  const a = R.statOf('vienna', key);
  assert.equal(a.box, 1);
  assert.ok(a.due > T0);
  R.recordAttempt('vienna', key, 'clean', T0 + R.DAY);
  assert.equal(R.statOf('vienna', key).box, 2);
  R.recordAttempt('vienna', key, 'slips', T0 + 5 * R.DAY);
  assert.ok(R.statOf('vienna', key).box < 2, 'a slip drops the box');
  R.removeFromRepertoire('vienna');
});

test('myrep: deviation is detected for the player or the opponent', () => {
  R.addToRepertoire('vienna');
  const course = R.repertoireCourses().find((c) => c.id === 'vienna');
  const first = parseLine(course.lines[0].moves).map((x) => x.san);
  const d = R.deviationFromRepertoire(first.slice(0, 4).concat(['a3']), course.side);
  assert.ok(d, 'recognised the opening');
  assert.equal(d.courseId, 'vienna');
  const v = repertoireVerdict(first.slice(0, 4).concat(['a3']), course.side);
  assert.ok(v && v.text.length > 20);
  assert.equal(R.deviationFromRepertoire(['d4', 'd5', 'c4'], 'w'), null, 'no matching opening in the repertoire');
  R.removeFromRepertoire('vienna');
});

test('bot: eased strength lowers the opponent, never below the engine floor', () => {
  assert.equal(easedElo(10, 0), 2600);
  assert.equal(easedElo(10, 2), 2300);
  assert.equal(EASE.length, 3);
  assert.ok(levelByN(10).uci);
});

test('see: a pinned recapturer does not count (the pinned d5 pawn cannot take on e4)', () => {
  const fen = 'r1bq1rk1/p1p3pp/2p5/2bp1p2/2B1P3/8/PPPNQ1PP/R1B1K2R w KQ - 1 11';
  assert.ok(see(fen, 'e4', 'b') <= 0, 'fxe4 loses a pawn once the recaptures are counted legally');
  assert.ok(new Chess(fen).fen());
});

test('myrep: you can add a single variation, switch one off, and drill chosen lines on repeat', () => {
  R.addToRepertoire('vienna');
  const course = R.repertoireCourses().find((c) => c.id === 'vienna');
  const { keys } = R.keysOf(course);
  const plan = R.activeLines(course);
  const sub = course.lines.map((_, i) => i).find((i) => !plan.includes(i));
  assert.equal(R.lineIsActive(course, sub), false);
  R.setLineActive('vienna', sub, true);
  assert.equal(R.lineIsActive(course, sub), true);
  assert.equal(R.picksOf('vienna')[keys[sub]], true);
  const off = plan[1];
  R.setLineActive('vienna', off, false);
  assert.equal(R.lineIsActive(course, off), false);
  R.setLineActive('vienna', off, true);                            // back to the default: nothing stored
  assert.equal(R.picksOf('vienna')[keys[off]], undefined);
  const q = R.buildQueue({ mode: 'repeat', ids: ['vienna'], only: [keys[sub]], reps: 3, now: T0 });
  assert.equal(q.length, 3);
  assert.deepEqual(q.map((x) => x.rep), [1, 2, 3]);
  assert.ok(!q[0].retry && q[1].retry && q[2].retry);           // only the first repetition counts for the schedule
  R.setLineActive('vienna', sub, false);
  R.removeFromRepertoire('vienna');
});
