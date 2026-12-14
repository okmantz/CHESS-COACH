// The SCOPE trainer (Train > Tactics > SCOPE). CCTA tells you which moves to look at; SCOPE tells you what to look for:
//   S Safety · C CCTA · O Objective · P Piece · E Enemy reply
// Three ways in:
//   - the course: five stages from about 1200 to 2000 (Blunder-proof, Tactical vision, Targets and plans, Calculation
//     and prophylaxis, Endgame SCOPE), each on positions a little above your level, passed on accuracy, not on time;
//   - full SCOPE on one position: every letter asked and graded in order, then you play your move, name their best
//     reply BEFORE you see it, and may take the move back if their reply refutes it (that is the whole point of E);
//   - one-letter drills: five quick positions on just S, C, O, P or E, picked from your weakest letter and your own games.
// Every answer is checked against the board and Stockfish (logic in js/scope.js). Nothing can lock the screen: every
// step has Skip, every result has Next, and an engine that does not answer only removes the grading of that step.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, progress, toast } from '../ui.js';
import { Board } from '../board.js';
import { TRAINBANK } from '../data/trainbank.js';
import { passFen } from '../talklogic.js';
import { narrateLine } from '../explain.js';
import { moveIdea, ideaSentences } from '../moveidea.js';
import { effectiveLoss, fmtEval } from '../evalmath.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe } from '../chessutil.js';
import { sanOf } from '../program/feedback.js';
import { withTimeout } from '../safeengine.js';
import { coachPanel } from '../coachpanel.js';
import { continuePlay } from './continueplay.js';
import { recordMiss, result, noteTraining } from '../adapt.js';
import { play as sfx } from '../sound.js';
import { threatIsReal, threatOptions, gradeThreat, choiceWords } from '../thinking.js';
import {
  SCOPE, LETTERS, STAGES, emptyScope, recordScope, letterRates, weakestLetter, gameLeaks, stageProgress, currentStage, pickScopePosition,
  scopeSummaryText, safetyFacts, gradeLoose, forcingMoves, keyForcing, gradeForcing, bestIsTactic, objectiveOptions, gradeObjective,
  pieceFacts, gradePiece, replyOptions, gradeReply, isEndgame,
} from '../scope.js';

const SIDE = { w: 'White', b: 'Black' };
const GREEN = '#5fc88f', RED = '#ff6b6b', BLUE = '#62b8ff', AMBER = '#f2b84b';
const ratingOf = (s) => (s.profile.ext && s.profile.ext.rating) || (s.rating && s.rating.games >= 3 ? s.rating.value : 1300);
const record = () => store.get().scope || emptyScope();
const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
/** Puzzle themes that train each tactic the C step names. */
const MOTIF_THEME = { fork: 'fork', pin: 'pin', skewer: 'skewer', 'discovered attack': 'discovered', mate: 'mate', 'smothered mate': 'mate', 'removing the defender': 'hangingPiece', 'trapped piece': 'hangingPiece', promotion: 'promotion', sacrifice: 'sacrifice' };

/* ====================================================================== the SCOPE home */

