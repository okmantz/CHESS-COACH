// The repertoire drill: a session that walks through the variations of YOUR openings (Vienna, Dragon, King's Indian ...),
// interleaved, due ones first. You play your side from memory; the opponent plays the variation being drilled (or, in
// "Surprise me", picks any reply the course knows, weighted toward the ones you know least).
//
// The screen uses the same board + coach-panel layout as every other learn player, so css/stable.css keeps the board
// fixed: only the coach panel scrolls.
import { Chess } from '../../vendor/chess.js';
import { coachPanel } from '../coachpanel.js';
import { withTimeout } from '../safeengine.js';
import { freeCaptures } from '../moveidea.js';
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { Board } from '../board.js';
import { buildTree, isLearnerPly } from '../data/openings.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe } from '../chessutil.js';
import { fmtEval } from '../analysis.js';
import { judgeMove } from '../judge.js';
import { sanOf } from '../coach.js';
import { whyShort as positionalWhy } from '../ideas.js';
import { play as sfx, playForMove } from '../sound.js';
import { playChip, revealBelow } from '../playout.js';
import { outcomeOf } from './stageplan.js';
import { whyMove } from '../visual.js';
import { whyCard } from '../whyui.js';
import { normLines } from '../pvutil.js';
import { povWin } from '../evalmath.js';
import { buildQueue, keysOf, recordAttempt, statOf, MAX_BOX, drillStreak, lineState } from '../myrep.js';
import { trackPlan } from '../plan.js';
import { recordMiss, noteTraining } from '../adapt.js';

const treeCache = new Map();
const treeOf = (course) => { if (!treeCache.has(course.id)) treeCache.set(course.id, buildTree(course)); return treeCache.get(course.id); };

/** Course-level progress (the Learn > Openings bars) also moves when you drill here. */
function recordCourse(courseId, li, clean) {
  store.update((s) => { const c = s.lessons.openings[courseId] || (s.lessons.openings[courseId] = { lines: {} }); const l = c.lines[li] || (c.lines[li] = { n: 0, ok: 0 }); l.n++; if (clean) l.ok++; l.last = Date.now(); });
}

export const MODE_INFO = {
  due: { name: 'Due today', blurb: 'Lines that are due for review, plus a few new ones.' },
  new: { name: 'New lines', blurb: 'Lines you have not seen yet. The move is shown, you play it.' },
  weak: { name: 'Weak spots', blurb: 'Your shakiest lines first, due or not.' },
  all: { name: 'Everything', blurb: 'Every line of the openings you picked, weakest first.' },
  repeat: { name: 'On repeat', blurb: 'Each line again and again, until the moves are automatic.' },
  surprise: { name: 'Surprise me', blurb: 'The opponent can play any reply: like a real game.' },
};

/**
 * @param opts {mode, ids, limit, back}
 * @returns teardown
 */
