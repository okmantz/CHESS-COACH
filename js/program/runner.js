// The drill screen used by the assessment and by every training block. The board stays put; the coach panel scrolls.
//
//   runDrill(root, ctx, { title, next, total, mode: 'train'|'test', onExit, onDone })
//     next(index, results) → an item (see items.js), a promise of one, or null to finish
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, toast } from '../ui.js';
import { Board } from '../board.js';
import { legalTargetsFor, checkSquare, uciOf } from '../chessutil.js';
import { makeHint } from '../coach.js';
import { whyMove } from '../visual.js';
import { normLines } from '../pvutil.js';
import { whyCard } from '../whyui.js';
import { play as sfx } from '../sound.js';
import { skillById } from './model.js';
import { diagnose, HABITS } from './plan.js';
import { realThreat, gradeMove, masterLesson, ideaText, punishment, sanOf, lineSan, uciObj } from './feedback.js';
import * as P from './state.js';

export function runDrill(root, ctx, { title, next, total, mode = 'train', onExit, onDone, askThreats = true }) {
  const set = store.get().settings;
  const test = mode === 'test';
  let alive = true, index = 0, item = null, chess = null, locked = true, started = 0;
  let phase = 'move', threat = null, threatOk = null, candidates = [], candMode = false, sure = null, hinted = 0, ply = 0, wrongAt = null;
  const results = [];

  const board = new Board(h('div'), {
    coords: set.coords, legalDots: set.legalDots, animate: set.animations, autoQueen: true, interactive: false,
    canSelect: (sq) => !locked && phase === 'move' && !!chess.get(sq) && chess.get(sq).color === chess.turn(),
    legalTargets: (sq) => legalTargetsFor(chess, sq), onMove: (m) => onMove(m),
  });
  const counter = h('span.tag.accent');
  const status = h('div.small.muted');
  const panel = h('div.pg-panel');
  const actions = h('div.learn-actions');
  document.body.classList.add('in-learn');
  root.replaceChildren(
    h('div.row.between.learn-top', h('button.back', { type: 'button', onclick: () => { alive = false; onExit(results); } }, icon('left', 16), 'Exit'), h('b.pg-drill-title', title), counter),
    h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), status), h('div.side-col', panel, actions)));

  const side = () => (chess.turn() === 'w' ? 'White' : 'Black');
  const show = (last = null) => board.setPosition(chess.fen(), { lastMove: last, check: checkSquare(chess) });
  const btn = (label, fn, cls = '', ic = null) => h('button.btn' + cls, { type: 'button', onclick: fn }, ic ? icon(ic, 16) : null, label);
  const bar = (...kids) => actions.replaceChildren(h('div.row.pg-actions', ...kids));

  async function load() {
    locked = true; board.setInteractive(false); board.clearOverlays(); board.setSquareMode(null);
    panel.replaceChildren(h('div.row', h('span.spinner'), h('span.muted', 'Setting up the next position…')));
    actions.replaceChildren();
    let it = null;
    try { it = await next(index, results); } catch (e) { console.warn(e); }
    if (!alive) return;
    if (!it) return finish();
    item = it; candidates = []; sure = null; hinted = 0; ply = 0; wrongAt = null; threatOk = null; candMode = false;
    chess = new Chess(item.fen); started = Date.now(); threat = null;
    if (board.orientation !== chess.turn()) board.flip();
    show();
    counter.textContent = total ? `${index + 1}/${total}` : `${index + 1}`;
    status.textContent = `${side()} to move`;
    if (item.type === 'safety') return askSafety();
    threat = askThreats && item.type === 'move' && !item.book && item.rating >= 900 ? realThreat(item.fen) : null;
    if (threat) return askThreat();
    askMove();
  }

  const skillTag = () => h('div.eyebrow', skillById(item.skill).name);

  /* ---- think first: their threat ---- */
  function askThreat() {
    phase = 'threat';
    panel.replaceChildren(h('div.card', skillTag(), h('h3.m0', 'First: what are they threatening?'),
      h('p.muted.small', 'Tap the square they want to move to or the piece they want to take. Think about it before your own move.')));
    bar(btn('No real threat', () => answer(false), '.grow'));
    board.setSquareMode((sq) => answer((threat.squares || []).includes(sq) || (threat.uci || '').slice(2, 4) === sq));
    function answer(ok) {
      board.setSquareMode(null); threatOk = ok;
      board.setMarks(Object.fromEntries((threat.squares || []).map((s) => [s, 'warn'])));
      sfx(ok ? 'good' : 'bad');
      started = Date.now();
      askMove(h('div.say', { class: ok ? 'good' : 'bad' }, ok ? `Yes. ${threat.text}` : `Look again: ${threat.text}`));
    }
  }

  /* ---- your move ---- */
  function askMove(note = null) {
    phase = 'move'; locked = false;
    board.setInteractive(true);
    const skill = skillById(item.skill);
    const prompt = item.type === 'line' && !test ? `${side()} to move. There is a tactic.`
      : item.book ? `${side()} to move in the opening. Play the move you would play.`
        : `${side()} to move. Find the best move.`;
    const thinker = !test && item.type === 'move' && !item.book && item.rating >= 1100;
    panel.replaceChildren(note || '', h('div.card', skillTag(), h('h3.m0', prompt), h('p.muted.small', skill.habit),
      candMode ? h('div.pg-cands', h('div.small', candidates.length ? 'Your candidates. Add up to three, then tap the one you choose:' : 'Move a piece to add it to your candidate list. Nothing is played yet.'),
        h('div.row', candidates.map((u) => btn(sanOf(chess.fen(), u), () => commit(u), '.small')))) : null));
    bar(
      thinker ? btn(candMode ? 'Play directly' : 'List candidates', () => { candMode = !candMode; if (!candMode) candidates = []; askMove(); }, candMode ? '.primary' : '', 'list') : null,
      !test ? btn('Hint', hint, '', 'bulb') : null,
      btn(test ? 'I don\'t know' : 'Show me', () => commit(null), '', 'eye'),
      !test ? btn(sure ? 'Sure ✓' : 'I\'m sure', () => { sure = !sure; askMove(); }, sure ? '.primary' : '') : null);
  }

  function hint() {
    hinted++;
    const want = item.type === 'line' ? item.line[ply] : item.best;
    const x = makeHint(chess.fen(), want, Math.min(2, hinted));
    if (x.from) board.setMarks({ [x.from]: 'hint' });
    toast(x.text);
  }

  function onMove(m) {
    if (locked || phase !== 'move') return;
    const uci = m.from + m.to + (m.promotion || (chess.get(m.from).type === 'p' && /[18]$/.test(m.to) ? 'q' : ''));
    if (candMode) {
      if (!candidates.includes(uci)) candidates = [...candidates, uci].slice(-3);
      show(); askMove();
      return;
    }
    commit(uci);
  }

  async function commit(uci) {
    if (locked) return;
    locked = true; board.setInteractive(false); board.clearOverlays();
    const ms = Date.now() - started;
    const fen = chess.fen();
    if (item.type === 'line') return lineMove(uci, fen, ms);
    let mv = null;
    if (uci) { try { mv = chess.move(uciObj(uci)); show({ from: mv.from, to: mv.to }); } catch (e) { uci = null; } }
    bar();
    let g = { score: 0, exact: false, j: null };
    if (uci) {
      panel.replaceChildren(h('div.row', h('span.spinner'), h('span.muted', 'The coach is checking your move…')));
      try { g = await gradeMove(await ctx.engine(), fen, uci, item); } catch (e) { g = { score: uci === item.best ? 1 : 0, exact: false, j: null }; }
    } else if (!test) {
      // "Show me": still fetch the engine's line, so the explanation and "Play the line" work
      try { const r = await (await ctx.engine()).go({ fen, depth: 13, multipv: 1 }); if (r.bestmove === item.best) g.j = { best: item.best, bestPv: r.lines[0].pv, lines: r.lines }; } catch (e) { /* words still explain it */ }
    }
    if (!alive) return;
    done({ fen, uci, san: mv ? mv.san : null, score: g.score, j: g.j, ms });
  }

  /* multi-move puzzles: the reply is played for you until the line is finished */
  async function lineMove(uci, fen, ms) {
    const want = item.line[ply];
    let mv = null;
    if (uci) { try { mv = chess.move(uciObj(uci)); } catch (e) { uci = null; } }
    const mates = !!mv && chess.isCheckmate();
    if (uci && (uci === want || uci === want.replace(/q$/, '') || mates)) {
      show({ from: mv.from, to: mv.to }); ply++;
      if (mates || ply >= item.line.length) return done({ fen: item.fen, uci: item.best, san: null, score: 1, j: null, ms });
      sfx('move');
      setTimeout(() => {
        if (!alive) return;
        const r = chess.move(uciObj(item.line[ply])); ply++; show({ from: r.from, to: r.to });
        if (ply >= item.line.length) return done({ fen: item.fen, uci: item.best, san: null, score: 1, j: null, ms });
        locked = false; askMove(h('div.say.good', 'Good. Keep going: finish the combination.'));
      }, 450);
      return;
    }
    let j = null, score = ply > 0 ? 0.5 : 0;
    if (uci) {
      panel.replaceChildren(h('div.row', h('span.spinner'), h('span.muted', 'The coach is checking your move…')));
      try { const g = await gradeMove(await ctx.engine(), fen, uci, { best: want }); j = g.j; if (g.score === 1) score = 1; } catch (e) { /* offline */ }
    }
    if (!alive) return;
    wrongAt = { fen, want };
    done({ fen, uci, san: mv ? mv.san : null, score, j, ms });
  }

  /* ---- safe or blunder ---- */
  function askSafety() {
    phase = 'safety';
    board.setArrows([{ from: item.from, to: item.to }]);
    panel.replaceChildren(h('div.card', skillTag(), h('h3.m0', `Is ${item.san} safe, or a blunder?`), h('p.muted.small', 'Count attackers and defenders, and look at every reply that captures or checks.')));
    const ans = (want) => {
      if (locked) return; locked = true;
      const score = want === item.want ? 1 : 0;
      const ms = Date.now() - started;
      sfx(score ? 'good' : 'bad');
      P.record(item, score, { habits: score ? [] : ['threat'], weight: test ? 1.6 : 1 });
      results.push({ item, score, ms });
      if (test) return advance();
      let reply = '';
      if (item.want === 'blunder') reply = punishment(item.fen, item.uci, item.j);
      panel.replaceChildren(h('div.gym-fb', { class: score ? 'ok' : 'no' }, h('b', score ? '✓ Right. ' : '✗ Not this time. '), item.want === 'blunder' ? `${item.san} loses material. ${reply}` : `${item.san} is safe: nothing wins material after it.`));
      nextBar();
    };
    locked = false;
    bar(btn('Safe', () => ans('safe'), '.big.grow', 'check'), btn('Blunder', () => ans('blunder'), '.big.grow', 'x'));
  }

  /* ---- feedback ---- */
  function done({ fen, uci, san, score, j, ms }) {
    const final = hinted ? Math.min(score, 0.5) : score;
    const best = item.type === 'line' ? (wrongAt ? wrongAt.want : item.best) : item.best;
    const habits = diagnose({ score: final, ms: uci ? ms : null, threatOk, candidates, best, sure });
    P.record(item, final, { habits, weight: test ? 1.6 : 1 });
    results.push({ item, score: final, ms, uci, habits });
    if (test) { sfx('move'); return advance(); }
    sfx(final >= 1 ? 'good' : final > 0 ? 'move' : 'bad');
    feedback({ fen, uci, san, score: final, j, habits, best });
  }

  function feedback({ fen, uci, san, score, j, habits, best }) {
    const bestSan = sanOf(fen, best);
    const headline = score >= 1 ? (uci === best || item.type === 'line' ? 'Excellent. That is the move.' : `Good: ${san} is as strong as anything here.`)
      : score > 0 ? (hinted ? 'Solved with a hint.' : `${san || 'That'} is playable, but ${bestSan} is stronger.`)
        : uci ? `${san} is a mistake. The move was ${bestSan}.` : `The move was ${bestSan}.`;
    const lesson = masterLesson(fen, best, item.skill, index);
    const pv = j && j.best === best ? j.bestPv : item.type === 'line' ? item.line.slice(ply) : null;
    let card = null;
    if (score < 1 || item.type !== 'line') {
      try {
        const why = whyMove({ fen, uci: best, pv, lines: j ? normLines(j.lines, 3) : [], idx: 0, rootColor: fen.split(' ')[1], viewer: fen.split(' ')[1] });
        why.label = { text: 'Best move', tone: 'good' };
        card = whyCard(why, { showLegend: false });
      } catch (e) { /* words below still explain it */ }
    }
    panel.replaceChildren(
      h('div.gym-fb', { class: score >= 1 ? 'ok' : 'no' }, h('b', score >= 1 ? '✓ ' : score > 0 ? '≈ ' : '✗ '), headline),
      score < 1 && uci && j && punishment(fen, uci, j) ? h('p.say.bad', punishment(fen, uci, j)) : '',
      card || h('p.say', ideaText(fen, best)),
      lesson ? h('div.card.pg-master', h('div.eyebrow', `${lesson.master.name}'s test: ${lesson.rule.label}`), h('p.small.m0', `${lesson.text} ${lesson.rule.how}`)) : '',
      habits.length ? h('div.card.pg-habit', h('div.eyebrow', 'Fix the habit'), habits.map((id) => h('p.small.m0', h('b', HABITS[id].name + '. '), HABITS[id].fix))) : '');
    panel.parentElement.scrollTop = 0;
    // put the position back and draw the right move on it
    chess = new Chess(fen); show(); board.setArrows([{ from: best.slice(0, 2), to: best.slice(2, 4) }]);
    nextBar(pv && pv.length > 1 ? btn('Play the line', () => playLine(fen, pv), '', 'play') : null);
  }

  function playLine(fen, pv) {
    let c = new Chess(fen), i = 0;
    board.clearOverlays(); board.setPosition(fen);
    status.textContent = lineSan(fen, pv, 6);
    const step = () => {
      if (!alive || i >= Math.min(6, pv.length) || locked === false) return;
      let m; try { m = c.move(uciObj(pv[i++])); } catch (e) { return; }
      board.setPosition(c.fen(), { lastMove: { from: m.from, to: m.to }, animate: [{ from: m.from, to: m.to }], check: checkSquare(c) });
      setTimeout(step, 800);
    };
    setTimeout(step, 500);
  }

  function nextBar(extra = null) {
    locked = true;
    bar(extra, btn(total && index + 1 >= total ? 'Finish' : 'Next position', () => advance(), '.primary.grow', 'right'));
  }
  function advance() { index++; if (total && index >= total) return finish(); load(); }
  function finish() { alive = false; P.snapshot(); onDone(results); }

  load();
  return () => { alive = false; board.destroy(); };
}
