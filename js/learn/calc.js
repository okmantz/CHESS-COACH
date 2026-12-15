// Calculation trainer (#/train/calc): five positions, each worked through the full way — candidates, their best reply
// played on the board, your follow-up — then compared. Positions you got wrong come back first.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { Board } from '../board.js';
import { TRAINBANK } from '../data/trainbank.js';
import { checkSquare } from '../chessutil.js';
import { pickScopePosition } from '../scope.js';
import { coachPanel } from '../coachpanel.js';
import { noteTraining, result } from '../adapt.js';
import { dueRetries, weakSpots } from '../weakness.js';
import { DEPTH_CHOICES } from '../calclogic.js';
import { bestMoveFlow } from './calcflow.js';

const SIDE = { w: 'White', b: 'Black' };
const N = 5;
const ratingOf = (s) => (s.profile.ext && s.profile.ext.rating) || (s.rating && s.rating.games >= 3 ? s.rating.value : 1300);

export function calcTrainer(root, ctx, { back } = {}) {
  let teardown = () => {};
  const leave = () => { teardown(); document.body.classList.remove('in-learn'); if (typeof back === 'function') back(); else location.hash = '#/train'; };

  function home() {
    teardown(); teardown = () => {};
    document.body.classList.remove('in-learn');
    const s = store.get();
    const depth = s.settings.calcDepth || 'deep';
    const due = dueRetries(s).length;
    const spots = weakSpots(s);
    root.replaceChildren(
      h('button.back', { onclick: leave }, icon('left', 16), 'Train'),
      h('h1', 'Calculation: find the best move'),
      h('p.muted', 'List your candidates, then play their strongest reply yourself before you find out. This is the habit that turns "good moves" into the best move.'),
      h('div.card', h('b', 'How deep?'),
        h('div.chips.mt-s', DEPTH_CHOICES.map((d) => h('button.chip', { type: 'button', class: d.id === depth ? 'active' : '', onclick: () => { store.update((st) => { st.settings.calcDepth = d.id; }); home(); } }, d.label))),
        h('div.xs.muted.mt-s', DEPTH_CHOICES.find((d) => d.id === depth).text),
        h('button.btn.primary.block.mt', { type: 'button', onclick: run }, icon('play', 16), `Start: ${N} positions`),
        due ? h('div.xs.muted.mt-s', `${due} position${due === 1 ? '' : 's'} you missed ${due === 1 ? 'is' : 'are'} due, and will come first.`) : null),
      spots.length ? h('div.card', h('b', 'What to watch for'), h('ul.plain', spots.map((x) => h('li', h('b', x.name), ` — ${x.why} ${x.tip}`)))) : null);
  }

  function run() {
    teardown();
    root.replaceChildren();
    teardown = session();
  }

  function session() {
    const set = store.get().settings;
    const plies = (DEPTH_CHOICES.find((d) => d.id === (set.calcDepth || 'deep')) || DEPTH_CHOICES[1]).plies;
    let alive = true, done = 0, right = 0, flow = null, coach = null, lastId = null, token = 0;
    const used = new Set();
    const board = new Board(h('div'), { coords: set.coords, legalDots: set.legalDots, animate: set.animations, autoQueen: true, interactive: false });
    const tag = h('span.tag.accent'), status = h('div.small.muted'), panel = h('div.pg-panel'), actions = h('div.learn-actions');
    const show = (...kids) => { panel.replaceChildren(...kids.filter(Boolean)); if (panel.parentElement) panel.parentElement.scrollTop = 0; };
    const bar = (...kids) => actions.replaceChildren(h('div.row.pg-actions', ...kids.filter(Boolean)));
    const btn = (label, fn, cls = '', ic = null) => h('button.btn' + cls, { type: 'button', onclick: fn }, ic ? icon(ic, 16) : null, label);
    const closeCoach = () => { if (coach) { try { coach.close(true); } catch (e) { /* closed */ } coach = null; } };
    const cleanup = () => { if (!alive) return; alive = false; token++; closeCoach(); if (flow) flow.destroy(); board.destroy(); document.body.classList.remove('in-learn'); };
    document.body.classList.add('in-learn');
    root.append(
      h('div.row.between.learn-top', h('button.back', { type: 'button', onclick: home }, icon('left', 16), 'Calculation'), tag),
      h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), status), h('div.side-col', panel, actions)));

    function pickPosition() {
      const s = store.get();
      const due = dueRetries(s).find((x) => !used.has(x.fen));
      if (due && done < 3) return { id: `retry:${due.fen}`, fen: due.fen, color: due.fen.split(' ')[1], best: due.best, also: due.also, source: 'A position you missed before' };
      const p = pickScopePosition({ stage: 'calc', bank: TRAINBANK, mistakes: s.mistakes || [], rating: ratingOf(s), seen: (s.calcSeen || {}), lastId });
      return p;
    }
    function next() {
      if (!alive) return;
      closeCoach(); if (flow) flow.destroy(); flow = null;
      if (done >= N) return finish();
      const pos = pickPosition();
      if (!pos) { show(h('div.card', 'No positions available right now.')); bar(btn('Back', home, '.primary.grow')); return; }
      const my = ++token;
      done++; lastId = pos.id; used.add(pos.fen);
      store.update((s) => { s.calcSeen = s.calcSeen || {}; s.calcSeen[pos.id] = Date.now(); });
      tag.textContent = `${done}/${N}`;
      status.textContent = `${pos.source}. ${SIDE[pos.color]} to move.`;
      board.flip(pos.color);
      board.setPosition(pos.fen, { check: checkSquare(new Chess(pos.fen)) });
      let ended = false;
      const coachBtn = () => btn('Ask the coach', () => {
        if (coach) return;
        const host = h('div'); panel.append(host);
        coach = coachPanel({ ctx, board, host, startFen: pos.fen, moves: [], side: pos.color, title: 'Ask why', onClose: () => { coach = null; host.remove(); } });
      }, '', 'graduation');
      flow = bestMoveFlow({ ctx, board, pos, plies, show, bar, source: 'calc', alive: () => alive && my === token,
        after: () => (ended ? [coachBtn(), btn(done >= N ? 'Finish' : 'Next position', next, '.primary.grow', 'right')] : [btn('Skip position', next, '', 'right')]),
        onDone: (r) => {
          ended = true;
          if (r) { if (r.ok) right++; result('calc:best', r.ok, { label: 'Calculation: find the best move', href: '#/train/calc' }); noteTraining('calc'); }
          // the bar was drawn while we were still working: draw it again with the finished buttons
          bar(coachBtn(), btn(done >= N ? 'Finish' : 'Next position', next, '.primary.grow', 'right'));
        } });
    }
    function finish() {
      const spots = weakSpots(store.get());
      show(h('div.card', h('div.eyebrow', 'Session done'), h('h3.m0', `${right} of ${N} best moves`),
        spots.length ? h('div', h('p.small', 'Work on next:'), h('ul.plain.small', spots.map((x) => h('li', h('b', x.name), ` — ${x.tip}`)))) : h('p.small', 'No clear weak spot yet. Keep going.')));
      bar(btn('Back', home), btn('5 more', () => { done = 0; right = 0; next(); }, '.primary.grow', 'right'));
    }
    next();
    return cleanup;
  }

  home();
  return () => teardown();
}
