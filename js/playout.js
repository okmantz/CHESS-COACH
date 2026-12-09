// DOM building blocks for "tap a suggested move to play it out on the board".
// Used by Analyze (engine lines, best moves), the lesson player, opening trainer and guided endgame/middlegame lessons.
import { h, icon } from './ui.js';
import { parsePv, normLines } from './pvutil.js';
import { fmtEval } from './evalmath.js';

export const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 959px)').matches;

/** A row of tappable moves. onPick(index, move) is called with the index of the tapped move in the line. */
export function lineChips(fen, ucis, { n = 6, onPick, active = -1, label = 'Suggested line' } = {}) {
  const moves = parsePv(fen, ucis, n);
  const el = h('div.pv-line', { role: 'group', 'aria-label': label });
  moves.forEach((m, i) => el.append(h('button.mv-chip', {
    type: 'button', class: (i === active ? 'active ' : '') + (m.color === 'w' ? 'w' : 'b'),
    'aria-label': `Play ${m.san}`, 'aria-pressed': i === active ? 'true' : 'false',
    onclick: (e) => { e.stopPropagation(); onPick && onPick(i, m); },
  }, m.label)));
  return el;
}

/** Several engine lines, each with its evaluation and tappable moves. onPick(lineIndex, moveIndex). */
export function suggestList(fen, lines, { onPick, n = 6, max = 3 } = {}) {
  const ls = normLines(lines, max);
  const el = h('div.sug-list');
  ls.forEach((l, li) => el.append(h('div.sug-row',
    l.ev ? h('span.sug-eval', fmtEval(l.ev)) : null,
    lineChips(fen, l.pv, { n, onPick: (i) => onPick && onPick(li, i), label: `Engine line ${li + 1}` }))));
  return el;
}

/** A single prominent "play this move" button. */
export function playChip(label, onClick, ic = 'play') {
  return h('button.play-chip', { type: 'button', onclick: (e) => { e.stopPropagation(); onClick && onClick(e); } }, icon(ic, 14), label);
}

/** First / previous / next / last buttons for stepping through a line that is being played out. */
export function lineStepper({ idx, len, onStep }) {
  const b = (ic, label, to, off) => h('button.btn.small', { type: 'button', 'aria-label': label, disabled: off, onclick: () => onStep(to) }, icon(ic, 15));
  return h('div.line-stepper',
    b('first', 'Start of the line', -1, idx < 0),
    b('left', 'Previous move in the line', idx - 1, idx < 0),
    h('span.xs.muted.grow.center', idx < 0 ? 'Start' : `Move ${idx + 1} of ${len}`),
    b('right', 'Next move in the line', idx + 1, idx >= len - 1),
    b('last', 'End of the line', len - 1, idx >= len - 1));
}

/**
 * Phones: the board screens keep the board fixed and let only the coach panel scroll (css/stable.css). A new comment is
 * brought into view INSIDE that panel, instantly and only if it is not already visible, so the board never moves.
 * Does nothing on desktop, where the panel sits next to the board.
 */
export function revealBelow(node) {
  if (!isPhone() || !node || typeof requestAnimationFrame !== 'function') return;
  requestAnimationFrame(() => {
    try {
      const sc = node.closest('.side-col');
      if (!sc || sc.scrollHeight <= sc.clientHeight + 1) return;
      const bar = sc.querySelector('.learn-actions');
      const sr = sc.getBoundingClientRect(), r = node.getBoundingClientRect();
      if (!r.height) return;
      const floor = (bar ? bar.getBoundingClientRect().top : sr.bottom) - 6;
      if (r.top < sr.top + 4) sc.scrollTop += r.top - sr.top - 6;
      else if (r.bottom > floor) sc.scrollTop += Math.min(r.bottom - floor + 6, r.top - sr.top - 6);
    } catch (e) { /* ignore */ }
  });
}
