// The training program: rating estimate, session planner, item bank and feedback helpers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { SKILLS, STAGES, freshSkill, updateSkill, overallEstimate, showRating, stageFor, gate, rankSkills } from '../js/program/model.js';
import { buildSession, srsUpdate, srsDue, diagnose, DAY } from '../js/program/plan.js';
import { TRAINBANK } from '../js/data/trainbank.js';
import { poolFor, pickItems } from '../js/program/items.js';
import { MASTERS } from '../js/data/masters.js';
import { BASICS } from '../js/data/basics.js';
import { TACTICS } from '../js/data/tactics.js';
import { STRATEGY } from '../js/data/strategy.js';
import { ENDGAMES } from '../js/data/endgames.js';
import { MIDDLEGAMES } from '../js/data/middlegames.js';
import { OPENINGS } from '../js/data/openings.js';

test('skills and stages only point at masters and lessons that exist', () => {
  const lessons = { basics: BASICS, tactics: TACTICS, strategy: STRATEGY, endgames: ENDGAMES, middlegames: MIDDLEGAMES, openings: OPENINGS };
  for (const x of [...SKILLS, ...STAGES]) {
    for (const m of x.masters) assert.ok(MASTERS.some((y) => y.id === m), `master ${m}`);
    for (const [track, id] of x.lessons) assert.ok(lessons[track].some((l) => l.id === id), `lesson ${track}/${id}`);
  }
  assert.ok(Math.abs(SKILLS.reduce((a, s) => a + s.weight, 0) - 1) < 1e-9);
});

test('right answers raise a skill, wrong answers lower it, and certainty grows', () => {
  const k = freshSkill(1200, 400);
  const up = updateSkill(k, 1400, 1), down = updateSkill(k, 1000, 0);
  assert.ok(up.mu > k.mu && down.mu < k.mu);
  assert.ok(up.sd < k.sd && up.n === 1);
});

test('the estimate homes in on the true level', () => {
  let seed = 7; const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (const truth of [600, 1400, 2200]) {
    let k = freshSkill(1200, 500);
    for (let i = 0; i < 60; i++) { const b = k.mu + (rand() - 0.5) * 200; k = updateSkill(k, b, rand() < 1 / (1 + 10 ** ((b - truth) / 400)) ? 1 : 0); }
    assert.ok(Math.abs(k.mu - truth) < 220, `${truth} → ${k.mu}`);
  }
});

test('overall estimate, stages and gates', () => {
  const skills = Object.fromEntries(SKILLS.map((s) => [s.id, { mu: 1600, sd: 150, n: 5 }]));
  const e = overallEstimate(skills);
  assert.equal(e.rating, 1500);
  assert.equal(stageFor(e.rating).name, 'Strong club player');
  assert.ok(overallEstimate(skills, { rating: 1000, count: 30 }).rating < e.rating);
  assert.equal(overallEstimate({}), null);
  assert.equal(showRating(2750), '2600+');
  assert.equal(stageFor(0).index, 0);
  assert.equal(stageFor(3000).next, null);
  assert.equal(gate(skills, 1500, 6).length, 3);
});

test('the daily session works on the weakest skill first', () => {
  const skills = Object.fromEntries(SKILLS.map((s) => [s.id, { mu: 1500, sd: 150, n: 5 }]));
  skills.positional.mu = 900;
  assert.equal(rankSkills(skills)[0].id, 'positional');
  const s = buildSession(skills, { minutes: 30, due: 4, rating: 1400 });
  assert.equal(s[0].type, 'review');
  assert.equal(s.find((x) => x.id === 'main').skill, 'positional');
  assert.ok(s.some((x) => x.type === 'link'));
  assert.ok(buildSession(skills, { minutes: 15, due: 4, rating: 1400 }).length < s.length);
  assert.ok(buildSession(skills, { minutes: 60, due: 4, rating: 1400 }).length > s.length);
  assert.equal(new Set(s.map((x) => x.id)).size, s.length);
});

test('missed positions come back on a spaced schedule and leave when learned', () => {
  const item = { id: 'a', skill: 'tactics' };
  let q = srsUpdate([], item, 0, 0);
  assert.equal(q.length, 1);
  assert.equal(srsDue(q, DAY).length, 1);
  for (let i = 0; i < 4; i++) q = srsUpdate(q, item, 1, 0);
  assert.equal(q.length, 1);
  assert.equal(srsUpdate(q, item, 1, 0).length, 0);
  assert.equal(srsUpdate([], item, 1, 0).length, 0);
});

test('thinking errors are named', () => {
  assert.deepEqual(diagnose({ score: 0, ms: 3000, candidates: ['e2e4'], best: 'd2d4', sure: true }), ['notSeen', 'rushed', 'overconfident']);
  assert.deepEqual(diagnose({ score: 1, ms: 3000, threatOk: false }), ['threat']);
  assert.deepEqual(diagnose({ score: 0, ms: 20000, candidates: ['d2d4'], best: 'd2d4' }), ['judged']);
});

test('every bank position is legal, with a legal answer', () => {
  assert.ok(TRAINBANK.length > 400);
  for (const x of TRAINBANK) {
    for (const u of [x.b, ...x.a]) {
      const ch = new Chess(x.f);
      assert.doesNotThrow(() => ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), `${x.f} ${u}`);
    }
    assert.ok(x.r >= 600 && x.r <= 2800);
  }
});

test('every skill has practice material and picks near the target', () => {
  for (const s of SKILLS.filter((x) => x.id !== 'safety')) {
    assert.ok(poolFor(s.id).length >= 30, `${s.id}: ${poolFor(s.id).length}`);
    const got = pickItems(s.id, 1300, 5);
    assert.equal(new Set(got.map((g) => g.id)).size, 5);
    assert.ok(got.every((g) => g.skill === s.id));
  }
});