export function scopeTrainer(root, ctx, { back } = {}) {
  let teardown = () => {};
  const leave = () => { teardown(); document.body.classList.remove('in-learn'); if (typeof back === 'function') back(); else location.hash = '#/train'; };

  function home() {
    teardown(); teardown = () => {};
    document.body.classList.remove('in-learn');
    const s = store.get();
    const rec = record();
    const rates = letterRates(rec);
    const cur = currentStage(rec);
    const st = STAGES.find((x) => x.id === cur);
    const sp = stageProgress(rec, cur);
    const weak = weakestLetter(rec);
    const leaks = gameLeaks(s.mistakes || []);
    const summary = scopeSummaryText(rec);
    const letterCard = (k) => h('button.scope-letter', { type: 'button', onclick: () => lesson(k) },
      h('b', SCOPE[k].letter), h('span.grow', h('strong', SCOPE[k].name), h('small', SCOPE[k].short)),
      h('span.scope-rate', { class: rates[k].rate == null ? '' : rates[k].rate >= 0.75 ? 'good' : 'bad' }, pct(rates[k].rate)));
    const stageRow = (x) => {
      const p = stageProgress(rec, x.id);
      const state = p.passed ? 'Passed' : x.id === cur ? 'You are here' : x.endgame ? 'Any time' : '';
      return h('button.scope-stage', { type: 'button', class: (p.passed ? 'done ' : '') + (x.id === cur ? 'on' : ''), onclick: () => run({ stage: x.id }) },
        h('span.grow', h('b', x.name), h('small', `${x.band} · trains ${x.focus.map((f) => SCOPE[f].letter).join(' + ')}`)),
        h('span.scope-stage-state', state || `${p.n}/${x.need}`));
    };
    root.replaceChildren(
      h('button.back', { onclick: leave }, icon('left', 16), 'Train'),
      h('h1', 'SCOPE: what to look for'),
      h('p.muted', 'CCTA tells you which moves to look at. SCOPE tells you what to look for, in the order strong players do it, on every move that is not forced.'),
      h('div.card.scope-now',
        h('div.eyebrow', `Your stage · ${st.band}`),
        h('h3.m0', st.name),
        h('p.small', st.goal),
        progress(Math.min(1, sp.n / st.need)),
        h('div.xs.muted.mt-s', `${sp.n}/${st.need} positions · focus letters right ${pct(sp.rate)} (pass at ${Math.round(st.pass * 100)}%)`),
        h('div.row.mt-s', h('button.btn.primary.grow', { type: 'button', onclick: () => run({ stage: cur }) }, icon('play', 16), 'Train this stage: 5 positions'))),
      leaks.top ? h('div.card.scope-leak',
        h('b', `In your games most mistakes are ${SCOPE[leaks.top].name} mistakes`),
        h('div.small.muted', `${SCOPE[leaks.top].letter}: ${SCOPE[leaks.top].short} The drill below uses positions from those games first.`),
        h('button.btn.small.mt-s', { type: 'button', onclick: () => run({ letter: leaks.top }) }, icon('target', 14), `Drill ${SCOPE[leaks.top].letter}: 5 positions`))
        : h('div.card.small.muted', 'Import your games and SCOPE will take positions from your own mistakes and show which letter costs you the most. ', h('a', { href: '#/coach?import=1' }, 'Import games')),
      h('h3', 'The five questions'),
      h('div.scope-letters', LETTERS.map(letterCard)),
      summary.length ? h('div.card.small', h('b', 'What your answers show'), h('ul.plain', summary.map((t) => h('li', t)))) : null,
      h('h3', 'Drill one letter'),
      h('div.chips', LETTERS.map((k) => h('button.chip', { type: 'button', class: k === weak ? 'active' : '', onclick: () => run({ letter: k }) }, `${SCOPE[k].letter} · ${SCOPE[k].name}`))),
      h('p.xs.muted', 'Five quick positions on one question. Your weakest letter is marked once there is enough to tell.'),
      h('h3', 'The course: 1200 to 2000'),
      h('div.scope-stages', STAGES.map(stageRow)),
      h('h3', 'How SCOPE works'),
      h('div.scope-letters', [['intro', 'Why SCOPE', 'What CCTA misses, and how to use SCOPE in a real game'], ['plan', 'From 1300 to 2000: the plan', 'The four stages and a day of training'], ...LETTERS.map((k) => [k, `${SCOPE[k].letter} · ${SCOPE[k].name}`, SCOPE[k].short]), ['endgame', 'Endgame SCOPE', 'Two extra questions under Objective']].map(([id, t, sub]) =>
        h('button.scope-letter', { type: 'button', onclick: () => lesson(id) }, h('b', (rec.lessons || {})[id] ? '✓' : '›'), h('span.grow', h('strong', t), h('small', sub))))));
    window.scrollTo && window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------ the lessons */
  function lesson(id) {
    teardown(); teardown = () => {};
    store.update((s) => { s.scope = s.scope || emptyScope(); s.scope.lessons = s.scope.lessons || {}; s.scope.lessons[id] = Date.now(); });
    const body = [];
    if (id === 'intro') {
      body.push(h('h1', 'Why SCOPE'),
        h('p', 'CCTA (checks, captures, threats, activity) is a list of moves to look at. It finds tactics. But most positions have no tactic, and that is exactly where players between 1200 and 1600 get stuck: they look at the checks and captures, find nothing, and play a move with no point.'),
        h('p', 'SCOPE puts CCTA inside a full thinking routine:'),
        h('ol', LETTERS.map((k) => h('li', h('b', `${SCOPE[k].letter} · ${SCOPE[k].name}. `), SCOPE[k].short))),
        h('h3', 'In a real game'),
        h('ul', h('li', 'Run all five letters on every move that is not forced: after the opening, after any capture, and whenever the position changes character.'),
          h('li', 'In a forced sequence (recaptures, answering a check) run only S and E.'),
          h('li', 'Short on time: S and E are the two you never skip. They are the ones that stop you losing.'),
          h('li', 'When C finds a tactic that works, that IS your objective. Skip O and P, go straight to E, then play it.')),
        h('h3', 'Why it works'),
        h('p', 'Ratings between 1300 and 2000 are mostly decided by three things: pieces left loose (S, E), tactics not seen (C), and moves with no plan (O, P). SCOPE trains each one separately and grades each one separately, so you see which letter is costing you points instead of just "I lost".'),
        h('p.small.muted', 'The course has five stages. Each one trains the letters that hold players back at that level, on positions a little above your rating, and you pass it on accuracy, not on time spent.'));
    } else if (id === 'plan') {
      body.push(h('h1', 'From 1300 to 2000: the plan'),
        h('p', 'Players stuck between 1200 and 1600 rarely lack knowledge. They lose to the same three habits: a piece left loose, a reply not checked, and a move with no target. The fastest growth comes from removing those habits in that order, then adding calculation on top.'),
        h('h3', 'The four stages'),
        h('ol', STAGES.filter((x) => !x.endgame).map((x) => h('li', h('b', `${x.name} (${x.band}). `), x.goal))),
        h('p.small', h('b', 'Endgame SCOPE '), 'runs alongside every stage. Mix in a session every few days.'),
        h('h3', 'A day of training'),
        h('ul', h('li', h('b', 'One SCOPE session (5 positions, about 15 minutes). '), 'Your current stage. Do not rush: the point is to ask every question, every time.'),
          h('li', h('b', 'One drill on your weak letter. '), 'The home screen shows it once you have answered enough positions.'),
          h('li', h('b', 'One slow game (15+10 or longer). '), 'Run SCOPE on every move that is not forced. Fast games train habits you are trying to remove.'),
          h('li', h('b', 'Review that game here. '), 'Import it, and its mistakes come back as SCOPE positions, tagged with the letter that failed.')),
        h('h3', 'How you know it is working'),
        h('p', 'Your S and E rates climb first, and your games stop being decided by one loose piece. When the O and P letters pass 70%, you will notice that you almost always know what you are playing for. That is the moment club players describe as "the game slowed down".'),
        h('p.small.muted', 'There is no fixed time to a rating. What moves it is doing this every day and using it in slow games.'));
    } else if (id === 'endgame') {
      body.push(h('h1', 'Endgame SCOPE'),
        h('p', 'The routine stays the same. Safety and the enemy reply matter even more, because one tempo decides most endgames. What changes is the Objective: with few pieces left, two questions come first.'),
        h('ol', SCOPE.objective.endgame.map((q) => h('li', h('b', q)))),
        h('ul', h('li', h('b', 'King activity. '), 'In the endgame the king is a fighting piece worth about a rook. Bring it to the centre, toward the pawns, in front of its own passed pawn.'),
          h('li', h('b', 'Passed pawns. '), 'Where you have more pawns than they do, the pawn with no enemy pawn in front of it goes first. Passed pawns must be pushed, with the king or a rook behind them.'),
          h('li', h('b', 'Then the usual targets. '), 'A weak pawn, the 7th rank, a square for the king.')),
        h('p.small.muted', 'Magnus Carlsen is famous for winning endgames that look level. Most of those wins come from these two questions asked on every move: whose king is more active, and who can make a passed pawn.'));
    } else {
      const L = SCOPE[id];
      body.push(h('h1', `${L.letter} · ${L.name}`), h('p.lead', L.short), h('p', L.why),
        h('h3', 'How to do it'), h('ol', L.how.map((t) => h('li', t))),
        h('h3', 'The trap'), h('p', L.trap),
        h('h3', 'How strong players do it'), h('p', L.master),
        L.endgame ? h('p.small', h('b', 'In endgames: '), L.endgame.join(' ')) : null);
    }
    const drill = LETTERS.includes(id) ? id : null;
    root.replaceChildren(h('button.back', { onclick: home }, icon('left', 16), 'SCOPE'),
      h('div.scope-lesson', ...body.filter(Boolean)),
      h('div.row.mt',
        drill ? h('button.btn.primary.grow', { type: 'button', onclick: () => run({ letter: drill }) }, icon('play', 16), `Practise ${SCOPE[drill].letter}: 5 positions`)
          : id === 'endgame' ? h('button.btn.primary.grow', { type: 'button', onclick: () => run({ stage: 'endgame' }) }, icon('play', 16), 'Practise endgame SCOPE')
            : h('button.btn.primary.grow', { type: 'button', onclick: () => run({ stage: currentStage(record()) }) }, icon('play', 16), 'Try full SCOPE'),
        h('button.btn', { type: 'button', onclick: home }, 'Back')));
    window.scrollTo && window.scrollTo(0, 0);
  }

  function run(opts) {
    teardown();
    root.replaceChildren();
    teardown = session(root, ctx, { ...opts, onExit: home, onSwitch: run });
  }

  if (ctx.query && ctx.query.letter && LETTERS.includes(ctx.query.letter)) run({ letter: ctx.query.letter });
  else if (ctx.query && ctx.query.stage && STAGES.some((s) => s.id === ctx.query.stage)) run({ stage: ctx.query.stage });
  else home();
  return () => teardown();
}

/* ====================================================================== a session of positions */

function session(root, ctx, { stage = null, letter = null, n = 5, onExit, onSwitch }) {
  const set = store.get().settings;
  const st = stage ? STAGES.find((x) => x.id === stage) : null;
  let alive = true, token = 0, pos = null, chess = null, phase = 'idle', res = {}, info = null, forcing = null, coach = null, stopPlay = null;
  let done = 0, lastId = null, myMove = null, tried = 0, results = [], cctaPick = null;
  const board = new Board(h('div'), { coords: set.coords, legalDots: set.legalDots, animate: set.animations, autoQueen: true, interactive: false,
    canSelect: (sq) => (phase === 'ccta' || phase === 'move') && !!chess.get(sq) && chess.get(sq).color === chess.turn(),
    legalTargets: (sq) => legalTargetsFor(chess, sq), onMove: (m) => onBoardMove(m) });
  const tag = h('span.tag.accent', '');
  const status = h('div.small.muted');
  const rail = h('div.ccta-rail.scope-rail');
  const panel = h('div.pg-panel');
  const actions = h('div.learn-actions');
  const exit = () => { cleanup(); onExit(); };  // onExit (the SCOPE home) also tears down: cleanup is safe twice
  document.body.classList.add('in-learn');
  root.append(
    h('div.row.between.learn-top', h('button.back', { type: 'button', onclick: exit }, icon('left', 16), 'SCOPE'), tag),
    h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), status), h('div.side-col', rail, panel, actions)));

  const show = (...kids) => { panel.replaceChildren(...kids.filter(Boolean)); if (panel.parentElement) panel.parentElement.scrollTop = 0; };
  const bar = (...kids) => actions.replaceChildren(h('div.row.pg-actions', ...kids.filter(Boolean)));
  const btn = (label, fn, cls = '', ic = null) => h('button.btn' + cls, { type: 'button', onclick: fn }, ic ? icon(ic, 16) : null, label);
  const nextLabel = () => (done + 1 >= n ? 'Finish' : 'Next position');
  const nextBtn = (cls = '.primary.grow') => btn(nextLabel(), () => next(), cls, 'right');
  const skipBtn = () => btn('Skip position', () => next(true), '', 'right');
  const me = () => pos.color, them = () => (pos.color === 'w' ? 'b' : 'w');
  const resetBoard = () => { board.setSquareMode(null); board.clearOverlays(); board.setPosition(pos.fen, { check: checkSquare(chess) }); };
  const spinner = (text) => h('div.row', h('span.spinner'), h('span.muted', text));
  const head = (k, title) => h('div', h('div.eyebrow', `${SCOPE[k] ? `${SCOPE[k].letter} · ${SCOPE[k].name}` : title}`), h('h3.m0', title));
  const drawRail = (at) => rail.replaceChildren(...LETTERS.map((k) => h('div.ccta-pill', { class: k === at ? 'on' : res[k] != null ? 'done' : '' },
    h('b', SCOPE[k].letter), h('span', SCOPE[k].name), res[k] == null ? (letter && letter !== k ? h('i', '·') : null) : h('i', res[k] ? '✓' : '✗'))));
  const endPlay = () => { if (stopPlay) { try { stopPlay(); } catch (e) { console.warn(e); } stopPlay = null; } };
  const closeCoach = () => { if (coach) { try { coach.close(true); } catch (e) { /* closed */ } coach = null; } };
  function cleanup() { if (!alive) return; alive = false; token++; endPlay(); closeCoach(); board.destroy(); document.body.classList.remove('in-learn'); }

  /* ------------------------------------------------------------------ engine (all optional) */
  async function engine() { return withTimeout(ctx.engine(), 20000, 'Loading the engine'); }
  async function analyse(fen, color) {
    if (!engineSafe(fen)) return null;
    const e = await engine();
    const r = await withTimeout(e.go({ fen, depth: 14, movetime: 1500, multipv: 3 }), 12000);
    const lines = r.lines || [];
    const out = { lines, best: lines[0] ? lines[0].pv[0] : null, eval: lines[0] ? lines[0].white : null, threat: null };
    const pf = passFen(fen);
    if (pf && engineSafe(pf)) {
      const t = await withTimeout(e.go({ fen: pf, depth: 12, movetime: 900 }), 10000);
      const l = t.lines && t.lines[0];
      if (l && threatIsReal(out.eval, l.white, color)) out.threat = { uci: l.pv[0], san: sanOf(pf, l.pv[0]), pv: l.pv, fen: pf };
    }
    return out;
  }
  /** The engine's best move and the moves about as good (within 3 win-% points), plus the stored answer. */
  function goodMoves(a) {
    const good = new Set([pos.best, ...(pos.also || [])].filter(Boolean));
    if (a && a.lines.length) { const top = a.lines[0].white; for (const l of a.lines) if (effectiveLoss(top, l.white, me()).loss <= 3) good.add(l.pv[0]); }
    return [...good];
  }
  const bestOf = (a) => (a && a.best) || pos.best;

  /* ------------------------------------------------------------------ positions */
  function next(skipped = false) {
    if (!alive) return;
    done++;
    if (done >= n) return finish();
    newPosition();
  }
  function newPosition() {
    const my = ++token;
    endPlay(); closeCoach();
    const s = store.get();
    const rec = record();
    pos = pickScopePosition({ stage: stage || (letter === 'objective' || letter === 'piece' ? 'targets' : letter === 'ccta' ? 'vision' : currentStage(rec)), bank: TRAINBANK, mistakes: s.mistakes || [], rating: ratingOf(s), weak: weakestLetter(rec), seen: rec.seen || {}, lastId, letter });
    if (!pos) { show(h('div.card', h('b', 'No positions available right now.'))); bar(btn('Back', exit, '.primary.grow')); return; }
    lastId = pos.id;
    chess = new Chess(pos.fen);
    res = { safety: null, ccta: null, objective: null, piece: null, enemy: null, move: null };
    info = null; forcing = null; myMove = null; tried = 0;
    board.flip(pos.color); board.setInteractive(false); resetBoard();
    tag.textContent = `${letter ? `${SCOPE[letter].letter} drill` : st ? st.name : 'SCOPE'} · ${done + 1}/${n}`;
    status.textContent = `${pos.source}. ${SIDE[pos.color]} to move.${pos.endgame ? ' Endgame: two extra questions under O.' : ''}`;
    info = analyse(pos.fen, pos.color).catch((e) => { console.warn(e); return null; });
    // the forcing-move scan takes a moment on a phone: start it now, while you look at the board
    forcing = new Promise((resolve) => setTimeout(() => { try { resolve(forcingMoves(pos.fen)); } catch (e) { console.warn(e); resolve([]); } }, 30));
    drawRail(null);
    if (!letter || letter === 'safety') return safetyStep(my);
    if (letter === 'ccta') return cctaStep(my);
    if (letter === 'objective') return objectiveStep(my);
    if (letter === 'piece') return pieceStep(my);
    return enemyDrill(my);
  }

  /* ------------------------------------------------------------------ S: safety */
  function safetyStep(my) {
    phase = 'safety';
    drawRail('safety');
    resetBoard();
    const facts = safetyFacts(pos.fen);
    const picked = new Set();
    const count = h('span.tag', 'Marked 0');
    const paint = () => { count.textContent = `Marked ${picked.size}`; board.setMarks(Object.fromEntries([...picked].map((q) => [q, 'info']))); };
    board.setSquareMode((q) => {
      const p = chess.get(q);
      if (!p || p.color !== me() || p.type === 'k' || phase !== 'safety') return;
      if (picked.has(q)) picked.delete(q); else picked.add(q);
      paint();
    });
    show(h('div.card', head('safety', 'Is everything of yours safe?'),
      h('p.small', `You are ${SIDE[me()]}. Before you think about your own move: tap every piece of yours that ${SIDE[them()]} could win right now (attacked and not defended enough). Tap none if everything is safe.`),
      count));
    bar(btn('Done', () => safetyThreat(my, facts, [...picked]), '.primary.grow', 'check'), btn('Skip step', () => afterSafety(my)), skipBtn());
  }
  async function safetyThreat(my, facts, picked) {
    if (my !== token || phase !== 'safety') return;
    board.setSquareMode(null);
    const loose = gradeLoose(picked, facts.loose);
    const marks = {};
    facts.loose.forEach((q) => { marks[q] = 'ring-bad'; }); loose.extra.forEach((q) => { marks[q] = 'ring-warn'; });
    board.setMarks(marks);
    const looseText = facts.loose.length
      ? `In danger: ${facts.pieces.map((p) => `the ${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' })[p.type] || 'piece'} on ${p.square}${p.undefended ? ' (undefended)' : ''}`).join(', ')}.`
      : 'Nothing of yours can be won right now.';
    phase = 'safety-threat';
    const head1 = h('div', h('span.tag', { class: loose.ok ? 'good' : 'bad' }, loose.ok ? 'Right' : 'Not quite'), ' ', h('span.small', looseText),
      loose.extra.length ? h('div.xs.muted', `${loose.extra.join(', ')} ${loose.extra.length === 1 ? 'is' : 'are'} defended well enough.`) : null);
    show(h('div.card', head('safety', 'What do they want?'), head1, spinner('Checking what they threaten…')));
    bar(btn('Skip step', () => { res.safety = loose.ok; afterSafety(my); }), skipBtn());
    const a = await info;
    if (!alive || my !== token || phase !== 'safety-threat') return;
    const pf = passFen(pos.fen);
    if (!a || !pf) {
      res.safety = loose.ok;
      show(h('div.card', head('safety', 'Safety'), head1, h('p.small.muted', 'The engine is not available, so their threat could not be checked. Name their most dangerous move to yourself before you go on.')));
      bar(btn('C: CCTA', () => afterSafety(my), '.primary.grow', 'right'), skipBtn());
      return;
    }
    const opts = threatOptions(pf, a.threat ? a.threat.uci : null);
    const pick = (o) => {
      if (my !== token || phase !== 'safety-threat') return;
      phase = 'safety-done';
      const right = gradeThreat(o.uci, a.threat ? a.threat.uci : null);
      res.safety = loose.ok && right;
      sfx(res.safety ? 'good' : 'bad');
      drawRail('safety');
      const kids = [head('safety', 'Safety'), head1];
      if (a.threat) {
        const t = a.threat;
        board.setArrows([{ from: t.uci.slice(0, 2), to: t.uci.slice(2, 4), color: RED, opacity: 0.85 }]);
        const steps = narrateLine(t.fen, t.pv.slice(0, 4), { max: 4 });
        kids.push(h('p', h('span.tag', { class: right ? 'good' : 'bad' }, right ? 'Right' : 'Not quite'), ' ', h('b', `Their threat is ${t.san}.`), ' If you ignore it:'),
          h('ol.small', steps.map((x) => h('li', h('b', x.san), x.text ? ` ${x.text}` : ''))),
          h('p.small.muted', 'Your move must deal with it, or do something stronger: a check, a bigger threat, or a capture that changes everything.'));
      } else {
        kids.push(h('p', h('span.tag', { class: right ? 'good' : 'bad' }, right ? 'Right' : 'Not quite'), ' ', h('b', 'No real threat.'), ` Even with a free move ${SIDE[them()]} wins nothing serious.`),
          o.uci !== 'none' ? h('p.small', `${o.label} looks dangerous, but check what it really attacks before you spend a move on it.`) : null,
          h('p.small.muted', 'No threat means your move can be about your own plan.'));
      }
      if (facts.notes.length) kids.push(h('ul.plain.xs.muted', facts.notes.slice(0, 2).map((x) => h('li', x))));
      show(h('div.card', ...kids));
      bar(letter === 'safety' ? null : btn('C: CCTA', () => afterSafety(my), '.primary.grow', 'right'), letter === 'safety' ? revealBtn(my) : null, letter === 'safety' ? nextBtn('') : skipBtn());
      if (letter === 'safety') saveResult();
    };
    show(h('div.card', head('safety', 'What do they want?'), head1,
      h('p.small', `If it were ${SIDE[them()]}'s move right now, what would they play?`),
      h('div.chips.mt-s', opts.map((o) => h('button.chip', { type: 'button', onclick: () => pick(o) }, o.label)))));
    bar(skipBtn());
  }
  function afterSafety(my) { if (my !== token) return; board.clearOverlays(); cctaStep(my); }

  /* ------------------------------------------------------------------ C: CCTA */
  async function cctaStep(my) {
    if (my !== token) return;
    phase = 'ccta-wait';
    drawRail('ccta');
    resetBoard();
    show(h('div.card', head('ccta', 'Every check, capture and threat'), spinner('Setting up…')));
    bar(skipBtn());
    const list = await forcing;
    if (!alive || my !== token) return;
    phase = 'ccta';
    const keysAll = new Set(list.map((x) => x.key));
    const picked = new Set();
    const count = h('span.tag', 'Found 0');
    const paint = () => { count.textContent = `Found ${picked.size}`; board.setArrows([...picked].map((k) => ({ from: k.slice(0, 2), to: k.slice(2, 4), color: BLUE, opacity: 0.8 }))); };
    cctaPick = (m) => {
      const k = m.from + m.to;
      if (keysAll.has(k)) { picked.add(k); sfx('move'); }
      else { sfx('bad'); toast('Not a check, capture or threat. Quiet moves come later, under O and P.'); }
      setTimeout(() => { if (my === token && phase === 'ccta') { board.setPosition(pos.fen, { check: checkSquare(chess) }); paint(); } }, 200);
      return false;
    };
    board.setInteractive(true);
    show(h('div.card', head('ccta', 'Every check, capture and threat'),
      h('p.small', 'Play every forcing move you can see: all checks (even silly ones), all captures, and moves that attack something they cannot keep. Each one snaps back. Then press Done.'),
      h('p.xs.muted', 'This is where forks, pins, skewers, discoveries, removing the defender and trapped pieces are found.'), count));
    bar(btn('Done', () => cctaGrade(my, list, [...picked], false), '.primary.grow', 'check'), btn('None work', () => cctaGrade(my, list, [...picked], true)), skipBtn());
  }
  async function cctaGrade(my, list, picked, saidNone) {
    if (my !== token || phase !== 'ccta') return;
    phase = 'ccta-grade';
    board.setInteractive(false);
    show(h('div.card', head('ccta', 'CCTA'), spinner('Checking which forcing moves really work…')));
    const a = await info;
    if (!alive || my !== token) return;
    const best = bestOf(a);
    const { keys, refuted } = await checkKeys(my, list, keyForcing(list, best), a);
    if (!alive || my !== token) return;
    const g = gradeForcing(picked, keys, { saidNone });
    res.ccta = g.ok;
    sfx(g.ok ? 'good' : 'bad');
    drawRail('ccta');
    resetBoard();
    const tactic = bestIsTactic(list, best);
    const shown = list.filter((x) => keys.includes(x.key) || picked.includes(x.key)).concat(list.filter((x) => !keys.includes(x.key) && !picked.includes(x.key))).slice(0, 7);
    board.setArrows(shown.slice(0, 5).map((x) => ({ from: x.from, to: x.to, color: keys.includes(x.key) ? (picked.includes(x.key) ? GREEN : RED) : AMBER, opacity: keys.includes(x.key) ? 0.9 : 0.5 })));
    const motifLinks = [...new Set(list.filter((x) => g.missed.includes(x.key)).flatMap((x) => x.motifs))].filter((m) => MOTIF_THEME[m]);
    const row = (x) => h('li', { class: keys.includes(x.key) && !picked.includes(x.key) ? 'missed' : '' },
      h('b', x.san), ` ${x.kinds.join(' + ')}: ${x.text}`, x.motifs.length ? h('span.tag.small', { style: { marginLeft: '6px' } }, x.motifs.join(', ')) : null,
      keys.includes(x.key) ? (picked.includes(x.key) ? ' ✓' : ' ✗ missed') : refuted.has(x.key) ? h('div.xs.muted', 'Looks like it wins, but their reply refutes it: count their answer before you trust a tactic.') : '');
    const kids = [head('ccta', 'CCTA'), h('div', h('span.tag', { class: g.ok ? 'good' : 'bad' }, g.ok ? 'Right' : 'Missed something'), ' ',
      h('span.small', !keys.length ? 'No forcing move wins anything by itself here.' : g.missed.length ? `You missed ${g.missed.length} forcing move${g.missed.length === 1 ? '' : 's'} that ${g.missed.length === 1 ? 'works' : 'work'}.` : 'You found every forcing move that works.'))];
    kids.push(list.length ? h('ul.ex-points.small', shown.map(row)) : h('p.small.muted', 'There are no checks, captures or threats at all. That happens in quiet positions: go straight to O.'));
    if (list.length > shown.length) kids.push(h('div.xs.muted', `${list.length - shown.length} more forcing moves, none of them better.`));
    if (motifLinks.length) kids.push(h('div.row.tight.mt-s', motifLinks.map((m) => h('a.btn.small', { href: `#/train/puzzles?theme=${MOTIF_THEME[m]}` }, icon('zap', 14), `Train: ${m}`))));
    if (letter === 'ccta') {
      saveResult();
      show(h('div.card', ...kids));
      bar(revealBtn(my), nextBtn());
      return;
    }
    if (tactic) {
      kids.push(h('p.small', h('b', 'A tactic works here. '), 'When C finds a tactic, that is your objective: O and P can wait. Play it, but first ask E: what is their best answer?'));
      show(h('div.card', ...kids));
      bar(btn('Play your move', () => moveStep(my), '.primary.grow', 'right'), skipBtn());
    } else {
      kids.push(h('p.small.muted', 'No tactic wins by itself, so the position is quiet. This is where most club players drift. Next: pick a target.'));
      show(h('div.card', ...kids));
      bar(btn('O: Objective', () => objectiveStep(my), '.primary.grow', 'right'), skipBtn());
    }
  }

  /**
   * The board says these forcing moves win material; ask the engine too, so a "win" that walks into a refutation is
   * not marked as missed. Moves more than 8 win-% points worse than the best are dropped (and shown as traps).
   * Without the engine the board's verdict stands.
   */
  async function checkKeys(my, list, keys, a) {
    const refuted = new Set();
    if (!a || !a.lines.length || !keys.length) return { keys, refuted };
    const top = a.lines[0].white;
    const known = new Map(a.lines.map((l) => [l.pv[0].slice(0, 4), l.white]));
    const out = [];
    for (const k of keys) {
      const x = list.find((y) => y.key === k);
      if (x && x.mate) { out.push(k); continue; }
      let ev = known.get(k);
      if (ev == null && x) {
        try {
          const e = await engine();
          const r = await withTimeout(e.go({ fen: pos.fen, depth: 12, movetime: 700, searchmoves: [x.uci] }), 8000);
          ev = r.lines && r.lines[0] ? r.lines[0].white : null;
        } catch (er) { ev = null; }
        if (!alive || my !== token) return { keys, refuted };
      }
      if (ev == null || effectiveLoss(top, ev, me()).loss <= 8) out.push(k); else refuted.add(k);
    }
    return { keys: out, refuted };
  }

  /* ------------------------------------------------------------------ O: objective */
  function objectiveStep(my) {
    if (my !== token) return;
    phase = 'objective';
    drawRail('objective');
    resetBoard();
    let opts = [];
    try { opts = objectiveOptions(pos.fen); } catch (e) { opts = []; }
    if (!opts.length) { res.objective = null; return letter === 'objective' ? revealOnly(my, 'No clear target here: the position is about concrete moves.') : pieceStep(my); }
    const end = pos.endgame || isEndgame(pos.fen);
    const pick = async (o) => {
      if (my !== token || phase !== 'objective') return;
      phase = 'objective-wait';
      if (o.squares.length) board.flashSquares(o.squares);
      show(h('div.card', head('objective', 'Objective'), spinner('Checking which target the strongest moves go for…')));
      const a = await info;
      if (!alive || my !== token) return;
      const good = goodMoves(a);
      const g = gradeObjective(pos.fen, o.id, opts, good);
      res.objective = g.ok;
      if (g.ok != null) sfx(g.ok ? 'good' : 'bad');
      drawRail('objective');
      const served = opts.filter((x) => g.served.includes(x.id));
      const kids = [head('objective', 'Objective')];
      if (g.ok == null) kids.push(h('p', h('b', 'None of these is the point right now.'), ' The strongest move here is concrete: it is about this exact position (often a defensive or forcing move), not a long-term target.'));
      else {
        kids.push(h('div', h('span.tag', { class: g.ok ? 'good' : 'bad' }, g.ok ? 'Good target' : 'Another target fits better')));
        const main = g.ok ? o : served[0];
        kids.push(h('p', h('b', main.title), `: ${main.text}`));
        if (!g.ok) kids.push(h('p.small.muted', `${o.title} is not wrong as an idea, but none of the strongest moves goes for it.`));
        if (served.length > 1) kids.push(h('p.xs.muted', `The best moves also work toward: ${served.filter((x) => x.id !== main.id).map((x) => x.title.toLowerCase()).join(', ')}.`));
        const sqs = served.flatMap((x) => x.squares);
        board.setMarks(Object.fromEntries(sqs.map((q) => [q, 'ring-good'])));
      }
      if (letter === 'objective') { saveResult(); show(h('div.card', ...kids)); bar(revealBtn(my), nextBtn()); return; }
      show(h('div.card', ...kids));
      bar(btn('P: Piece', () => pieceStep(my), '.primary.grow', 'right'), skipBtn());
    };
    show(h('div.card', head('objective', 'No tactic? Pick a target'),
      h('p.small', 'What will your next few moves be aiming at? Choose the target you would play for.'),
      end ? h('p.small', h('b', 'Endgame: '), SCOPE.objective.endgame.join(' ')) : null,
      h('div.think-plans', opts.map((o) => h('button.card.click.think-plan', { type: 'button', onclick: () => pick(o), onmouseenter: () => o.squares.length && board.flashSquares(o.squares) }, h('b', o.title), h('div.xs.muted', o.text))))));
    bar(btn('Skip step', () => { res.objective = null; letter === 'objective' ? next(true) : pieceStep(my); }), skipBtn());
  }

  /* ------------------------------------------------------------------ P: piece */
  function pieceStep(my) {
    if (my !== token) return;
    phase = 'piece';
    drawRail('piece');
    resetBoard();
    const facts = pieceFacts(pos.fen);
    let picked = null;
    board.setSquareMode((q) => {
      const p = chess.get(q);
      if (!p || p.color !== me() || phase !== 'piece') return;
      picked = q;
      board.setMarks({ [q]: 'info' });
    });
    show(h('div.card', head('piece', 'Which piece joins the fight?'),
      h('p.small', 'Tap the piece you would improve: the one doing the least, or a pawn whose break opens lines toward your target.'),
      facts.worst.length === 0 && facts.why ? h('p.xs.muted', facts.why) : null));
    bar(btn('Done', () => {
      if (!picked) { toast('Tap one of your pieces first.'); return; }
      pieceGrade(my, facts, picked);
    }, '.primary.grow', 'check'), btn('Skip step', () => { res.piece = null; letter === 'piece' ? next(true) : moveStep(my); }), skipBtn());
  }
  async function pieceGrade(my, facts, picked) {
    if (my !== token || phase !== 'piece') return;
    phase = 'piece-wait';
    board.setSquareMode(null);
    const a = await info;
    if (!alive || my !== token) return;
    const best = bestOf(a);
    const p = chess.get(picked);
    const isBreak = p && p.type === 'p' && facts.breaks.some((b) => b.pawn === picked);
    res.piece = gradePiece(pos.fen, picked, facts, best) || (isBreak && best && best.slice(0, 2) === picked);
    sfx(res.piece ? 'good' : 'bad');
    drawRail('piece');
    const marks = {}; facts.worst.forEach((q) => { marks[q] = 'ring-good'; }); if (!facts.worst.includes(picked)) marks[picked] = res.piece ? 'ring-good' : 'ring-warn';
    board.setMarks(marks);
    board.setArrows([...facts.routes.map((r) => ({ from: r.from, to: r.to, color: BLUE, opacity: 0.85 })), ...facts.breaks.slice(0, 2).map((b) => ({ from: b.pawn, to: b.push, color: AMBER, opacity: 0.7 }))]);
    const kids = [head('piece', 'Piece'), h('div', h('span.tag', { class: res.piece ? 'good' : 'bad' }, res.piece ? 'Good choice' : 'Look again'))];
    if (facts.why) kids.push(h('p.small', facts.why));
    if (facts.routes.length) kids.push(h('p.small', h('b', 'Where it wants to go: '), facts.routes.map((r) => `${r.from} → ${r.to}${r.via ? ` (via ${r.via})` : ''}`).join(', '), '. Blue arrows on the board.'));
    if (facts.breaks.length) kids.push(h('p.small', h('b', 'Pawn breaks: '), facts.breaks.map((b) => `${b.push} hits ${b.hits.join(' and ')}`).join('; '), '. A break opens lines; make sure your pieces are ready for them first.'));
    if (res.piece && !facts.worst.includes(picked)) kids.push(h('p.xs.muted', 'Not the least active piece, but it is the one the strongest move improves, so it counts.'));
    if (letter === 'piece') { saveResult(); show(h('div.card', ...kids)); bar(revealBtn(my), nextBtn()); return; }
    show(h('div.card', ...kids));
    bar(btn('Play your move', () => moveStep(my), '.primary.grow', 'right'), skipBtn());
  }

  /* ------------------------------------------------------------------ your move, then E: the enemy reply */
  function moveStep(my) {
    if (my !== token) return;
    phase = 'move';
    drawRail('enemy');
    resetBoard();
    board.setInteractive(true);
    show(h('div.card', h('div.eyebrow', 'Your move'), h('h3.m0', tried ? 'Choose again' : 'Play the move SCOPE points to'),
      h('p.small', 'Play it on the board. It is not final yet: first you will name their best answer.')));
    bar(skipBtn());
  }
  function onBoardMove(m) {
    if (phase === 'ccta' && cctaPick) return cctaPick(m);
    if (phase !== 'move') return false;
    let mv; try { mv = new Chess(pos.fen).move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    if (!mv) return false;
    myMove = { uci: uciOf(mv), san: mv.san, verbose: mv };
    phase = 'enemy-wait';
    board.setInteractive(false);
    const my = token;
    setTimeout(() => enemyStep(my), 120);
    return true;
  }
  async function enemyStep(my, { drill = false } = {}) {
    if (my !== token) return;
    drawRail('enemy');
    const after = new Chess(pos.fen); after.move(myMove.verbose ? { from: myMove.verbose.from, to: myMove.verbose.to, promotion: myMove.verbose.promotion } : { from: myMove.uci.slice(0, 2), to: myMove.uci.slice(2, 4), promotion: myMove.uci[4] });
    const fenAfter = after.fen();
    board.setPosition(fenAfter, { check: checkSquare(after) });
    if (after.isGameOver()) { res.enemy = null; return verdict(my, fenAfter, null, after.isCheckmate() ? 'Checkmate. No reply exists.' : 'The game is over after this move.'); }
    show(h('div.card', head('enemy', 'What is their best answer?'), spinner('Thinking about their replies…')));
    bar(skipBtn());
    let rep = null;
    try { const e = await engine(); rep = engineSafe(fenAfter) ? await withTimeout(e.go({ fen: fenAfter, depth: 13, movetime: 1300, multipv: 3 }), 12000) : null; } catch (er) { console.warn(er); rep = null; }
    if (!alive || my !== token) return;
    if (!rep || !rep.lines || !rep.lines.length) {
      res.enemy = null;
      show(h('div.card', head('enemy', 'Enemy reply'), h('p.small', `The engine is not available, so I cannot check this one. Before you let go of ${myMove.san}, run their checks, captures and threats in your head.`)));
      bar(drill ? nextBtn() : btn('See the summary', () => summary(my, null, null), '.primary.grow', 'right'), skipBtn());
      return;
    }
    const top = rep.lines[0];
    const bestReply = top.pv[0];
    const goodReplies = rep.lines.filter((l) => effectiveLoss(top.white, l.white, them()).loss <= 3).map((l) => l.pv[0]);
    const opts = replyOptions(fenAfter, bestReply);
    phase = 'enemy';
    const pick = (o) => {
      if (my !== token || phase !== 'enemy') return;
      phase = 'enemy-done';
      const right = gradeReply(o.uci, goodReplies);
      if (!tried || res.enemy == null) res.enemy = right;   // the first answer counts
      sfx(right ? 'good' : 'bad');
      drawRail('enemy');
      verdict(my, fenAfter, { top, bestReply, right, picked: o }, null, drill);
    };
    show(h('div.card', head('enemy', 'What is their best answer?'),
      h('p.small', drill ? `Say you play ${myMove.san}. Before you let go of the piece: what is ${SIDE[them()]}'s best reply?` : `You chose ${myMove.san}. Before you let go of the piece: what is ${SIDE[them()]}'s best reply?`),
      h('div.chips.mt-s', opts.map((o) => h('button.chip', { type: 'button', onmouseenter: () => board.setArrows([{ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), color: AMBER, opacity: 0.8 }]), onclick: () => pick(o) }, o.san)))));
    bar(skipBtn());
  }
  async function verdict(my, fenAfter, r, overText = null, drill = false) {
    const a = await info;
    if (!alive || my !== token) return;
    const best = bestOf(a);
    let loss = null;
    if (myMove.uci === best) loss = 0;
    else if (a && a.eval && r && r.top) loss = Math.max(0, effectiveLoss(a.eval, r.top.white, me()).loss);
    const words = loss != null ? choiceWords(loss) : null;
    if (!drill) res.move = loss != null ? loss <= 6 : null;
    const kids = [head('enemy', 'Enemy reply')];
    if (overText) kids.push(h('p', h('b', overText)));
    if (r) {
      const replySan = sanOf(fenAfter, r.bestReply);
      board.setArrows([{ from: r.bestReply.slice(0, 2), to: r.bestReply.slice(2, 4), color: RED, opacity: 0.85 }]);
      const line = narrateLine(fenAfter, r.top.pv.slice(0, 4), { max: 4 });
      kids.push(h('div', h('span.tag', { class: r.right ? 'good' : 'bad' }, r.right ? 'Right' : 'Not quite'), ' ', h('b', `Their best answer is ${replySan}.`), r.right || r.picked.uci === r.bestReply ? '' : ` You expected ${r.picked.san}.`),
        h('ol.small', line.map((x) => h('li', h('b', x.san), x.text ? ` ${x.text}` : ''))));
    }
    if (words) kids.push(h('p', h('b', `${myMove.san}: `), words.text, a && r ? ` (${fmtEval(a.eval)} with the best move, ${fmtEval(r.top.white)} after ${myMove.san})` : ''));
    const bad = loss != null && loss > 6;
    if (bad && myMove.uci !== best) recordMiss({ source: 'scope', fen: pos.fen, best, played: myMove.uci, san: myMove.san, bestSan: best ? sanOf(pos.fen, best) : null, phase: pos.endgame ? 'endgame' : 'middlegame', loss, tag: res.safety === false ? 'hung-piece' : res.ccta === false ? 'missed-capture' : res.enemy === false ? 'allowed-tactic' : 'positional' });
    show(h('div.card', ...kids));
    if (drill) {
      saveResult();
      bar(revealBtn(my), nextBtn());
      return;
    }
    if (bad && tried === 0) {
      kids.push(h('p.small', h('b', 'This is exactly what E is for. '), 'In a game you would see this reply before you let go of the piece and choose another move. Do that now.'));
      show(h('div.card', ...kids));
      bar(btn('Choose again', () => { tried++; res.move = null; moveStep(my); }, '.primary.grow', 'undo'), btn('Show the answer', () => summary(my, a, loss)), skipBtn());
      return;
    }
    bar(btn('See the summary', () => summary(my, a, loss), '.primary.grow', 'right'), skipBtn());
  }

  /* ------------------------------------------------------------------ one-letter E drill */
  async function enemyDrill(my) {
    phase = 'enemy-pick';
    drawRail('enemy');
    show(h('div.card', head('enemy', 'Enemy reply'), spinner('Choosing a move to test…')));
    bar(skipBtn());
    const [a, list] = await Promise.all([info, forcing]);
    if (!alive || my !== token) return;
    let uci = null, why = '';
    if (pos.own && pos.played) { uci = pos.played; why = 'In your game you played it.'; }
    else {
      const tempting = list.filter((x) => !x.works && (x.kinds.includes('capture') || x.kinds.includes('check')));
      if (tempting.length && Math.random() < 0.5) { uci = tempting[0].uci; why = 'It looks active.'; }
      else { uci = bestOf(a); why = ''; }
    }
    let mv = null; try { mv = new Chess(pos.fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { mv = null; }
    if (!mv) return next(true);
    myMove = { uci, san: mv.san, verbose: mv };
    board.setArrows([{ from: mv.from, to: mv.to, color: BLUE, opacity: 0.85 }]);
    show(h('div.card', head('enemy', `The move: ${mv.san}`), h('p.small', `${why} The arrow shows it. Look at the board after it, then name their best answer.`)));
    bar(btn('Ask me', () => enemyStep(my, { drill: true }), '.primary.grow', 'right'), skipBtn());
  }

  /* ------------------------------------------------------------------ the answer, for one-letter drills */
  function revealBtn(my) { return btn('Show the best move', () => revealOnly(my), '', 'eye'); }
  async function revealOnly(my, note = null) {
    if (my !== token) return;
    if (note) { saveResult(); }
    const a = await info;
    if (!alive || my !== token) return;
    const best = bestOf(a);
    resetBoard();
    const kids = [h('div.eyebrow', 'The answer')];
    if (note) kids.push(h('p.small', note));
    if (best) {
      board.setArrows([{ from: best.slice(0, 2), to: best.slice(2, 4), color: GREEN, opacity: 0.9 }]);
      kids.push(h('p', h('b', `The strongest move is ${sanOf(pos.fen, best)}`), a ? ` (${fmtEval(a.eval)}).` : '.'));
      const box = h('div.small', spinner('What it does…'));
      kids.push(box);
      explainBest(my, best, a, box);
    }
    show(h('div.card', ...kids));
    bar(btn('Ask the coach', () => openCoach(best, null), '', 'graduation'), nextBtn());
  }
  async function explainBest(my, best, a, box) {
    try {
      const e = await engine();
      const idea = await withTimeout(moveIdea(e, pos.fen, best, { movetime: 800, depth: 13 }), 12000);
      if (my !== token) return;
      const lines = idea ? ideaSentences(pos.fen, best, idea) : [];
      const pv = a && a.lines[0] && a.lines[0].pv[0] === best ? a.lines[0].pv : [best];
      const steps = narrateLine(pos.fen, pv.slice(0, 5), { max: 5 });
      box.replaceChildren(lines.length ? h('ul.plain', lines.map((t) => h('li', t))) : null, steps.length ? h('ol', steps.map((s) => h('li', h('b', s.san), s.text ? ` ${s.text}` : ''))) : null);
    } catch (er) { if (my === token) box.replaceChildren(h('div.muted', 'The engine could not explain it just now. Ask the coach to try again.')); }
  }

  /* ------------------------------------------------------------------ the full SCOPE summary */
  function summary(my, a, loss) {
    if (my !== token) return;
    phase = 'summary';
    const passedBefore = st ? stageProgress(record(), st.id).passed : false;
    saveResult();
    drawRail(null);
    resetBoard();
    const best = bestOf(a);
    const rows = LETTERS.map((k) => h('div.think-step', h('span.tag', { class: res[k] == null ? '' : res[k] ? 'good' : 'bad' }, res[k] == null ? '–' : res[k] ? '✓' : '✗'), ' ', h('b', SCOPE[k].letter), ` ${SCOPE[k].name}`));
    const kids = [h('div.eyebrow', 'Your SCOPE on this position'), h('div.think-steps', rows)];
    if (myMove) {
      const words = loss != null ? choiceWords(loss) : null;
      kids.push(h('p', h('b', `You played ${myMove.san}.`), words ? ` ${words.text}` : ''));
    }
    if (best) {
      const arrows = [{ from: best.slice(0, 2), to: best.slice(2, 4), color: GREEN, opacity: 0.9 }];
      if (myMove && myMove.uci !== best) arrows.push({ from: myMove.uci.slice(0, 2), to: myMove.uci.slice(2, 4), color: BLUE, opacity: 0.7 });
      board.setArrows(arrows);
      if (!myMove || myMove.uci !== best) kids.push(h('p', h('b', `The engine's move is ${sanOf(pos.fen, best)}`), a ? ` (${fmtEval(a.eval)}).` : '.'));
      const box = h('div.small', spinner('What the best move does…'));
      kids.push(box);
      explainBest(my, best, a, box);
    }
    if (pos.own && pos.san) kids.push(h('p.small.muted', `In your game you played ${pos.san} here.`));
    const weakK = LETTERS.find((k) => res[k] === false);
    if (weakK) kids.push(h('p.small', h('b', `Work on ${SCOPE[weakK].letter}: `), SCOPE[weakK].how[0]));
    const playBox = h('div');
    if (st) {
      const p = stageProgress(record(), st.id);
      kids.push(h('div.xs.muted', `${st.name}: ${p.n}/${st.need} positions, focus letters ${pct(p.rate)}.`));
      if (p.passed && !passedBefore) {
        const nx = STAGES[STAGES.findIndex((x) => x.id === st.id) + 1];
        kids.push(h('p.small', h('b', `Stage passed: ${st.name}.`), nx && !nx.endgame ? ` Next: ${nx.name} (${nx.band}).` : ''));
        toast(`Stage passed: ${st.name}`, 'good');
      }
    }
    show(h('div.card', ...kids), playBox);
    const play = btn('Play it out', () => {
      if (stopPlay) return;
      closeCoach(); resetBoard(); play.classList.add('hidden');
      stopPlay = continuePlay({ ctx, board, fen: pos.fen, side: pos.color, host: playBox, intro: 'Play the position on against the engine. Run SCOPE on every move.' });
    }, '', 'play');
    bar(btn('Ask the coach', () => openCoach(best, myMove && myMove.uci), '', 'graduation'), play, nextBtn());
  }

  function openCoach(best, mine) {
    endPlay(); closeCoach();
    const host = h('div');
    panel.append(host);
    coach = coachPanel({ ctx, board, host, startFen: pos.fen, moves: [], side: pos.color, focusUci: mine || best, compareWith: mine && mine !== best ? best : null, title: 'Argue with the coach',
      onClose: () => { coach = null; host.remove(); resetBoard(); } });
  }

  function saveResult() {
    const graded = Object.values(res).filter((v) => v != null);
    if (!graded.length && phase !== 'summary') return;
    const id = pos.id;
    store.update((s) => { s.scope = recordScope(s.scope, res, { id, stage: letter ? null : stage }); });
    results.push({ ...res });
    if (graded.length) result(letter ? `scope:${letter}` : `scope:${stage || 'full'}`, graded.every(Boolean), { label: letter ? `SCOPE: ${SCOPE[letter].name}` : `SCOPE${st ? `: ${st.name}` : ''}`, href: letter ? `#/train/scope?letter=${letter}` : `#/train/scope${stage ? `?stage=${stage}` : ''}` });
    noteTraining('scope');
  }

  /* ------------------------------------------------------------------ end of the session */
  function finish() {
    token++; phase = 'end';
    endPlay(); closeCoach();
    board.setInteractive(false);
    const tally = Object.fromEntries(LETTERS.map((k) => [k, { n: 0, ok: 0 }]));
    for (const r of results) for (const k of LETTERS) if (r[k] != null) { tally[k].n++; if (r[k]) tally[k].ok++; }
    const rec = record();
    const weak = weakestLetter(rec);
    rail.replaceChildren(...LETTERS.map((k) => h('div.ccta-pill', { class: 'done' }, h('b', SCOPE[k].letter), h('span', SCOPE[k].name), h('i', tally[k].n ? `${tally[k].ok}/${tally[k].n}` : '–'))));
    const kids = [h('div.eyebrow', 'Session done'), h('h3.m0', `${results.length} position${results.length === 1 ? '' : 's'} with SCOPE`)];
    if (st) { const p = stageProgress(rec, st.id); kids.push(h('p.small', `${st.name}: ${p.n}/${st.need} positions, focus letters ${pct(p.rate)}${p.passed ? '. Passed.' : `. Pass at ${Math.round(st.pass * 100)}%.`}`)); }
    if (weak) kids.push(h('p.small', h('b', `Your weak letter right now: ${SCOPE[weak].letter}, ${SCOPE[weak].name}. `), SCOPE[weak].how[0]));
    kids.push(h('p.xs.muted', 'Use it in your next game: S and E on every move, the full routine whenever there is no forced reply.'));
    show(h('div.card', ...kids));
    bar(btn('Back to SCOPE', exit), weak && onSwitch ? btn(`Drill ${SCOPE[weak].letter}`, () => onSwitch({ letter: weak })) : null,
      btn('5 more', () => { done = 0; results = []; newPosition(); }, '.primary.grow', 'right'));
  }

  newPosition();
  return cleanup;
}
