// Today: your level, your next goal, and one button. Everything else lives behind the other four tabs.
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { miniBoard } from '../miniboard.js';
import { countsAsGame } from '../gamelog.js';
import { buildToday, playerLevel, nextGoal, focusSkills, styleProfile } from '../brain.js';

export default async function home(view) {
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

  const games = s.games.filter(countsAsGame).length;
  view.replaceChildren(h('div.page.td-page',
    h('header.td-head',
      h('h1', s.profile.name && s.profile.name !== 'Player' ? `${s.profile.name}, let's get to ${goal}` : `Let's get to ${goal}`),
      h('div.td-goal', h('b', String(level)), h('div.td-bar', h('i', { style: { width: `${pct}%` } })), h('span', String(goal))),
      !(s.profile.ext && s.profile.ext.rating) ? h('a.td-fix', { href: '#/coach?import=1' }, games ? 'Rating look wrong? Set your real one' : 'Set your rating') : null),
    hero, list,
    live ? h('a.btn.block', { href: '#/play' }, icon('play', 16), 'Resume your unfinished game') : null,
    learned));
}
