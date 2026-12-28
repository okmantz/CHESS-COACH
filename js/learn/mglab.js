// Middlegame Lab (Train > Middlegame Lab): one place to drill the middlegame habits one at a time.
// Content is in js/data/mglab.js, deck building and spaced repetition in js/mglabplan.js.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { Board } from '../board.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe } from '../chessutil.js';
import { MODULES, moduleById, WINGS } from '../data/mglab.js';
import { TACTIC_THEMES, buildDeck, fenOfLine, grade, moduleStats, weakestModules } from '../mglabplan.js';
import { allPuzzles, loadPack } from '../puzzlelevel.js';
import { judgeMove } from '../judge.js';
import { withTimeout } from '../safeengine.js';
import { hangingPieces } from '../insight.js';
import { continuePlay } from './continueplay.js';
import { coachPanel } from '../coachpanel.js';
import { recordMiss, result, noteTraining } from '../adapt.js';
import { play as sfx, playForMove } from '../sound.js';

const GREEN = '#4fd08d', RED = '#f0686b';

export function mgLab(root, ctx) {
  const mod = ctx.query.m;
  if (mod && (mod === 'workout' || moduleById(mod))) return session(root, ctx, mod, ctx.query.theme || null);
  root.replaceChildren(hub(ctx));
  return () => {};
}

/* ------------------------------------------------------------------ hub */
function hub(ctx) {
  const s = store.get();
  const weakest = weakestModules(s).find((id) => moduleStats(s, id).rate != null && moduleStats(s, id).rate < 0.7);
  const card = (m) => {
    const st = moduleStats(s, m.id);
    const pct = st.total ? Math.round((100 * st.learned) / st.total) : Math.round((st.rate || 0) * 100);
    const meta = st.total ? `${st.learned} of ${st.total} learned` : st.tries ? `${st.tries} solved` : 'Endless puzzles';
    return h('a.lab-card', { href: `#/train/lab?m=${m.id}`, style: { '--hue': String(m.hue) } },
      h('span.lab-ic', icon(m.icon, 22)),
      h('b', m.name),
      h('small', m.blurb),
      h('span.lab-bar', h('i', { style: { width: `${pct}%` } })),
      h('span.lab-meta', h('span', meta), st.due ? h('em', `${st.due} due`) : st.rate != null ? h('span', `${Math.round(st.rate * 100)}% lately`) : null));
  };
  return h('div.lab-page',
    h('a.back', { href: '#/train' }, icon('left', 16), 'Train'),
    h('section.lab-hero',
      h('div',
        h('div.eyebrow', 'Middlegame Lab'),
        h('h1', 'Find the plan. Keep your pieces.'),
        h('p', weakest ? `Lowest lately: ${moduleById(weakest).name.toLowerCase()}. Today's workout leads with it.` : 'A mixed workout of breaks, structure, squares, loose pieces and tactics.'),
        h('a.btn.primary.big', { href: '#/train/lab?m=workout' }, icon('play', 18), 'Start workout')),
      h('ol.lab-routine',
        h('li', h('b', 'Loose pieces'), h('span', 'What is undefended, mine and theirs?')),
        h('li', h('b', 'Pawns'), h('span', 'My break, the weak square, my side.')),
        h('li', h('b', 'Candidates'), h('span', 'Name two or three moves.')),
        h('li', h('b', 'Their reply'), h('span', 'Checks, captures, threats. Then move.')))),
    h('h2.sec-title', 'Train one skill'),
    h('div.lab-grid', MODULES.map(card)),
    h('h2.sec-title', 'Take it into a game'),
    h('div.lab-links',
      h('a.lab-link', { href: '#/train/lines' }, icon('swords', 20), h('span', h('b', 'Opening → Middlegame'), h('small', 'Play your own lines on, move by move'))),
      h('a.lab-link', { href: '#/learn/middlegames/think' }, icon('bulb', 20), h('span', h('b', 'Think it through'), h('small', 'Threats, plan, candidates, choice'))),
      h('a.lab-link', { href: '#/learn/middlegames' }, icon('book', 20), h('span', h('b', 'Middlegame lessons'), h('small', 'The ideas, explained')))));
}

