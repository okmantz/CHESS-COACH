// "Find the best move, properly": candidates → choose → calculate on the board (you play their best reply, then your
// follow-up, as deep as you like) → every candidate compared, with the reason you missed it.
// Used by the SCOPE trainer (your move + E) and by the Calculation trainer. It borrows the host's board and gives it back.
import { Chess } from '../../vendor/chess.js';
import { h, icon, toast } from '../ui.js';
import * as store from '../store.js';
import { legalTargetsFor, checkSquare, engineSafe } from '../chessutil.js';
import { withTimeout } from '../safeengine.js';
import { narrateLine } from '../explain.js';
import { pvToSan } from '../coach.js';
import { evalWords } from '../talklogic.js';
import { recordMiss } from '../adapt.js';
import { play as sfx } from '../sound.js';
import { checkMove, compareCandidates, diagnose, moveKind, sanFor, after } from '../calclogic.js';
import { logSkill, addRetry, gradeRetry } from '../weakness.js';
import { whyWorse, captionOf } from '../positional.js';

const GREEN = '#3fbf7f', BLUE = '#4aa3ff', RED = '#ff5d5d', AMBER = '#e0a13a';
const SIDE = { w: 'White', b: 'Black' };
const uciOf = (m) => m.from + m.to + (m.promotion || '');
const arrow = (u, color, opacity = 0.85) => ({ from: u.slice(0, 2), to: u.slice(2, 4), color, opacity });
const KIND_TIP = { check: 'It is a check: list every check first.', capture: 'It is a capture: look at every capture, even the ones that seem to lose.', threat: 'It makes a threat: ask what each of your pieces could attack next.', quiet: 'It is a quiet move: once forcing moves fail, improve your worst piece or stop their idea.' };

/**
 * @param o.ctx, o.board
 * @param o.pos      {fen, color, best, also?, source?}
 * @param o.plies    how far to calculate after your move (1, 3 or 5)
 * @param o.show     (...nodes) fill the side panel
 * @param o.bar      (...buttons) fill the action bar
 * @param o.alive    () => false once the host has moved on
 * @param o.source   'scope' | 'calc'
 * @param o.tag      mistake tag to file a miss under
 * @param o.onDone   (result|null) called when the verdict is on screen; result = {ok, loss, chosen, best, replyRight}
 * @param o.after    () => extra action-bar buttons for the verdict (Next position...)
 * @returns {{destroy()}}
 */
