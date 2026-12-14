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
    assert.equal(open.length, cfg.lines);
    assert.equal(new Set(open.map((i) => i.id)).size, cfg.lines, 'no line twice');
    // spread across your openings as evenly as the run size allows
    const per = list.map((c) => open.filter((i) => i.course.id === c.id).length);
    assert.ok(Math.max(...per) - Math.min(...per) <= 1, per.join(','));
    // the lines come from each opening's Key five
    for (const i of open) assert.ok(keyFive(i.course).some((k) => k.key === i.key));
    const mid = P.stageItems('mid', mode, list);
    for (const c of list) assert.ok(mid.some((i) => i.id === `gym:${c.id}`), `a practice-position item for ${c.id}`);
    assert.ok(mid.some((i) => i.id === 'puz'));
    const think = mid.find((i) => i.id === 'think');
    assert.ok(think && think.required && think.need === cfg.think, 'the thinking routine is part of every middlegame stage');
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
  assert.equal(P.stageStatus('mid', 'warmup', list).items.find((i) => i.id === 'think').checked, false);
  P.recordThink();
  st = P.stageStatus('mid', 'warmup', list);
  assert.equal(st.items.find((i) => i.id === 'think').checked, true, 'one thought-through position ticks a warm-up');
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

test('prep: every stage has one start button that opens its first unfinished step, and a step can always be repeated', () => {
  const list = [OPENINGS.find((c) => c.id === 'italian'), OPENINGS.find((c) => c.id === 'sicilian')];
  P.startRun('quick');
  for (const stage of P.STAGES) {
    const steps = P.flowSteps(stage, 'quick', list);
    assert.ok(steps.length >= 1, `${stage} has steps`);
    for (const s of steps) assert.ok(/^#\//.test(s.href), `${stage}/${s.id} href`);
    assert.equal(P.stageStartHref(stage, 'quick', list), steps[0].href, `${stage}: nothing ticked, so it starts with the first step`);
    assert.ok(P.stageContents(stage, 'quick', list).length > 0);
  }
  // Openings and Endgames are one step each; the Middlegame starts with the thinking routine, then positions, tactics and the required lessons
  assert.equal(P.flowSteps('open', 'quick', list).length, 1);
  assert.equal(P.flowSteps('end', 'quick', list).length, 1);
  const mid = P.flowSteps('mid', 'quick', list).map((s) => s.id);
  assert.deepEqual(mid.slice(0, 3), ['think', 'gym', 'puz']);
  assert.equal(mid.length, 3 + P.MODES.quick.lessons);
  assert.ok(P.flowSteps('mid', 'warmup', list).length === 3, 'a warm-up has no required lessons');
  const think = P.flowSteps('mid', 'quick', list)[0];
  assert.ok(think.href.startsWith('#/learn/middlegames/think?') && think.href.includes('flow=1') && think.href.includes('from=prep') && think.href.includes(`goal=${P.MODES.quick.think}`), think.href);
  // the gym step covers every opening in one visit
  const gym = P.flowSteps('mid', 'quick', list)[1];
  assert.ok(gym.href.includes('c=italian,sicilian') && gym.href.includes('flow=1') && gym.href.includes(`goal=${P.MODES.quick.gym * 2}`), gym.href);
  // ticking everything in a stage keeps the start button working ("do it again") and there is no next step
  const items = P.stageItems('end', 'quick', list);
  for (const it of items) P.toggleCheck(it.id);
  assert.equal(P.nextFlowStep('end', 'quick', list), null);
  assert.ok(P.stageStartHref('end', 'quick', list), 'a finished stage can be played again');
  assert.equal(P.continueHref('mid', 'les:tactics/forks'), '#/prep/middlegame?go=les%3Atactics%2Fforks');
  P.endRun();
});

test('prep: every new run deals different Key lines, and they all get their turn', () => {
  P.setPicks('w', ['italian']); P.setPicks('b', ['sicilian', 'french']);
  const list = P.tournamentList();
  for (const mode of ['warmup', 'quick', 'full']) {
    let last = [];
    const seen = new Set();
    for (let i = 0; i < 9; i++) {
      P.startRun(mode);
      const ids = P.stageItems('open', mode, list).map((x) => x.id);
      assert.notDeepEqual(ids.slice().sort(), last.slice().sort(), `${mode}: same set twice in a row`);
      if (mode !== 'full') assert.ok(ids.every((x) => !last.includes(x)), `${mode}: a line repeated straight away`);
      ids.forEach((x) => seen.add(x));
      // the set does not change under you while the run is open
      P.ensureSession();
      assert.deepEqual(P.stageItems('open', mode, list).map((x) => x.id), ids);
      last = ids;
    }
    assert.equal(seen.size, list.length * 5, `${mode}: every Key line comes round`);
  }
  P.endRun();
});

test('prep: going again after finishing the openings deals new lines and clears their ticks', () => {
  const list = P.tournamentList();
  P.startRun('warmup');
  const first = P.stageItems('open', 'warmup', list);
  for (const i of first) P.toggleCheck(i.id);
  assert.equal(P.stageStatus('open', 'warmup', list).complete, true);
  P.redeal('warmup');
  const next = P.stageItems('open', 'warmup', list);
  assert.ok(next.every((i) => !i.checked && !first.some((f) => f.id === i.id)));
  P.endRun();
});