/* ------------------------------------------------------------------ one session */
function session(root, ctx, mod, theme) {
  const set = store.get().settings;
  let item = null, chess = null, deck = [], at = 0, right = 0, answered = false, missed = false, wrong = null, locked = true, alive = true, token = 0;
  let stopPlay = null, coach = null, found = null, step = 0, ply = 0, tries = 0;

  const board = new Board(h('div'), { interactive: true, coords: set.coords, legalDots: set.legalDots, animate: set.animations, autoQueen: set.autoQueen,
    canSelect: (sq) => !locked && !!chess && !!chess.get(sq) && chess.get(sq).color === chess.turn(),
    legalTargets: (sq) => legalTargetsFor(chess, sq),
    onMove: (m) => onMove(m) });

  const count = h('span.tag.accent');
  const bar = h('div.lab-progress', h('i'));
  const head = h('div.lab-head');
  const body = h('div.lab-body');
  const feed = h('div.lab-feed');
  const after = h('div');
  const actions = h('div.row.nowrapr');
  const title = mod === 'workout' ? 'Workout' : moduleById(mod).name;
  const themeBar = mod === 'tactics' ? h('div.seg-pills', [[null, 'Mixed'], ...TACTIC_THEMES].map(([id, name]) =>
    h('button', { class: id === theme ? 'active' : '', onclick: () => ctx.navigate(`#/train/lab?m=tactics${id ? `&theme=${id}` : ''}`) }, name))) : null;

  document.body.classList.add('in-learn');
  root.replaceChildren(
    h('div.row.between.learn-top', h('button.back', { onclick: () => ctx.navigate('#/train/lab') }, icon('left', 16), 'Lab'), h('b.lab-title', title), count),
    h('div.game-layout.learn-layout.drill-layout',
      h('div.board-col', h('div.board-box', board.el), bar),
      h('div.side-col', themeBar, head, body, feed, after, h('div.learn-actions', actions))));

  const btn = (label, fn, cls = '', ic = null) => h(`button.btn${cls}`, { type: 'button', onclick: fn }, ic ? icon(ic, 17) : null, label);
  const say = (content, kind = '') => { feed.replaceChildren(h('div.say', { class: kind }, content)); };
  const arrow = (u, color) => ({ from: u.slice(0, 2), to: u.slice(2, 4), color, opacity: 0.9 });
  const toUci = (san) => { try { return uciOf(new Chess(chess.fen()).move(san)); } catch (e) { return null; } };

  function record(ok) {
    if (answered) return;
    answered = true;
    if (ok) right++;
    const m = moduleById(item.mod);
    store.update((s) => grade(s, item.id, item.mod, ok));
    result(`mglab:${item.mod}`, ok, { label: `${m.name} drills`, href: `#/train/lab?m=${item.mod}` });
  }

  function cleanupExtras() {
    if (stopPlay) { stopPlay(); stopPlay = null; }
    if (coach) { coach.close(true); coach = null; }
    board.setSquareMode(null);
    after.replaceChildren();
  }

  function load() {
    cleanupExtras();
    token++;
    item = deck[at];
    answered = false; missed = false; wrong = null; found = new Set(); step = 0; ply = 0; tries = 0;
    const fen = item.fen || fenOfLine(item.line);
    chess = new Chess(fen);
    const me = chess.turn();
    const orientation = item.side || me;
    board.flip(orientation);
    board.clearOverlays();
    board.setPosition(fen, { animate: false, check: checkSquare(chess) });
    count.textContent = `${at + 1} / ${deck.length}`;
    bar.firstChild.style.width = `${(100 * at) / deck.length}%`;
    const m = moduleById(item.mod);
    head.replaceChildren(h('div.lab-chip', { style: { '--hue': String(m.hue) } }, icon(m.icon, 14), m.name),
      h('h3', item.title || item.name),
      h('div.small.muted', `${orientation === 'w' ? 'White' : 'Black'}${item.type === 'read' ? ': read the structure' : item.type === 'scan' ? ': scan the whole board' : ' to move'}`));
    body.replaceChildren(item.q ? h('p.lab-q', item.q) : null);
    feed.replaceChildren(h('p.lab-habit', icon('bulb', 15), m.habit));
    board.setInteractive(false); locked = true;
    if (item.type === 'move' || item.type === 'guard' || item.type === 'tactic') {
      locked = false; board.setInteractive(true);
      actions.replaceChildren(btn('Hint', hint, '.grow', 'bulb'), btn('Show me', reveal, '.grow', 'eye'));
    } else if (item.type === 'tap' || item.type === 'scan') {
      board.setSquareMode(onTap);
      actions.replaceChildren(btn('Hint', hint, '.grow', 'bulb'), btn('Show me', reveal, '.grow', 'eye'));
    } else readStep();
  }

  function hint() {
    say(item.hint || 'Look at loose pieces first, then your pawn breaks.');
    if (item.type === 'tactic') board.setHint([item.line[ply].slice(0, 2)]);
    if (item.type === 'guard') board.flashSquares([item.target]);
  }

  /* ---- tap drills ---- */
  function onTap(sq) {
    if (answered) return;
    const hit = item.squares.includes(sq);
    if (!hit) {
      missed = true; tries++; sfx('bad'); board.shake();
      say(item.type === 'scan' ? `${sq} is not one. Either it is empty, a pawn, or something defends it.` : `Not ${sq}. ${item.hint || ''}`, 'bad');
      return;
    }
    found.add(sq); sfx('good');
    board.setMarks(Object.fromEntries([...found].map((q) => [q, 'good'])));
    if (item.type === 'scan' && found.size < item.squares.length) { say(`${found.size} of ${item.squares.length} found.`, 'good'); return; }
    finish(!missed);
  }

  /* ---- structure read: break, square, side ---- */
  function readStep() {
    const q = h('p.lab-q');
    const opts = h('div.lab-opts');
    const steps = h('div.lab-steps', ['Break', 'Square', 'Side'].map((t, i) => h('span', { class: i === step ? 'on' : i < step ? 'done' : '' }, t)));
    body.replaceChildren(steps, q, opts);
    actions.replaceChildren(btn('Show me', reveal, '.grow', 'eye'));
    board.setSquareMode(null);
    const choose = (list, good, next) => opts.replaceChildren(...list.map((label) => h('button.lab-opt', { type: 'button', onclick: (e) => {
      if (label === good) { sfx('good'); e.currentTarget.classList.add('right'); const my = token; setTimeout(() => { if (alive && my === token && !answered) next(); }, 350); }
      else { missed = true; sfx('bad'); e.currentTarget.classList.add('wrong'); e.currentTarget.disabled = true; say(item.breakWhy, 'bad'); }
    } }, label)));
    if (step === 0) {
      q.textContent = 'What is your pawn break?';
      choose([...item.breaks].sort(() => Math.random() - 0.5), item.breaks[0], () => { step = 1; feed.replaceChildren(); readStep(); });
    } else if (step === 1) {
      q.textContent = item.tap.q;
      board.setSquareMode((sq) => {
        if (answered) return;
        if (!item.tap.squares.includes(sq)) { missed = true; sfx('bad'); board.shake(); say(`Not ${sq}. Trace the pawns again.`, 'bad'); return; }
        sfx('good'); found = new Set([sq]); board.setMarks({ [sq]: 'good' }); step = 2; feed.replaceChildren(); readStep();
      });
    } else {
      q.textContent = 'Which side do you play on?';
      choose(WINGS, item.wing, () => finish(!missed));
    }
  }
  const readLine = () => `My break is ${item.breaks[0].split(',')[0]}; the key square is ${item.tap.squares.join(' or ')}; I play ${item.wing === 'Centre' ? 'in the centre' : `on the ${item.wing.toLowerCase()}`}.`;

  /* ---- move drills ---- */
  function onMove(m) {
    if (locked || answered) return false;
    const before = chess.fen();
    const probe = new Chess(before);
    let mv; try { mv = probe.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    if (item.type === 'tactic') return tacticMove(mv, probe);
    locked = true;
    show(probe, mv);
    check(before, mv);
    return true;
  }
  function show(position, mv) {
    playForMove(mv, position.inCheck());
    board.setPosition(position.fen(), { lastMove: { from: mv.from, to: mv.to }, animate: false, check: checkSquare(position) });
  }
  const restore = () => { board.setPosition(chess.fen(), { animate: false, check: checkSquare(chess) }); locked = false; board.setInteractive(true); };

  async function check(before, mv) {
    const my = token;
    const plain = mv.san.replace(/[+#]/g, '');
    if ((item.answers || []).includes(plain)) { sfx('good'); finish(!missed, mv); return; }
    say('Checking your move with the engine…');
    let j = null;
    try {
      const engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
      if (engineSafe(before)) j = await withTimeout(judgeMove(engine, before, uciOf(mv), { depth: 14, movetime: 1400, verify: false }), 12000);
    } catch (e) { console.warn(e); }
    if (!alive || my !== token || answered) return;
    if (!j) { say('The engine is not available, so only the lesson move can be checked. Try again or press Show me.', 'bad'); restore(); return; }
    const afterPos = new Chess(before); afterPos.move(mv);
    const stillHangs = item.type === 'guard' && !j.isTop && !mv.captured && !afterPos.inCheck() && hangingPieces(afterPos.fen(), mv.color).some((x) => x.type !== 'p' && x.gain >= 2);
    // the guard drill asks only for a safe move; a lesson asks for its idea
    if (item.type !== 'guard' && item.answers.length && j.loss <= 3) {
      // a sound move that skips the idea: no mark against them, have another look
      say(`${mv.san} is a fine move, but there is a move here that shows this drill's idea. Look again.`, 'good');
      setTimeout(() => { if (alive && my === token && !answered) restore(); }, 900);
      return;
    }
    if (j.loss <= (item.type === 'guard' ? 8 : 3) && !stillHangs) { sfx('good'); finish(!missed, mv); return; }
    missed = true; tries++; sfx('bad'); board.shake();
    if (item.type === 'move' && j.loss > 6) wrong = { fen: before, best: j.best, played: uciOf(mv), san: mv.san, loss: j.loss };
    let reply = '';
    if (j.playedPv[1]) {
      const c = new Chess(before); c.move(mv);
      try { const r = c.move({ from: j.playedPv[1].slice(0, 2), to: j.playedPv[1].slice(2, 4), promotion: j.playedPv[1][4] }); reply = ` Their reply ${r.san} is the problem to look at.`; } catch (e) { /* no reply to show */ }
    }
    say(j.loss <= 6 ? `${mv.san} is playable, but it is not what this position asks for. ${item.hint}` : `${mv.san} gives too much away.${reply}`, 'bad');
    setTimeout(() => { if (alive && my === token && !answered) restore(); }, 700);
    if (tries >= 2) actions.replaceChildren(btn('Hint', hint, '.grow', 'bulb'), btn('Show me', reveal, '.primary.grow', 'eye'));
  }

  function tacticMove(mv, probe) {
    const want = item.line[ply];
    if (uciOf(mv) !== want && !probe.isCheckmate()) { missed = true; sfx('bad'); board.shake(); say(`${mv.san} is not it. ${item.hint}`, 'bad'); return false; }
    chess = probe; show(chess, mv); ply++;
    if (ply >= item.line.length || chess.isCheckmate()) { finish(!missed); return true; }
    locked = true; say('Good. Keep going.', 'good');
    const my = token;
    setTimeout(() => {
      if (!alive || my !== token || answered) return;
      let r = null; const u = item.line[ply];
      try { r = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { r = null; }
      if (!r) { finish(!missed); return; }
      show(chess, r); ply++; locked = false;
    }, 420);
    return true;
  }

  function reveal() {
    if (answered) return;
    missed = true; token++;
    board.setSquareMode(null);
    if (item.type === 'tap' || item.type === 'scan') { board.setMarks(Object.fromEntries(item.squares.map((q) => [q, 'good']))); finish(false); return; }
    if (item.type === 'read') { board.setMarks(Object.fromEntries(item.tap.squares.map((q) => [q, 'good']))); finish(false); return; }
    board.setPosition(chess.fen(), { animate: false, check: checkSquare(chess) });
    if (item.type === 'tactic') { board.setArrows([arrow(item.line[ply], GREEN)]); finish(false); return; }
    if (item.answers.length) {
      const u = toUci(item.answers[0]);
      if (u) board.setArrows([arrow(u, GREEN)]);
      finish(false, null, `The move is ${item.answers[0]}.`);
      return;
    }
    revealBest();
  }
  async function revealBest() {
    const my = token, fen = chess.fen();
    say('Looking for the best move…');
    let text = 'The engine is not available right now.';
    try {
      const engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
      const r = await withTimeout(engine.go({ fen, depth: 14, movetime: 1400 }), 12000);
      if (!alive || my !== token) return;
      const u = r.bestmove;
      board.setArrows([arrow(u, GREEN)]);
      text = `The engine plays ${new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san}.`;
    } catch (e) { console.warn(e); }
    if (alive && my === token) finish(false, null, text);
  }

  /* ---- after the answer ---- */
  function finish(ok, mv = null, note = null) {
    record(ok);
    locked = true; board.setInteractive(false); board.setSquareMode(null);
    say(h('div',
      h('b', ok ? 'Got it first try.' : mv ? 'There it is.' : 'Here is the idea.'),
      note ? h('p', note) : null,
      h('p', item.why),
      item.type === 'read' ? h('p.lab-say', readLine()) : null,
      item.plan ? h('p.muted', h('b', 'Next: '), item.plan) : null), ok ? 'good' : '');
    if (item.type === 'read') body.replaceChildren();
    // a move that really lost something comes back in the mistake trainer and the Teacher too
    if (wrong) recordMiss({ source: 'mglab', ...wrong, bestSan: new Chess(wrong.fen).move({ from: wrong.best.slice(0, 2), to: wrong.best.slice(2, 4), promotion: wrong.best[4] }).san });
    bar.firstChild.style.width = `${(100 * (at + 1)) / deck.length}%`;
    const next = btn(at + 1 < deck.length ? 'Next' : 'Finish', () => { at++; if (at < deck.length) load(); else summary(); }, '.primary.grow', 'right');
    actions.replaceChildren(next, btn('Play it on', playOn, '', 'play'), btn('Ask coach', ask, '', 'graduation'));
  }
  function current() { return board.fen || chess.fen(); }
  function playOn() {
    const fen = current();
    cleanupExtras();
    board.clearOverlays();
    const side = item.side || new Chess(item.fen || fenOfLine(item.line)).turn();
    stopPlay = continuePlay({ ctx, board, fen, side, host: after, intro: `Play the plan out. ${item.plan || ''}`, onExit: () => { stopPlay = null; } });
  }
  function ask() {
    if (coach) return;
    const startFen = current();
    cleanupExtras();
    coach = coachPanel({ ctx, board, host: after, startFen, moves: [], side: item.side || new Chess(item.fen || fenOfLine(item.line)).turn(), focusIndex: 0, title: 'Ask the coach',
      onClose: () => { coach = null; board.setPosition(startFen, { animate: false }); } });
  }

  function summary() {
    cleanupExtras();
    token++;
    board.clearOverlays();
    bar.firstChild.style.width = '100%';
    const pct = Math.round((100 * right) / deck.length);
    if (mod !== 'workout') noteTraining(`mglab:${mod}`);
    head.replaceChildren(h('h3', 'Session done'));
    body.replaceChildren(h('div.lab-score', h('b', `${right}/${deck.length}`), h('span', `${pct}% first try`)));
    feed.replaceChildren(h('p.muted', pct >= 80 ? 'Strong set. Take one of these habits into your next slow game.' : 'The ones you missed come back first next time.'));
    actions.replaceChildren(btn('Another set', start, '.primary.grow', 'repeat'), btn('Back to Lab', () => ctx.navigate('#/train/lab'), '.grow'));
    count.textContent = 'Done';
  }

  async function start() {
    head.replaceChildren(h('h3', 'Setting up…'));
    body.replaceChildren(); feed.replaceChildren(); actions.replaceChildren();
    await loadPack();
    if (!alive) return;
    const s = store.get();
    deck = buildDeck(s, mod, allPuzzles(), { theme, level: s.puzzles.rating });
    at = 0; right = 0;
    if (!deck.length) { head.replaceChildren(h('h3', 'No positions available')); actions.replaceChildren(btn('Back to Lab', () => ctx.navigate('#/train/lab'), '.grow')); return; }
    load();
  }
  start();
  return () => { alive = false; token++; cleanupExtras(); document.body.classList.remove('in-learn'); };
}
