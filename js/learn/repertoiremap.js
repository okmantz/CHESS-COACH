// The repertoire map: for each first move, which course answers each reply, how far along the player is, and what to learn next.
// Data lives in js/data/coverage.js; this file only draws it.
import { h } from '../ui.js';
import { OPENINGS } from '../data/openings.js';
import { TRACKS, groupProgress, trackProgress } from '../data/coverage.js';
import { courseProgress } from './opening.js';

const READY = 0.85, STARTED = 0.05;
const statusOf = (p) => (p >= READY ? ['Ready', 'good'] : p >= STARTED ? ['In progress', 'warn'] : ['Not started', '']);

export function repertoireMap({ side = 'all' } = {}) {
  const byId = Object.fromEntries(OPENINGS.map((c) => [c.id, c]));
  const prog = (id) => (byId[id] ? courseProgress(byId[id]) : 0);
  const chip = (id, kind) => {
    const c = byId[id]; if (!c) return null;
    const p = prog(id);
    return h('a.map-chip', { href: `#/learn/openings/${id}`, class: `${kind}${p >= READY ? ' done' : ''}` },
      kind === 'also' ? h('span.map-chip-plus', 'needed') : null, h('span.map-chip-name', c.name), h('span.map-chip-pct', `${Math.round(p * 100)}%`));
  };
  const tracks = TRACKS.filter((t) => side === 'all' || t.side === side);

  // the single most useful next step: finish what is started first, and put the sidelines right after the main course
  let next = null;
  for (const t of tracks) for (const g of t.groups) {
    const p = groupProgress(g, prog);
    if (p >= READY) continue;
    const mainBest = g.main.slice().sort((a, b) => prog(b) - prog(a))[0];
    const todo = prog(mainBest) >= READY ? g.also.find((id) => prog(id) < READY) : mainBest;
    const score = p * 10 + trackProgress(t, prog);
    if (!next || score > next.score) next = { t, g, score, id: todo || mainBest };
  }

  const groupRow = (t, g) => {
    const p = groupProgress(g, prog); const [label, tone] = statusOf(p);
    return h('div.map-group',
      h('div.row.nowrapr.between', h('b.map-group-name', g.name), h('span.tag', { class: tone }, label)),
      g.hint ? h('div.xs.muted', g.hint) : null,
      h('div.map-chips', g.main.length > 1 ? h('span.xs.muted.map-or', 'choose one:') : null, ...g.main.map((id) => chip(id, 'main')),
        g.also.length ? h('span.xs.muted.map-or', 'plus:') : null, ...g.also.map((id) => chip(id, 'also')),
        g.starter ? h('span.xs.muted.map-or', 'new to chess:') : null, g.starter ? chip(g.starter, 'main') : null));
  };

  const trackCard = (t) => {
    const p = trackProgress(t, prog);
    const ready = t.groups.filter((g) => groupProgress(g, prog) >= READY).length;
    return h('div.card.map-track.mb',
      h('div.row.nowrapr.between', h('h3', { style: { margin: 0 } }, t.title), h('span.tag.accent', `${ready} of ${t.groups.length} ready`)),
      h('div.progress', { style: { height: '6px', margin: '8px 0' } }, h('div.progress-fill', { style: { width: `${Math.round(p * 100)}%` } })),
      h('div.small.muted.mb', t.intro),
      ...t.groups.map((g) => groupRow(t, g)));
  };

  const total = tracks.reduce((a, t) => a + t.groups.length, 0);
  const readyAll = tracks.reduce((a, t) => a + t.groups.filter((g) => groupProgress(g, prog) >= READY).length, 0);
  return h('div',
    h('div.card.mb.map-head',
      h('div.eyebrow', 'Repertoire map'),
      h('b', `Ready for ${readyAll} of ${total} situations`),
      h('div.small.muted.mt-s', 'Every first move has an answer here. A situation counts as ready when you have learned its course(s): at least 85% of the variations, each recalled twice.'),
      next ? h('div.mt-s', h('span.small', `Next step · ${next.t.title}: ${next.g.name} → `), chip(next.id, 'main')) : h('div.small.mt-s', 'Everything on this map is learned. Keep drilling to stay sharp.')),
    ...tracks.map(trackCard));
}
