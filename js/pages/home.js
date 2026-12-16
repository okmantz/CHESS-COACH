// Today: your level, your next goal, and one button. Everything else lives behind the other four tabs.
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { miniBoard } from '../miniboard.js';
import { countsAsGame } from '../gamelog.js';
import { buildToday, playerLevel, nextGoal, focusSkills, styleProfile } from '../brain.js';
import { analyze } from '../adapt.js';
import { unstudied, studyGames } from '../importer.js';
import * as Prep from '../prep.js';
import { thinkSummary } from '../thinking.js';
import { weakSpots, dueRetries } from '../weakness.js';

export default async function home(view, ctx) {
  const s = store.get();
  const level = playerLevel(s), goal = nextGoal(level);
  const steps = buildToday(s, { date: store.today() });
  const next = steps.find((x) => !x.done);
  const done = steps.filter((x) => x.done).length;
  const minutes = steps.filter((x) => !x.done).reduce((a, x) => a + x.mins, 0);
  const live = localStorage.getItem('chesscoach.live');
  const style = styleProfile(s.games);
  const known = s.games.some((g) => g.review) || s.mistakes.length;
  const worst = s.mistakes.filter((m) => (m.due || 0) <= Date.now()).sort((a, b) => b.loss - a.loss)[0];
  const floor = [0, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600].filter((x) => x <= level).pop() || 0;
  const pct = Math.max(4, Math.min(100, ((level - floor) / (goal - floor)) * 100));

  const hero = h('section.td-hero',
    worst ? h('a.td-board', { href: '#/teacher?from=mistakes', 'aria-label': 'Argue this position with the coach' },
      miniBoard(worst.fen, { orientation: worst.color, arrows: [{ from: worst.played.slice(0, 2), to: worst.played.slice(2, 4), color: '#e8695f' }], label: 'A position from your game' }),
      h('span', `You played ${worst.san} here. Find better.`)) : null,
    h('div.td-next',
      next ? h('h2', next.title) : h('h2', 'Training done for today'),
      h('p', next ? next.why : 'Play another game, or argue a position with the coach. Anything you do still counts.'),
      h('a.btn.primary.big.block', { href: next ? next.href : '#/teacher' }, icon(next ? 'play' : 'swords', 18), next ? (done ? 'Continue training' : 'Start training') : 'Open the Teacher'),
      next ? h('div.td-meta', `About ${minutes} minutes left`) : null));

  const list = h('ol.td-steps', steps.map((x, i) => h('li', { class: x.done ? 'done' : x === next ? 'next' : '' },
    h('a', { href: x.href },
      h('span.td-num', x.done ? icon('check', 15) : String(i + 1)),
      h('span.grow', h('b', x.title), h('small', x.progress && !x.done && x.progress[0] ? `${x.progress[0]} of ${x.progress[1]} done` : `${x.mins} min`)),
      icon('right', 16)))));

  const focus = focusSkills(s).slice(0, 3);
  const learned = known
    ? h('section.td-block',
      h('div.td-block-head', h('h3', 'What I am working on with you'), h('a', { href: '#/coach' }, 'See all')),
      h('div.td-focus', focus.map((f) => h('a', { href: `#/program/drill/${f.id}` }, h('b', f.name), h('small', f.why), h('span.td-go', 'Train')))),
      style.traits[0] ? h('p.td-trait', style.traits[0]) : null)
    : h('section.td-block.td-import',
      h('h3', 'Teach me how you play'),
      h('p', 'Import your recent Chess.com or Lichess games. The coach reviews them and builds your training from your real mistakes.'),
      h('a.btn.primary', { href: '#/coach?import=1' }, icon('download', 16), 'Import my games'));

  /* Tournament prep: the flagship, right under the training button */
  const picks = Prep.tournamentList();
  const ready = picks.length ? Math.round(Prep.readiness().total * 100) : 0;
  const flagship = h('a.td-prep', { href: '#/prep' },
    h('span.td-prep-ic', icon('trophy', 26)),
    h('span.grow', h('b', 'Tournament prep'), h('small', picks.length ? picks.map((c) => c.name).join(' · ') : 'Openings, middlegames and endgames before your next event'),
      h('span.td-bar', h('i', { style: { width: `${Math.max(3, ready)}%` } }))),
    h('span.td-prep-go', h('b', `${ready}%`), h('small', 'ready')));

  const form = analyze(s, { date: store.today() });
  const report = form.weak.length || form.strong.length ? h('section.td-block',
    h('div.td-block-head', h('h3', 'From your latest training')),
    form.weak.length ? h('div.td-focus', form.weak.slice(0, 4).map((w) => h('a', { href: w.href }, h('b', w.title), h('small', w.why), h('span.td-go', 'Train')))) : h('p.td-trait', 'Nothing is slipping right now.'),
    form.strong.length ? h('p.td-trait', `Going well: ${form.strong.slice(0, 3).map((x) => `${x.title.toLowerCase()} (${x.detail})`).join(', ')}.`) : null) : null;

  const games = s.games.filter(countsAsGame).length;
  view.replaceChildren(h('div.page.td-page',
    h('header.td-head',
      h('h1', s.profile.name && s.profile.name !== 'Player' ? `${s.profile.name}, let's get to ${goal}` : `Let's get to ${goal}`),
      h('div.td-goal', h('b', String(level)), h('div.td-bar', h('i', { style: { width: `${pct}%` } })), h('span', String(goal))),
      !(s.profile.ext && s.profile.ext.rating) ? h('a.td-fix', { href: '#/coach?import=1' }, games ? 'Rating look wrong? Set your real one' : 'Set your rating') : null),
    hero, flagship, linesLink(), calcLink(s), thinkLink(s), list, spotsBlock(s),
    live ? h('a.btn.block', { href: '#/play' }, icon('play', 16), 'Resume your unfinished game') : null,
    report, learned));

  // games the coach has not looked at yet are reviewed here, so the plan reflects them without another tap
  const waiting = unstudied(2);
  if (!waiting.length || !ctx || !ctx.engine) return undefined;
  let alive = true;
  const status = h('div.td-meta', 'Studying your latest game…');
  hero.querySelector('.td-next').append(status);
  studyGames(ctx, waiting, { shouldStop: () => !alive, onProgress: (p) => { status.textContent = `Studying your latest game… ${Math.round(p * 100)}%`; } })
    .then(() => { if (alive) home(view, null); })
    .catch(() => { status.remove(); });
  return () => { alive = false; };
}

