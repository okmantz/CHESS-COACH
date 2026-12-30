// Learn > Fundamentals: the five-unit course after John Bartholomew's "Chess Fundamentals" videos.
// Routes: #/learn/fundamentals            course home (next step, your weak spots, units)
//         #/learn/fundamentals/<unit>     one video and its concepts
//         #/learn/fundamentals/<concept>  Learn, Example, Practice, Test, Play (?stage=)
//         #/learn/fundamentals/smart      a mixed set aimed at your weak spots
//         #/learn/fundamentals/placement  one position per concept
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, progress, pageHead } from '../ui.js';
import { Board } from '../board.js';
import { judgeMove } from '../judge.js';
import { withTimeout, fallbackMove } from '../safeengine.js';
import { legalTargetsFor, checkSquare, gameOverReason, engineSafe } from '../chessutil.js';
import { coachPanel } from '../coachpanel.js';
import { playForMove } from '../sound.js';
import { isPhone, revealBelow } from '../playout.js';
import { UNITS, CONCEPTS, PLAYLIST, conceptById, unitById, conceptsOf, kindOf } from '../data/fundamentals.js';
import { FUND_BANK } from '../data/fundbank.js';
import * as F from '../fundcoach.js';
import * as P from '../fundplan.js';

const BASE = '#/learn/fundamentals';
const STAGES = [['learn', 'Learn'], ['example', 'Example'], ['practice', 'Practice'], ['test', 'Test'], ['apply', 'Play']];
const GREEN = '#7fb855', RED = '#ff5d5d', BLUE = '#5aa9ff';
const arrow = (uci, color = GREEN, extra = {}) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), color, opacity: 0.9, ...extra });
const bank = (id) => FUND_BANK[id] || [];
const sideName = (fen) => F.SIDE[fen.split(' ')[1]];
const pct = (v) => `${Math.round(v * 100)}%`;
const ext = (href, ...kids) => h('a.btn.small', { href, target: '_blank', rel: 'noopener' }, ...kids);
const DISCLAIMER = 'The lessons and positions here are written for this app around each video\'s theme. They are not a transcript, so watch the video too.';

