// The Program: assessment → report → a daily session built from your weaknesses → the road from 0 to 2800+.
import * as store from '../store.js';
import { h, icon, pageHead, confirmDialog, progress } from '../ui.js';
import { MASTERS, masterById } from '../data/masters.js';
import { SKILLS, skillById, STAGES, stageFor, gate, rankSkills, showRating } from '../program/model.js';
import { HABITS } from '../program/plan.js';
import { runDrill } from '../program/runner.js';
import * as P from '../program/state.js';
import { drillSource, reviewSource, testSource } from '../program/sources.js';

const LEVELS = [['New to chess', 250], ['I know the rules', 600], ['Casual player', 1000], ['Club player', 1400], ['Strong club player', 1800], ['Expert or above', 2100]];
const TIMES = [15, 30, 60];
const tag = (t) => h('span.tag', t);

export default async function programPage(view, ctx) {
  const root = h('div.page.pg');
  view.replaceChildren(root);
  let teardown = () => {};
  const clean = () => { teardown(); teardown = () => {}; document.body.classList.remove('in-learn'); };
  const show = (...kids) => { clean(); root.replaceChildren(...kids.filter(Boolean)); window.scrollTo(0, 0); };
  const go = (hash) => { if (ctx.path === hash || location.hash === hash) render(); else ctx.navigate(hash); };

  function render() {
    const [mode, arg] = ctx.params;
    const p = P.prog();
    if (mode === 'drill') P.ensure();
    else if (!p || (!p.assessed && mode !== 'assess')) return welcome();
    if (mode === 'assess') return assess(+ctx.query.n || 24);
    if (mode === 'session') return session(arg);
    if (mode === 'drill' && skillById(arg)) return drill(skillById(arg), 8, () => go('#/program'));
    if (mode === 'road') return road();
    return hub();
  }

  /* ------------------------------------------------ first visit */
  function welcome() {
    let level = null, minutes = 30, length = 24;
    const seg = (items, get, set) => {
      const row = h('div.pg-choices');
      const draw = () => row.replaceChildren(...items.map(([label, v]) => h('button.chip.pg-choice', { type: 'button', class: get() === v ? 'on' : '', 'aria-pressed': get() === v ? 'true' : 'false', onclick: () => { set(v); draw(); } }, label)));
      draw(); return row;
    };
    show(
      pageHead('Your training program', { eyebrow: 'Program', sub: 'Find your real strengths and weaknesses, then train them the way champions do.' }),
      h('div.card.pg-how', h('ol.how-steps',
        h('li', h('b', 'Measure'), ' an adaptive test across nine skills'),
        h('li', h('b', 'Target'), ' daily work on your weakest ones'),
        h('li', h('b', 'Explain'), ' why each miss happened and which habit fixes it'),
        h('li', h('b', 'Re-test'), ' and move up a stage'))),
      h('div.card', h('h3', 'Where would you put yourself?'), h('p.small.muted', 'Only a starting guess. The test corrects it.'), seg(LEVELS, () => level, (v) => { level = v; }),
        h('h3.mt', 'Time per day'), seg(TIMES.map((t) => [`${t} min`, t]), () => minutes, (v) => { minutes = v; }),
        h('h3.mt', 'Assessment'), seg([['Quick: 14 positions', 14], ['Full: 24 positions', 24], ['Deep: 40 positions', 40]], () => length, (v) => { length = v; }),
        h('button.btn.primary.big.block.mt', { type: 'button', onclick: () => { if (!P.prog()) P.create(level, minutes); else store.update((s) => { s.program.minutes = minutes; }); go(`#/program/assess?n=${length}`); } }, 'Start the assessment', icon('right', 18))));
  }

  /* ------------------------------------------------ assessment */
  function assess(total) {
    if (!P.prog()) P.create(null);
    show();
    teardown = runDrill(root, ctx, {
      title: 'Assessment', total, mode: 'test', next: testSource(ctx, total),
      onExit: (results) => { if (results.length >= 10) finishTest(results); else go('#/program'); },
      onDone: (results) => finishTest(results),
    });
  }
  function finishTest(results) {
    store.update((s) => { s.program.assessed = Date.now(); s.program.assessment = { date: Date.now(), total: results.length, missed: results.filter((r) => r.score < 0.75).length }; s.program.session = null; });
    P.snapshot();
    report(results);
  }
  function report(results) {
    const e = P.estimate();
    const ranked = rankSkills(P.prog().skills);
    const missed = results.filter((r) => r.score < 0.75 && r.item.type !== 'safety').length;
    show(
      pageHead('Your report', { eyebrow: 'Assessment complete', sub: `${results.length} positions. ${missed ? 'The ones you missed come back in your sessions.' : 'No misses to repair.'}` }),
      scoreCard(e),
      h('div.card', h('h3', 'Work on these first'), ranked.slice(0, 3).map((k) => h('div.pg-weak', h('b', k.name), h('p.small.muted.m0', `${k.what} Habit: ${k.habit}`))),
        h('p.small.mt-s', h('b', 'Strongest: '), ranked.slice(-2).reverse().map((k) => k.name.toLowerCase()).join(' and '), '. These are your weapons: choose openings that use them.')),
      skillCard(),
      h('button.btn.primary.big.block', { type: 'button', onclick: () => go('#/program') }, 'Open today\'s session', icon('right', 18)));
  }

  /* ------------------------------------------------ cards */
  function scoreCard(e) {
    const st = stageFor(e.rating);
    return h('div.card.pg-score',
      h('div.pg-rating', h('b', showRating(e.rating)), h('span.small.muted', `± ${e.range}`)),
      h('div.grow', h('h3.m0', st.name), h('div.small.muted', st.goal), progress(st.progress, { height: 7 }),
        h('div.xs.faint', st.next ? `Next: ${st.next.name} at ${st.next.floor}` : 'Top stage')),
      h('p.xs.faint.pg-note', 'An in-app estimate from positions and games here. It is not a FIDE or online rating and can differ by a few hundred points.'));
  }
  function skillCard() {
    const p = P.prog();
    const top = Math.max(1600, ...SKILLS.map((s) => p.skills[s.id].mu)) + 100;
    return h('div.card', h('h3', 'Skills'), h('p.small.muted', 'Tap one to train it now.'), rankSkills(p.skills).map((k) => h('a.pg-skill', { href: `#/program/drill/${k.id}` },
      h('span.pg-skill-name', k.name), h('span.bar', h('i', { style: { width: Math.max(4, Math.min(100, (k.mu / top) * 100)) + '%', background: k.gap < -80 ? 'var(--bad)' : k.gap > 80 ? 'var(--good)' : 'var(--accent)' } })),
      h('span.pg-skill-num', k.n >= 2 ? showRating(k.mu) : '?'))));
  }

  /* ------------------------------------------------ hub */
  function hub() {
    const p = P.prog();
    const e = P.estimate() || { rating: p.skills.tactics.mu, range: 400 };
    const ses = P.todaySession();
    const nextStep = ses.steps.find((s) => !s.done);
    const stale = Date.now() - p.assessed > 30 * 86400000;
    const habits = Object.entries(p.habits).sort((a, b) => b[1] - a[1]).slice(0, 2);
    const st = stageFor(e.rating);
    show(
      pageHead('Your program', { eyebrow: 'Program', sub: 'Do today\'s session. Everything else is optional.', actions: h('a.btn.small', { href: '#/program/road' }, icon('flag', 14), 'Road to 2800') }),
      h('div.pg-grid',
        h('div.col',
          h('div.card.pg-today',
            h('div.row.between', h('h3.m0', `Today · ${p.minutes} min`), h('div.seg', TIMES.map((t) => h('button', { type: 'button', class: p.minutes === t ? 'active' : '', onclick: () => { store.update((s) => { s.program.minutes = t; s.program.session = null; }); render(); } }, `${t}`)))),
            h('ol.pg-steps', ses.steps.map((s) => h('li', { class: s.done ? 'done' : s === nextStep ? 'now' : '' },
              h('button.pg-step', { type: 'button', onclick: () => go(`#/program/session/${s.id}`) }, h('span.pg-dot', s.done ? icon('check', 14) : ''), h('span.grow', h('b', s.title), h('span.small.muted', s.why)), icon('right', 16))))),
            nextStep ? h('button.btn.primary.big.block', { type: 'button', onclick: () => go(`#/program/session/${nextStep.id}`) }, ses.steps.some((s) => s.done) ? 'Continue' : 'Start session', icon('right', 18))
              : h('div.say.good', 'Session complete. Come back tomorrow, or train any skill below.')),
          habits.length ? h('div.card.pg-habit', h('h3', 'Your thinking habits to fix'), habits.map(([id, n]) => h('p.small', h('b', `${HABITS[id].name} (${n}×). `), HABITS[id].fix))) : null,
          stale ? h('div.card', h('h3', 'Time to re-test'), h('p.small.muted', 'Your last assessment is over a month old.'), h('a.btn', { href: '#/program/assess?n=24' }, 'Re-test now')) : null),
        h('div.col',
          scoreCard(e),
          skillCard(),
          mentorCard(st),
          h('div.row', h('a.btn', { href: '#/program/assess?n=24' }, icon('repeat', 14), 'Re-test'), h('button.btn.ghost', { type: 'button', onclick: async () => { if (await confirmDialog('Delete your program data (skills, history, review queue)? Games and lessons are kept.', { ok: 'Delete', danger: true })) { store.update((s) => { s.program = null; }); render(); } } }, 'Reset program')))));
  }

  /** The grandmasters whose games and rules feed your current work. */
  function mentorCard(st) {
    const weakest = rankSkills(P.prog().skills).slice(0, 2);
    const ids = [...new Set([...weakest.flatMap((k) => k.masters.slice(0, 2)), ...st.masters])].slice(0, 4);
    return h('div.card', h('h3', 'Study these players now'), h('div.pg-mentors', ids.map((id) => {
      const m = masterById(id); if (!m) return null;
      const why = weakest.find((k) => k.masters.includes(id));
      return h('a.pg-mentor', { href: `#/learn/masters/${id}` }, h('b', m.name), h('span.small.muted', why ? `for ${why.name.toLowerCase()}` : 'for this stage'));
    })), h('a.btn.small.mt-s', { href: '#/learn/masters' }, `All ${MASTERS.length} players`));
  }

  /* ------------------------------------------------ session steps */
  function session(id) {
    const ses = P.todaySession();
    const step = ses.steps.find((s) => s.id === id);
    if (!step) return hub();
    if (step.type === 'link') { P.finishStep(step.id); return ctx.navigate(step.href); }
    const after = () => {
      const nxt = P.todaySession().steps.find((s) => !s.done);
      return nxt ? () => go(`#/program/session/${nxt.id}`) : null;
    };
    show();
    const skill = step.skill ? skillById(step.skill) : null;
    teardown = runDrill(root, ctx, {
      title: skill ? skill.name : 'Repair mistakes', total: step.n, mode: 'train',
      next: skill ? drillSource(ctx, skill.id) : reviewSource(), askThreats: true,
      onExit: (results) => { if (results.length >= Math.ceil(step.n / 2)) P.finishStep(step.id); go('#/program'); },
      onDone: (results) => { P.finishStep(step.id); summary(step.title, results, skill, after()); },
    });
  }
  function drill(skill, n, back) {
    show();
    teardown = runDrill(root, ctx, { title: skill.name, total: n, next: drillSource(ctx, skill.id), onExit: back, onDone: (results) => summary(skill.name, results, skill, null) });
  }
  function summary(title, results, skill, nextFn) {
    const right = results.filter((r) => r.score >= 0.75).length;
    const lesson = skill && skill.lessons.find(([t, id]) => !(store.get().lessons[t] || {})[id]?.done);
    show(pageHead(title, { eyebrow: 'Block complete' }),
      h('div.card', h('h2.m0', results.length ? `${right} of ${results.length}` : 'Nothing to do'),
        h('p.muted', !results.length ? 'No positions were due.' : right / results.length >= 0.8 ? 'Strong. The next positions get harder.' : right / results.length >= 0.5 ? 'Right at the edge of your level: this is where you improve.' : 'Hard block. The next positions get a little easier, and the misses come back.'),
        skill ? h('p.small', h('b', 'Take into your next game: '), skill.habit) : null,
        h('div.row', nextFn ? h('button.btn.primary', { type: 'button', onclick: nextFn }, 'Next step', icon('right', 16)) : null,
          h('button.btn', { class: nextFn ? '' : 'primary', type: 'button', onclick: () => go('#/program') }, 'Back to program'),
          lesson ? h('a.btn.ghost', { href: `#/learn/${lesson[0]}/${lesson[1]}` }, icon('book', 14), 'Related lesson') : null)));
  }

  /* ------------------------------------------------ the road */
  function road() {
    const p = P.prog();
    const e = P.estimate() || { rating: 800 };
    const here = stageFor(e.rating);
    const beaten = store.get().ladder?.passed || 0;
    const done = (t, id) => !!(store.get().lessons[t] || {})[id]?.done;
    show(
      pageHead('Road to 2800', { eyebrow: 'Program', sub: 'Eight stages. You are placed by your estimate, not by time spent.', back: { href: '#/program', label: 'Today' } }),
      h('div.card', h('h3', 'How Carlsen and Kasparov trained, and where it lives here'), h('ul.pg-methods',
        h('li', h('b', 'Daily, serious study for years. '), 'Today\'s session, built from your weakest skills.'),
        h('li', h('b', 'Analyse your own games honestly, then check with the engine. '), h('a', { href: '#/analyze' }, 'Analyze')),
        h('li', h('b', 'Learn the classics by guessing the moves. '), h('a', { href: '#/learn/masters' }, 'Grandmaster styles')),
        h('li', h('b', 'Deep, systematic opening work. '), h('a', { href: '#/repertoire' }, 'My repertoire')),
        h('li', h('b', 'Training games from real positions. '), h('a', { href: '#/coach-play' }, 'Play with Coach')),
        h('li', h('b', 'Endgames until they are automatic. '), h('a', { href: '#/learn/endgames' }, 'Endgames'))),
        h('p.xs.faint.m0', 'No app can promise 2800: only a handful of people have ever reached it. Above about 2000 you also need tournament games and, ideally, a human coach.')),
      STAGES.map((s, i) => {
        const open = i === here.index;
        return h('details.card.pg-stage', { class: i < here.index ? 'passed' : open ? 'here' : '', open },
          h('summary', h('b', `${s.floor}${i === STAGES.length - 1 ? '+' : ''} · ${s.name}`), i < here.index ? tag('Passed') : open ? tag('You are here') : null),
          h('p', s.goal), h('p.small.muted', s.routine),
          h('div.small', h('b', 'Focus: '), s.focus.map((f) => skillById(f).short).join(', ')),
          h('div.small', h('b', 'Study: '), s.masters.map((m, k) => [k ? ', ' : '', h('a', { href: `#/learn/masters/${m}` }, masterById(m)?.name || m)])),
          h('div.small', h('b', 'Sparring: '), h('a', { href: '#/coach-play' }, `level ${s.bot} opponent`)),
          s.lessons.length ? h('div.pg-lessons', s.lessons.map(([t, id]) => h('a.chip', { href: `#/learn/${t}/${id}`, class: done(t, id) ? 'on' : '' }, done(t, id) ? '✓ ' : '', id.replace(/-/g, ' ')))) : null,
          open && s !== STAGES[STAGES.length - 1] ? h('div.pg-gate', h('b.small', 'To move up:'), gate(p.skills, e.rating, beaten).map((g) => h('div.small', { class: g.done ? 'ok' : '' }, g.done ? '✓ ' : '○ ', g.text))) : null);
      }));
  }

  render();
  return () => clean();
}
