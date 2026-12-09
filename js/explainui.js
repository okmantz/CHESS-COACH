// The "Why is that the best move?" panel. Text appears at once; the engine-checked variations fill in underneath.
// Every variation is tappable and plays out on the board, with one button to return to the position.
import { Chess } from '../vendor/chess.js';
import { h, icon } from './ui.js';
import { whyMove } from './visual.js';
import { narrateLine, payoff, bestLine, alternativesTo, defencesTo } from './explain.js';
import { lineChips, isPhone } from './playout.js';
import { replayPv } from './pvutil.js';
import { checkSquare, engineSafe } from './chessutil.js';
import { fmtEval } from './evalmath.js';

/**
 * @param o.ctx    page context (for the engine)
 * @param o.board  the Board used to show variations
 * @param o.fen    position BEFORE the best move
 * @param o.known  solution moves if already known (puzzles), UCI
 * @returns {{el:HTMLElement, cancel:Function}}  cancel() stops further engine work (call when leaving the position)
 */
export function explainPanel({ ctx, board, fen, known = null, title = null }) {
  let alive = true, saved = null;
  const el = h('div.explain');
  const back = h('button.btn.small.block.hidden.ex-back', { onclick: () => restore() }, icon('undo', 14), 'Back to the position');

  function preview(ucis, idx) {
    if (!saved) saved = { fen: board.fen, lastMove: board.lastMove, check: board.checkSq, interactive: board.o.interactive, arrows: board.arrows, marks: board.marks };
    const { chess, last } = replayPv(fen, ucis, idx);
    board.setInteractive(false);
    board.clearOverlays();
    board.setPosition(chess.fen(), { lastMove: last ? { from: last.from, to: last.to } : null, animate: false, check: checkSquare(chess) });
    back.classList.remove('hidden');
    // on a phone the board is above the explanation: bring it back into view so the variation can be seen
    if (isPhone() && !document.body.matches('.in-game, .in-learn, .in-review') && board.el.scrollIntoView) board.el.scrollIntoView({ block: 'center' });   // board screens keep the board fixed, so nothing to scroll
  }
  function restore() {
    if (!saved) return;
    board.setPosition(saved.fen, { lastMove: saved.lastMove, check: saved.check, animate: false });
    board.setArrows(saved.arrows || []); board.setMarks(saved.marks || {});
    board.setInteractive(saved.interactive);
    saved = null; back.classList.add('hidden');
  }

  const section = (head, ...body) => h('div.ex-sec', h('h4', head), ...body);
  const lineBox = h('div'), altBox = h('div'), defBox = h('div');
  const wait = (t) => h('div.small.muted.ex-wait', icon('cpu', 14), ' ', t);
  el.append(back, lineBox, altBox, defBox);

  function drawMain(best) {
    const pv = best.pv;
    let w = null;
    try { w = whyMove({ fen, uci: pv[0], pv, lines: [] }); } catch (e) { w = null; }
    const steps = narrateLine(fen, pv, { max: 5 });
    const san = steps[0] ? steps[0].san : pv[0];
    const points = w && !/#$/.test(san) ? w.points.filter((p) => p.kind !== 'line' && p.kind !== 'material').slice(0, 3) : [];
    lineBox.replaceChildren(
      section(title || `Why ${san}?`,
        w && w.headline ? h('p.ex-lead', w.headline) : null,
        points.length ? h('ul.ex-points', points.map((p) => h('li', p.text))) : null,
        h('p.small', payoff(fen, pv), best.white ? h('span.muted', ` Engine: ${fmtEval(best.white)}.`) : null)),
      section('The line, move by move',
        lineChips(fen, pv, { n: 5, onPick: (i) => preview(pv, i) }),
        h('ol.ex-line', steps.map((s) => h('li', { class: s.mine ? 'mine' : 'theirs' }, h('b', `${s.mine ? 'You' : 'They'}: ${s.san}`), s.text ? ` — ${s.text}` : '')))));
  }

  async function run() {
    drawMain({ pv: known || [], white: null });
    if (!known) lineBox.replaceChildren(wait('Finding the best line…'));
    try {
      const engine = await ctx.engine();
      if (!alive || !engineSafe(fen)) { altBox.replaceChildren(); return; }
      const best = await bestLine(engine, fen, { known });
      if (!alive || !best) return;
      drawMain(best);
      if (!best.white) return;
      altBox.replaceChildren(wait('Checking the moves that look good but are not…'));
      const later = (known || best.pv).filter((_, i) => i > 0 && i % 2 === 0);
      const { worse, fine } = await alternativesTo(engine, fen, best, { later, isAlive: () => alive });
      if (!alive) return;
      altBox.replaceChildren(section('Why the other tempting moves are worse',
        worse.length
          ? h('div', worse.map((a) => h('div.ex-alt',
            h('div', h('b', a.san), h('span.xs.muted', ` · ${a.why}`)),
            h('div.small', a.verdict, a.replyDoes ? ` ${a.reply}: ${a.replyDoes}` : ''),
            lineChips(fen, a.pv, { n: 4, onPick: (i) => preview(a.pv, i), label: `What happens after ${a.san}` }))))
          : h('p.small.muted', 'No natural-looking move fails badly here.'),
        fine.length ? h('p.small.muted', `Also fine: ${fine.slice(0, 3).map((x) => x.san).join(', ')}. The engine rates ${fine.length === 1 ? 'it' : 'them'} about as highly.`) : null));
      const defs = await defencesTo(engine, fen, best.pv[0], best.pv[1]);
      if (!alive || !defs.length) return;
      defBox.replaceChildren(section('If they defend differently', h('div', defs.map((d) => h('div.ex-alt',
        h('div.small', 'If they play ', h('b', d.reply), d.answer ? [', answer with ', h('b', d.answer)] : '', h('span.muted', ` (${fmtEval(d.ev)})`)),
        lineChips(fen, d.pv, { n: 4, onPick: (i) => preview(d.pv, i) }))))));
    } catch (e) {
      altBox.replaceChildren(h('p.small.muted', 'The engine is not available, so variations cannot be checked right now.'));
    }
  }
  run();
  // cancel() must hand the board back usable even if a variation was being shown (the next position is loaded by the caller)
  return { el, cancel: () => { alive = false; if (saved) board.setInteractive(saved.interactive); saved = null; back.classList.add('hidden'); }, restore };
}

/** Why a move that was just tried does NOT work. */
export function whyNotPanel({ ctx, fen, uci, bestUci }) {
  const el = h('div.explain', h('div.small.muted', icon('cpu', 14), ' Checking what goes wrong…'));
  (async () => {
    try {
      const { checkAlternative, bestLine: bl } = await import('./explain.js');
      const engine = await ctx.engine();
      const best = await bl(engine, fen, { known: [bestUci] });
      const x = best && best.white ? await checkAlternative(engine, fen, uci, best) : null;
      if (!x) { el.replaceChildren(h('p.small.muted', 'No engine verdict for this one.')); return; }
      const reply = new Chess(fen); reply.move(x.san);
      el.replaceChildren(h('div.ex-alt', h('b', `Why not ${x.san}?`),
        h('div.small', x.loss < 5 && x.cpLoss < 90 ? `${x.san} is actually reasonable (${fmtEval(x.ev)}), but there is something stronger.` : x.verdict),
        x.replyDoes && x.reply ? h('div.small.muted', `${x.reply}: ${x.replyDoes}`) : null));
    } catch (e) { el.replaceChildren(h('p.small.muted', 'The engine is not available right now.')); }
  })();
  return el;
}
