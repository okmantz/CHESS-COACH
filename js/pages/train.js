import { judgeMove } from '../judge.js';
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { skillForTag, focusSkills } from '../brain.js';
import { h, icon, toast, fmtTime, pageHead } from '../ui.js';
import { Board } from '../board.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe } from '../chessutil.js';
import { THEME_LABELS, TAGS } from '../coach.js';
import { winPct } from '../analysis.js';
import { allPuzzles, loadPack, nextLevel, choosePuzzle } from '../puzzlelevel.js';
import { trackPlan } from '../plan.js';
import { play as sfx, playForMove } from '../sound.js';
import { statBox, emptyState } from '../components.js';
import { explainPanel, whyNotPanel } from '../explainui.js';
import { continuePlay } from '../learn/continueplay.js';
import { coachPanel } from '../coachpanel.js';
import { withTimeout } from '../safeengine.js';
import { eyeTrainer } from '../learn/eye.js';
import { safeDrill } from '../learn/safecheck.js';
import { scopeTrainer } from '../learn/scope.js';
import { scopeHubLine } from '../scope.js';
import { calcTrainer } from '../learn/calc.js';
import { linesTrainer } from '../learn/lines.js';
import { recordMiss } from '../adapt.js';
import { sanFor } from '../calclogic.js';
import { dueRetries } from '../weakness.js';
import { markDaily } from '../daily.js';
import { nextAction, repertoireStatus } from '../myrep.js';
import { mgLab } from '../learn/mglab.js';

const THEMES = [
  ['fork', 'Forks', 'One piece attacks two or more at once.'],
  ['pin', 'Pins', 'A piece cannot move without exposing something more valuable.'],
  ['skewer', 'Skewers', 'Attack a valuable piece so it must move and drop the one behind it.'],
  ['discovered', 'Discovered attacks', 'Move one piece to unleash another.'],
  ['mate', 'Checkmate', 'Find the forced mate.'],
  ['hangingPiece', 'Win material', 'Spot the undefended or overloaded piece.'],
  ['defensive', 'Defence', 'Find the only move that holds the position.'],
  ['sacrifice', 'Sacrifices', 'Give something up for a decisive gain.'],
  ['promotion', 'Promotion', 'Get a pawn to the end.'],
];
const BOXES = [0, 1, 3, 7, 14, 30];

export default async function trainPage(view, ctx) {
  const mode = ctx.params[0] || 'hub';
  let teardown = () => {};
  const root = h('div.page');
  view.replaceChildren(root);
  const hub = () => { teardown(); teardown = () => {}; document.body.classList.remove('in-learn'); root.replaceChildren(hubView()); };
  if (mode === 'hub') hub();
  else if (mode === 'lab') teardown = mgLab(root, ctx);
  else if (mode === 'puzzles') teardown = puzzleRunner(root, ctx, { theme: ctx.query.theme || null, count: +ctx.query.n || 0 }, ctx.query.from === 'prep' ? () => ctx.navigate('#/prep/middlegame') : hub);
  else if (mode === 'rush') teardown = rushRunner(root, ctx, hub);
  else if (mode === 'eye') teardown = eyeTrainer(root, ctx, () => ctx.navigate('#/train'));
  else if (mode === 'safe') teardown = safeDrill(root, ctx, () => ctx.navigate('#/train'));
  else if (mode === 'scope') teardown = scopeTrainer(root, ctx, { back: () => ctx.navigate('#/train') });
  else if (mode === 'calc') teardown = calcTrainer(root, ctx, { back: () => ctx.navigate('#/train') });
  else if (mode === 'lines') teardown = linesTrainer(root, ctx, { back: () => ctx.navigate('#/train') });
  else if (mode === 'mistakes') teardown = mistakeRunner(root, ctx, { tag: ctx.query.tag || null }, hub);
  else hub();
  return () => teardown();
}

