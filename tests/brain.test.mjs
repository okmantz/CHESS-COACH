import test from 'node:test';
import assert from 'node:assert/strict';
import { skillForTag, applyEvidence, evidenceFromReview, positionKeys, styleProfile, playerLevel, nextGoal, buildToday, focusSkills } from '../js/brain.js';

const move = (o) => ({ color: 'w', cls: 'good', loss: 1, acc: 95, phase: 'middlegame', san: 'Nf3', uci: 'g1f3', ply: 20, moveNo: 11, wpBefore: 50, fenBefore: '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', ...o });
const review = (moves) => ({ moves, opening: { name: 'Italian Game: Giuoco' } });

test('tags map to the right skill', () => {
  assert.equal(skillForTag('hung-piece'), 'safety');
  assert.equal(skillForTag('positional', 'endgame'), 'endgame');
  assert.equal(skillForTag('unknown'), 'positional');
});

test('blunders pull a skill down, clean answers lift it', () => {
  const low = applyEvidence({}, [{ skill: 'safety', level: 900, score: 0 }], 1300);
  const high = applyEvidence({}, [{ skill: 'safety', level: 1600, score: 1 }], 1300);
  assert.ok(low.safety.mu < 1300 && high.safety.mu > 1300);
  assert.equal(low.tactics.n, 0);
});

test('a reviewed game yields evidence only for your colour', () => {
  const moves = [...Array(12)].map(() => move({}));
  moves.push(move({ cls: 'blunder', loss: 30, acc: 20, tags: ['hung-piece'] }), move({ color: 'b', cls: 'blunder', loss: 30, tags: ['missed-fork'] }));
  const ev = evidenceFromReview(review(moves), 'w');
  assert.ok(ev.some((e) => e.skill === 'safety' && e.score === 0));
  assert.ok(!ev.some((e) => e.skill === 'tactics'));
});

test('position keys recognise the structures you end up in', () => {
  assert.ok(positionKeys('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', 'w', 60).includes('rook-ending'));
  assert.ok(positionKeys('4k3/4p3/8/8/8/8/4P3/4K3 w - - 0 1', 'w', 60).includes('pawn-ending'));
  assert.deepEqual(positionKeys('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w', 0), []);
});

test('style profile reports error-prone positions with an example to debate', () => {
  const moves = [...Array(20)].map((_, i) => move(i < 6 ? { cls: 'mistake', loss: 15, best: 'e2e8' } : i < 10 ? {} : { fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ply: 0 }));
  const p = styleProfile([{ id: 'a', color: 'w', outcome: 'loss', review: review(moves) }]);
  const rook = p.structures.find((x) => x.id === 'rook-ending');
  assert.ok(rook && rook.lift > 1 && rook.example.best === 'e2e8');
  assert.equal(p.openings[0].name, 'Italian Game');
});

test('your own rating leads until the app has enough games', () => {
  const s = { profile: { ext: { rating: 1300 } }, rating: { value: 600, games: 0 } };
  assert.equal(playerLevel(s), 1300);
  assert.equal(nextGoal(1300), 1600);
  assert.equal(nextGoal(400), 600);
});

test('today is at most four steps and new players start with the basics', () => {
  const base = { profile: { ext: { rating: 400 } }, rating: { value: 400, games: 0 }, games: [], mistakes: [], lessons: {}, program: null };
  const fresh = buildToday(base, { date: '2026-01-01' });
  assert.equal(fresh[0].id, 'basics');
  assert.ok(fresh.length <= 4);
  const club = buildToday({ ...base, profile: { ext: { rating: 1300 } }, mistakes: [{ tag: 'hung-piece', due: 0 }], brain: { day: { date: '2026-01-01', counts: { game: 1 } } } }, { date: '2026-01-01' });
  assert.deepEqual(club.map((x) => x.id), ['debate', 'drill', 'play']);
  assert.equal(club.find((x) => x.id === 'play').done, true);
});

test('mistakes from real games move a skill to the front', () => {
  const s = { profile: {}, rating: { value: 1300, games: 20 }, mistakes: [...Array(12)].map(() => ({ tag: 'endgame-technique', phase: 'endgame' })), program: null };
  assert.equal(focusSkills(s)[0].id, 'endgame');
});
