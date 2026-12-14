// Middlegame drills: tactical and strategic tasks on positions that START where your opening preparation ends.
// Each position is played on past theory by Stockfish (so it is new every time), then you get the drill it suits:
// spot the threat, safe or blunder, find the best move, improve the worst piece, choose the plan, count the attackers.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, toast } from '../ui.js';
import { Board } from '../board.js';
import { OPENINGS, parseLine } from '../data/openings.js';
import { keyFive } from '../keylines.js';
import { analyzePosition, planFor } from '../ideas.js';
import { judgeMove } from '../judge.js';
import { countAttack } from '../attackcount.js';
import { whyMove } from '../visual.js';
import { normLines } from '../pvutil.js';
import { whyCard } from '../whyui.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe } from '../chessutil.js';
import { play as sfx } from '../sound.js';
import { winPct } from '../evalmath.js';
import { realThreat, punishment, sanOf } from '../program/feedback.js';
import { TRAINBANK } from '../data/trainbank.js';
import { makeRound } from './safecheck.js';
import { continuePlay } from './continueplay.js';
import { recordMiss, result, noteTraining } from '../adapt.js';
import { withTimeout } from '../safeengine.js';
import { coachPanel } from '../coachpanel.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const DRILLS = {
  best: { name: 'Best move', short: 'Best move', kind: 'Strategy' },
  tactic: { name: 'Find the tactic', short: 'Tactic', kind: 'Tactics' },
  threat: { name: 'Spot the threat', short: 'Threats', kind: 'Tactics' },
  safe: { name: 'Safe or blunder?', short: 'Safety', kind: 'Tactics' },
  worst: { name: 'Improve your worst piece', short: 'Worst piece', kind: 'Strategy' },
  plan: { name: 'Choose the plan', short: 'Plans', kind: 'Strategy' },
  attack: { name: 'Attack or hold?', short: 'King attack', kind: 'Strategy' },
};

/** Play one of the opening's key lines to the end, then a few more good moves, so the position is past what you memorised. */
export async function gymPosition(engine, course, { extra = 2 + Math.floor(Math.random() * 7) } = {}) {
  const line = course.lines[pick(keyFive(course)).li];
  const ch = new Chess();
  for (const { san } of parseLine(line.moves)) { try { ch.move(san); } catch (e) { break; } }
  const play = (u) => ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  if (engine) {
    for (let k = 0; k < extra && !ch.isGameOver() && engineSafe(ch.fen()); k++) {
      const r = await engine.go({ fen: ch.fen(), depth: 8, multipv: 3 });
      if (!r.lines.length) break;
      const top = winPct(r.lines[0].white), dir = ch.turn() === 'w' ? 1 : -1;
      play(pick(r.lines.filter((l) => (top - winPct(l.white)) * dir <= 6)).pv[0]);
    }
    if (ch.turn() !== course.side && !ch.isGameOver()) { const r = await engine.go({ fen: ch.fen(), depth: 9 }); if (r.bestmove) play(r.bestmove); }
  }
  if (ch.isGameOver()) return null;
  return { fen: ch.fen(), color: ch.turn(), courseId: course.id, source: `${course.name}: ${line.name}, move ${ch.fen().split(' ')[5]}` };
}

/** Which drills this position is good for, with what each needs. */
function drillsFor(pos) {
  const out = { best: {} };
  if (new Chess(pos.fen).inCheck()) return out;
  const A = analyzePosition(pos.fen), me = pos.color, them = me === 'w' ? 'b' : 'w';
  const threat = realThreat(pos.fen);
  if (threat) out.threat = { threat };
  out.safe = {};
  const worst = A.side[me].worst;
  if (worst && worst.ratio < 0.5) out.worst = { worst };
  const plans = planFor(A, me, { max: 4 }).filter((p) => p.id !== 'safety');
  if (plans.length) out.plan = { plan: plans[0] };
  if (A.queens > 0 && A.phase !== 'endgame') {
    for (const king of [them, me]) {
      const c = countAttack(pos.fen, king);
      if (c && c.attackers.length >= 2) { out.attack = { count: c, king }; break; }
    }
  }
  return out;
}

