import test from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';
import { OPENINGS } from '../js/data/openings.js';
import { ENDGAMES, ENDGAME_CATS } from '../js/data/endgames.js';
import { PUZZLES } from '../js/data/puzzles.js';
import * as P from '../js/prep.js';
import { keyFive } from '../js/keylines.js';
import { shuffleOrder, shufflePool } from '../js/learn/shuffleplan.js';

store.load();

test('prep: every opening has three ideas, valid lessons and puzzle themes that have puzzles', () => {
  const themes = new Set(PUZZLES.flatMap((p) => p.t));
  for (const c of OPENINGS) {
    const m = P.middlegameFor(c);
    assert.ok(m.ideas.length >= 3, `${c.id} ideas`);
    assert.ok(m.lessons.length >= 3, `${c.id} lessons`);
    for (const l of m.lessons) assert.ok(P.lessonInfo(l.track, l.id).exists, `${c.id}: ${l.track}/${l.id} does not exist`);
    for (const t of m.themes) assert.ok(themes.has(t), `${c.id}: no puzzles for theme ${t}`);
  }
});

test('prep: the Full endgame stage covers every endgame in the app, once', () => {
  const ids = ENDGAMES.map((e) => e.id).sort();
  assert.deepEqual(P.ENDGAME_KEY.map((e) => e.id).sort(), ids);
  assert.deepEqual(P.endgamePool('full').slice().sort(), ids);
  assert.ok(P.endgamePool('warmup').length < P.endgamePool('quick').length && P.endgamePool('quick').length < P.endgamePool('full').length);
});

test('shuffle: a permutation of the pool that never starts with the endgame you just did', () => {
  const pool = ENDGAMES.map((e) => e.id);
  for (let i = 0; i < 200; i++) {
    const last = pool[i % pool.length];
    const o = shuffleOrder(pool, last);
    assert.deepEqual(o.slice().sort(), pool.slice().sort());
    assert.notEqual(o[0], last);
  }
  assert.deepEqual(shuffleOrder(['a'], 'a'), ['a']);
});

test('shuffle: default pool is every endgame; categories and explicit ids narrow it; junk is ignored', () => {
  assert.equal(shufflePool().length, ENDGAMES.length);
  const cats = ENDGAME_CATS.map((c) => shufflePool({ cat: c }));
  assert.equal(cats.flat().length, ENDGAMES.length);
  assert.deepEqual(shufflePool({ ids: ['lucena', 'nope', 'philidor'] }), ['lucena', 'philidor']);
  assert.equal(shufflePool({ ids: ['nope'] }).length, ENDGAMES.length);
});

test('prep: run sizes grow, and the checklist covers every header the page shows', () => {
  P.setPicks('w', ['italian']); P.setPicks('b', ['sicilian', 'french']);
  const list = P.tournamentList();
  assert.equal(list.length, 3);
  for (const mode of ['warmup', 'quick', 'full']) {
    P.startRun(mode);
    const cfg = P.MODES[mode];
    const open = P.stageItems('open', mode, list);
    assert.equal(open.length, list.length * cfg.keyLines);
    for (const c of list) assert.equal(open.filter((i) => i.course.id === c.id).length, cfg.keyLines);
    // the lines come from each opening's Key five
    for (const i of open) assert.ok(keyFive(i.course).some((k) => k.key === i.key));
    const mid = P.stageItems('mid', mode, list);
    for (const c of list) assert.ok(mid.some((i) => i.id === `gym:${c.id}`), `a practice-position item for ${c.id}`);
    assert.ok(mid.some((i) => i.id === 'puz'));
    assert.ok(mid.some((i) => i.group === 'lessons'));
    assert.equal(mid.filter((i) => i.group === 'lessons' && i.required).length, Math.min(cfg.lessons, mid.filter((i) => i.group === 'lessons').length));
    assert.equal(P.stageItems('end', mode, list).length, cfg.endgames);
  }
});

test('prep: items tick off by hand, by practice, and a stage completes when all required items are ticked', () => {
  const list = P.tournamentList();
  P.startRun('warmup');
  assert.equal(P.runStatus(list).next, 'open');
  // middlegame: practice positions on each opening, tactics, then a manual tick
  let st = P.stageStatus('mid', 'warmup', list);
  assert.equal(st.complete, false);
  for (const c of list) P.recordGym(c.id, 3);
  st = P.stageStatus('mid', 'warmup', list);
  assert.ok(st.items.filter((i) => i.group === 'positions').every((i) => i.auto && i.checked));
  const puz = st.items.find((i) => i.id === 'puz');
  assert.equal(puz.checked, false);
  P.toggleCheck('puz');
  st = P.stageStatus('mid', 'warmup', list);
  assert.equal(st.items.find((i) => i.id === 'puz').checked, true);
  assert.equal(st.complete, true, 'warm-up needs no lessons, so the middlegame is done');
  P.toggleCheck('puz');
  assert.equal(P.stageStatus('mid', 'warmup', list).complete, false);
  // "mark as done" always works
  P.setStageDone('mid', true);
  assert.equal(P.stageStatus('mid', 'warmup', list).complete, true);
  P.setStageDone('mid', false);
  // an opening line drilled after the session started ticks itself
  const first = P.stageItems('open', 'warmup', list)[0];
  assert.equal(first.checked, false);
  store.update((s) => { s.myrep = s.myrep || { courses: {}, lines: {} }; const c = s.myrep.lines[first.course.id] || (s.myrep.lines[first.course.id] = {}); c[first.key] = { box: 1, due: 0, n: 1, ok: 1, miss: 0, last: Date.now() + 5, first: Date.now() }; });
  assert.equal(P.stageItems('open', 'warmup', list)[0].auto, true);
  // a won endgame lesson ticks itself
  const e0 = P.stageItems('end', 'warmup', list)[0];
  assert.equal(e0.checked, false);
  store.update((s) => { s.lessons.endgames[e0.lessonId] = { n: 1, ok: 1, done: true, last: Date.now() + 5 }; });
  assert.equal(P.stageItems('end', 'warmup', list)[0].auto, true);
  // the shuffle queue holds only what is left
  const left = P.endgamesToShuffle('warmup', list);
  assert.ok(!left.includes(e0.lessonId) && left.length === P.endgamePool('warmup').length - 1);
});

test('prep: a run reports its next stage and ends cleanly', () => {
  const list = P.tournamentList();
  P.startRun('warmup');
  for (const s of P.STAGES) P.setStageDone(s, true);
  const rs = P.runStatus(list);
  assert.equal(rs.complete, true);
  assert.equal(rs.next, null);
  const before = P.getPrep().sessions || 0;
  P.finishSession();
  assert.equal(P.getPrep().sessions, before + 1);
  assert.equal(P.runStatus(list), null, 'a finished run is no longer running');
});

test('prep: practising the three stages on their own logs the day once', () => {
  const list = P.tournamentList();
  P.startRun('warmup'); P.endRun();
  assert.equal(P.maybeFinish(list), false);
  for (const s of P.STAGES) P.setStageDone(s, true);
  assert.equal(P.maybeFinish(list), true);
  assert.equal(P.maybeFinish(list), false);
});
