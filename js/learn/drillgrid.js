// One tap to each drill type of the middlegame trainer.
import { h } from '../ui.js';
import { DRILLS } from './gym.js';

/** @param base a hash that ends in "?" or "&", so the drill type can be appended */
export function drillGrid(base) {
  return h('div.drill-grid', h('a.drill-tile.main', { href: base.replace(/[?&]$/, '') }, h('b', 'Mixed drills'), h('span.xs', 'A different task each time')),
    Object.entries(DRILLS).map(([id, d]) => h('a.drill-tile', { href: `${base}kind=${id}` }, h('b', d.short), h('span.xs.muted', d.kind))));
}
