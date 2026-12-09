// "Did you stay in your repertoire?" card for game reports and reviews. Pure DOM helper built on myrep.deviationFromRepertoire.
import { h, icon } from './ui.js';
import { deviationFromRepertoire } from './myrep.js';

/** Plain-language verdict for a finished game, or null when the game never entered one of the player's repertoire openings. */
export function repertoireVerdict(sans, side) {
  let d = null;
  try { d = deviationFromRepertoire(sans, side); } catch (e) { d = null; }
  if (!d) return null;
  const n = `${d.moveNo}${d.ply % 2 === 1 ? '.' : '...'}`;
  const name = d.course.name || d.course.title || d.courseId;
  if (d.atEnd) return { tone: 'good', d, text: `You played your ${name} all the way through the lines you know. Nice preparation.` };
  if (d.whose === 'you') {
    const book = d.book.slice(0, 3).join(' / ');
    return { tone: 'warn', d, text: `You left your ${name} repertoire on move ${n} ${d.played || ''}. Your book move there was ${book}. A quick drill will make it automatic.` };
  }
  const book = d.book.slice(0, 3).join(' / ');
  return { tone: 'info', d, text: `Your opponent left the lines you know in the ${name} on move ${n} ${d.played || ''} (known: ${book}). Play it through and note what is new, then ask the coach about the idea behind it.` };
}

export function repertoireCard(sans, side) {
  const v = repertoireVerdict(sans, side);
  if (!v) return null;
  return h('div.card.mb', h('div.card-title', icon('book', 18), 'Your repertoire'),
    h('div.say', { class: v.tone === 'warn' ? 'warn' : 'good' }, h('p', v.text)),
    h('div.row.mt.tight', h('a.btn.small', { href: `#/repertoire/drill?mode=all&c=${v.d.courseId}` }, icon('play', 14), 'Drill this opening'), h('a.btn.small.ghost', { href: '#/repertoire' }, 'My repertoire')));
}
