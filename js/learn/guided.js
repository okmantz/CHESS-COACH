// Guided practice for endgames and middlegames: the coach demonstrates, then you play against Stockfish
// while the coach scores each move and explains what it was trying to do.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, toast } from '../ui.js';
import { Board } from '../board.js';
import { botMove } from '../bot.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe, gameOverReason } from '../chessutil.js';
import { povWin, CLASSES, classifyLoss, fmtEval, moveAccuracy } from '../evalmath.js';
import { judgeMove } from '../judge.js';
import { makeHint, narrateMove, quickComment } from '../coach.js';
import { play as sfx, playForMove } from '../sound.js';
import { trackPlan } from '../plan.js';
import { classBadge } from '../components.js';
import { playChip, isPhone, revealBelow } from '../playout.js';
import { createRecorder, resultOf } from '../gamelog.js';
import { continuePlay } from './continueplay.js';
import { recordMiss, result, noteTraining } from '../adapt.js';
import { withTimeout, fallbackMove } from '../safeengine.js';
import { coachPanel } from '../coachpanel.js';

export const lessonDone = (track, id) => !!(store.get().lessons[track][id] || {}).done;
function mark(track, id, patch) {
  store.update((s) => { const l = s.lessons[track][id] || (s.lessons[track][id] = { n: 0, ok: 0 }); Object.assign(l, patch(l)); l.last = Date.now(); });
  store.logActivity('lessons'); store.tick('lesson');
}

/**
 * @param opts.startMode  'practice' opens straight in Practice (the endgame shuffle uses this)
 * @param opts.backLabel  text of the back button
 * @param opts.next       { label, run }  shown when the lesson ends (e.g. "Next endgame")
 * @param opts.skip       { label, run }  shown while practising (e.g. "Skip"). Without it, `next` is offered as a skip,
 *                        so there is always a way forward even when a position is not finished.
 * @param opts.onFinish   called once with { result: 'win'|'draw'|'lose', acc, clean } when the lesson ends
 */