/** Your openings played on into the middlegame: the positional trainer. */
function linesLink() {
  return h('a.td-prep.td-think', { href: '#/train/lines' },
    h('span.td-prep-ic', icon('swords', 24)),
    h('span.grow', h('b', 'Opening → Middlegame'), h('small', 'Drill your line, then pick each move by the position it leads to.')),
    icon('right', 18));
}

/** Best-move training, with anything you missed waiting to be retried. */
function calcLink(s) {
  const due = dueRetries(s).length;
  return h('a.td-prep.td-think', { href: '#/train/calc' },
    h('span.td-prep-ic', icon('target', 24)),
    h('span.grow', h('b', 'Find the best move'), h('small', due ? `${due} position${due === 1 ? '' : 's'} you missed ${due === 1 ? 'is' : 'are'} waiting.` : 'List candidates, play their best reply, then compare. 5 positions.')),
    icon('right', 18));
}

/** What every puzzle, drill and game so far says you should fix first. */
function spotsBlock(s) {
  const spots = weakSpots(s);
  if (!spots.length) return null;
  return h('section.td-block',
    h('div.td-block-head', h('h3', 'What is costing you most')),
    h('div.td-focus', spots.map((w) => h('a', { href: w.href }, h('b', w.name), h('small', `${w.why} ${w.tip}`), h('span.td-go', 'Train')))));
}

/** The middlegame thinking trainer, right under Tournament prep: the middlegame is where most points are lost at club level. */
function thinkLink(s) {
  const t = thinkSummary(s);
  return h('a.td-prep.td-think', { href: '#/learn/middlegames/think' },
    h('span.td-prep-ic', icon('target', 24)),
    h('span.grow', h('b', 'Middlegame: think it through'), h('small', t ? `${t.text}. Positions from your own games first.` : 'Threats, plan, candidates, choice: train the routine on positions from your own games.')),
    icon('right', 18));
}