export function repertoireDrill(root, ctx, opts = {}) {
  const mode = MODE_INFO[opts.mode] ? opts.mode : 'due';
  const settings = store.get().settings;
  const limit = opts.limit || (opts.only ? 60 : mode === 'surprise' ? 8 : mode === 'repeat' ? 5 : 12);
  let queue = buildQueue({ mode, ids: opts.ids || null, limit, only: opts.only || null, reps: opts.reps || 3 });
  let alive = true, qi = 0, chess = new Chess(), node = null, tree = null, item = null;
  let mistakes = 0, hints = 0, guided = false, locked = true, finished = false, hintLevel = 0, retrying = false, wrongHere = 0;
  const results = [];          // {course, li, outcome}
  const retries = [];
  let leafLines = [];
  let turnToken = 0, coach = null;

  const board = new Board(h('div'), { orientation: 'w', coords: settings.coords, legalDots: settings.legalDots, animate: settings.animations, autoQueen: true, interactive: true,
    canSelect: (sq) => !locked && !finished && chess.get(sq) && chess.get(sq).color === chess.turn(),
    legalTargets: (sq) => legalTargetsFor(chess, sq), onMove: (m) => userMove(m) });
  const stat = h('div.small.muted.stat-line');
  const title = h('div.row.between.nowrapr', h('b.var-name', ''), h('span.tag.accent', ''));
  const say = h('div'), after = h('div'), ctrl = h('div.row');
  const progressTag = h('span.tag', '');
  const boardCol = h('div.board-col', h('div.board-box', board.el), stat);

  const exit = () => { alive = false; opts.back && opts.back(); };
  document.body.classList.add('in-learn');
  root.replaceChildren(
    h('div.row.between.learn-top', h('button.back', { onclick: exit }, icon('left', 16), 'Repertoire'), progressTag),
    h('div.game-layout.learn-layout', boardCol,
      h('div.side-col', h('div.card', title, say), after, h('div.learn-actions', ctrl))));

  const bubble = (content, kind = '') => { if (!content) return null; const b = h('div.say', { class: kind }, content); say.prepend(b); while (say.children.length > 4) say.lastChild.remove(); revealBelow(b); return b; };
  const moveLabel = (n) => `${Math.ceil(n.ply / 2)}${n.ply % 2 ? '.' : '…'} ${n.san}`;
  const show = (mv, anim = true) => board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: anim && mv ? [{ from: mv.from, to: mv.to }] : false, check: checkSquare(chess) });
  const playSan = (san) => { const m = chess.move(san); playForMove(m, chess.inCheck()); show(m); return m; };

  /* ------------------------------------------------------------ one line */
  function begin() {
    if (!alive) return;
    if (qi >= queue.length) return summary();
    item = queue[qi]; const course = item.course;
    tree = treeOf(course); node = tree; chess = new Chess();
    mistakes = 0; hints = 0; hintLevel = 0; wrongHere = 0; finished = false; leafLines = [];
    const st = item.state;
    guided = !opts.drillOnly && !item.retry && (mode === 'new' || (mode !== 'surprise' && st === 'new'));
    retrying = !!item.retry;
    board.flip(course.side); board.clearOverlays(); show(null, false);
    say.replaceChildren(); after.replaceChildren();
    const line = course.lines[item.li];
    title.firstChild.textContent = mode === 'surprise' ? course.name : `${course.name}: ${line.name}`;
    title.lastChild.textContent = guided ? 'New' : item.recall ? 'From memory' : item.of ? `Rep ${item.rep} of ${item.of}` : mode === 'surprise' ? 'Surprise' : retrying ? 'Again' : st === 'due' ? 'Due' : 'Drill';
    progressTag.textContent = `${Math.min(qi + 1, queue.length)} of ${queue.length}`;
    bubble(guided
      ? `New line. Follow the arrow for each of your moves: I show the move, you play it, and I explain the idea. Then you play it once from memory, and I ask again tomorrow.`
      : item.recall ? 'Now from memory. You just walked through this line: play your side again without the arrows.'
      : item.of && item.rep > 1 ? `Rep ${item.rep} of ${item.of}. Same line again: the more you repeat it, the faster the moves come.`
      : mode === 'surprise'
        ? `You are ${course.side === 'w' ? 'White' : 'Black'} in the ${course.name}. Your opponent can play any reply from the course. Play your repertoire moves from memory.`
        : retrying ? 'Once more, from memory. Look at what the opponent threatens, then recall your move.' : `${course.side === 'w' ? 'You are White.' : 'You are Black.'} Play your side of this variation from memory.`);
    ctrl.replaceChildren(
      h('button.btn', { onclick: () => hint() }, icon('bulb', 16), 'Hint'),
      h('button.btn', { onclick: () => reveal() }, icon('eye', 16), 'Show move'),
      h('button.btn', { onclick: () => openCoach() }, icon('graduation', 16), 'Ask the coach'),
      h('button.btn', { onclick: () => skip() }, icon('right', 16), 'Skip'));
    advance();
  }

  function statLine() {
    const course = item.course;
    const t = statOf(course.id, item.key);
    const box = t ? t.box : 0;
    stat.textContent = guided ? 'Guided: follow the arrow' : `${mistakes ? mistakes + ' slip' + (mistakes === 1 ? '' : 's') + ' · ' : ''}${mode === 'surprise' ? 'Any reply possible' : `Strength ${'●'.repeat(box)}${'○'.repeat(MAX_BOX - box)}`}`;
  }

  function oppChoice() {
    const ch = node.children;
    if (mode === 'surprise') {
      const { keys } = keysOf(item.course);
      const w = ch.map((c) => 1 + c.lineIds.reduce((a, li) => { const t = statOf(item.course.id, keys[li]); return a + (MAX_BOX - (t ? t.box : 0)) / MAX_BOX; }, 0) / Math.max(1, c.lineIds.length) * 3);
      let r = Math.random() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < ch.length; i++) { r -= w[i]; if (r <= 0) return ch[i]; }
      return ch[ch.length - 1];
    }
    return ch.find((x) => x.lineIds.includes(item.li)) || ch[0];
  }

  /**
   * "Why is this the move?": asks the engine about the position, ranks the repertoire move among the alternatives (honestly: if it is
   * not the engine's first choice it says so and by how much) and explains what the move does on the board and what it answers.
   */
  function whyChip(fen, san) {
    const host = h('div.mt-s');
    const btn = h('button.btn.small', { type: 'button', onclick: async () => {
      btn.disabled = true; btn.replaceChildren('Asking the engine…');
      try {
        const card = await explainMove(fen, san);
        if (!alive) return;
        host.replaceChildren(card || h('div.small.muted', 'No explanation available for this move.'));
      } catch (er) { if (alive) host.replaceChildren(h('div.small.muted', 'The engine is not available right now.')); }
      revealBelow(host);
    } }, icon('bulb', 14), 'Why this move?');
    host.append(btn);
    return host;
  }
  async function explainMove(fen, san) {
    const e = await withTimeout(ctx.engine(), 20000, 'Loading the engine');
    const mv = new Chess(fen).move(san);
    const uci = uciOf(mv);
    const color = fen.split(' ')[1];
    const r = await withTimeout(e.go({ fen, depth: 15, movetime: 1800, multipv: 4 }), 12000);
    let lines = r.lines.slice();
    if (!lines.some((l) => l.pv[0] === uci)) { const x = await withTimeout(e.go({ fen, depth: 15, movetime: 1200, multipv: 1, searchmoves: [uci] }), 10000); if (x.lines[0]) lines.push(x.lines[0]); }
    lines.sort((a, b) => povWin(b.white, color) - povWin(a.white, color));
    const mine = lines.find((l) => l.pv[0] === uci);
    const w = whyMove({ fen, uci, pv: mine ? mine.pv : [uci], lines: normLines(lines, 5), idx: 0, rootColor: color, viewer: color });
    return whyCard(w, { showLegend: false });
  }

  function advance() {
    if (!alive) return;
    statLine();
    if (!node.children.length) return complete();
    if (isLearnerPly(item.course, node.ply + 1)) {
      locked = false; board.setInteractive(true);
      if (guided) {
        const want = node.children[0];
        const m = new Chess(chess.fen()).move(want.san);
        board.setArrows([{ from: m.from, to: m.to, color: '#5fc88f', opacity: 0.9 }]);
        bubble(h('div', 'Play ', h('b', want.san), want.note ? `: ${want.note}` : '.', whyChip(chess.fen(), want.san)), 'good');
      }
      return;
    }
    locked = true; board.setInteractive(false);
    const my = ++turnToken;
    setTimeout(() => {
      if (!alive || my !== turnToken) return; // skipped to another line meanwhile
      const c = oppChoice();
      const fenBefore = chess.fen();
      try { playSan(c.san); } catch (e) { console.warn(e); return complete(); }
      node = c;
      bubble(oppNote(c, fenBefore));
      advance();
    }, 420);
  }

  /** The opponent's book move, with a way to ask why: and if they left something hanging, why they did not take it. */
  function oppNote(c, fenBefore) {
    const uci = (() => { try { const m = new Chess(fenBefore).move(c.san); return m.from + m.to + (m.promotion || ''); } catch (e) { return null; } })();
    const free = uci ? freeCaptures(fenBefore, { exclude: [uci] })[0] : null;
    const ply = chess.history().length - 1;
    return h('div', `They play ${moveLabel(c)}${c.note ? `: ${c.note}` : '.'}`,
      h('div.row.tight.mt-s',
        h('button.chip', { type: 'button', onclick: () => openCoach(ply) }, `Why ${c.san}?`),
        free ? h('button.chip', { type: 'button', onclick: () => openCoach(ply, free.uci) }, `Why not ${free.san}?`) : null));
  }
  /** Explore the line so far with the coach (the drill waits and carries on where it was when the panel closes). */
  function openCoach(ply = null, whyNotUci = null) {
    if (!alive || !item) return;
    if (coach) { coach.close(true); coach = null; }
    const moves = chess.history({ verbose: true });
    turnToken++; // a pending opponent reply or engine check waits until the panel closes
    locked = true;
    after.replaceChildren();
    coach = coachPanel({ ctx, board, host: after, startFen: new Chess().fen(), moves, side: item.course.side, focusIndex: ply == null ? Math.max(0, moves.length - 1) : ply, whyNotUci, title: 'Ask about this line',
      onClose: () => { coach = null; if (!alive) return; show(moves[moves.length - 1] || null, false); if (finished) { board.setInteractive(false); return; } locked = false; advance(); } });
  }

  async function userMove(m) {
    if (locked || finished) return false;
    const want = node.children[0];
    const probe = new Chess(chess.fen()); let mv;
    try { mv = probe.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    if (mv.san === want.san) {
      const fenBefore = chess.fen();
      chess.move(mv.san); playForMove(mv, chess.inCheck()); show(mv, false); board.clearOverlays(); node = want; hintLevel = 0; wrongHere = 0;
      bubble(h('div', `${moveLabel(want)} ✓${want.note ? ' ' + want.note : ''}`, whyChip(fenBefore, want.san)), 'good');
      advance(); return true;
    }
    if (probe.isCheckmate()) {
      chess.move(mv.san); playForMove(mv, true); show(mv, false); board.clearOverlays(); finished = true; locked = true; board.setInteractive(false); sfx('win');
      bubble(h('div', h('b', `${mv.san} is checkmate!`), ` Better than ${want.san}: always look for mate first. Your repertoire plays ${want.san} only when mate is not on.`), 'good');
      leafLines = node.lineIds.length ? node.lineIds : [item.li];
      return finish();
    }
    // a different move: say honestly whether it is bad, or just not the one this repertoire plays
    locked = true; board.setPosition(chess.fen(), { animate: false, check: checkSquare(chess) });
    wrongHere++;
    const box = h('div', h('b', `${mv.san} is not your repertoire move.`), ' Checking it with the engine…');
    const b = h('div.say', box); say.prepend(b); revealBelow(b);
    const myTurn = turnToken, myItem = item;
    const verdict = guided ? null : await engineVerdict(mv, want);
    if (!alive || myTurn !== turnToken || myItem !== item) return false; // skipped meanwhile
    if (verdict && verdict.fine) { b.className = 'say'; } else { mistakes++; board.shake(); sfx('bad'); b.className = 'say bad'; }
    statLine();
    // drill training: the first miss does not give the answer away
    const hideAnswer = opts.drillOnly && wrongHere < 2;
    box.replaceChildren(...(hideAnswer ? [h('b', `${mv.san} is not the move.`), ' Think again: what is your setup here, and what are they threatening?']
      : [...(verdict ? verdict.nodes : [h('b', `${mv.san} is not your repertoire move.`)]),
        h('div.small.mt-s', 'You play ', h('b', want.san), want.note ? `: ${want.note}` : ' here.'),
        h('div.row.tight.mt-s', playChip(`Play ${want.san}`, () => playSuggested(want.san)))]));
    if (verdict && !verdict.fine) recordMiss({ source: 'opening', fen: chess.fen(), best: uciOf(new Chess(chess.fen()).move(want.san)), played: uciOf(mv), san: mv.san, bestSan: want.san, phase: 'opening' });
    locked = false; board.setArrows([]);
    if (wrongHere >= 3) reveal();
    return false;
  }

  /** One search for both moves. "fine" = the move you played is sound too, so it costs you nothing, but the line still wants the course move. */
  async function engineVerdict(mv, want) {
    try {
      const e = await withTimeout(ctx.engine(), 20000, 'Loading the engine'); if (!alive) return null;
      const base = chess.fen(); const after = new Chess(base); after.move(mv.san);
      if (!engineSafe(base) || !engineSafe(after.fen())) return null;
      const j = await withTimeout(judgeMove(e, base, uciOf(mv), { depth: 13, movetime: 1400, verify: false }), 10000);
      const ev = fmtEval(j.playedEval), bestSan = j.best ? sanOf(base, j.best) : null;
      const why = j.best ? positionalWhy(base, j.best) : '';
      if (j.loss <= 12) return { fine: true, nodes: [h('b', `${mv.san} is a sound move too (${ev}).`), ' It is not counted against you, but this line needs the repertoire move so you stay in your preparation.'] };
      if (j.loss <= 45) return { fine: false, nodes: [h('b', `${mv.san} is playable (${ev}) but gives up some of your edge.`), bestSan && bestSan !== want.san ? ` The engine prefers ${bestSan}${why ? `: ${why}` : ''}.` : ''] };
      return { fine: false, nodes: [h('b', `${mv.san} is a mistake here (${ev}).`), bestSan ? ` The engine's choice is ${bestSan}${why ? `: ${why}` : ''}.` : ''] };
    } catch (er) { return null; }
  }

  function hint() {
    if (locked || finished || !node.children.length) return;
    hintLevel++; hints++;
    const want = node.children[0];
    const m = new Chess(chess.fen()).move(want.san);
    if (hintLevel === 1) {
      board.setHint([m.from]);
      bubble(`Think: which piece do you want to move here, and why? (Hint: the piece on ${m.from}.)`);
    } else {
      board.setHint([m.from]); board.setArrows([{ from: m.from, to: m.to, color: '#62b8ff', opacity: 0.85 }]);
      bubble(h('div', 'Your repertoire plays ', h('b', want.san), want.note ? `: ${want.note}` : '.', h('div.row.tight.mt-s', playChip(`Play ${want.san}`, () => playSuggested(want.san)))));
    }
    statLine();
  }
  function reveal() {
    if (locked || finished || !node.children.length) return;
    hints += 2; mistakes++;
    const want = node.children[0]; const m = new Chess(chess.fen()).move(want.san);
    board.setArrows([{ from: m.from, to: m.to, color: '#5fc88f', opacity: 0.9 }]);
    bubble(h('div', 'The move is ', h('b', want.san), `.${want.note ? ' ' + want.note : ''}`, h('div.row.tight.mt-s', playChip(`Play ${want.san}`, () => playSuggested(want.san)))));
    statLine();
  }
  function playSuggested(san) {
    if (locked || finished) return;
    const want = node.children[0];
    if (!want || want.san !== san) return;
    let m; try { m = new Chess(chess.fen()).move(san); } catch (e) { return; }
    board.setArrows([]); board.setHint([]);
    userMove({ from: m.from, to: m.to, promotion: m.promotion });
  }
  function skip() {
    turnToken++;
    if (coach) { coach.close(true); coach = null; }
    if (finished) { qi++; return begin(); }
    results.push({ course: item.course, li: item.li, outcome: 'skipped' });
    qi++; begin();
  }

  /* ------------------------------------------------------------ results */
  function complete() {
    finished = true; locked = true; board.setInteractive(false);
    leafLines = node.lineIds.length ? node.lineIds : [item.li];
    finish();
  }
  function finish() {
    finished = true;
    const course = item.course;
    const clean = !guided && mistakes === 0 && hints === 0;
    const outcome = guided ? 'study' : clean ? 'clean' : 'slips';
    const lines = mode === 'surprise' ? leafLines : [...new Set([item.li, ...leafLines])];
    const { keys } = keysOf(course);
    if (!retrying) {
      for (const li of lines) { recordAttempt(course.id, keys[li], outcome); recordCourse(course.id, li, clean); }
      if (outcome !== 'study') { store.observe({ skill: 'openings', level: 1300, score: clean ? 1 : 0, weight: 0.5 }); store.tick('lesson'); }
      store.logActivity('lessons');
      trackPlan({ kind: 'rep' });
      noteTraining('opening');
      results.push({ course, li: item.li, outcome, name: mode === 'surprise' ? course.lines[leafLines[0]].name : course.lines[item.li].name });
      if (outcome === 'slips' && !item.retry && !item.of) retries.push({ ...item, retry: true, state: 'due' });
    }
    sfx(clean ? 'win' : 'good');
    const out = outcomeOf(course.lines[leafLines[0]].plan);
    const t = statOf(course.id, keys[lines[0]]);
    const next = t && !retrying ? (t.due - Date.now() < 3600000 ? 'again in a few minutes' : `again in ${Math.max(1, Math.round((t.due - Date.now()) / 86400000))} day${Math.round((t.due - Date.now()) / 86400000) === 1 ? '' : 's'}`) : '';
    // a line you were just shown is played once more from memory straight away: that is what makes it stick
    if (guided && !retrying) queue.splice(qi + 1, 0, { ...item, retry: true, recall: true, state: 'learning' });
    bubble(guided ? `That is the whole line. Next, play it once from memory, then I will ask again ${next ? next.replace(/^again /, '') : 'tomorrow'}.`
      : clean ? `Clean: every move from memory${next ? `, so I will ask ${next}` : ''}.`
        : `Line finished with ${mistakes} slip${mistakes === 1 ? '' : 's'}${hints ? ' and some help' : ''}. ${retrying ? '' : 'You will get it again at the end of this session.'}`, clean || guided ? 'good' : '');
    if (out) bubble(out);
    stat.textContent = guided ? 'Line studied' : clean ? 'Clean' : `${mistakes} slip${mistakes === 1 ? '' : 's'}`;
    const last = qi + 1 >= queue.length && !retries.length;
    ctrl.replaceChildren(
      h('button.btn.primary.grow', { onclick: () => { qi++; if (qi >= queue.length && retries.length) queue = queue.concat(retries.splice(0)); begin(); } }, icon('right', 16), last ? 'See results' : 'Next line'),
      h('a.btn', { href: `#/learn/openings/${course.id}?start=learn&line=${lines[0]}`, onclick: () => { alive = false; } }, icon('book', 16), 'Study this line'));
    return true;
  }

  function summary() {
    stat.textContent = '';
    board.clearOverlays(); board.setInteractive(false);
    const clean = results.filter((r) => r.outcome === 'clean').length, slips = results.filter((r) => r.outcome === 'slips'), study = results.filter((r) => r.outcome === 'study').length;
    const sd = drillStreak();
    const byCourse = new Map();
    for (const r of results) { const x = byCourse.get(r.course.id) || { course: r.course, clean: 0, slips: 0, study: 0 }; if (r.outcome === 'clean') x.clean++; else if (r.outcome === 'slips') x.slips++; else if (r.outcome === 'study') x.study++; byCourse.set(r.course.id, x); }
    say.replaceChildren(); title.firstChild.textContent = 'Session complete'; title.lastChild.textContent = `${results.length} lines`;
    progressTag.textContent = 'Done';
    after.replaceChildren(h('div.card',
      h('div.row.tight', h('span.tag.good', `${clean} clean`), slips.length ? h('span.tag.warn', `${slips.length} with slips`) : null, study ? h('span.tag', `${study} new`) : null, sd.streak ? h('span.tag.accent', `🔥 ${sd.streak}-day streak`) : null),
      ...[...byCourse.values()].map((x) => h('div.row.between.small.mt-s', h('span', x.course.name), h('span.muted', `${x.clean} clean${x.slips ? ` · ${x.slips} slips` : ''}${x.study ? ` · ${x.study} new` : ''}`))),
      slips.length ? h('div.small.muted.mt-s', 'Lines with slips come back sooner. Use “Study this line” if you keep forgetting one.') : clean ? h('div.small.muted.mt-s', 'Every line was recalled from memory. The spaced reviews will keep it sharp.') : h('div.small.muted.mt-s', 'You have seen these lines now. Tomorrow I will ask for them from memory.')));
    bubble(clean === results.length && results.length ? 'Perfect session.' : study && !clean && !slips.length ? 'New lines studied. A few minutes a day beats one long session a week.' : 'Session done. Short sessions every day beat long ones once a week.', clean === results.length && results.length ? 'good' : '');
    sfx('win');
    ctrl.replaceChildren(
      opts.next ? h('button.btn.primary.grow', { onclick: () => { alive = false; opts.next.run(); } }, icon('right', 16), opts.next.label) : null,
      h('button.btn' + (opts.next ? '' : '.primary.grow'), { onclick: () => { alive = false; opts.again ? opts.again(mode) : exit(); } }, icon('repeat', 16), opts.next ? 'Drill again' : 'Keep going'),
      h('button.btn', { onclick: exit }, 'Done'));
  }

  if (!queue.length) {
    document.body.classList.remove('in-learn');
    root.replaceChildren(h('div.card.center', h('h3', mode === 'new' ? 'No new lines left' : 'Nothing due right now'),
      h('p.muted', 'You are all caught up. Try Surprise me to test yourself against any reply, or add another opening.'),
      h('div.row', { style: { justifyContent: 'center' } }, h('button.btn.primary', { onclick: () => opts.again && opts.again('surprise') }, 'Surprise me'), h('button.btn', { onclick: exit }, 'Back'))));
    return () => { alive = false; board.destroy(); };
  }
  begin();
  return () => { alive = false; if (coach) coach.close(true); board.destroy(); document.body.classList.remove('in-learn'); };
}
export { lineState };
