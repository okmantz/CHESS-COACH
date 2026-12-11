// Endgame shuffle: practise every endgame in a random order, one after the other.
//   #/learn/endgames/shuffle                       all endgames
//   #/learn/endgames/shuffle?cat=Rook%20endings    one category
//   #/learn/endgames/shuffle?ids=lucena,philidor   a chosen set (Tournament prep uses this)
// Each endgame opens straight in Practice against Stockfish with the coach scoring your moves (js/learn/guided.js). Finish it
// (or skip it) and the next one appears; at the end you get a summary and can reshuffle or retry the ones you missed.
import * as store from '../store.js';
import { h, icon, progress } from '../ui.js';
import { endgameById } from '../data/endgames.js';
import { guidedLesson } from './guided.js';
import { shuffleOrder, shufflePool } from './shuffleplan.js';

export { shuffleOrder, shufflePool };

/**
 * @param opts.ids / opts.cat  what to shuffle (default: every endgame)
 * @param opts.back            leave the shuffle
 * @param opts.backLabel       text for the way out
 * @param opts.finish          { label|()=>label, run }  the last screen of a Tournament prep run: its primary button
 */
export function endgameShuffle(root, ctx, opts = {}) {
  const pool = shufflePool(opts);
  const last0 = (store.get().shuffle || {}).last || null;
  let order = shuffleOrder(pool, last0);
  let idx = 0, results = {}, teardown = () => {}, alive = true;
  const head = h('div.card.sh-head');
  const host = h('div.sh-host');
  root.replaceChildren(head, host);
  // phone layout: the header stays compact and .sh-host is a flex column, so the coach panel under the board scrolls (css/stable.css)
  document.body.classList.add('in-shuffle');

  const nameOf = (id) => { const e = endgameById(id); return e ? e.name : id; };
  const exit = () => { alive = false; teardown(); teardown = () => {}; document.body.classList.remove('in-shuffle'); if (opts.back) opts.back(); };

  function drawHead() {
    const done = Object.values(results).filter((r) => r === 'win').length;
    head.replaceChildren(
      h('div.row.between.nowrapr',
        h('div.grow', h('div.eyebrow', 'Endgame shuffle'), h('b', idx < order.length ? `Endgame ${idx + 1} of ${order.length}` : 'All done'), h('span.small.muted', `  ·  ${done} completed`)),
        h('button.btn.small', { onclick: exit }, icon('x', 14), opts.backLabel || 'Exit')),
      h('div.mt-s', progress(order.length ? idx / order.length : 1, { height: 5 })),
      h('div.sh-chips', order.map((id, i) => h('span.sh-chip', { class: `${results[id] === 'win' ? 'done' : results[id] === 'miss' ? 'miss' : results[id] === 'skip' ? 'skip' : ''} ${i === idx ? 'now' : ''}`.trim(), title: nameOf(id) }, results[id] === 'win' ? icon('check', 12) : null, nameOf(id)))));
  }

  function show() {
    teardown(); teardown = () => {};
    if (!alive) return;
    if (idx >= order.length) return summary();
    const id = order[idx];
    const lesson = endgameById(id);
    drawHead();
    const last = idx + 1 >= order.length;
    teardown = guidedLesson(host, ctx, 'endgames', lesson, exit, {
      startMode: 'practice',
      backLabel: opts.backLabel || 'Exit shuffle',
      exitLabel: opts.backLabel || 'Exit shuffle',
      next: { label: last ? 'Finish' : 'Next endgame', run: advance },
      skip: { label: 'Skip', run: () => { if (!results[id]) results[id] = 'skip'; advance(); } },
      onFinish: ({ result }) => { results[id] = result === 'win' ? 'win' : 'miss'; drawHead(); },
    });
    window.scrollTo(0, 0);
  }
  function advance() { idx++; show(); }

  function summary() {
    document.body.classList.remove('in-learn');
    store.update((s) => { s.shuffle = { last: order[order.length - 1] || null, rounds: ((s.shuffle || {}).rounds || 0) + 1, at: Date.now() }; });
    drawHead();
    const won = order.filter((id) => results[id] === 'win');
    const missed = order.filter((id) => results[id] !== 'win');
    const row = (id) => h('div.sh-row', h('span.sh-mark', { class: results[id] === 'win' ? 'ok' : '' }, results[id] === 'win' ? icon('check', 14) : results[id] === 'skip' ? '–' : '✗'), h('span.grow', nameOf(id)), h('span.xs.muted', results[id] === 'win' ? 'Completed' : results[id] === 'skip' ? 'Skipped' : 'Not yet'));
    host.replaceChildren(h('div.card.center',
      h('div', { style: { fontSize: '44px' } }, missed.length ? '💪' : '🏆'),
      h('h2', missed.length ? `${won.length} of ${order.length} completed` : `All ${order.length} endgames completed`),
      h('p.muted', missed.length ? 'The ones you missed come back first if you retry. Short and often beats long and rare.' : 'You can play every one of them. Shuffle again to keep them fresh.'),
      h('div.sh-list', order.map(row)),
      h('div.row.mt', { style: { justifyContent: 'center' } },
        opts.finish ? h('button.btn.primary', { onclick: () => { alive = false; teardown(); document.body.classList.remove('in-shuffle'); opts.finish.run(); } }, icon('check', 16), typeof opts.finish.label === 'function' ? opts.finish.label() : opts.finish.label) : null,
        missed.length ? h('button.btn' + (opts.finish ? '' : '.primary'), { onclick: () => restart(missed) }, icon('repeat', 16), `Retry ${missed.length} missed`) : null,
        h('button.btn' + (missed.length || opts.finish ? '' : '.primary'), { onclick: () => restart(pool) }, icon('repeat', 16), 'Shuffle again'),
        opts.finish ? null : h('button.btn', { onclick: exit }, opts.backLabel || 'Done'))));
  }
  function restart(ids) {
    order = shuffleOrder(ids, order[order.length - 1]); idx = 0; results = {}; show();
  }

  show();
  return () => { alive = false; teardown(); document.body.classList.remove('in-learn', 'in-shuffle'); };
}