export function guidedLesson(root, ctx, track, lesson, back, opts = {}) {
  const isEnd = track === 'endgames';
  const settings = store.get().settings;
  const side = lesson.side;
  const start = lesson.fen;
  let chess = new Chess(start);
  let alive = true, locked = true, mode = opts.startMode === 'watch' ? 'watch' : 'practice', over = false, hintLevel = 0;
  let learnerMoves = 0, accSum = 0, bestKnown = null, history = [], hintsUsed = 0, token = 0;
  // practice games are kept in My games (the demonstration in Watch mode is not a game of yours)
  let glog = null;
  const keepGame = () => {
    if (mode !== 'practice') return;
    if (!glog) glog = createRecorder({ source: 'lesson', title: lesson.name, color: side, opp: 'Stockfish', startFen: start });
    glog.sync(chess.history());
  };
  const dropGame = () => { if (glog) glog.leave(chess.history()); glog = null; };
  const board = new Board(h('div'), { orientation: side, coords: settings.coords, legalDots: settings.legalDots, animate: settings.animations, autoQueen: false,
    canSelect: (sq) => !locked && chess.get(sq) && chess.get(sq).color === chess.turn() && chess.turn() === side,
    legalTargets: (sq) => legalTargetsFor(chess, sq), onMove: (m) => userMove(m),
    premove: { color: side, active: () => alive && mode === 'practice' && !over && !panel && !stopPlay && chess.turn() !== side } });
  const say = h('div'); const stat = h('div.small.muted'); const ctrl = h('div.row');
  const after = h('div'); let stopPlay = null;
  const bubble = (t, kind = '') => { if (!t) return; const b = h('div.say', { class: kind }, t); say.prepend(b); while (say.children.length > 5) say.lastChild.remove(); revealBelow(b); };
  const sel = h('div.seg', [['watch', 'Watch'], ['practice', 'Practice']].map(([k, l]) => h('button', { class: k === mode ? 'active' : '', onclick: () => setMode(k) }, l)));
  const intro = h('div.card', h('div.row.nowrapr', h('div.course-icon', lesson.icon), h('div.grow', h('h3', { style: { margin: 0 } }, lesson.name), h('div.small.muted', lesson.summary))),
    h('details.coach-more.ideas', { open: !isPhone() }, h('summary', isEnd ? 'Key ideas' : 'The plan'), h('ul', (lesson.ideas || lesson.plan).map((x) => h('li', x)))));
  document.body.classList.add('in-learn');
  root.replaceChildren(h('div.row.between.learn-top', h('button.back', { onclick: () => { dropGame(); alive = false; back(); } }, icon('left', 16), opts.backLabel || (isEnd ? 'Endgames' : 'Middlegames')), sel),
    h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), stat), h('div.side-col', ...(isPhone() ? [h('div.card', say), after, intro] : [intro, h('div.card', say), after]), h('div.learn-actions', ctrl))));

  const show = (mv, anim = true) => board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: anim && mv ? [{ from: mv.from, to: mv.to }] : false, check: checkSquare(chess) });
  const goalText = () => isEnd ? (lesson.goal === 'win' ? 'Goal: win this position.' : `Goal: hold the draw for ${lesson.holdMoves} moves.`) : `Play ${lesson.moves} accurate moves following the plan.`;

  async function bestOf(fen, depth = 15, movetime = 1500) {
    if (!engineSafe(fen)) return null;
    const e = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
    const r = await withTimeout(e.go({ fen, depth, movetime, multipv: 1 }), movetime + 9000);
    return r.lines[0] && r.lines[0].pv ? { uci: r.lines[0].pv[0], white: r.lines[0].white, pv: r.lines[0].pv } : null;
  }
  // there is always a way forward: Skip (or the lesson's own "next") is on screen during the whole practice
  const forward = opts.skip || (opts.next ? { label: 'Skip', run: opts.next.run } : null);
  const forwardBtn = () => forward ? h('button.btn', { onclick: () => { dropGame(); alive = false; token++; forward.run(); } }, icon('right', 16), forward.label) : null;
  let engineNoted = false;
  const engineTrouble = () => { if (engineNoted) return; engineNoted = true; bubble('The engine is slow on this device right now, so the opponent is playing simple moves until it recovers. You can keep going, or press Skip.', 'bad'); };
  const povOf = (white, color) => povWin(white, color);

  function setMode(m) {
    token++; mode = m; sel.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', ['watch', 'practice'][i] === m));
    reset(); say.replaceChildren();
    if (m === 'watch') watch(); else practice();
  }
  function reset() { if (panel) { const p = panel; panel = null; p.close(true); } if (stopPlay) { stopPlay(); stopPlay = null; } after.replaceChildren(); dropGame(); board.clearPremoves(); chess = new Chess(start); over = false; learnerMoves = 0; accSum = 0; hintLevel = 0; hintsUsed = 0; bestKnown = null; history = []; locked = true; board.clearOverlays(); show(null, false); board.setInteractive(false); }

  /* ----- WATCH: engine plays both sides, coach narrates ----- */
  function watch() {
    const my = token; let auto = false, running = false, step = 0;
    const next = h('button.btn.primary.grow', { onclick: () => doStep() }, 'Next move', icon('right', 18));
    const autoBtn = h('button.btn', { onclick: () => { auto = !auto; autoBtn.classList.toggle('primary', auto); if (auto) loop(); } }, icon('play', 16), 'Auto');
    ctrl.replaceChildren(next, autoBtn, h('button.btn', { onclick: () => setMode('practice') }, 'Your turn'), h('button.btn', { onclick: () => setMode('watch') }, icon('repeat', 16)), forwardBtn());
    stat.textContent = 'The coach plays both sides with perfect play.';
    bubble(`${goalText()} Watch how the stronger side makes progress — then you'll do it yourself.`);
    async function doStep() {
      if (running || over || my !== token || !alive) return;
      running = true; next.disabled = true;
      try {
        const side2move = chess.turn();
        let uci, b = null;
        try { b = await bestOf(chess.fen(), 14); } catch (e) { console.warn(e); }
        if (!alive || my !== token) return;
        uci = b ? b.uci : fallbackMove(chess.fen());
        if (!uci) { over = true; return; }
        if (!b) b = { uci, white: null };
        const note = narrateMove(chess.fen(), uci);
        const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        playForMove(mv, chess.inCheck()); show(mv);
        const learnerSide = side2move === side;
        bubble(`${learnerSide ? (isEnd ? 'Stronger side' : 'You') : 'Defender'}: ${note}${b.white ? `  (${fmtEval(b.white)})` : ''}`, learnerSide ? 'good' : '');
        step++;
        const r = gameOverReason(chess);
        if (r) { over = true; bubble(chess.isCheckmate() ? 'Checkmate! That is the technique.' : `The game ends in a draw (${r}).`, 'good'); mark(track, lesson.id, (l) => ({ watched: true })); }
        else if (step >= (isEnd ? 40 : 16)) { over = true; bubble('That is enough to see the pattern. Now try it yourself!'); mark(track, lesson.id, () => ({ watched: true })); }
      } finally { running = false; next.disabled = over; if (auto && !over && alive && my === token) setTimeout(loop, 1100); }
    }
    function loop() { if (auto && !over && alive && my === token && !running) doStep(); }
  }

  /* ----- PRACTICE ----- */
  function practice() {
    const hintBtn = h('button.btn', { onclick: () => hint() }, icon('bulb', 16), 'Hint');
    ctrl.replaceChildren(hintBtn, h('button.btn', { onclick: () => takeback() }, icon('undo', 16), 'Takeback'), h('button.btn', { onclick: () => setMode('practice') }, icon('repeat', 16), 'Restart'), h('button.btn', { onclick: () => setMode('watch') }, icon('eye', 16), 'Watch again'),
      h('button.btn', { onclick: () => askCoach() }, icon('graduation', 16), 'Ask the coach'),
      forwardBtn());
    bubble(`${goalText()} I'll score each of your moves and explain. Press Ask the coach to question any move, yours or the opponent's.`);
    nextTurn();
  }
  async function nextTurn() {
    if (!alive || over) return;
    const my = token;
    updateStat();
    if (chess.turn() === side) {
      // your move: the board is open at once; the engine's best move (for hints) is fetched in the background
      hintLevel = 0; bestKnown = null; locked = false; board.setInteractive(true);
      stat.textContent += ' · your move';
      const fen = chess.fen();
      bestOf(fen).then((b) => { if (my === token && alive && chess.fen() === fen) bestKnown = b; }).catch(() => {});
      board.playPremove();
      return;
    }
    locked = true; board.setInteractive(false);
    stat.textContent += ' · opponent is thinking…';
    let uciMove = null;
    try {
      const e = await withTimeout(ctx.engine(), 20000, 'Loading the engine'); if (my !== token || !alive) return;
      const r = await withTimeout(botMove(e, chess.fen(), isEnd ? 10 : 8, { clock: { ms: 4000, inc: 0 } }), 15000);
      uciMove = r && r.uci;
    } catch (er) { console.warn(er); }
    if (my !== token || !alive) return;
    if (!uciMove) { uciMove = fallbackMove(chess.fen()); if (uciMove) engineTrouble(); }
    await new Promise((res) => setTimeout(res, 350)); if (my !== token || !alive) return;
    let mv = null;
    try { mv = uciMove && chess.move({ from: uciMove.slice(0, 2), to: uciMove.slice(2, 4), promotion: uciMove[4] }); } catch (e) { mv = null; }
    if (!mv) { const fb = fallbackMove(chess.fen()); try { mv = fb && chess.move({ from: fb.slice(0, 2), to: fb.slice(2, 4), promotion: fb[4] }); } catch (e) { mv = null; } }
    if (!mv) { checkOver() || finish('draw', 'no move could be played'); return; }
    history.push(mv.san); playForMove(mv, chess.inCheck()); show(mv); keepGame();
    if (checkOver()) return;
    nextTurn();
  }
  function updateStat() {
    stat.textContent = isEnd ? (lesson.goal === 'draw' ? `Moves held: ${learnerMoves}/${lesson.holdMoves}` : `Moves: ${learnerMoves}`) : `Move ${Math.min(learnerMoves + 1, lesson.moves)} of ${lesson.moves}`;
  }
  async function userMove(m) {
    if (locked || over || chess.turn() !== side) return false;
    const before = bestKnown; const fenBefore = chess.fen();
    let mv; try { mv = chess.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    if (!mv) return false;
    locked = true; board.clearOverlays(); history.push(mv.san); playForMove(mv, chess.inCheck()); show(mv, false);
    learnerMoves++; keepGame();
    const my = token;
    // evaluate the played move against the best move (one quick search; the board says what is happening meanwhile)
    let cls = 'good', loss = 0, afterEval = null, bestUci = before ? before.uci : null, graded = false;
    stat.textContent = 'The coach is checking your move…';
    try {
      if (chess.isCheckmate()) { cls = 'best'; loss = 0; graded = true; }
      else if (engineSafe(fenBefore)) {
        // same-search comparison (see judge.js): the played move and the best move are valued in one search
        const e = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
        const j = await withTimeout(judgeMove(e, fenBefore, uciOf(mv), { depth: 14, movetime: 1200, verify: false }), 15000);
        if (my !== token || !alive) return true;
        cls = j.cls; loss = j.loss; bestUci = j.best; graded = true;
        afterEval = gameOverReason(chess) ? null : { white: j.playedEval };
      }
    } catch (er) { console.warn(er); }
    if (my !== token || !alive) return true;
    updateStat();
    accSum += moveAccuracy(loss);
    let best = null;
    try { best = bestUci && bestUci !== uciOf(mv) ? new Chess(fenBefore).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }).san : null; } catch (e) { best = null; }
    if (best && loss >= 10) recordMiss({ source: 'lesson', fen: fenBefore, best: bestUci, played: uciOf(mv), san: mv.san, bestSan: best, loss, phase: isEnd ? 'endgame' : 'middlegame', tag: isEnd ? 'endgame-technique' : 'positional' });
    const talk = !graded ? h('div', h('b', mv.san), h('div.small.muted', 'I could not check this move with the engine just now. Keep playing.')) : h('div', h('div.row.tight', classBadge(cls), h('b', mv.san)), h('div.small', cls === 'best' || cls === 'excellent' ? (quickComment(fenBefore, uciOf(mv)) || 'Exactly the right idea.') : cls === 'good' ? 'Fine, but there was something sharper.' : 'That lets the position slip.'), best && loss > 2 ? h('div.small.muted', `The engine preferred ${best}.`) : null,
      h('div.row.tight.mt-s', best && bestUci && loss > 5 ? playChip(`Try ${best} instead`, () => tryInstead(fenBefore, bestUci, moveAccuracy(loss)), 'undo') : null,
        h('button.chip', { onclick: () => askCoach(fenBefore, uciOf(mv), best && loss > 2 ? bestUci : null) }, best && loss > 2 ? `${mv.san} or ${best}?` : 'Ask why')));
    bubble(talk, loss <= 5 ? 'good' : 'bad');
    sfx(loss <= 5 ? 'good' : 'bad');
    if (loss > 12 && best && bestUci) board.setArrows([{ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), color: '#5fc88f', opacity: 0.8 }]);
    if (checkOver(afterEval)) return true;
    nextTurn();
    return true;
  }
  function takeback() {
    if (over || locked && chess.turn() !== side) return;
    token++; board.clearPremoves(); const n = chess.turn() === side ? 2 : 1;
    for (let i = 0; i < n; i++) { if (chess.history().length) { const u = chess.undo(); if (u && u.color === side) learnerMoves = Math.max(0, learnerMoves - 1); } }
    if (chess.history().length === 0 && chess.turn() !== side) { /* learner is to move at start */ }
    board.clearOverlays(); show(null, false); bubble('Takeback — try a different idea.'); nextTurn();
  }
  async function hint() {
    if (locked || over) return;
    if (!bestKnown) {
      const fen = chess.fen(), my = token;
      stat.textContent = 'Finding a hint…';
      try { bestKnown = await bestOf(fen); } catch (e) { bestKnown = null; }
      if (my !== token || !alive || chess.fen() !== fen) return;
      updateStat();
      if (!bestKnown) { bubble(lesson.hint || 'Look for the move that improves your worst piece, or stops the opponent\'s main idea.'); return; }
    }
    hintLevel++; hintsUsed++;
    const hh = makeHint(chess.fen(), bestKnown.uci, Math.min(3, hintLevel));
    board.setHint([hh.from, hintLevel >= 3 ? hh.to : null].filter(Boolean));
    if (hintLevel >= 3) board.setArrows([{ from: hh.from, to: hh.to, color: '#62b8ff', opacity: 0.85 }]);
    let chip = null;
    if (hintLevel >= 3) { try { const m = new Chess(chess.fen()).move({ from: hh.from, to: hh.to, promotion: bestKnown.uci[4] }); chip = h('div.row.tight.mt-s', playChip(`Play ${m.san}`, () => playHint(bestKnown.uci, chess.fen()))); } catch (e) { /* ignore */ } }
    bubble(hintLevel === 1 ? lesson.hint || 'Look for the move that improves your position the most.' : chip ? h('div', hh.text, chip) : hh.text);
  }
  /** Play the hinted move for the learner (counts as a hint, so the lesson is not "clean"). */
  function playHint(uci, fen) {
    if (locked || over || chess.turn() !== side || chess.fen() !== fen) { toast('That suggestion was for an earlier position'); return; }
    board.setArrows([]); board.setHint([]);
    userMove({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  /** Rewind to the position before the learner's last move and play the engine's preferred move instead. */
  function tryInstead(fen, uci, accGain) {
    if (over || !alive) return;
    token++;
    let guard = 0;
    while (chess.fen() !== fen && chess.history().length && guard++ < 8) { const u = chess.undo(); if (u && u.color === side) learnerMoves = Math.max(0, learnerMoves - 1); }
    if (chess.fen() !== fen) return;
    accSum = Math.max(0, accSum - (accGain || 0)); hintsUsed++;
    board.clearOverlays(); show(null, false);
    bestKnown = { uci, white: null, pv: [uci] };
    locked = false; board.setInteractive(true);
    bubble('Rewound — here is the engine\'s idea.');
    userMove({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }

  /** Open the coach panel on the current game: ask why, try your own moves for either side, see the engine's line. */
  let panel = null;
  function askCoach(fen, uci, other) {
    if (panel) { panel.close(); panel = null; }
    // the game pauses while you explore (anything the engine was doing for the game is restarted afterwards)
    token++; locked = true; board.clearPremoves(); board.setInteractive(false);
    const moves = chess.history({ verbose: true });
    panel = coachPanel({ ctx, board, host: after, startFen: start, moves, focusFen: fen || null, focusUci: uci || null, compareWith: other || null, side,
      onClose: () => { panel = null; if (!alive) return; board.clearOverlays(); show(moves[moves.length - 1] || null, false); if (!over) nextTurn(); } });
  }

  function checkOver(afterEval) {
    const reason = gameOverReason(chess);
    let result = null; // 'win' | 'draw' | 'lose'
    const lastPov = afterEval ? povOf(afterEval.white, side) : null;
    if (reason) {
      if (chess.isCheckmate()) result = chess.turn() === side ? 'lose' : 'win'; else result = 'draw';
    } else if (isEnd && lesson.goal === 'win') {
      const promoted = chess.history({ verbose: true }).some((m) => m.color === side && m.promotion);
      if (promoted && lastPov != null && lastPov >= 90) result = 'win';
      else if (learnerMoves >= 60) result = 'lose';
      else if (lastPov != null && lastPov < 30) result = 'lose';
    } else if (isEnd && lesson.goal === 'draw') {
      if (lastPov != null && lastPov < 15) result = 'lose';
      else if (learnerMoves >= lesson.holdMoves) result = 'win';
    } else if (!isEnd) {
      if (learnerMoves >= lesson.moves) result = 'win';
    }
    if (!result) return false;
    over = true; locked = true; token++; board.clearPremoves(); board.setInteractive(false);
    finish(result, reason);
    return true;
  }
  function finish(result_, reason) {
    if (glog) { const r = resultOf(chess, side); glog.finish(chess.history(), { ...r, outcome: result_ === 'lose' ? 'loss' : result, reason: reason || r.reason || 'lesson goal reached', accuracy: learnerMoves ? Math.round(accSum / learnerMoves) : undefined }); glog = null; }
    const acc = learnerMoves ? accSum / learnerMoves : 0;
    const clean = result_ === 'win' && acc >= (isEnd ? 80 : 75) && hintsUsed === 0;
    store.observe({ skill: isEnd ? 'endgame' : 'positional', level: isEnd ? 1300 : 1400, score: clean ? 1 : result_ === 'win' ? 0.75 : result_ === 'draw' ? 0.4 : 0, weight: 0.8 });
    if (result_ === 'win') { sfx('win'); mark(track, lesson.id, (l) => ({ n: (l.n || 0) + 1, ok: (l.ok || 0) + (clean ? 1 : 0), done: true, best: Math.max(l.best || 0, Math.round(acc)) })); trackPlan({ kind: 'lesson', track, id: lesson.id }); }
    else { sfx('end'); mark(track, lesson.id, (l) => ({ n: (l.n || 0) + 1 })); }
    const msg = result_ === 'win'
      ? (isEnd ? (lesson.goal === 'draw' ? `You held the draw! That defensive technique is exactly what the engine would show.` : chess.isCheckmate() ? 'Checkmate — well done!' : 'The win is secure: your pawn promoted with a decisive advantage.') : `Plan completed with ${Math.round(acc)}% accuracy.`)
      : result_ === 'draw' ? `The position was drawn (${reason}). ${lesson.goal === 'win' ? 'Review the key ideas and try again.' : 'That counts as holding!'}` : `The position got away from you. ${lesson.goal === 'draw' ? 'Re-read the key ideas about opposition and hold again.' : 'Watch the coach\'s solution and then try again.'}`;
    bubble(h('div', h('b', result_ === 'win' ? '🎉 Lesson complete' : 'Not this time'), h('div', msg), h('div.small.muted.mt', `Accuracy ${Math.round(acc)}%${hintsUsed ? ` · ${hintsUsed} hint${hintsUsed > 1 ? 's' : ''}` : ''}`)), result_ === 'win' ? 'good' : 'bad');
    const nextBtn = opts.next ? h('button.btn' + (result_ === 'win' ? '.primary' : ''), { onclick: () => { alive = false; opts.next.run(); } }, icon('right', 16), opts.next.label) : null;
    result(`${isEnd ? 'endgame' : 'middlegame'}:${lesson.id}`, result_ === 'win' || (result_ === 'draw' && lesson.goal !== 'win'), { label: `${lesson.name}`, href: `#/learn/${track}/${lesson.id}` });
    noteTraining(`${isEnd ? 'endgame' : 'middlegame'}:${lesson.id}`); noteTraining(isEnd ? 'endgame' : 'gym');
    const keep = !chess.isGameOver() ? h('button.btn', { onclick: () => { if (stopPlay) return; board.clearOverlays(); stopPlay = continuePlay({ ctx, board, fen: chess.fen(), side, host: after }); } }, icon('play', 16), 'Keep playing') : null;
    ctrl.replaceChildren(...[nextBtn, keep].filter(Boolean), h('button.btn' + (nextBtn ? '' : '.primary'), { onclick: () => setMode('practice') }, icon('repeat', 16), 'Try again'), h('button.btn', { onclick: () => setMode('watch') }, 'Watch the coach'), h('button.btn', { onclick: () => { alive = false; back(); } }, opts.exitLabel || 'More lessons'));
    if (opts.onFinish) { try { opts.onFinish({ result: result_, acc, clean }); } catch (e) { console.warn(e); } }
  }

  if (mode === 'practice') setMode('practice'); else { reset(); watch(); }
  return () => { if (panel) panel.close(); if (stopPlay) stopPlay(); dropGame(); alive = false; token++; document.body.classList.remove('in-learn'); board.destroy(); };
}
