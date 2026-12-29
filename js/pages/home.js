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
import { MODULES } from '../data/mglab.js';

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

  const steps_ = steps.map((x, i) => h('li', { class: x.done ? 'done' : x === next ? 'next' : '' },
    h('a', { href: x.href },
      h('span.td-num', x.done ? icon('check', 15) : String(i + 1)),
      h('span.grow', h('b', x.title), h('small', x.progress && !x.done && x.progress[0] ? `${x.progress[0]} of ${x.progress[1]} done` : `${x.mins} min`)),
      icon('right', 16))));

  /* one card for the day: what to do now, then the rest of the list */
  const plan = h('section.panel.td-plan',
    h('div.panel-head', h('h3', "Today's plan"), h('span.tag', `${done}/${steps.length} done`)),
    h('div.td-next',
      next ? h('h2', next.title) : h('h2', 'Training done for today'),
      h('p', next ? next.why : 'Play another game, or argue a position with the coach. Anything you do still counts.'),
      h('a.btn.primary.big.block', { href: next ? next.href : '#/teacher' }, icon(next ? 'play' : 'swords', 18), next ? (done ? 'Continue training' : 'Start training') : 'Open the Teacher'),
      next ? h('div.td-meta', `About ${minutes} minutes left`) : null),
    h('ol.td-steps', steps_),
    live ? h('a.btn.block.mt', { href: '#/play' }, icon('play', 16), 'Resume your unfinished game') : null);

  const lab = h('section.panel.td-lab',
    h('div.eyebrow', 'Middlegame Lab'),
    h('h2', 'Train the part that decides your games'),
    h('div.td-chips', MODULES.map((m) => h('a', { href: `#/train/lab?m=${m.id}`, style: { '--hue': String(m.hue) } }, icon(m.icon, 14), m.name))),
    h('div.row.nowrapr', h('a.btn.primary.grow', { href: '#/train/lab?m=workout' }, icon('play', 17), 'Workout'), h('a.btn', { href: '#/train/lab' }, 'Open Lab')));

  /* Tournament prep and the other shortcuts, as one tidy set of tiles */
  const picks = Prep.tournamentList();
  const ready = picks.length ? Math.round(Prep.readiness().total * 100) : 0;
  const tile = (href, ic, hue, title, sub) => h('a.tile', { href, style: { '--hue': String(hue) } }, h('span.tile-ic', icon(ic, 20)), h('b', title), h('small', sub));
  const due = dueRetries(s).length, think = thinkSummary(s);
  const tiles = h('div.tile-grid',
    tile('#/prep', 'trophy', 45, 'Tournament prep', picks.length ? `${ready}% ready` : 'Get ready for your event'),
    tile('#/train/lines', 'swords', 215, 'Opening → Middlegame', 'Play your lines on'),
    tile('#/train/calc', 'target', 162, 'Find the best move', due ? `${due} to retry` : '5 positions'),
    tile('#/learn/middlegames/think', 'bulb', 265, 'Think it through', think ? think.text : 'Threats, plan, choice'));

  /* everything the coach has noticed, in one list with no repeats */
  const form = analyze(s, { date: store.today() });
  const seen = new Set(), rows = [];
  const push = (name, why, href) => { if (rows.length < 5 && !seen.has(name) && !seen.has(href)) { seen.add(name); seen.add(href); rows.push({ name, why, href }); } };
  for (const w of weakSpots(s)) push(w.name, `${w.why} ${w.tip}`, w.href);
  for (const w of form.weak) push(w.title, w.why, w.href);
  if (known) for (const f of focusSkills(s).slice(0, 3)) push(f.name, f.why, `#/program/drill/${f.id}`);

  const focusPanel = h('section.panel.td-block',
    h('div.panel-head', h('h3', 'What to fix next'), h('a', { href: '#/coach' }, 'See all')),
    rows.length ? h('div.td-focus', rows.map((r) => h('a', { href: r.href }, h('b', r.name), h('small', r.why), h('span.td-go', 'Train')))) : h('p.td-trait', 'Nothing is slipping right now.'),
    form.strong.length ? h('p.td-trait', `Going well: ${form.strong.slice(0, 3).map((x) => x.title.toLowerCase()).join(', ')}.`) : null,
    style.traits[0] ? h('p.td-trait', style.traits[0]) : null);

  const importPanel = known ? null : h('section.panel.td-import',
    h('h3', 'Teach me how you play'),
    h('p', 'Import your recent Chess.com or Lichess games. The coach reviews them and builds your training from your real mistakes.'),
    h('a.btn.primary', { href: '#/coach?import=1' }, icon('download', 16), 'Import my games'));

  const argue = worst ? h('a.panel.td-board', { href: '#/teacher?from=mistakes', 'aria-label': 'Argue this position with the coach' },
    miniBoard(worst.fen, { orientation: worst.color, arrows: [{ from: worst.played.slice(0, 2), to: worst.played.slice(2, 4), color: '#f0686b' }], label: 'A position from your game' }),
    h('span', h('b', `You played ${worst.san} here.`), 'Find better with the coach.')) : null;

  const games = s.games.filter(countsAsGame).length;
  view.replaceChildren(h('div.page.td-page',
    h('header.td-head',
      h('div.td-ring', { style: { '--p': String(Math.round(pct)) } }, h('b', String(level))),
      h('div.grow',
        h('h1', s.profile.name && s.profile.name !== 'Player' ? `${s.profile.name}, let's get to ${goal}` : `Let's get to ${goal}`),
        h('div.td-goal', h('span', `${goal - level} points to go`), !(s.profile.ext && s.profile.ext.rating) ? h('a.td-fix', { href: '#/coach?import=1' }, games ? 'Set your real rating' : 'Set your rating') : null))),
    h('div.td-cols',
      h('div.td-col', plan, importPanel, argue),
      h('div.td-col', lab, tiles, rows.length || known ? focusPanel : null))));

  // games the coach has not looked at yet are reviewed here, so the plan reflects them without another tap
  const waiting = unstudied(1);
  if (!waiting.length || !ctx || !ctx.engine) return undefined;
  let alive = true, status = null;
  // wait until you have settled on this screen, and never start in a hidden tab
  const wait = setTimeout(() => {
    if (!alive || document.hidden) return;
    status = h('div.td-meta', 'Studying your latest game…');
    plan.querySelector('.td-next').append(status);
    studyGames(ctx, waiting, { shouldStop: () => !alive, onProgress: (p) => { status.textContent = `Studying your latest game… ${Math.round(p * 100)}%`; } })
      .then(() => { if (alive) home(view, null); })
      .catch(() => { status.remove(); });
  }, 5000);
  return () => { alive = false; clearTimeout(wait); };
}