export function bestMoveFlow(o) {
  const { ctx, board, pos, show, bar } = o;
  const prev = { canSelect: board.o.canSelect, legalTargets: board.o.legalTargets, onMove: board.o.onMove };
  const me = pos.color, them = me === 'w' ? 'b' : 'w';
  let dead = false, chess = new Chess(pos.fen), accept = null;
  const cands = [];
  let chosen = null, replyRight = null;
  const live = () => !dead && o.alive();
  const engine = () => withTimeout(ctx.engine(), 20000, 'Loading the engine');
  const btn = (label, fn, cls = '', ic = null) => h('button.btn' + cls, { type: 'button', onclick: fn }, ic ? icon(ic, 16) : null, label);
  const spinner = (t) => h('div.row', h('span.spinner'), h('span.muted', t));
  const head = (eyebrow, title) => h('div', h('div.eyebrow', eyebrow), h('h3.m0', title));
  const extra = () => (o.after ? [].concat(o.after()) : []);

  board.setSquareMode(null);
  board.o.canSelect = (sq) => live() && !!accept && !!chess.get(sq) && chess.get(sq).color === chess.turn();
  board.o.legalTargets = (sq) => legalTargetsFor(chess, sq);
  board.o.onMove = (m) => {
    if (!live() || !accept) return false;
    let mv; try { mv = new Chess(chess.fen()).move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    return mv ? accept(mv) : false;
  };
  const position = (fen, lastUci = null) => {
    chess = new Chess(fen);
    board.clearOverlays();
    board.setPosition(fen, { lastMove: lastUci ? { from: lastUci.slice(0, 2), to: lastUci.slice(2, 4) } : null, animate: false, check: checkSquare(chess) });
  };

  /* ---------------------------------------------------------- 1. candidates */
  function candidates() {
    position(pos.fen);
    board.setInteractive(true);
    const list = h('div.chips.mt-s');
    const draw = () => {
      board.setArrows(cands.map((c) => arrow(c.uci, BLUE, 0.75)));
      list.replaceChildren(...cands.map((c) => h('button.chip', { type: 'button', title: 'Remove', onclick: () => { cands.splice(cands.indexOf(c), 1); draw(); } }, `${c.san} ✕`)));
    };
    accept = (mv) => {
      const u = uciOf(mv);
      if (!cands.some((c) => c.uci === u)) { if (cands.length >= 4) toast('Four candidates is plenty. Remove one to add another.'); else { cands.push({ uci: u, san: mv.san }); sfx('move'); } }
      setTimeout(() => { if (live() && accept) { board.setPosition(pos.fen, { check: checkSquare(chess), animate: false }); draw(); } }, 160);
      return false;
    };
    show(h('div.card', head('Best move · step 1', 'List your candidate moves'),
      h('p.small', 'Play two or three moves you would consider. Each one snaps back. Check the order: checks, captures, threats, then your best quiet move.'), list));
    bar(btn('Compare these', () => {
      if (cands.length < 2) { toast('Find at least two candidates. The first move you see is rarely the best one.'); return; }
      pick();
    }, '.primary.grow', 'check'), btn('Only one move makes sense', () => { if (!cands.length) toast('Play that move on the board first.'); else pick(); }), ...extra());
    draw();
  }
  function pick() {
    accept = null; board.setInteractive(false);
    if (cands.length === 1) return start(cands[0]);
    show(h('div.card', head('Best move · step 2', 'Which one would you play?'),
      h('p.small', 'For each, picture their strongest answer. Then choose.'),
      h('div.chips.mt-s', cands.map((c) => h('button.chip', { type: 'button', onmouseenter: () => board.setArrows([arrow(c.uci, BLUE)]), onclick: () => start(c) }, c.san)))));
    bar(btn('Change my list', candidates, '', 'undo'), ...extra());
  }

  /* ---------------------------------------------------------- 3. calculate on the board */
  function start(c) {
    chosen = c;
    ladder(after(pos.fen, c.uci), [c.uci], 1);
  }
  function ladder(fen, line, ply) {
    if (!live()) return;
    position(fen, line[line.length - 1]);
    if (chess.isGameOver() || ply > (o.plies || 1) || !engineSafe(fen)) return verdict();
    const theirs = chess.turn() === them;
    const soFar = pvToSan(pos.fen, line, line.length);
    board.setInteractive(true);
    accept = (mv) => { accept = null; board.setInteractive(false); setTimeout(() => judge(fen, line, ply, mv), 80); return true; };
    show(h('div.card', head(`Calculate · move ${ply} of ${o.plies || 1}`, theirs ? `Be ${SIDE[them]}: play their BEST reply` : 'Your follow-up: play it'),
      h('p.small', theirs ? 'Play the reply you would be most afraid of. Look at checks, then captures, then threats.' : 'What do you do now? This is the move you should have ready before you started.'),
      h('p.xs.muted', `So far: ${soFar}`)));
    bar(btn('I cannot see it', () => { accept = null; board.setInteractive(false); judge(fen, line, ply, null); }), btn('Stop calculating', verdict, '', 'right'));
  }
  async function judge(fen, line, ply, mv) {
    if (!live()) return;
    const theirs = fen.split(' ')[1] === them;
    show(h('div.card', head('Calculate', 'Checking…'), spinner(theirs ? 'Finding their strongest reply…' : 'Finding your strongest follow-up…')));
    bar(...extra());
    let res = null;
    try {
      const e = await engine();
      if (mv) res = await withTimeout(checkMove(e, fen, uciOf(mv)), 60000, 'Checking');
      else { const r = await withTimeout(e.go({ fen, depth: 16, movetime: 1600, multipv: 1 }), 20000, 'Checking'); if (r.lines[0]) res = { best: r.lines[0].pv[0], bestPv: r.lines[0].pv, ok: false }; }
    } catch (e) { res = null; }
    if (!live()) return;
    if (!res) return verdict();
    const kind = moveKind(fen, res.best);
    const key = theirs ? `reply-${kind}` : 'follow-up';
    store.update((s) => logSkill(s, key, res.ok));
    if (theirs && replyRight !== false) replyRight = res.ok;
    sfx(res.ok ? 'good' : 'bad');
    const go = res.ok && mv ? uciOf(mv) : res.best;       // carry on down the line that matters
    const next = after(fen, go);
    if (res.ok) { toast(theirs ? 'Yes, that is their best reply.' : 'Yes, that is the follow-up.', 'good'); return ladder(next, [...line, go], ply + 1); }
    position(fen, line[line.length - 1]);
    board.setArrows([arrow(res.best, RED), ...(mv ? [arrow(uciOf(mv), AMBER, 0.6)] : [])]);
    const steps = narrateLine(fen, res.bestPv.slice(0, 4), { max: 4 });
    show(h('div.card', head('Calculate', theirs ? `They have something stronger: ${sanFor(fen, res.best)}` : `Stronger: ${sanFor(fen, res.best)}`),
      h('p.small', KIND_TIP[kind]),
      h('ol.small', steps.map((x) => h('li', h('b', x.san), x.text ? ` ${x.text}` : '')))));
    bar(btn('Continue from there', () => ladder(next, [...line, res.best], ply + 1), '.primary.grow', 'right'), btn('Stop calculating', verdict));
  }

  /* ---------------------------------------------------------- 4. the verdict */
  async function verdict() {
    if (!live()) return;
    accept = null; board.setInteractive(false); position(pos.fen);
    show(h('div.card', head('Best move', 'Comparing your candidates…'), spinner('Looking deeper at each one…')));
    bar(...extra());
    let rows = null;
    try { const e = await engine(); rows = await withTimeout(compareCandidates(e, pos.fen, cands.map((c) => c.uci)), 90000, 'Comparing'); } catch (e) { rows = null; }
    if (!live()) return;
    if (!rows) {
      show(h('div.card', head('Best move', 'The engine is not available'), h('p.small', pos.best ? `The stored answer is ${sanFor(pos.fen, pos.best)}.` : 'Try the next position.')));
      bar(...extra()); o.onDone && o.onDone(null); return;
    }
    const d = diagnose(pos.fen, rows, chosen.uci, cands.map((c) => c.uci));
    const ok = d.type === 'right';
    store.update((s) => {
      if (d.type !== 'unseen' && cands.length > 1) logSkill(s, 'choice', ok);
      logSkill(s, `cand-${moveKind(pos.fen, rows[0].uci)}`, d.type !== 'unseen');
      if (!ok) addRetry(s, { fen: pos.fen, best: rows[0].uci, also: rows.filter((x) => x.ok).map((x) => x.uci), why: d.type, source: o.source });
      else gradeRetry(s, pos.fen, true);
    });
    if (!ok && d.loss > 4) recordMiss({ source: o.source || 'calc', fen: pos.fen, best: rows[0].uci, played: chosen.uci, san: chosen.san, bestSan: sanFor(pos.fen, rows[0].uci), loss: d.loss, tag: o.tag || (d.type === 'unseen' && d.kind === 'capture' ? 'missed-capture' : 'positional') });
    const bestSan = sanFor(pos.fen, d.best);
    const title = ok ? `${chosen.san} is ${chosen.uci === rows[0].uci ? 'the best move' : 'as good as the best move'}` : d.type === 'chose' ? `You saw ${bestSan} and picked ${chosen.san}` : `${bestSan} was not on your list`;
    const lesson = ok ? 'You listed candidates, checked the reply and chose well. Keep that order in your games.'
      : d.type === 'chose' ? `Candidate finding was fine. The slip is in judging: compare their best answer to ${chosen.san} with their best answer to ${bestSan}, below.`
        : `This is a candidate problem, not a calculation problem. ${KIND_TIP[d.kind]}`;
    const item = (x) => {
      const san = sanFor(pos.fen, x.uci);
      const reply = x.pv[1] ? sanFor(after(pos.fen, x.uci), x.pv[1]) : null;
      return h('div.calc-row', { class: x.ok ? 'good' : x.uci === chosen.uci ? 'bad' : '' },
        h('div.row.between', h('b', `${san}${x.uci === chosen.uci ? ' (your choice)' : x.mine ? '' : ' (not on your list)'}`), h('span.xs.muted', x === rows[0] ? 'best' : x.ok ? 'just as good' : evalWords(x.eval, me))),
        h('div.small', reply ? `Their best answer: ${reply}. ` : '', x === rows[0] || x.ok ? evalWords(x.eval, me) : `Result: ${evalWords(x.eval, me)}`),
        h('ul.small.dl-why', (x.ok ? [captionOf(pos.fen, x.uci, true)] : whyWorse(pos.fen, x.pv, rows[0].pv)).filter(Boolean).map((t) => h('li', t))),
        h('div.xs.muted', pvToSan(pos.fen, x.pv, 7)),
        h('div.ac-actions.ac-steps', x.pv.slice(0, 6).map((u, i) => h('button.chip', { type: 'button', onclick: () => { const c = new Chess(pos.fen); for (const m of x.pv.slice(0, i + 1)) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }); position(c.fen(), u); } }, sanFor(x.pv.slice(0, i).reduce((f, m) => after(f, m), pos.fen), u)))));
    };
    position(pos.fen);
    board.setArrows([arrow(rows[0].uci, GREEN), ...(chosen.uci !== rows[0].uci ? [arrow(chosen.uci, ok ? BLUE : RED, 0.7)] : [])]);
    show(h('div.card', head('Best move · result', title), h('p.small', lesson), ...rows.map(item),
      h('button.btn.small.mt-s', { type: 'button', onclick: () => position(pos.fen) }, icon('undo', 14), 'Back to the position')));
    o.onDone && o.onDone({ ok, loss: d.loss, chosen: chosen.uci, chosenSan: chosen.san, best: rows[0].uci, type: d.type, replyRight });
  }

  candidates();
  return {
    destroy() {
      if (dead) return; dead = true; accept = null;
      board.o.canSelect = prev.canSelect; board.o.legalTargets = prev.legalTargets; board.o.onMove = prev.onMove;
    },
  };
}