let hubFilter = 'all';          // the category tab stays where you left it
function hubView() {
  const s = store.get();
  const due = s.mistakes.filter((m) => (m.due || 0) <= Date.now()).length;
  const acc = (t) => { const x = s.puzzles.themes[t]; return x && x.attempts ? ` ${Math.round((100 * x.solved) / x.attempts)}%` : ''; };
  const na = nextAction(), st = repertoireStatus();
  const focus = focusSkills(s)[0];
  const row = (href, ic, title, sub) => h('a.tr-row', { href }, h('span.tr-ic', icon(ic, 20)), h('span.grow', h('b', title), h('small', sub)), icon('right', 16));
  const group = (id, hue, title, ...rows) => h('section.tr-group', { dataset: { cat: id }, style: { '--hue': String(hue) } }, h('h3', title), h('div', ...rows));
  const groups = [
    group('middlegame', 265, 'Middlegame',
      row('#/train/lab', 'bulb', 'Middlegame Lab', 'Breaks, structure, weak squares, safety, tactics'),
      row('#/train/lines', 'swords', 'Opening → Middlegame', 'Drill a line, then choose the best move turn by turn'),
      row('#/learn/middlegames', 'book', 'Middlegame plans', 'What to do after the opening'),
      row('#/learn/strategy', 'chart', 'Strategy', 'Outposts, structure, prophylaxis')),
    group('tactics', 28, 'Tactics and calculation',
      row('#/train/calc', 'target', 'Calculation: find the best move', dueRetries(s).length ? `${dueRetries(s).length} you missed are due` : 'Candidates, their best reply, your follow-up'),
      row('#/train/puzzles', 'zap', 'Puzzles', `Adapts to you. Rating ${s.puzzles.rating}`),
      row('#/train/rush', 'flame', 'Puzzle rush', `Best ${s.puzzles.rush.best}`),
      h('details.tr-themes', h('summary', 'Choose a tactic'), h('div', THEMES.map(([id, name]) => h('a', { href: `#/train/puzzles?theme=${id}` }, `${name}${acc(id)}`))))),
    group('safety', 162, 'Board safety and your mistakes',
      row('#/train/safe', 'shield', 'Safe or blunder?', 'Stop giving pieces away'),
      row('#/train/eye', 'eye', 'Checks, captures, threats', 'Train what you look for'),
      row('#/train/scope', 'target', 'SCOPE: what to look for', scopeHubLine(s)),
      row('#/train/mistakes', 'repeat', 'Your own mistakes', s.mistakes.length ? `${due} due` : 'Fills up from your games')),
    group('openings', 215, 'Openings',
      row(na.href, 'book', 'My repertoire', st.list.length ? na.text : 'Choose the openings you play'),
      row('#/learn/openings', 'book', 'Opening lessons', 'Main line first, then branches')),
    group('endgame', 325, 'Endgames',
      row('#/learn/endgames', 'award', 'Endgames', 'Mates, pawn and rook endings')),
    group('study', 45, 'Study and test',
      row('#/learn/fundamentals', 'award', 'Chess Fundamentals', 'The five-video course: learn, drill and test each skill'),
      row('#/learn/masters', 'award', 'Play like a grandmaster', 'Their rules and best games'),
      row('#/prep', 'trophy', 'Tournament prep', 'Get ready for an event'),
      row('#/program', 'trend', 'Level test and road plan', 'Measure every skill'),
      row('#/learn/basics', 'graduation', 'Start from zero', 'How pieces move and how to win'))];
  const tabs = h('div.seg-pills.tr-tabs', { role: 'tablist' });
  const list = h('div.tr-groups', groups);
  const show = (id) => {
    hubFilter = id;
    for (const g of groups) g.classList.toggle('hidden', id !== 'all' && g.dataset.cat !== id);
    list.classList.toggle('one', id !== 'all');
    tabs.replaceChildren(...[['all', 'All'], ['middlegame', 'Middlegame'], ['tactics', 'Tactics'], ['safety', 'Safety'], ['openings', 'Openings'], ['endgame', 'Endgames'], ['study', 'Study']]
      .map(([k, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === id), class: k === id ? 'active' : '', onclick: () => show(k) }, label)));
  };
  show(hubFilter);
  return h('div.tr-page',
    h('header.tr-head', h('h1', 'Train'), h('p.muted', 'Pick a skill. For a ready-made plan, use Today.')),
    h('div.tr-feature',
      h('a.tr-hero', { href: '#/train/lab' }, h('span.eyebrow', 'New'), h('b', 'Middlegame Lab'), h('small', 'Find a plan, keep your pieces, spot the shot'), h('span.btn.primary.small', 'Open the Lab')),
      h('a.tr-pick', { href: `#/program/drill/${focus.id}` }, h('span.grow', h('b', `Your weak spot: ${focus.name.toLowerCase()}`), h('small', focus.habit)), h('span.btn.small', 'Train'))),
    tabs, list);
}

