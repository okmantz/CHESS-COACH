// The "Training program" banner on Home and Coach.
import { h, icon } from '../ui.js';
import * as P from './state.js';
import { stageFor, showRating } from './model.js';

export function programCard() {
  const p = P.prog(), e = p && p.assessed ? P.estimate() : null;
  const next = e && p.session && p.session.date === new Date().toLocaleDateString('en-CA') ? p.session.steps.find((s) => !s.done) : null;
  return h('a.card.click.pg-banner', { href: '#/program' },
    h('span.pg-banner-ic', icon('award', 24)),
    h('div.grow',
      h('div.eyebrow', 'Training program'),
      h('b', e ? `${stageFor(e.rating).name} · about ${showRating(e.rating)}` : 'Find your level and your weak spots'),
      h('div.small.muted', e ? (next ? `Next: ${next.title}` : 'Today\'s session, built from your weaknesses') : 'A short test, then daily coaching built around you.')),
    h('span.btn.primary.small', e ? 'Train' : 'Start'));
}