export function fundamentalsPage(root, ctx, id) {
  let dead = false;
  let teardown = () => {};
  // 'in-learn' locks page scrolling (css/stable.css), so it is only on while a board is on screen: layout() adds it,
  // clean() removes it, and lessons, test intros and results scroll like any other page.
  const clean = () => { try { teardown(); } catch (e) { console.warn(e); } teardown = () => {}; document.body.classList.remove('in-learn'); };
  const view = h('div.fund');
  root.append(view);
  const state = () => store.get();

  if (!id) home();
  else if (unitById(id)) unitPage(unitById(id));
  else if (conceptById(id)) conceptPage(conceptById(id), ctx.query.stage);
  else if (id === 'smart') smartPage();
  else if (id === 'placement') placementPage();
  else ctx.navigate(BASE);

  return () => { dead = true; clean(); };

  /* ================================================================ overview screens */

  function badge(cid) {
    const l = P.levelOf(state(), cid);
    return h(`span.fund-badge.l${l}`, l === 4 ? '★ Mastered' : P.LEVELS[l]);
  }
  function conceptRow(c, extra) {
    const acc = P.accuracy(state(), c.id);
    return h('a.fund-row', { href: `${BASE}/${c.id}` },
      h('span.grow', h('b', c.name), h('span.xs.muted', extra || (acc == null ? c.habit : `${pct(acc)} right lately · ${c.habit}`))),
      badge(c.id), icon('right', 16));
  }
  function home() {
    const s = state();
    // draw at once with what is already worked out; the rest of your games are read in the background
    const ev = P.gameEvidence(s, { cachedOnly: true });
    const next = P.nextStep(s, Date.now(), ev);
    const waiting = P.pendingMistakes(s).length;
    const reading = waiting ? h('p.small.muted', { role: 'status' }, `Reading your games… 0 of ${waiting}`) : null;
    const need = P.needScores(s, ev).filter((x) => x.games > 0 || (x.acc != null && x.acc < 0.75)).slice(0, 4);
    const strong = CONCEPTS.filter((c) => P.levelOf(s, c.id) >= 3);
    const due = P.reviewDue(s);
    const games = (s.mistakes || []).filter((m) => !m.source).length;
    view.replaceChildren(
      pageHead('Chess Fundamentals', { sub: 'Five videos, 27 skills. Learn each one, drill it, pass the test, then keep it.' }),
      h('div.card.fund-hero',
        h('div.row.between', h('b', 'Course progress'), h('span.small.muted', `${strong.length} of ${CONCEPTS.length} tests passed · ${CONCEPTS.filter((c) => P.levelOf(s, c.id) === 4).length} mastered`)),
        progress(P.courseProgressValue(s), { height: 8 }),
        next ? h('div.fund-next', h('div.grow', h('span.xs.muted', 'NEXT'), h('b', next.concept.name), h('span.small.muted', next.why)),
          h('a.btn.primary', { href: `${BASE}/${next.concept.id}?stage=${next.stage}` }, 'Start', icon('right', 16)))
          : h('p.m0', 'Every concept has a passed test. Keep the reviews coming to master them.'),
        h('div.row.tight', h('a.btn.small', { href: `${BASE}/smart` }, icon('target', 14), 'Smart practice'),
          h('a.btn.small', { href: `${BASE}/placement` }, icon('chart', 14), 'Placement check'), ext(PLAYLIST, icon('tri', 13), 'Watch the playlist'))),
      due.length ? h('div.card', h('h3', `Due for review (${due.length})`), h('p.small.muted', 'Passing a review on a later day turns a passed test into Mastered.'), due.map((c) => h('a.fund-row', { href: `${BASE}/${c.id}?stage=test` }, h('span.grow', h('b', c.name)), badge(c.id), icon('right', 16)))) : null,
      h('div.card', h('h3', 'Your weak spots'), reading,
        need.length ? need.map((x) => conceptRow(conceptById(x.id), x.games ? `Seen in ${x.games} mistake${x.games === 1 ? '' : 's'} from your games${x.acc != null ? ` · ${pct(x.acc)} in drills` : ''}` : `${pct(x.acc)} right in drills lately`))
          : h('p.small.muted.m0', games ? 'No clear weak spot yet. Do the placement check or a few drills.' : 'Play a game and review it, or do the placement check. Your mistakes are then sorted into these skills and practice leans towards them.'),
        strong.length ? h('p.small.muted', h('b', 'Strengths: '), F.list(strong.slice(0, 6).map((c) => c.name.toLowerCase())), '.') : null),
      ...UNITS.map((u) => {
        const up = P.unitProgress(s, u.id);
        return h('div.card.fund-unit',
          h('a.fund-unit-head', { href: `${BASE}/${u.id}` }, h('span.fund-unit-ic', u.icon), h('span.grow', h('span.xs.muted', `UNIT ${u.n} · VIDEO ${u.n}`), h('b', u.name), h('span.xs.muted', `${up.done}/${up.total} passed`)), icon('right', 18)),
          progress(up.value, { height: 5 }),
          conceptsOf(u.id).map((c) => conceptRow(c)));
      }),
      h('p.xs.muted', DISCLAIMER),
    );
    if (waiting) {
      P.studyMistakes(s, { shouldStop: () => dead, onProgress: (done, total) => { reading.textContent = `Reading your games… ${done} of ${total}`; } })
        .then((finished) => { if (finished && !dead) home(); });
    }
  }
  function unitPage(u) {
    view.replaceChildren(
      h('a.small', { href: BASE }, '← Fundamentals'),
      pageHead(`${u.n}. ${u.name}`, { sub: u.goal }),
      h('div.card', h('div.row.tight', ext(u.video, icon('tri', 13), `Watch video ${u.n}`), ext(PLAYLIST, 'Full playlist')),
        h('p.small.muted.m0', 'Watch it once before you start, and again after you have passed the unit. ', DISCLAIMER)),
      h('div.card', conceptsOf(u.id).map((c) => conceptRow(c))),
    );
  }

  /* ================================================================ one concept */

  function conceptPage(c, wanted) {
    const unit = unitById(c.unit);
    const items = bank(c.id);
    let stage = STAGES.some(([k]) => k === wanted) ? wanted : ['learn', 'practice', 'practice', 'test', 'test'][P.levelOf(state(), c.id)];
    const tabsEl = h('div.fund-tabs', { role: 'tablist' });
    const body = h('div.fund-body');
    view.replaceChildren(
      h('div.fund-head',
        h('a.small.fund-back', { href: `${BASE}/${unit.id}`, 'aria-label': `Back to unit ${unit.n}: ${unit.name}` }, h('span', '←'), h('span.fund-back-text', ` Unit ${unit.n}: ${unit.name}`)),
        h('div.row.between.fund-title', h('h2.m0', c.name), h('span.fund-badge-slot', badge(c.id)))), tabsEl, body);
    const show = (k) => {
      if (dead) return;
      clean(); stage = k;
      tabsEl.replaceChildren(...STAGES.map(([id2, name]) => h('button.chip', { type: 'button', role: 'tab', class: id2 === k ? 'active' : '', 'aria-selected': String(id2 === k), onclick: () => show(id2) }, name)));
      view.querySelector('.fund-badge-slot').replaceChildren(badge(c.id));
      body.replaceChildren();
      if (k !== 'learn' && !items.length) { body.append(h('div.card', 'No positions are available for this skill yet.')); return; }
      if (k === 'learn') lesson();
      else if (k === 'example') example();
      else if (k === 'practice') practice();
      else if (k === 'test') test();
      else apply();
      // on a narrow phone the tab strip scrolls sideways: keep the current tab on screen
      const on = tabsEl.querySelector('.active');
      if (on) tabsEl.scrollLeft = on.offsetLeft - tabsEl.offsetLeft - (tabsEl.clientWidth - on.offsetWidth) / 2;
    };

    function lesson() {
      body.append(h('div.card',
        h('p', c.idea),
        h('h3', 'The routine'), h('ol.fund-steps', c.steps.map((x) => h('li', x))),
        h('h3', 'The usual mistake'), h('p', c.trap),
        h('div.say.good', h('b', 'Habit: '), c.habit),
        h('div.row.tight', ext(unit.video, icon('tri', 13), `Video ${unit.n}: ${unit.name}`),
          h('button.btn.primary', { type: 'button', onclick: () => { store.update((s) => { P.record(s, c.id).learned = Date.now(); }); show('example'); } }, 'See an example', icon('right', 16)))),
        h('p.xs.muted', DISCLAIMER));
    }
    function example() {
      let i = 0;
      const draw = () => {
        clean(); body.replaceChildren();
        const item = items[i];
        const { board, side } = layout(body, item.f, c);
        const out = h('div.fund-fb');
        const reveal = () => {
          out.replaceChildren(...solutionView(board, c, item));
          btn.classList.add('hidden');
          revealBelow(out);
        };
        const btn = h('button.btn.primary', { type: 'button', onclick: reveal }, 'Show the thinking');
        side.append(h('div.card', h('b', 'Worked example'), h('p', promptFor(c, item)), h('p.small.muted', 'Run the routine yourself first:'), h('ol.fund-steps.small', c.steps.map((x) => h('li', x)))), out,
          h('div.row.tight.fund-actions.learn-actions', btn, h('button.btn', { type: 'button', onclick: () => { i = (i + 1) % Math.min(items.length, 6); draw(); } }, 'Another example'), h('button.btn', { type: 'button', onclick: () => show('practice') }, 'Practice')));
        teardown = () => board.destroy();
      };
      draw();
    }
    function practice() {
      const picks = P.pickPositions(state(), c.id, items, 8);
      runSet(body, picks.map((item) => ({ concept: c, item })), {
        mode: 'practice', title: 'Practice',
        done: (res) => summary(body, res, [
          P.levelOf(state(), c.id) >= 2 ? ['Take the test', () => show('test'), true] : null,
          ['Another set', () => show('practice'), P.levelOf(state(), c.id) < 2],
          ['Re-read the lesson', () => show('learn')],
        ], P.levelOf(state(), c.id) >= 2 ? 'You are ready for the test.' : `Get ${P.PRACTICE_NEED} of your last 10 right first time, without hints, then take the test.`),
      });
    }
    function test() {
      const picks = P.pickPositions(state(), c.id, items, P.TEST_SIZE, { test: true });
      const need = Math.ceil((picks.length * P.TEST_PASS) / P.TEST_SIZE);
      body.append(h('div.card', h('b', 'Test'), h('p', `${picks.length} positions, one try each, no hints. You need ${need} to pass.`),
        h('p.small.muted', 'Pass it, then pass it again on a later day to master the skill.'),
        h('button.btn.primary', { type: 'button', onclick: () => { body.replaceChildren(); runSet(body, picks.map((item) => ({ concept: c, item })), { mode: 'test', title: 'Test', done }); } }, 'Start the test')));
      function done(res) {
        const score = res.filter((r) => r.ok).length;
        let outcome;
        store.update((s) => { outcome = P.finishTest(s, c.id, score, picks.length); });
        store.flush(); store.logActivity('lessons');
        view.querySelector('.fund-badge-slot').replaceChildren(badge(c.id));
        const msg = { mastered: 'Mastered. You held the skill on a later day.', passed: `Passed with ${score}/${picks.length}. Come back tomorrow or later and pass it again to master it.`, failed: `${score}/${picks.length}. You need ${need}. The ones you missed will come back in practice.`, lapsed: `${score}/${picks.length}. This one has slipped, so it goes back to practice.` }[outcome];
        const nx = CONCEPTS[CONCEPTS.indexOf(c) + 1];
        summary(body, res, [
          outcome === 'passed' || outcome === 'mastered' ? (nx ? [`Next: ${nx.name}`, () => ctx.navigate(`${BASE}/${nx.id}`), true] : ['Course home', () => ctx.navigate(BASE), true]) : ['Practise the misses', () => show('practice'), true],
          ['Play it in a game', () => show('apply')],
        ], msg);
      }
    }
    function apply() {
      // a position where the skill has something to do, then a short game with every move reviewed
      const pool = c.move ? items : conceptsOf(c.unit).filter((x) => x.move).flatMap((x) => bank(x.id));
      const src = pool.length ? pool : items;
      const item = P.pickPositions(state(), c.id, src, 1)[0];
      playOut(body, c, item, () => show('apply'));
    }
    show(stage);
  }

  /* ================================================================ mixed sets */

  function smartPage() {
    const s = state();
    const body = h('div.fund-body');
    view.replaceChildren(h('a.small', { href: BASE }, '← Fundamentals'), h('h2.m0', 'Smart practice'), h('p.small.muted', 'A mix weighted towards what your games and drills show you need most.'), body);
    if (P.pendingMistakes(s).length) {
      const status = h('div.card', { role: 'status' }, 'Building your mix from your games…');
      body.append(status);
      P.studyMistakes(s, { shouldStop: () => dead, onProgress: (done, total) => { status.textContent = `Building your mix from your games… ${done} of ${total}`; } })
        .then((finished) => { if (finished && !dead) { body.replaceChildren(); startSmart(s, body); } });
    } else startSmart(s, body);
  }
  function startSmart(s, body) {
    const ids = P.smartMix(s, 10, { evidence: P.gameEvidence(s, { cachedOnly: true }) });
    const used = new Set();
    const set = ids.map((cid) => {
      const item = P.pickPositions(s, cid, bank(cid).filter((x) => !used.has(P.posKey(x))), 1)[0];
      if (item) used.add(P.posKey(item));
      return item ? { concept: conceptById(cid), item } : null;
    }).filter(Boolean);
    runSet(body, set, { mode: 'practice', title: 'Smart practice', showName: true, done: (res) => summary(body, res, [['Another set', () => ctx.navigate(`${BASE}/smart?t=${Date.now()}`), true], ['Course home', () => ctx.navigate(BASE)]], 'Skills you missed are now weighted higher.') });
  }
  function placementPage() {
    const body = h('div.fund-body');
    view.replaceChildren(h('a.small', { href: BASE }, '← Fundamentals'), h('h2.m0', 'Placement check'), body);
    body.append(h('div.card', h('p', `One position for each of the ${CONCEPTS.length} skills, no hints. It takes about 15 minutes and you can stop whenever you like: every answer is saved.`),
      h('button.btn.primary', { type: 'button', onclick: () => {
        body.replaceChildren();
        const set = CONCEPTS.map((c) => ({ concept: c, item: P.pickPositions(state(), c.id, bank(c.id), 1, { test: true })[0] })).filter((x) => x.item);
        runSet(body, set, { mode: 'placement', title: 'Placement', showName: true, done: (res) => summary(body, res, [['See my plan', () => ctx.navigate(BASE), true]], 'The course home now starts from your weak spots.') });
      } }, 'Start')));
  }

  /* ================================================================ drill runner */

  function layout(host, fen, c) {
    const boardEl = h('div.board-box', { dataset: { fen } });
    const side = h('div.side-col');
    host.append(h('div.game-layout.learn-layout.fund-layout', h('div.board-col', boardEl), side));
    document.body.classList.add('in-learn');
    window.scrollTo(0, 0);
    const board = new Board(boardEl, { orientation: fen.split(' ')[1], coords: true, legalDots: true, interactive: false });
    board.setPosition(fen, { animate: false, check: checkSquare(new Chess(fen)) });
    return { board, side, concept: c };
  }

  function promptFor(c, item) {
    const s = sideName(item.f);
    if (c.tap) return F.TAP_TESTS[c.tap].prompt(item.f);
    if (c.choice) return F.CHOICE_TESTS[c.choice](item.f, item).question;
    const what = {
      take: 'Win material.', safe: 'Make a move that leaves nothing of yours to be won.', double: 'Attack two things at once.',
      connect: 'Improve how your pieces protect each other.', worst: 'Improve your least active minor piece.', pile: 'Bring another attacker to a target.',
      rooks: 'Give a rook a useful file.', threat: 'They have a threat. Find it and answer it.', forcing: 'Find the forcing move that works.',
      develop: 'Bring a new piece into the game.', castle: 'Get your king safe.', push: 'Make use of your passed pawn.', break: 'Play a pawn break.',
      endgame: 'Find the move that keeps your advantage.', tradeAhead: 'You are material ahead. Make the right trade.',
      keep: 'You are material behind. Keep your chances alive.', recapture: `Take back on ${item.sq} with the right piece.`,
    }[c.move];
    return `${s} to move. ${what}`;
  }

  /** Draws the answer on the board and returns the explanation nodes. */
  function solutionView(board, c, item) {
    if (c.tap) {
      const T = F.TAP_TESTS[c.tap], ans = T.answers(item.f);
      board.setMarks(Object.fromEntries(ans.map((s) => [s, 'good'])));
      return [h('div.say.good', h('b', `Answer: ${ans.join(', ')}`)), h('ul.fund-facts', ans.map((s) => h('li', T.why(item.f, s))))];
    }
    if (c.choice) {
      const q = F.CHOICE_TESTS[c.choice](item.f, item);
      board.setOverlay({ arrows: (q.arrows || []).map((u) => arrow(u, BLUE)), marks: Object.fromEntries((q.marks || []).map((s) => [s, 'warn'])) });
      const good = q.options.find((o) => o.correct);
      return [h('div.say.good', h('b', `Answer: ${good.label}`)), h('p', good.why)];
    }
    const best = item.b;
    board.setArrows([arrow(best), ...(item.pv && item.pv[1] ? [arrow(item.pv[1], RED, { dash: true })] : [])]);
    const t = F.MOVE_TESTS[c.move](item.f, best, item);
    return [h('div.say.good', h('b', `${F.sanOf(item.f, best)} `), t.why),
      h('ul.fund-facts', F.moveFacts(item.f, best).map((x) => h(`li.${x.tone}`, x.text))),
      item.pv && item.pv.length > 1 ? h('p.small', h('b', 'Line: '), F.sanLine(item.f, item.pv, 6), ' (red dashes: their reply)') : null,
      h('div.say', h('b', 'Habit: '), c.habit)];
  }

  function save(c, item, ok, mode) {
    store.update((s) => {
      P.answer(s, c.id, item, ok, { mode });
      store.noteArea(s, `fund:${c.id}`, ok, { label: `Fundamentals: ${c.name}`, href: `${BASE}/${c.id}?stage=practice` });
    });
  }

  /** Run a list of {concept, item}. mode 'practice' allows hints and retries; 'test' and 'placement' do not. */
  function runSet(host, set, o) {
    const results = [];
    let i = 0;
    const next = () => {
      if (dead) return;
      clean(); host.replaceChildren();
      if (i >= set.length) { store.flush(); o.done(results); return; }
      const { concept, item } = set[i];
      const head = h('div.row.between', h('b', `${o.title} ${i + 1} of ${set.length}`), h('span.small.muted', `${results.filter((r) => r.ok).length} right`));
      const { board, side } = layout(host, item.f, concept);
      let recorded = false, hinted = false;
      const strict = o.mode !== 'practice';
      const note = (ok) => {
        if (recorded) return;
        recorded = true;
        const clean1 = ok && !hinted;
        results.push({ ok: clean1, concept, item });
        save(concept, item, clean1, o.mode);
      };
      const fb = h('div.fund-fb', { 'aria-live': 'polite' });
      const actions = h('div.row.tight.fund-actions.learn-actions');
      const nextBtn = () => h('button.btn.primary', { type: 'button', onclick: () => { i++; next(); } }, i + 1 >= set.length ? 'Finish' : 'Next', icon('right', 16));
      side.append(h('div.card', head, progress(i / set.length, { height: 4 }),
        o.showName ? h('p.xs.muted.m0', concept.name) : null,
        h('p.fund-prompt', promptFor(concept, item))), fb, actions);
      let panel = null;
      teardown = () => { if (panel) panel.close(true); board.destroy(); };
      const kind = kindOf(concept);
      if (kind === 'tap') tapDrill();
      else if (kind === 'choice') choiceDrill();
      else moveDrill();

      function explore(fen) {
        if (panel) return;
        board.clearOverlays(); board.setSquareMode(null);
        const slot = h('div');
        side.insertBefore(slot, actions);   // the buttons stay last, so they stay pinned to the bottom
        fb.classList.add('hidden');
        panel = coachPanel({ ctx, board, host: slot, startFen: fen, moves: [], side: fen.split(' ')[1], title: 'Argue it out', onClose: () => { panel = null; slot.remove(); fb.classList.remove('hidden'); board.clearOverlays(); board.setPosition(item.f, { animate: false }); board.setInteractive(false); } });
        if (isPhone()) revealBelow(slot); else slot.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }

      /* ---- tap the squares ---- */
      function tapDrill() {
        const T = F.TAP_TESTS[concept.tap];
        const picked = new Set();
        let locked = false;
        const paint = () => board.setMarks(Object.fromEntries([...picked].map((s) => [s, 'warn'])));
        const arm = () => { locked = false; board.setSquareMode((s) => { if (locked) return; if (picked.has(s)) picked.delete(s); else picked.add(s); paint(); count.textContent = `${picked.size} selected`; }); };
        const count = h('span.small.muted', '0 selected');
        const check = () => {
          const ans = T.answers(item.f);
          const missed = ans.filter((s) => !picked.has(s)), extra = [...picked].filter((s) => !ans.includes(s)), right = ans.filter((s) => picked.has(s));
          const ok = !missed.length && !extra.length;
          note(ok);
          locked = true;
          const reveal = strict || ok;
          board.setMarks(Object.fromEntries([...right.map((s) => [s, 'good']), ...extra.map((s) => [s, 'bad']), ...(reveal ? missed.map((s) => [s, 'warn']) : [])]));
          const lines = (label, arr, tone) => arr.map((s) => h(`li.${tone}`, h('b', `${label} ${s}: `), T.why(item.f, s)));
          fb.replaceChildren(h(`div.say.${ok ? 'good' : 'bad'}`, h('b', ok ? 'All correct.' : `${right.length} of ${ans.length} found${extra.length ? `, ${extra.length} wrong` : ''}.`)),
            h('ul.fund-facts', lines('✓', right, 'good'), lines('✗', extra, 'bad'), reveal ? lines('Missed', missed, 'bad') : null),
            !reveal && missed.length ? h('p.small', `${missed.length} still to find. Go through the pieces one at a time.`) : null,
            h('div.say', h('b', 'Habit: '), concept.habit));
          actions.replaceChildren(...[
            reveal ? null : h('button.btn', { type: 'button', onclick: () => { fb.replaceChildren(); paint(); arm(); buttons(); } }, 'Try again'),
            reveal ? null : h('button.btn', { type: 'button', onclick: () => { actions.replaceChildren(nextBtn()); fb.replaceChildren(...solutionView(board, concept, item)); } }, 'Show answer'),
            nextBtn()].filter(Boolean));
          revealBelow(fb);
        };
        const buttons = () => actions.replaceChildren(h('button.btn.primary', { type: 'button', onclick: check }, 'Check'), count,
          strict ? null : h('button.btn', { type: 'button', onclick: () => { hinted = true; fb.replaceChildren(h('div.say.warn', h('b', 'Hint: '), `There ${T.answers(item.f).length === 1 ? 'is 1 square' : `are ${T.answers(item.f).length} squares`} to find. ${concept.steps[0]}`)); } }, icon('bulb', 14), 'Hint'));
        arm(); buttons();
      }

      /* ---- choose an answer ---- */
      function choiceDrill() {
        const q = F.CHOICE_TESTS[concept.choice](item.f, item);
        board.setOverlay({ arrows: (q.arrows || []).map((u) => arrow(u, BLUE)), marks: Object.fromEntries((q.marks || []).map((s) => [s, 'warn'])) });
        const opts = h('div.fund-options', q.options.map((op) => h('button.btn.block', { type: 'button', onclick: (e) => {
          note(op.correct);
          for (const b of opts.children) b.disabled = true;
          e.currentTarget.classList.add(op.correct ? 'right' : 'wrong');
          const good = q.options.find((x) => x.correct);
          opts.children[q.options.indexOf(good)].classList.add('right');
          fb.replaceChildren(h(`div.say.${op.correct ? 'good' : 'bad'}`, h('b', op.correct ? 'Correct. ' : `Not quite. The answer is "${good.label}". `), op.why),
            op.correct || op.why === good.why ? null : h('p', good.why), h('div.say', h('b', 'Habit: '), concept.habit));
          actions.replaceChildren(h('button.btn', { type: 'button', onclick: () => explore(item.f) }, 'Play it through'), nextBtn());
          revealBelow(fb);
        } }, op.label)));
        actions.replaceChildren();
        side.insertBefore(opts, fb);
        if (!strict) actions.replaceChildren(h('button.btn', { type: 'button', onclick: () => { hinted = true; fb.replaceChildren(h('div.say.warn', h('b', 'Hint: '), concept.steps.join(' '))); } }, icon('bulb', 14), 'Hint'));
      }

      /* ---- make a move ---- */
      function moveDrill() {
        const chess = new Chess(item.f);
        const me = chess.turn();
        let step = 0, busy = false;
        board.o.canSelect = (s) => !busy && chess.get(s) && chess.get(s).color === me;
        board.o.legalTargets = (s) => legalTargetsFor(chess, s);
        board.o.onMove = (m) => { if (busy) return false; const uci = m.from + m.to + (m.promotion || ''); attempt(uci); return true; };
        const hints = [() => concept.steps[0], () => `Look at the piece on ${item.b.slice(0, 2)}.`, () => `The move goes from ${item.b.slice(0, 2)} to ${item.b.slice(2, 4)}.`];
        const hintBtn = h('button.btn', { type: 'button', onclick: () => {
          hinted = true;
          fb.replaceChildren(h('div.say.warn', h('b', 'Hint: '), hints[Math.min(step, 2)]()));
          if (step === 1) board.setHint([item.b.slice(0, 2)]);
          if (step >= 2) board.setArrows([arrow(item.b, BLUE)]);
          step++;
        } }, icon('bulb', 14), 'Hint');
        const ready = () => {
          busy = false; board.clearOverlays(); board.setPosition(item.f, { animate: false, check: checkSquare(chess) }); board.setInteractive(true);
          fb.replaceChildren(); actions.replaceChildren(...(strict ? [] : [hintBtn]));
        };
        async function attempt(uci) {
          busy = true; board.setInteractive(false); board.clearOverlays();
          const r = F.play(item.f, uci);
          if (!r) { ready(); return; }
          board.setPosition(r.fen, { lastMove: { from: uci.slice(0, 2), to: uci.slice(2, 4) }, check: checkSquare(r.chess) });
          playForMove(r.move, r.chess.inCheck());
          fb.replaceChildren(h('div.row', h('div.spin'), h('span', `Checking ${r.move.san}…`))); actions.replaceChildren();
          let judge = null;
          if (engineSafe(r.fen) && !r.chess.isGameOver()) {
            try { const e = await ctx.engine(); judge = await withTimeout(judgeMove(e, item.f, uci, { depth: 14, movetime: 1500, verify: false }), 15000); } catch (err) { judge = null; }
          }
          if (dead || !fb.isConnected) return;
          const x = F.explainMove({ fen: item.f, uci, concept, item, judge });
          if (!judge && !(item.a || []).includes(uci) && x.loss == null) {
            x.facts.push({ tone: 'info', text: 'The engine is not available, so this is judged against the checked answers only.' });
          }
          note(x.ok);
          const buttons = [];
          if (!strict && !x.ok) buttons.push(h('button.btn.primary', { type: 'button', onclick: ready }, icon('undo', 14), 'Try again'));
          buttons.push(h('button.btn', { type: 'button', onclick: () => explore(item.f) }, 'Argue this position'));
          buttons.push(nextBtn());
          actions.replaceChildren(...buttons);
          fb.replaceChildren(...feedbackView(board, item.f, uci, x, strict || x.ok));
          revealBelow(fb);
        }
        ready();
      }
    };
    next();
  }

  function feedbackView(board, fen, uci, x, showBetter) {
    const tone = x.verdict === 'right' ? 'good' : x.verdict === 'partial' ? 'warn' : 'bad';
    const after = F.play(fen, uci);
    const showReply = () => {
      board.setPosition(after.fen, { lastMove: { from: uci.slice(0, 2), to: uci.slice(2, 4) }, animate: false });
      board.setArrows([arrow(x.reply.uci, RED)]);
    };
    const nodes = [
      h(`div.say.${tone}`, h('b', x.title), h('div', x.lead)),
      x.facts.length ? h('div.card.fund-block', h('b', 'What your move did'), h('ul.fund-facts', x.facts.map((f) => h(`li.${f.tone}`, f.text)))) : null,
      x.reply ? h('div.card.fund-block', h('b', 'Their best reply'), h('p.m0', x.reply.text), h('p.xs.muted', x.reply.line), h('button.btn.small', { type: 'button', onclick: showReply }, icon('eye', 13), 'Show it')) : null,
    ];
    if (x.better && showBetter) {
      nodes.push(h('div.card.fund-block', h('b', x.verdict === 'right' ? `Also strong: ${x.better.san}` : `Better: ${x.better.san}`), h('p.m0', x.better.why), h('p.xs.muted', x.better.line),
        h('button.btn.small', { type: 'button', onclick: () => { board.setPosition(fen, { animate: false }); board.setArrows([arrow(x.better.uci)]); } }, icon('eye', 13), 'Show it')));
    } else if (x.better) nodes.push(h('p.small.muted', 'There is a better move. Try again before looking.'));
    nodes.push(h('div.say', h('b', 'Habit: '), x.habit));
    return nodes.filter(Boolean);
  }

  function summary(host, res, buttons, message) {
    clean();
    const score = res.filter((r) => r.ok).length;
    const byConcept = {};
    for (const r of res) { const b = (byConcept[r.concept.id] = byConcept[r.concept.id] || { c: r.concept, n: 0, ok: 0 }); b.n++; if (r.ok) b.ok++; }
    const rows = Object.values(byConcept);
    host.replaceChildren(h('div.card',
      h('h2.m0', `${score} / ${res.length}`), h('p', message),
      rows.length > 1 ? rows.sort((a, b) => a.ok / a.n - b.ok / b.n).map((r) => h('a.fund-row', { href: `${BASE}/${r.c.id}` }, h('span.grow', h('b', r.c.name), h('span.xs.muted', `${r.ok} of ${r.n} right`)), badge(r.c.id), icon('right', 16))) : null,
      h('div.row.tight', buttons.filter(Boolean).map(([t, fn, primary]) => h(`button.btn${primary ? '.primary' : ''}`, { type: 'button', onclick: fn }, t)))));
  }

  /* ================================================================ play it out */

  /** What to look at after each move, for the skill being practised. */
  function checkpoint(c, fen, me) {
    const them = F.opp(me);
    const map = Object.fromEntries(new Chess(fen).board().flat().filter(Boolean).map((p) => [p.square, p]));
    const names = (a) => (a.length ? F.namedList(map, a) : 'nothing');
    if (c.unit === 'loose') return `Loose now. Yours: ${names(F.undefended(fen, me))}. Theirs: ${names(F.undefended(fen, them))}.`;
    if (c.unit === 'coord') { const w = F.worstPieces(fen, me)[0]; return `Undefended pieces of yours: ${names(F.undefended(fen, me))}.${w ? ` Least active: the ${F.PN[w.type]} on ${w.square} (${w.mob} moves).` : ''}`; }
    if (c.unit === 'mistakes') { const t = F.realThreats(fen, me)[0]; return t ? `Their threat right now: ${t.text}` : 'They have no immediate threat. Now look at your checks, captures and threats.'; }
    if (c.unit === 'pawns') { const a = F.pawnFacts(fen, me), b = F.pawnFacts(fen, them); const weak = (f) => [...new Set([...f.isolated, ...f.doubled, ...f.backward])]; return `Weak pawns. Yours: ${weak(a).join(', ') || 'none'}. Theirs: ${weak(b).join(', ') || 'none'}. Passed: ${[...a.passed, ...b.passed].join(', ') || 'none'}.`; }
    const d = F.materialLead(fen, me);
    return d > 0 ? `You are ${d} points ahead: trade pieces, keep pawns.` : d < 0 ? `You are ${-d} points behind: keep pieces on and stay active.` : 'Material is level: only trade when it gains something.';
  }

  function playOut(host, c, item, again) {
    const TARGET = 8;
    const me = item.f.split(' ')[1];
    const chess = new Chess(item.f);
    const marks = [];
    const { board, side } = layout(host, item.f, c);
    let busy = false, stopped = false, panel = null;
    const fb = h('div.fund-fb', { 'aria-live': 'polite' });
    const status = h('span.small.muted');
    const check = h('p.small.m0');
    const actions = h('div.row.tight.fund-actions.learn-actions', h('button.btn', { type: 'button', onclick: again }, 'New position'));
    side.append(h('div.card', h('b', `Play ${TARGET} moves as ${F.SIDE[me]}`), status, h('p.small', h('b', 'Focus: '), c.habit), check), fb, actions);
    teardown = () => { stopped = true; if (panel) panel.close(true); board.destroy(); };
    const live = () => !dead && !stopped && fb.isConnected;
    const refresh = () => {
      status.textContent = ` ${marks.length} of ${TARGET} played · ${marks.filter(Boolean).length} sound`;
      check.textContent = checkpoint(c, chess.fen(), me);
    };
    const turnOn = () => { busy = false; board.setInteractive(!chess.isGameOver() && marks.length < TARGET); refresh(); };
    board.o.canSelect = (s) => !busy && chess.get(s) && chess.get(s).color === me && chess.turn() === me;
    board.o.legalTargets = (s) => legalTargetsFor(chess, s);
    board.o.onMove = (m) => { if (busy || chess.turn() !== me) return false; move(m.from + m.to + (m.promotion || '')); return true; };

    async function move(uci) {
      busy = true; board.setInteractive(false); board.clearOverlays();
      const before = chess.fen();
      let mv; try { mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { turnOn(); return; }
      board.setPosition(chess.fen(), { lastMove: { from: mv.from, to: mv.to }, check: checkSquare(chess) });
      playForMove(mv, chess.inCheck());
      fb.replaceChildren(h('div.row', h('div.spin'), h('span', `Checking ${mv.san}…`)));
      let judge = null, engine = null;
      try { engine = await ctx.engine(); if (!chess.isGameOver()) judge = await withTimeout(judgeMove(engine, before, uci, { depth: 14, movetime: 1500, verify: false }), 15000); } catch (e) { judge = null; }
      if (!live()) return;
      const lost = F.hanging(chess.fen(), me).filter((s) => !(s === mv.to && F.captureGain(before, uci) >= 0));
      const sound = chess.isCheckmate() || (judge ? judge.loss <= F.SOUND_LOSS : !lost.length);
      marks.push(sound);
      store.update((s) => store.noteArea(s, `fund:${c.id}`, sound, { label: `Fundamentals: ${c.name}`, href: `${BASE}/${c.id}?stage=practice` }));
      const x = F.explainMove({ fen: before, uci, concept: c.move ? c : { move: 'safe', habit: c.habit }, judge });
      const best = judge && judge.best !== uci ? judge.best : null;
      const title = sound ? (best ? `${mv.san} is sound.` : `${mv.san} is the best move.`) : judge ? `${mv.san} is a mistake (about ${Math.round(judge.loss)}% of your winning chances).` : `${mv.san} leaves something to be won.`;
      const skill = c.move ? F.MOVE_TESTS[c.move](before, uci, {}) : null;
      fb.replaceChildren(
        h(`div.say.${sound ? 'good' : 'bad'}`, h('b', title), h('div', F.moveWords(before, uci, 3))),
        skill ? h('p.small', h('b', `${c.name}: `), skill.why) : null,
        x.facts.length ? h('ul.fund-facts', x.facts.map((f) => h(`li.${f.tone}`, f.text))) : null,
        x.reply ? h('p.small', h('b', 'Their best reply: '), x.reply.text) : null,
        best && !sound ? h('p.small', h('b', `Better was ${F.sanOf(before, best)}. `), F.moveWords(before, best, 2), ` Line: ${F.sanLine(before, judge.bestPv, 5)}`) : null,
      );
      actions.replaceChildren(...[
        sound ? null : h('button.btn.primary', { type: 'button', onclick: () => { chess.undo(); marks.pop(); board.setPosition(chess.fen(), { animate: false }); if (best) board.setArrows([arrow(best)]); fb.replaceChildren(); actions.replaceChildren(h('button.btn', { type: 'button', onclick: again }, 'New position')); turnOn(); } }, icon('undo', 14), 'Take it back'),
        sound ? null : h('button.btn', { type: 'button', onclick: () => reply() }, 'Play on'),
        h('button.btn', { type: 'button', onclick: again }, 'New position')].filter(Boolean));
      refresh();
      revealBelow(fb);
      if (sound) reply();

      async function reply() {
        if (!live() || chess.turn() === me) return;
        if (chess.isGameOver() || marks.length >= TARGET) return finish();
        busy = true; board.setInteractive(false);
        const fen = chess.fen();
        let u = null;
        try { const r = await withTimeout(engine.go({ fen, depth: 10, movetime: 800 }), 8000); u = r.bestmove; } catch (e) { u = null; }
        if (!live() || chess.fen() !== fen) return;
        u = u || fallbackMove(fen);
        const om = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        board.setPosition(chess.fen(), { lastMove: { from: om.from, to: om.to }, check: checkSquare(chess) });
        playForMove(om, chess.inCheck());
        actions.replaceChildren(h('button.btn', { type: 'button', onclick: again }, 'New position'));
        if (chess.isGameOver()) return finish();
        turnOn();
      }
    }
    function finish() {
      refresh();
      board.setInteractive(false);
      const good = marks.filter(Boolean).length;
      fb.append(h(`div.say.${good >= marks.length - 1 ? 'good' : 'warn'}`, h('b', `${good} of ${marks.length} moves were sound.`), h('div', chess.isGameOver() ? `Game over by ${gameOverReason(chess)}.` : good >= marks.length - 1 ? 'The habit is holding.' : `Slow down and run the routine before each move: ${c.steps.join(' ')}`)));
      actions.replaceChildren(h('button.btn.primary', { type: 'button', onclick: again }, 'Play another'), h('button.btn', { type: 'button', onclick: () => ctx.navigate(BASE) }, 'Course home'));
    }
    turnOn();
  }
}