/**
 * @param opts.back     where "Back" goes: a #/hash string or a function
 * @param opts.courses  the player's own openings (course objects); without them every opening is used
 * @param opts.kind     one drill type only (a key of DRILLS); mixed when empty
 * @param opts.onRound  called with { courseId, score } (3 solved, 1 missed) when a drill is finished
 * @param opts.counts   () => { courseId: drills so far today }, so the least-practised opening comes up next
 * @param opts.ideasFor (courseId) => string[]: the opening's middlegame plans
 * @param opts.goal     drills this visit is meant to cover; with onContinue, the drill after the goal offers "Continue"
 */
export function gym(root, ctx, { back, courses = null, kind = null, onRound = null, counts = null, ideasFor = null, goal = 0, onContinue = null } = {}) {
  const own = courses && courses.length ? courses : null;
  const set = store.get().settings;
  let alive = true, pos = null, info = null, drill = null, locked = true, chess = null, streak = 0, played = 0, token = 0;
  let only = DRILLS[kind] ? kind : null;
  const local = {}, used = {};

  const board = new Board(h('div'), { coords: set.coords, legalDots: set.legalDots, animate: set.animations, autoQueen: true, interactive: false,
    canSelect: (sq) => !locked && (drill === 'best' || drill === 'tactic') && !!chess.get(sq) && chess.get(sq).color === chess.turn(),
    legalTargets: (sq) => legalTargetsFor(chess, sq), onMove: (m) => userMove(m) });
  const tag = h('span.tag.accent');
  const status = h('div.small.muted');
  const panel = h('div.pg-panel');
  const actions = h('div.learn-actions');
  const playHost = h('div');
  let stopPlay = null;
  /** Make the board fully playable from this position: you move, the computer answers, the coach grades each move. */
  function startPlay() {
    if (stopPlay || !pos) return;
    board.setSquareMode(null);
    board.setPosition(pos.fen, { check: checkSquare(chess) });
    stopPlay = continuePlay({ ctx, board, fen: pos.fen, side: pos.color, host: playHost, intro: null });
  }
  const endPlay = () => { if (stopPlay) { stopPlay(); stopPlay = null; } playHost.replaceChildren(); };
  /** Leave the question and just play it. */
  function playInstead() {
    locked = true; board.clearOverlays(); startPlay();
    show(h('div.card', h('b', 'Play it out'), h('div.small.muted', `You are ${side()}. Move any of your pieces.`)), ideasBlock());
    bar(btn('Next drill', newRound, '.primary.grow', 'right'));
  }
  const select = h('select.pg-select', { 'aria-label': 'Drill type', onchange: (e) => { only = e.target.value || null; newRound(); } },
    h('option', { value: '' }, 'Mixed drills'), Object.entries(DRILLS).map(([id, d]) => h('option', { value: id }, d.name)));
  select.value = only || '';
  const leave = () => { alive = false; document.body.classList.remove('in-learn'); if (typeof back === 'function') back(); else location.hash = back || '#/learn/middlegames'; };
  document.body.classList.add('in-learn');
  root.append(
    h('div.row.between.learn-top', h('button.back', { type: 'button', onclick: leave }, icon('left', 16), 'Back'), select, tag),
    h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), status), h('div.side-col', panel, playHost, actions)));

  const bar = (...kids) => actions.replaceChildren(h('div.row.pg-actions', ...kids));
  const btn = (label, fn, cls = '', ic = null) => h('button.btn' + cls, { type: 'button', onclick: fn }, ic ? icon(ic, 16) : null, label);
  const side = () => (pos.color === 'w' ? 'White' : 'Black');
  const card = (...kids) => h('div.card', h('div.eyebrow', `${DRILLS[drill].kind} · ${DRILLS[drill].name}`), ...kids);
  const course = () => pos.courseId && (own || OPENINGS).find((c) => c.id === pos.courseId);

  async function newRound() {
    const my = ++token;
    if (coach) { const c = coach; coach = null; c.close(true); }
    endPlay();
    locked = true; board.setInteractive(false); board.setSquareMode(null); board.clearOverlays();
    panel.replaceChildren(h('div.row', h('span.spinner'), h('span.muted', 'Playing past your opening to a fresh middlegame…')));
    waitingBar();
    const base = counts ? counts() : {};
    const list = own || OPENINGS.filter((c) => c.id !== 'principles');
    const seen = (c) => (base[c.id] || 0) + (local[c.id] || 0);
    const least = Math.min(...list.map(seen));
    const c = pick(list.filter((x) => seen(x) === least));
    let engine = null;
    try { engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine'); } catch (e) { /* theory positions only */ }
    let next = null, fit = null;
    try {
      // tactics need a position with one clearly right forcing answer: those come from the verified bank
      if (only === 'tactic' || (!only && (used.tactic || 0) < (used.best || 0))) {
        const items = TRAINBANK.filter((x) => (x.c === 'tactics' || x.c === 'calculation' || x.c === 'attack') && x.r <= 2200);
        const mine = TRAINBANK.filter((x) => x.o === c.id && (x.m === 'tactics' || x.m === 'calculation' || x.m === 'attack'));
        const x = pick(mine.length ? mine : items);
        if (x) { next = { fen: x.f, color: x.f.split(' ')[1], courseId: c.id, source: x.o ? `${c.name}: past the opening` : 'From a grandmaster game', item: x }; fit = { tactic: {} }; }
      }
      for (let tries = 0; tries < 4 && !next; tries++) {
        let p = null;
        try { p = await withTimeout(gymPosition(engine, c, only === 'threat' || only === 'attack' ? { extra: 4 + tries * 2 } : {}), 20000, 'Building a position'); }
        catch (e) { console.warn(e); engine = null; p = await gymPosition(null, c); }
        if (!alive || my !== token) return;
        if (!p) continue;
        const f = drillsFor(p);
        if (!engine) { delete f.safe; delete f.best; }
        if (only && only !== 'tactic' && !f[only] && tries < 3) continue;
        next = p; fit = f;
      }
    } catch (e) { console.warn(e); }
    if (!alive || my !== token) return;
    if (!next) { panel.replaceChildren(h('p', 'Could not build a position. Try again.')); bar(btn('Try again', newRound, '.primary.grow')); return; }
    pos = next; info = fit; chess = new Chess(pos.fen);
    local[c.id] = (local[c.id] || 0) + 1;
    // the drill seen least this visit, among those the position supports
    const can = only && info[only] ? [only] : shuffle(Object.keys(info)).sort((a, b) => (used[a] || 0) - (used[b] || 0));
    drill = can[0]; used[drill] = (used[drill] || 0) + 1;
    if (board.orientation !== pos.color) board.flip();
    board.setPosition(pos.fen, { check: checkSquare(chess) });
    status.textContent = `${side()} to move · ${pos.source}`;
    tag.textContent = goal && onContinue ? `${Math.min(played, goal)}/${goal}` : `${played} done`;
    ask();
  }

  function ideasBlock() {
    const list = ideasFor && pos.courseId ? ideasFor(pos.courseId) || [] : [];
    return list.length ? h('details.gym-ideas', h('summary', `Your plans in the ${course() ? course().name : 'opening'}`), h('ul', list.map((t) => h('li', t)))) : null;
  }
  const show = (...kids) => { panel.replaceChildren(...kids.filter(Boolean)); panel.parentElement.scrollTop = 0; };
  /** While the engine works, the way forward stays on screen: skip to another position, or continue the prep once the goal is met. */
  function waitingBar() {
    const reached = !!(goal && onContinue && played >= goal);
    bar(btn('Skip', newRound, '.grow', 'right'), reached ? btn('Continue your prep', () => { alive = false; document.body.classList.remove('in-learn'); onContinue(); }, '.primary') : null);
  }

  function ask() {
    locked = false;
    if (drill === 'best') {
      board.setInteractive(true);
      show(card(h('h3.m0', `Play the best move for ${side()}.`), h('p.small.muted', 'Nothing here is memorised. Check their threats, then improve your position.')), ideasBlock());
      bar(btn('Show me', () => userMove(null), '.grow', 'eye'), btn('Skip', newRound));
    } else if (drill === 'tactic') {
      board.setInteractive(true);
      show(card(h('h3.m0', `${side()} to move and gain.`), h('p.small.muted', 'Look at every check, then every capture, then every threat.')));
      bar(btn('Show me', () => userMove(null), '.grow', 'eye'), btn('Skip', newRound));
    } else if (drill === 'threat') {
      const t = info.threat.threat;
      show(card(h('h3.m0', 'What are they threatening?'), h('p.small.muted', 'Imagine it were their move. Tap the square they want to use or the piece they want.')));
      let tries = 0;
      board.setSquareMode((sq) => {
        if (locked) return;
        const ok = t.squares.includes(sq) || (t.uci || '').slice(2, 4) === sq;
        if (!ok && ++tries < 2) { board.setMarks({ [sq]: 'bad' }); sfx('bad'); toast('Not that. Check their captures and checks.'); return; }
        board.setMarks(Object.fromEntries(t.squares.map((s) => [s, ok ? 'good' : 'warn'])));
        finish(ok, t.text);
      });
      bar(btn('Show me', () => { board.setMarks(Object.fromEntries(t.squares.map((s) => [s, 'warn']))); finish(false, t.text); }, '.grow', 'eye'), btn('Play it', playInstead, '', 'play'), btn('Skip', newRound));
    } else if (drill === 'safe') {
      askSafe();
    } else if (drill === 'worst') {
      const w = info.worst.worst;
      show(card(h('h3.m0', 'Tap your worst-placed piece.'), h('p.small.muted', 'The one doing the least: few squares, no targets. It is the first thing to improve.')), ideasBlock());
      let tries = 0;
      board.setSquareMode((sq) => {
        if (locked) return;
        const ok = sq === w.square;
        if (!ok && ++tries < 2) { board.setMarks({ [sq]: 'bad' }); sfx('bad'); toast('Not that one. Count the squares each piece can use.'); return; }
        board.setMarks({ [w.square]: 'good' });
        finish(ok, `Your ${NAMES[w.type]} on ${w.square} is doing the least. Find it a better square, or trade it.`);
      });
      bar(btn('Show me', () => { board.setMarks({ [w.square]: 'good' }); finish(false, `The worst piece is the ${NAMES[w.type]} on ${w.square}.`); }, '.grow', 'eye'), btn('Play it', playInstead, '', 'play'), btn('Skip', newRound));
    } else if (drill === 'plan') {
      const good = info.plan.plan;
      const opts = shuffle([{ text: good.title, ok: true }, ...shuffle(GENERIC_PLANS.filter((p) => !p.ids.includes(good.id))).slice(0, 2).map((p) => ({ text: p.text, ok: false, why: p.why }))]);
      show(card(h('h3.m0', `What is the best plan for ${side()}?`), h('div.gym-opts.mt-s', opts.map((o) => h('button.btn.block.gym-opt', { type: 'button', onclick: () => {
        if (locked) return;
        board.setArrows(good.arrows || []);
        finish(o.ok, `${o.ok ? '' : `${o.why} The position asks for: ${good.title}. `}${good.text} ${good.how || ''}`);
      } }, o.text)))));
      bar(btn('Play it', playInstead, '.grow', 'play'), btn('Skip', newRound));
    } else if (drill === 'attack') {
      const { count, king } = info.attack;
      const mine = king !== pos.color;
      show(card(h('h3.m0', mine ? 'Can you attack their king?' : 'They are coming for your king. How does it stand?'),
        h('p.small.muted', `Count the pieces bearing on the squares around the ${king === 'w' ? 'white' : 'black'} king, attackers against defenders.`)));
      const answer = (v) => {
        if (locked) return;
        board.setMarks({ ...Object.fromEntries(count.attackers.map((s) => [s, 'warn'])), ...Object.fromEntries(count.defenders.map((s) => [s, 'good'])) });
        finish(v === count.verdict, `${count.text} Attackers are marked in orange, defenders in green.`);
      };
      bar(btn('More attackers', () => answer('attack'), '.grow'), btn('Level', () => answer('even'), '.grow'), btn('More defenders', () => answer('defend'), '.grow'), btn('Play it', playInstead, '', 'play'), btn('Skip', newRound));
    }
  }

  async function askSafe() {
    const my = token;
    show(h('div.row', h('span.spinner'), h('span.muted', 'Picking a candidate move to test…')));
    waitingBar();
    locked = true;
    let r = null;
    try {
      const engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
      const first = Math.random() < 0.5 ? 'blunder' : 'safe';
      r = await withTimeout((async () => (await makeRound(engine, pos.fen, first)) || (await makeRound(engine, pos.fen, first === 'safe' ? 'blunder' : 'safe')))(), 25000, 'Picking a move');
    } catch (e) { console.warn(e); }
    if (!alive || my !== token) return;
    if (!r) { drill = 'best'; return ask(); }
    locked = false;
    board.setArrows([{ from: r.from, to: r.to }]);
    show(card(h('h3.m0', `Is ${r.san} safe, or a blunder?`), h('p.small.muted', 'Check every capture and check they have after it.')));
    const ans = (v) => { if (!locked) finish(v === r.want, r.want === 'blunder' ? `${r.san} is a blunder. ${punishment(r.fen, r.uci, r.j)}` : `${r.san} is safe: nothing wins material after it.`); };
    bar(btn('Safe', () => ans('safe'), '.big.grow', 'check'), btn('Blunder', () => ans('blunder'), '.big.grow', 'x'), btn('Play it', playInstead, '', 'play'), btn('Skip', newRound));
  }

  async function userMove(m) {
    if (locked) return; locked = true; board.setInteractive(false);
    const my = token, fen = pos.fen;
    let uci = null, san = null;
    if (m) { const mv = chess.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' }); uci = uciOf(mv); san = mv.san; board.setPosition(chess.fen(), { lastMove: { from: m.from, to: m.to }, check: checkSquare(chess) }); }
    show(h('div.row', h('span.spinner'), h('span.muted', 'The coach is checking…')));
    waitingBar();
    const item = pos.item;
    let j = null;
    try {
      const engine = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
      if (uci) j = await withTimeout(judgeMove(engine, fen, uci, { depth: 14, movetime: 1800, verify: false }), 15000);
      else { const r = await withTimeout(engine.go({ fen, depth: 14, movetime: 1800, multipv: 1 }), 12000); j = { best: r.bestmove, bestPv: r.lines[0]?.pv, lines: r.lines, loss: 100 }; }
    } catch (e) { /* engine unavailable */ }
    if (!alive || my !== token) return;
    const best = item ? item.b : j ? j.best : uci;
    const right = !!uci && (!!j || !!item) && (uci === best || (item ? (item.a || []).includes(uci) || (!!j && j.loss <= 3) : !j || j.loss <= 6));
    let why = null;
    if (best) {
      try {
        const w = whyMove({ fen, uci: best, pv: j && j.best === best ? j.bestPv : null, lines: j ? normLines(j.lines, 3) : [], idx: 0, rootColor: pos.color, viewer: pos.color });
        w.label = { text: 'Best move', tone: 'good' };
        why = whyCard(w, { showLegend: false });
      } catch (e) { /* words only */ }
    }
    const bestSan = best ? sanOf(fen, best) : '';
    const msg = !j && !item ? (uci ? `I could not check ${san} with the engine just now. Press Ask the coach to look at it again, or go to the next drill.` : 'The engine is not available right now, so I cannot show the best move. Try the next drill.')
      : !uci ? `The move was ${bestSan}.`
      : right ? (uci === best ? `${san} is the engine's choice.` : `${san} is a good move. The engine slightly prefers ${bestSan}.`)
        : `${san} is not it. ${punishment(fen, uci, j)} The move was ${bestSan}.`;
    chess = new Chess(fen); board.setPosition(fen, { check: checkSquare(chess) });
    if (best) board.setArrows([{ from: best.slice(0, 2), to: best.slice(2, 4) }]);
    if (!right && uci) recordMiss({ source: 'gym', fen, best, played: uci, san, bestSan, phase: 'middlegame', tag: drill === 'tactic' ? 'missed-capture' : 'positional', loss: j ? j.loss : 15 });
    finish(right, msg, why);
  }

  function finish(ok, text, extra = null) {
    locked = true; played++; streak = ok ? streak + 1 : 0;
    board.setSquareMode(null); board.setInteractive(false);
    sfx(ok ? 'good' : 'bad');
    const score = ok ? 3 : 1;
    store.update((s) => { const g = s.gym || (s.gym = { rounds: 0, points: 0, best: 0, by: {} }); g.rounds++; g.points += score; g.best = Math.max(g.best || 0, score); g.last = Date.now(); g.by = g.by || {}; const d = g.by[drill] || (g.by[drill] = { done: 0, right: 0 }); d.done++; if (ok) d.right++; });
    store.observe({ skill: 'openings', level: 1200, score: ok ? 1 : 0, weight: 0.4 });
    const where = own ? `&c=${own.map((c) => c.id).join(',')}` : '';
    result(`gym:${drill}`, ok, { label: `${DRILLS[drill].name} drills`, href: `#/learn/middlegames/gym?kind=${drill}${where}` });
    noteTraining(`gym:${drill}`); noteTraining('gym');
    if (onRound && pos.courseId) { try { onRound({ courseId: pos.courseId, score }); } catch (e) { console.warn(e); } }
    show(h('div.gym-fb', { class: ok ? 'ok' : 'no' }, h('b', ok ? `✓ ${streak > 1 ? `${streak} in a row. ` : ''}` : '✗ '), text), extra, ideasBlock());
    tag.textContent = goal && onContinue ? `${Math.min(played, goal)}/${goal}` : `${played} done`;
    const reached = !!(goal && onContinue && played >= goal);
    const askBtn = btn('Ask the coach', () => openCoach(), '', 'graduation');
    if (reached) bar(btn('One more', newRound), askBtn, btn('Continue your prep', () => { alive = false; document.body.classList.remove('in-learn'); onContinue(); }, '.primary.grow', 'right'));
    else bar(askBtn, btn('Next drill', newRound, '.primary.grow', 'right'));
    // the position stays live: carry on playing it against the computer
    startPlay();
    const host = panel.parentElement; host.scrollTop = 0; setTimeout(() => { if (alive) host.scrollTop = 0; }, 350);
  }

  /** Explore this position with the coach: why the best move, what it stops and prepares, and any move you want to try, for either side. */
  let coach = null;
  function openCoach() {
    if (!pos) return;
    if (coach) { coach.close(); coach = null; }
    endPlay();
    const fen = pos.fen;
    chess = new Chess(fen); board.setSquareMode(null); board.clearOverlays(); board.setPosition(fen, { check: checkSquare(chess) });
    coach = coachPanel({ ctx, board, host: playHost, startFen: fen, moves: [], side: pos.color, title: 'Explore this position',
      onClose: () => { coach = null; if (alive) startPlay(); } });
  }

  newRound();
  return () => { alive = false; if (coach) coach.close(true); endPlay(); board.destroy(); document.body.classList.remove('in-learn'); };
}

// plausible-but-wrong answers; each lists the plan ids it would be right for, so a distractor is never accidentally correct
const GENERIC_PLANS = [
  { ids: ['castle', 'safety', 'king-centre', 'attack-king', 'pawn-storm'], text: 'Push the h-pawn and attack the enemy king', why: 'Without safe pieces and a safe king an attack backfires.' },
  { ids: ['trade-down'], text: 'Trade every piece you can, whatever it is', why: 'Trades must help you: trade your worst piece for their best.' },
  { ids: [], text: 'Bring the queen out to attack as early as possible', why: 'An early queen attack just loses time to developing moves.' },
  { ids: ['worst-piece', 'improve'], text: 'Make a waiting pawn move on the wing', why: 'Pawn moves cannot be taken back; improve a piece first.' },
  { ids: ['passer', 'trade-down', 'king-active'], text: 'Open the position and race for the enemy king', why: 'Only start a race when your pieces are ready.' },
];