/* shared puzzle board UI ------------------------------------------------ */
function puzzleBoardUI(ctx) {
  const s = store.get().settings;
  const state = { chess: null, p: null, idx: 0, locked: true, mistakes: 0 };
  let onSolved = () => {}, onFailed = () => {}, onWrong = () => {};
  const board = new Board(h('div'), { interactive: true, coords: s.coords, legalDots: s.legalDots, animate: s.animations, autoQueen: s.autoQueen,
    canSelect: (sq) => !state.locked && state.chess && state.chess.get(sq) && state.chess.get(sq).color === state.chess.turn(),
    legalTargets: (sq) => legalTargetsFor(state.chess, sq),
    onMove: (m) => attempt(m) });
  function load(p, opp) {
    state.p = p; state.chess = new Chess(p.f); state.idx = 0; state.mistakes = 0; state.locked = false;
    const me = state.chess.turn();
    board.flip(me); board.clearOverlays();
    board.setPosition(p.f, { animate: false, check: checkSquare(state.chess) });
    return me;
  }
  function attempt(m) {
    if (state.locked) return false;
    const exp = state.p.m[state.idx];
    const probe = new Chess(state.chess.fen());
    let mv; try { mv = probe.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    const u = uciOf(mv);
    const ok = u === exp || (probe.isCheckmate() && state.p.t.includes('mate'));
    if (!ok) { state.mistakes++; board.shake(); sfx('bad'); onWrong(mv); return false; }
    state.chess.move({ from: m.from, to: m.to, promotion: m.promotion });
    playForMove(mv, state.chess.inCheck());
    board.setPosition(state.chess.fen(), { lastMove: { from: mv.from, to: mv.to }, animate: false, check: checkSquare(state.chess) });
    state.idx++;
    if (state.idx >= state.p.m.length || state.chess.isCheckmate()) { state.locked = true; setTimeout(() => onSolved(state.mistakes === 0), 250); return true; }
    state.locked = true;
    const p = state.p;
    setTimeout(() => {
      if (state.p !== p) return; // a new puzzle was loaded meanwhile
      let rm = null;
      try { const r = p.m[state.idx]; rm = state.chess.move({ from: r.slice(0, 2), to: r.slice(2, 4), promotion: r[4] }); } catch (e) { rm = null; }
      // a puzzle whose stored reply cannot be played counts as solved here, so the board never stays locked
      if (!rm) { state.locked = true; onSolved(state.mistakes === 0); return; }
      playForMove(rm, state.chess.inCheck());
      board.setPosition(state.chess.fen(), { lastMove: { from: rm.from, to: rm.to }, animate: [{ from: rm.from, to: rm.to }], check: checkSquare(state.chess) });
      state.idx++; state.locked = false;
    }, 420);
    return true;
  }
  function solution() {
    const c = new Chess(state.chess.fen()); const out = [];
    for (let i = state.idx; i < state.p.m.length; i++) { try { out.push(c.move({ from: state.p.m[i].slice(0, 2), to: state.p.m[i].slice(2, 4), promotion: state.p.m[i][4] }).san); } catch (e) { break; } }
    return out;
  }
  function showHint() { const u = state.p.m[state.idx]; board.setHint([u.slice(0, 2)]); }
  function reveal() { const u = state.p.m[state.idx]; board.setArrows([{ from: u.slice(0, 2), to: u.slice(2, 4), color: '#5fc88f', opacity: 0.9 }]); state.locked = true; }
  return { board, state, load, solution, showHint, reveal, on: (a, b, c) => { onSolved = a; onFailed = b; onWrong = c || (() => {}); }, unlock: () => { state.locked = false; } };
}

/* adaptive selection --------------------------------------------------- */
/** The tactic with the worst record (at least 4 tries and under 65% solved), or null. */
function weakTheme(puzzles) {
  let worst = null;
  for (const [id] of THEMES) { const t = puzzles.themes[id]; if (!t || t.attempts < 4) continue; const r = t.solved / t.attempts; if (r < 0.65 && (!worst || r < worst.r)) worst = { id, r }; }
  return worst && worst.id;
}

/** A wrong puzzle move is remembered: the position comes back in "Your own mistakes" until you get it. */
function rememberMiss(puzzle, fen, want, mv) {
  if (!fen || !want) return;
  const t = puzzle.t || [];
  recordMiss({ source: 'puzzle', fen, best: want, played: mv.from + mv.to + (mv.promotion || ''), san: mv.san, bestSan: sanFor(fen, want), loss: 20,
    tag: t.includes('mate') ? 'missed-mate' : t.includes('hangingPiece') ? 'missed-capture' : t.includes('defensive') ? 'allowed-tactic' : 'missed-tactic' });
}

const levelNow = () => { const p = store.get().puzzles; return p.level || p.rating; };
/** Move the difficulty after an answer (once per puzzle). */
function moveLevel(result) {
  store.update((s) => {
    const p = s.puzzles;
    p.cleanRun = result.clean ? (p.cleanRun || 0) + 1 : 0;
    p.level = nextLevel(p.level || p.rating, { ...result, streak: p.cleanRun });
  });
}

function pickPuzzle(theme, exclude, target = levelNow()) {
  const s = store.get().puzzles;
  let pool = allPuzzles().filter((p) => (!theme || theme.split(',').some((t) => p.t.includes(t))) && !exclude.has(p.id));
  if (!pool.length) return null;
  // learn from your results: with no theme chosen, one puzzle in three comes from the tactic you miss most
  const weak = theme ? null : weakTheme(s);
  if (weak && Math.random() < 0.35) { const w = pool.filter((p) => p.t.includes(weak) && Math.abs(p.r - target) <= 150); if (w.length) pool = w; }
  return choosePuzzle(pool, target, s.seen);
}

/* puzzle runner -------------------------------------------------------- */
function puzzleRunner(root, ctx, cfg, back) {
  const ui = puzzleBoardUI(ctx);
  const used = new Set();
  let solvedHere = 0, done = 0, current = null, failedFlag = false, alive = true, startedAt = 0;
  const title = h('h2', { style: { margin: 0 } });
  const status = h('div.pz-status');
  const meta = h('div.small.muted');
  const info = h('div');
  const btnHint = h('button.btn', { onclick: () => { miss(); ui.showHint(); } }, icon('bulb', 16), 'Hint');
  const btnSol = h('button.btn', { onclick: () => giveUp() }, icon('eye', 16), 'Solution');
  // once the puzzle is over, Hint and Solution leave the bar so Next (and Ask the coach) always fit on a phone
  const showTry = (on) => { btnHint.disabled = btnSol.disabled = !on; btnHint.classList.toggle('hidden', !on); btnSol.classList.toggle('hidden', !on); };
  // Next is always on screen: before the puzzle is over it skips it (counted as not solved), afterwards it moves on
  const nextLabel = h('span', 'Skip');
  const btnNext = h('button.btn', { onclick: () => next(true) }, nextLabel, icon('right', 16));
  const setNext = (over) => { nextLabel.textContent = over ? 'Next puzzle' : 'Skip'; btnNext.classList.toggle('primary', !!over); };
  let isOver = false;
  const btnCoach = h('button.btn.hidden', { onclick: () => openCoach() }, icon('graduation', 16), 'Ask the coach');
  const prog = h('span.tag.accent');
  const theme = cfg.theme;
  const after = h('div');            // explanation + keep-playing live here once the puzzle is over
  const btnPlay = h('button.btn.hidden', { onclick: () => keepPlaying() }, icon('play', 16), 'Keep playing');
  const steps = h('ol.how-steps', h('li', h('b', 'Scan'), ' checks, captures, threats'), h('li', h('b', 'Move'), ' on the board'), h('li', h('b', 'Understand'), ' why, then play on'));
  let explain = null, stopPlay = null, endState = null;
  let coach = null;
  const clearAfter = () => { if (coach) { const c = coach; coach = null; c.close(true); } if (explain) { explain.cancel(); explain = null; } if (stopPlay) { stopPlay(); stopPlay = null; } after.replaceChildren(); btnPlay.classList.add('hidden'); btnCoach.classList.add('hidden'); };
  /** Step through the solution with the coach, ask why, and try any other move for either side. */
  function openCoach() {
    if (!current) return;
    if (explain) { explain.restore(); explain.cancel(); explain = null; }
    if (stopPlay) { stopPlay(); stopPlay = null; }
    after.replaceChildren();
    const c = new Chess(current.f); const moves = [];
    for (const u of current.m) { try { moves.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); } catch (e) { break; } }
    ui.board.clearOverlays();
    coach = coachPanel({ ctx, board: ui.board, host: after, startFen: current.f, moves, side: new Chess(current.f).turn(), focusIndex: 0, title: 'Explore the puzzle',
      onClose: () => { coach = null; ui.board.setPosition(c.fen(), { animate: false, check: checkSquare(c) }); } });
  }
  /** Once solved (or revealed): say why, and offer to carry the game on from the final position. */
  function review(p) {
    const c = new Chess(p.f); let last = null;
    for (const u of p.m) { try { last = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { break; } }
    endState = { fen: ui.state.chess.fen(), solved: c.fen(), last, side: new Chess(p.f).turn() };
    explain = explainPanel({ ctx, board: ui.board, fen: p.f, known: p.m });
    after.replaceChildren(h('div.card', explain.el));
    if (!c.isGameOver()) btnPlay.classList.remove('hidden');
    btnCoach.classList.remove('hidden');
  }
  function keepPlaying() {
    if (!endState) return;
    if (explain) { explain.restore(); explain.cancel(); explain = null; }
    after.replaceChildren(); btnPlay.classList.add('hidden');
    ui.board.clearOverlays();
    stopPlay = continuePlay({ ctx, board: ui.board, fen: endState.solved, side: endState.side, host: after });
  }
  document.body.classList.add('in-learn');
  root.replaceChildren(
    h('div.row.between.learn-top', h('button.back', { onclick: back }, icon('left', 16), ctx.query.from === 'prep' ? 'Tournament prep' : 'Train'), prog),
    h('div.game-layout.learn-layout',
      h('div.board-col', h('div.board-box', ui.board.el)),
      h('div.side-col', h('div.card', title, meta, steps, status, info), after, h('div.learn-actions', h('div.row.pg-actions', btnHint, btnSol, btnCoach, btnPlay, btnNext)))));

  ui.on(async (clean) => {
    if (!alive) return;
    const p = current; const ok = clean && !failedFlag;
    const before = store.get().puzzles.rating;
    // a puzzle already missed was recorded then; recording it again would count one mistake twice
    if (ok) { store.recordPuzzle(p.t, true, p.id, p.r); moveLevel({ clean: true, seconds: (Date.now() - startedAt) / 1000, moves: Math.ceil(p.m.length / 2) }); ctx.refreshChrome(); }
    else miss();
    trackPlan({ kind: 'puzzles', themes: p.t });
    done++; if (ok) solvedHere++;
    sfx(ok ? 'win' : 'move');
    status.className = 'pz-status ' + (ok ? 'good' : ''); status.replaceChildren(icon('check', 18), ok ? 'Solved!' : 'Solved — with help');
    isOver = true; setNext(true); showTry(false);
    const r = store.get().puzzles.rating;
    info.replaceChildren(h('div.small.muted.mt', ok ? `Puzzle rating ${r} (+${Math.max(0, r - before)}). Next one aims at about ${levelNow()}.` : `Puzzle rating ${r}. Next one aims at about ${levelNow()}.`));
    refreshProg();
    markDaily('puzzle');
    review(p);
  }, () => {}, (mv) => {
    miss();
    status.className = 'pz-status bad'; status.replaceChildren(icon('x', 18), `${mv.san} isn't it — try again`);
    const at = ui.state.chess.fen(), want = current.m[ui.state.idx], tried = mv.from + mv.to + (mv.promotion || '');
    info.replaceChildren(h('button.play-chip.mt-s', { onclick: () => info.replaceChildren(whyNotPanel({ ctx, fen: at, uci: tried, bestUci: want })) }, icon('eye', 14), `Why not ${mv.san}?`));
    if (!current._remembered) { current._remembered = true; rememberMiss(current, at, want, mv); }
  });

  /** The first wrong move, hint, skip or "Solution" counts once: rating and difficulty both come down. */
  function miss() {
    failedFlag = true;
    if (!current || current._failed) return;
    current._failed = true;
    const before = store.get().puzzles.rating;
    store.recordPuzzle(current.t, false, current.id, current.r); moveLevel({ clean: false }); ctx.refreshChrome();
    info.replaceChildren(h('div.small.muted.mt', `Puzzle rating ${store.get().puzzles.rating} (${store.get().puzzles.rating - before}). The next one will be easier.`));
  }
  function refreshProg() { prog.textContent = cfg.count ? `${done}/${cfg.count}` : `${solvedHere} solved`; }
  function giveUp() {
    miss();
    const sol = ui.solution(); ui.reveal();
    status.className = 'pz-status bad'; status.replaceChildren(icon('eye', 18), `Solution: ${sol.join(' ')}`);
    isOver = true; setNext(true); showTry(false); done++; refreshProg();
    info.replaceChildren();
    review(current);
  }
  function next(fromButton = false) {
    // skipping an unfinished puzzle: it counts as seen and not solved
    if (fromButton && current && !isOver) {
      miss();
      done++; refreshProg();
    }
    clearAfter();
    if (cfg.count && done >= cfg.count) { finishSet(); return; }
    const p = pickPuzzle(theme, used);
    if (!p) { document.body.classList.remove('in-learn'); root.replaceChildren(h('div.card', emptyState('target', 'You have seen every puzzle in this set', 'Try another theme — more puzzles are added over time.', h('button.btn.primary', { onclick: back }, 'Back')))); return; }
    used.add(p.id); current = p; failedFlag = false; current._failed = false; current._remembered = false; startedAt = Date.now();
    const col = root.querySelector('.side-col'); if (col) col.scrollTop = 0;
    const me = ui.load(p);
    title.textContent = `${me === 'w' ? 'White' : 'Black'} to move`;
    meta.textContent = `${p.t.map((t) => THEME_LABELS[t] || t).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(' · ')} · rated ${p.estimated ? 'about ' : ''}${p.r}`;
    status.className = 'pz-status'; status.replaceChildren(icon('target', 18), p.t.includes('defensive') ? 'Find the only move that holds.' : p.m.length > 1 ? 'Find the best sequence.' : 'Find the best move.');
    info.replaceChildren(); isOver = false; setNext(false); showTry(true); refreshProg();
  }
  function finishSet() {
    document.body.classList.remove('in-learn');
    root.replaceChildren(h('div.card.center', h('div', { style: { fontSize: '44px' } }, solvedHere >= done * 0.7 ? '🎯' : '💪'), h('h2', `${solvedHere} of ${done} solved cleanly`), h('p.muted', 'The coach adjusts the next puzzles to your results.'),
      h('div.row', { style: { justifyContent: 'center' } },
        ctx.query.flow && ctx.query.from === 'prep' ? h('button.btn.primary', { onclick: () => { alive = false; ctx.navigate('#/prep/middlegame?go=puz'); } }, icon('right', 16), 'Continue your prep') : null,
        h('button.btn' + (ctx.query.flow ? '' : '.primary'), { onclick: () => { done = 0; solvedHere = 0; used.clear(); root.replaceChildren(...[]); teardownAndRestart(); } }, 'Another set'), h('button.btn', { onclick: back }, 'Done'))));
  }
  const teardownAndRestart = () => { alive = false; ctx.navigate(`#/train/puzzles?${theme ? 'theme=' + theme + '&' : ''}n=${cfg.count || 5}${ctx.query.from ? '&from=' + ctx.query.from : ''}${ctx.query.flow ? '&flow=1' : ''}`); location.reload(); };
  // the stronger puzzles load first, so your level has somewhere to go
  title.textContent = 'Loading puzzles…';
  loadPack().then(() => { if (alive) next(); });
  return () => { alive = false; clearAfter(); ui.board.destroy(); document.body.classList.remove('in-learn'); };
}

/* rush ------------------------------------------------------------------ */
function rushRunner(root, ctx, back) {
  const ui = puzzleBoardUI(ctx);
  const total = 180000; let left = total, strikes = 0, score = 0, running = false, timer = null, current = null, alive = true;
  const used = new Set();
  const clock = h('div.clock', fmtTime(total));
  const scoreEl = h('div.big-num', '0');
  const strikeEl = h('div.row.tight');
  const status = h('div.pz-status', icon('zap', 18), 'Solve as many as you can. Three strikes and you are out.');
  const startBtn = h('button.btn.primary.big.block', { onclick: () => (ended ? (ctx.navigate('#/train/rush'), location.reload()) : start()) }, icon('play', 18), 'Start');
  let ended = false;
  const drawStrikes = () => strikeEl.replaceChildren(...[0, 1, 2].map((i) => h('span', { style: { fontSize: '22px', opacity: i < strikes ? 1 : 0.25 } }, '✖️')));
  drawStrikes();
  document.body.classList.add('in-learn');
  root.replaceChildren(h('div.row.between.learn-top', h('button.back', { onclick: back }, icon('left', 16), 'Train'), h('span.tag', `Best ${store.get().puzzles.rush.best}`)),
    h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', ui.board.el)),
      h('div.side-col', h('div.card.center.rush-card', clock, scoreEl, h('div.xs.muted', 'solved'), strikeEl), status, h('div.learn-actions', startBtn))));
  ui.state.locked = true;
  loadPack();
  const lvl = () => store.get().puzzles.rating - 250 + score * 55;
  function nextP() {
    const p = pickPuzzle(null, used, lvl());
    if (!p) return end('No more puzzles');
    used.add(p.id); current = p; ui.load(p);
    status.className = 'pz-status'; status.replaceChildren(icon('target', 18), `${ui.state.chess.turn() === 'w' ? 'White' : 'Black'} to move`);
  }
  ui.on((clean) => {
    if (!running) return;
    if (clean) { score++; scoreEl.textContent = String(score); sfx('win'); nextP(); } else { strike(); }
  }, () => {}, (mv) => { if (current) rememberMiss(current, ui.state.chess.fen(), current.m[ui.state.idx], mv); strike(true); });
  function strike(wrong) {
    strikes++; drawStrikes(); sfx('bad');
    if (strikes >= 3) return end('Three strikes');
    status.className = 'pz-status bad'; status.replaceChildren(icon('x', 18), 'Strike! Next puzzle…'); ui.state.locked = true;
    setTimeout(() => { if (running) nextP(); }, 600);
  }
  function start() {
    startBtn.disabled = true;
    loadPack().then(() => { if (alive && !running) go(); });
  }
  function go() {
    running = true; startBtn.disabled = false; startBtn.classList.add('hidden'); const t0 = Date.now();
    nextP();
    timer = setInterval(() => { left = total - (Date.now() - t0); clock.textContent = fmtTime(left); clock.classList.toggle('low', left < 20000); if (left <= 0) end("Time's up"); }, 100);
  }
  function end(why) {
    if (!running) return; running = false; clearInterval(timer); ui.state.locked = true;
    store.update((s) => { s.puzzles.rush.history.push({ t: Date.now(), score }); if (s.puzzles.rush.history.length > 50) s.puzzles.rush.history.shift(); if (score > s.puzzles.rush.best) s.puzzles.rush.best = score; });
    store.logActivity('puzzles', 0);
    const best = store.get().puzzles.rush.best;
    status.className = 'pz-status'; status.replaceChildren(icon('award', 18), `${why}. You solved ${score}${score >= best && score > 0 ? ' — a new best!' : ''}`);
    ended = true; startBtn.textContent = 'Play again'; startBtn.classList.remove('hidden');
  }
  return () => { alive = false; clearInterval(timer); ui.board.destroy(); document.body.classList.remove('in-learn'); };
}

/* mistake trainer: spaced repetition on your own errors ------------------ */
function mistakeRunner(root, ctx, cfg, back) {
  const ui = puzzleBoardUI(ctx);
  let alive = true, current = null, solvedOnce = false, tries = 0;
  const all = () => store.get().mistakes.filter((m) => !cfg.tag || m.tag === cfg.tag);
  const queue = () => { const now = Date.now(); const l = all().filter((m) => (m.due || 0) <= now && !skipped.has(m.id)); l.sort((a, b) => (a.box - b.box) || (a.due - b.due)); return l; };
  const title = h('h2', { style: { margin: 0 } });
  const status = h('div.pz-status');
  const info = h('div');
  const btnHint = h('button.btn', { onclick: () => { tries = Math.max(tries, 1); ui.showHint(); } }, icon('bulb', 16), 'Hint');
  const btnSol = h('button.btn', { onclick: () => reveal() }, icon('eye', 16), 'Show answer');
  const showTry = (on) => { btnHint.disabled = btnSol.disabled = !on; btnHint.classList.toggle('hidden', !on); btnSol.classList.toggle('hidden', !on); };
  // Next is always available: before the position is solved it skips it for this visit (it stays due for next time)
  const skipped = new Set();
  const nextLabel = h('span', 'Skip');
  const btnNext = h('button.btn', { onclick: () => { if (current && !solvedOnce) skipped.add(current.id); next(); } }, nextLabel, icon('right', 16));
  const setNext = (over) => { nextLabel.textContent = over ? 'Next' : 'Skip'; btnNext.classList.toggle('primary', !!over); };
  const after = h('div');
  const btnPlay = h('button.btn.hidden', { onclick: () => keepPlaying() }, icon('play', 16), 'Keep playing');
  let explainer = null, stopPlay = null, endFen = null;
  const clearAfter = () => { if (explainer) { explainer.cancel(); explainer = null; } if (stopPlay) { stopPlay(); stopPlay = null; } after.replaceChildren(); btnPlay.classList.add('hidden'); };
  function review(fenAfter) {
    clearAfter();
    endFen = fenAfter;
    explainer = explainPanel({ ctx, board: ui.board, fen: current.fen, known: [current.best] });
    after.replaceChildren(h('div.card', explainer.el));
    btnPlay.classList.remove('hidden');
  }
  function keepPlaying() {
    if (explainer) { explainer.restore(); explainer.cancel(); explainer = null; }
    after.replaceChildren(); btnPlay.classList.add('hidden'); ui.board.clearOverlays();
    stopPlay = continuePlay({ ctx, board: ui.board, fen: endFen, side: current.color, host: after });
  }
  document.body.classList.add('in-learn');
  root.replaceChildren(h('div.row.between.learn-top', h('button.back', { onclick: back }, icon('left', 16), 'Train'), h('span.tag.accent', cfg.tag && TAGS[cfg.tag] ? TAGS[cfg.tag].label : 'All mistakes')),
    h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', ui.board.el)), h('div.side-col', h('div.card', title, h('div.small.muted', { id: 'mm' }), h('div', { style: { height: '10px' } }), status, info), after, h('div.learn-actions', h('div.row.pg-actions', btnHint, btnSol, btnPlay, btnNext)))));

  const grade = (ok) => { store.tick('mistake'); store.tick('fix:mistake'); store.observe({ skill: skillForTag(current.tag, current.phase), level: 800 + 12 * Math.min(60, current.loss || 20), score: ok ? 1 : 0, weight: 0.7 }); store.update((s) => { const m = s.mistakes.find((x) => x.id === current.id); if (!m) return; m.seen++; if (ok) { m.solved++; m.box = Math.min(5, m.box + 1); } else m.box = 0; m.due = Date.now() + (ok ? BOXES[m.box] * 86400000 : 10 * 60000); }); };
  const explain = () => {
    const meta = TAGS[current.tag];
    info.replaceChildren(h('div.say', h('b', `In your game you played ${current.san}`), h('div.small.muted', `${current.cls} · cost about ${current.loss}% win probability.`), h('div.mt', 'Better was ', h('b', current.bestSan))),
      meta ? h('div.coach-sec', h('h4', 'What to consider'), h('ul', meta.consider.map((c) => h('li', c)))) : null);
  };
  async function check(mv) {
    // engine-checked: accept any move that is nearly as good as the best
    const probe = new Chess(current.fen); const mm = probe.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
    if (uciOf(mm) === current.best) return { ok: true, exact: true };
    if (uciOf(mm) === current.played) return { ok: false, same: true };
    try {
      const e = await withTimeout(ctx.engine(), 20000, 'Loading the engine'); if (!engineSafe(probe.fen())) return { ok: false };
      // best move and the tried move are compared INSIDE ONE search (never two separate searches)
      const j = await withTimeout(judgeMove(e, current.fen, uciOf(mm), { depth: 15, movetime: 2000, verify: false }), 12000);
      return { ok: j.loss <= 5, san: mm.san };
    } catch (er) { return { ok: false, unchecked: true }; }
  }
  ui.on(() => {}, () => {}, () => {});
  // custom attempt handler: validate via check()
  ui.board.o.onMove = async (m) => {
    if (ui.state.locked) return false;
    const probe = new Chess(current.fen); let mm; try { mm = probe.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    ui.state.locked = true; status.className = 'pz-status'; status.replaceChildren(icon('cpu', 18), 'Checking…');
    const r = await check(m);
    if (!alive) return false;
    if (r.ok) {
      ui.state.chess.move({ from: m.from, to: m.to, promotion: m.promotion }); playForMove(mm, probe.inCheck());
      ui.board.setPosition(ui.state.chess.fen(), { lastMove: { from: mm.from, to: mm.to }, animate: false });
      status.className = 'pz-status good'; status.replaceChildren(icon('check', 18), r.exact ? 'Yes — that is the move.' : `${mm.san} works too. The engine's pick was ${current.bestSan}.`);
      if (!solvedOnce) { grade(tries === 0); trackPlan({ kind: 'mistakes', tag: current.tag }); store.logActivity('puzzles', 0); }
      solvedOnce = true; explain(); setNext(true); showTry(false); sfx('win');
      markDaily('mistake'); review(ui.state.chess.fen()); return true;
    }
    tries++; ui.state.locked = false; ui.board.shake(); sfx('bad');
    ui.board.setPosition(current.fen, { animate: false });
    status.className = 'pz-status bad'; status.replaceChildren(icon('x', 18), r.same ? `${mm.san} is the move you played in the game. Look for something better.` : r.unchecked ? `I could not check ${mm.san} with the engine just now. Try it again, try another move, or press Show answer.` : `${mm.san} doesn't solve it. Try again.`);
    return false;
  };
  function reveal() {
    if (!solvedOnce) { grade(false); solvedOnce = true; }
    ui.reveal(); explain(); status.className = 'pz-status bad'; status.replaceChildren(icon('eye', 18), `Answer: ${current.bestSan}`);
    setNext(true); showTry(false);
    const c = new Chess(current.fen); c.move({ from: current.best.slice(0, 2), to: current.best.slice(2, 4), promotion: current.best[4] });
    review(c.fen());
  }
  function next() {
    clearAfter();
    const q = queue();
    if (!q.length) { const left = all(); document.body.classList.remove('in-learn'); root.replaceChildren(h('div.card', emptyState('check', left.length ? 'All caught up!' : 'No mistakes saved yet', left.length ? 'Nothing is due right now. The coach will bring these back at spaced intervals so they stick.' : 'Play a game, then analyze it — the mistakes the coach finds will become training positions here.', h('div.row', { style: { justifyContent: 'center' } }, h('a.btn.primary', { href: left.length ? '#/train' : '#/analyze' }, left.length ? 'Back to training' : 'Analyze a game'))))); return; }
    current = q[0]; solvedOnce = false; tries = 0;
    const p = { f: current.fen, m: [current.best], t: current.themes || [] };
    ui.load(p);
    title.textContent = `${current.color === 'w' ? 'White' : 'Black'} to move`;
    root.querySelector('#mm').textContent = `Move ${current.moveNo} of one of your games · ${q.length} due`;
    status.className = 'pz-status'; status.replaceChildren(icon('target', 18), 'You went wrong here. Find a better move.');
    info.replaceChildren(); setNext(false); showTry(true);
  }
  next();
  return () => { alive = false; clearAfter(); ui.board.destroy(); document.body.classList.remove('in-learn'); };
}
