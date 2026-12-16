// Opening → Middlegame (Train > #/train/lines).
//   1. Drill one of your variations from move 1.
//   2. From where the book ends, every turn is a decision: list candidates → follow each one to the position it leads to →
//      judge that position yourself → choose → see the engine's verdict and WHY → the game carries on with the best reply.
// "Next position" is always one tap away. Explanations come from js/positional.js; the engine decides what is best.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, toast } from '../ui.js';
import { Board } from '../board.js';
import { legalTargetsFor, checkSquare, engineSafe, uciOf } from '../chessutil.js';
import { withTimeout } from '../safeengine.js';
import { abandonEngineWork } from '../engine-host.js';
import { pvToSan } from '../coach.js';
import { passFen } from '../talklogic.js';
import { threatIsReal } from '../thinking.js';
import { planFor, positionScan, moveIdeas } from '../ideas.js';
import { compareCandidates, diagnose, moveKind, sanFor } from '../calclogic.js';
import { judgeMoves, evaluateMove, judgeWords, readFits, GRADE_WORDS } from '../deepjudge.js';
import { logSkill, addRetry, gradeRetry, dueRetries } from '../weakness.js';
import { recordMiss, result, noteTraining } from '../adapt.js';
import { recordAttempt, keysOf } from '../myrep.js';
import { courseById } from '../data/openings.js';
import { play as sfx, playForMove } from '../sound.js';
import { coachPanel } from '../coachpanel.js';
import { fenAfter, lineStory, captionOf, whyWorse, positionChanges, threatsOf, readOf, READ_WORDS } from '../positional.js';
import { LENGTHS, OPENING_MODES, POOLS, blankLines, startingCourses, allCourses, poolOf, nextLine, sansOf } from '../linesplan.js';

const GREEN = '#3fbf7f', BLUE = '#4aa3ff', RED = '#ff5d5d', AMBER = '#e0a13a';
const SIDE = { w: 'White', b: 'Black' };
const MAX_CANDIDATES = 4;
const move = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const arrow = (u, color, opacity = 0.85) => ({ from: u.slice(0, 2), to: u.slice(2, 4), color, opacity });
const saved = () => { const d = blankLines(), s = store.get().deepLines || {}; return { ...d, ...s, opts: { ...d.opts, ...(s.opts || {}) }, stats: { ...d.stats, ...(s.stats || {}) } }; };
const save = (fn) => store.update((s) => { s.deepLines = saved(); fn(s.deepLines, s); });
const myRetries = () => dueRetries(store.get()).filter((x) => x.source === 'lines');

export function linesTrainer(root, ctx, { back } = {}) {
  let teardown = () => {};
  const leave = () => { teardown(); document.body.classList.remove('in-learn'); if (typeof back === 'function') back(); else location.hash = '#/train'; };

  /* ================================================================ setup */
  function home() {
    teardown(); teardown = () => {};
    document.body.classList.remove('in-learn');
    const data = saved(), o = data.opts, st = data.stats;
    const courses = startingCourses(o.courses);
    const due = myRetries().length;
    const set = (fn) => { save((d) => fn(d.opts)); home(); };
    const ids = courses.map((c) => c.id);
    const chips = (list, current, pick) => h('div.chips.mt-s', list.map(([id, label]) => h('button.chip', { type: 'button', class: id === current ? 'active' : '', onclick: () => pick(id) }, label)));
    const courseRow = (c) => {
      const { keys } = keysOf(c);
      const select = h('select.dl-select', { 'aria-label': `Variation for ${c.name}`, onchange: (e) => set((x) => { x.pick = { ...x.pick }; if (e.target.value) x.pick[c.id] = e.target.value; else delete x.pick[c.id]; }) },
        h('option', { value: '' }, `Rotate ${poolOf(c, o.pool).length} variations`),
        ...c.lines.map((l, i) => h('option', { value: keys[i] }, l.name)));
      select.value = o.pick[c.id] || '';
      return h('div.dl-course',
        h('div.row.between.nowrapr', h('b', c.name), h('span.xs.muted', `You play ${SIDE[c.side]}`),
          courses.length > 1 ? h('button.chip', { type: 'button', 'aria-label': `Remove ${c.name}`, onclick: () => set((x) => { x.courses = ids.filter((i) => i !== c.id); }) }, '✕') : null),
        select);
    };
    const adder = h('select.dl-select', { 'aria-label': 'Add an opening', onchange: (e) => { if (e.target.value) set((x) => { x.courses = [...ids, e.target.value]; }); } },
      h('option', { value: '' }, '+ Add an opening…'),
      ...['w', 'b'].map((side) => h('optgroup', { label: `You play ${SIDE[side]}` }, allCourses().filter((c) => c.side === side && !ids.includes(c.id)).map((c) => h('option', { value: c.id }, c.name)))));
    const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
    root.replaceChildren(
      h('button.back', { onclick: leave }, icon('left', 16), 'Train'),
      h('h1', 'Opening → Middlegame'),
      h('p.muted', 'Drill your line, then keep going. On every middlegame turn you list candidates, follow each one to the position it creates, and choose.'),
      h('div.card', h('b', 'Your openings'), ...courses.map(courseRow), adder,
        h('div.mt', h('b', 'Variations')), chips(POOLS, o.pool, (id) => set((x) => { x.pool = id; })),
        h('div.mt', h('b', 'The opening part')), chips(OPENING_MODES, o.mode, (id) => set((x) => { x.mode = id; })),
        h('div.xs.muted.mt-s', OPENING_MODES.find((m) => m[0] === o.mode)[2]),
        h('div.mt', h('b', 'Middlegame decisions per position')), chips(LENGTHS.map((n) => [n, String(n)]), o.length, (n) => set((x) => { x.length = n; })),
        h('label.dl-check.mt', h('input', { type: 'checkbox', checked: o.findReply ? true : null, onchange: (e) => set((x) => { x.findReply = e.target.checked; }) }), h('span', 'Make me find their best reply before the line is shown')),
        h('button.btn.primary.block.big.mt', { type: 'button', onclick: () => run({}) }, icon('play', 18), 'Start')),
      due ? h('div.card', h('b', `${due} position${due === 1 ? '' : 's'} you missed here ${due === 1 ? 'is' : 'are'} due`), h('button.btn.block.mt-s', { type: 'button', onclick: () => run({ retry: true }) }, icon('repeat', 16), 'Replay them')) : null,
      st.decisions ? h('div.card', h('b', 'Your middlegame so far'),
        h('ul.plain.small',
          h('li', `${st.decisions} decisions. Best move chosen: ${pct(st.best, st.decisions)}.`),
          h('li', `Best move was on your candidate list: ${pct(st.listed, st.decisions)}.`),
          h('li', `You judged the resulting position correctly: ${pct(st.readsRight, st.reads)}.`),
          st.replies ? h('li', `You found their best reply: ${pct(st.repliesRight, st.replies)}.`) : null)) : null,
      h('div.card.small', h('b', 'How to get the most from it'), h('ol',
        h('li', 'Before you list a move, open "Their threat" only after you have guessed it.'),
        h('li', 'Put one quiet move on your list every time: a piece that improves, or a move that stops their idea.'),
        h('li', 'At the end of each line, look at the king, the worst piece and the pawns before you judge it.'))));
    window.scrollTo && window.scrollTo(0, 0);
  }

  function run(opts) {
    teardown();
    root.replaceChildren();
    teardown = session(opts);
  }

  /* ================================================================ a session */
  function session({ retry = false }) {
    const set = store.get().settings;
    let alive = true, token = 0, accept = null, held = null, coach = null, redraw = () => {};
    let item = null, startFen = null, game = null, me = 'w', book = [], ply = 0, slips = 0, wrongHere = 0;
    let decision = 0, limit = saved().opts.length, past = [], info = null, last = null, tally = { n: 0, best: 0 };
    const usedRetries = new Set();
    let cands = [], rows = null, stories = [], at = 0, seenTo = [], seen = [], reads = [], guessed = [], replies = [];

    const board = new Board(h('div'), { coords: set.coords, legalDots: set.legalDots, animate: set.animations, autoQueen: true, interactive: false,
      canSelect: (sq) => !!accept && !!accept.chess.get(sq) && accept.chess.get(sq).color === accept.chess.turn(),
      legalTargets: (sq) => legalTargetsFor(accept.chess, sq),
      onMove: (m) => { if (!accept) return false; let mv; try { mv = new Chess(accept.chess.fen()).move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; } return accept.fn(mv); } });
    const tag = h('span.tag.accent'), status = h('div.small.muted.stat-line'), panel = h('div.pg-panel'), actions = h('div.learn-actions');
    document.body.classList.add('in-learn');
    root.append(
      h('div.row.between.learn-top',
        h('button.back', { type: 'button', onclick: () => home() }, icon('left', 16), 'Setup'), tag,
        h('button.btn.small', { type: 'button', onclick: () => newPosition() }, 'Next position', icon('right', 14))),
      h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), status), h('div.side-col', panel, actions)));

    const show = (...kids) => { closeCoach(); panel.replaceChildren(...kids.filter(Boolean)); if (panel.parentElement) panel.parentElement.scrollTop = 0; };
    const bar = (...kids) => actions.replaceChildren(h('div.row.pg-actions', ...kids.filter(Boolean)));
    const btn = (label, fn, cls = '', ic = null) => h('button.btn' + cls, { type: 'button', onclick: fn }, ic ? icon(ic, 16) : null, label);
    const spinner = (t) => h('div.row', h('span.spinner'), h('span.muted', t));
    const head = (eyebrow, title) => h('div', h('div.eyebrow', eyebrow), h('h3.m0', title));
    const live = (my) => alive && my === token;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const engine = () => withTimeout(ctx.engine(), 25000, 'Loading the engine');
    const listen = (fen, fn) => { accept = { chess: new Chess(fen), fn }; board.setInteractive(true); };
    const deaf = () => { accept = null; held = null; board.setInteractive(false); };
    // closing the coach gives the board back to the screen underneath
    const closeCoach = () => {
      if (!coach) return false;
      try { coach.close(true); } catch (e) { /* closed */ }
      coach = null;
      if (held) { accept = held; held = null; board.setInteractive(true); }
      return true;
    };
    const draw = (fen, uci = null, animate = false) => {
      board.clearOverlays();
      board.setPosition(fen, { lastMove: uci ? move(uci) : null, animate: animate && uci ? [move(uci)] : false, check: checkSquare(new Chess(fen)) });
    };
    const moveNo = (fen, san) => `${fen.split(' ')[5]}${fen.split(' ')[1] === 'w' ? '.' : '…'} ${san}`;
    function trail() {
      const sans = game.history();
      const black = startFen.split(' ')[1] === 'b', first = +startFen.split(' ')[5] || 1;
      const out = sans.map((s, i) => { const p = i + (black ? 1 : 0); return `${p % 2 === 0 ? `${first + p / 2}. ` : i === 0 ? `${first}… ` : ''}${s}`; });
      status.textContent = out.length ? out.slice(-6).join(' ') : `${SIDE[me]} to play`;
    }
    /** The last move's label, with its explanation filled in after the piece has finished moving. */
    function lastNote() {
      if (!last) return null;
      const l = last, text = h('span', ` ${l.note || ''}`);
      if (!l.note && l.make) setTimeout(() => { if (!alive) return; l.note = l.make(); delete l.make; text.textContent = ` ${l.note}`; }, 260);
      return h('p.small', h('b', l.label), text);
    }
    function playOn(uci) {
      const mv = game.move(move(uci));
      playForMove(mv, game.inCheck());
      draw(game.fen(), uci, true);
      trail();
      return mv;
    }
    function askCoach(extra = {}) {
      if (coach) return;
      const host = h('div'); panel.append(host);
      held = accept; accept = null;
      coach = coachPanel({ ctx, board, host, startFen, moves: game.history({ verbose: true }), side: me, title: 'Ask the coach', ...extra,
        onClose: () => { coach = null; host.remove(); if (held) { accept = held; held = null; } redraw(); } });
      host.scrollIntoView && host.scrollIntoView({ block: 'nearest' });
    }
    const coachBtn = () => btn('Ask the coach', () => askCoach(), '', 'graduation');
    function reset() {
      token++; deaf(); closeCoach(); abandonEngineWork();
      board.setHint([]); board.clearOverlays();
    }

    /* ------------------------------------------------------------ choosing the position */
    function newPosition() {
      if (!alive) return;
      reset();
      past = []; decision = 0; limit = saved().opts.length; last = null; tally = { n: 0, best: 0 }; slips = 0; wrongHere = 0; ply = 0; book = []; info = null;
      if (retry) {
        const due = myRetries().find((x) => !usedRetries.has(x.fen));
        if (!due) return finished('No more missed positions are due', 'They come back on a spaced schedule until you have solved each one several times.');
        usedRetries.add(due.fen);
        item = null; startFen = due.fen; game = new Chess(startFen); me = game.turn(); limit = 1;
        board.flip(me); draw(startFen); trail();
        return decide();
      }
      const data = saved(), o = data.opts;
      const courses = startingCourses(o.courses);
      const bags = { ...data.bags };
      item = nextLine(courses, { pool: o.pool, pick: o.pick, bags, last: data.last });
      save((d) => { d.bags = bags; d.last = item.course.id; });
      me = item.course.side; game = new Chess(); startFen = game.fen(); book = sansOf(item.course, item.li);
      board.flip(me); draw(startFen); trail();
      if (o.mode === 'skip') return skipOpening();
      return openingTurn();
    }

    /* ------------------------------------------------------------ 1. the opening */
    const line = () => item.course.lines[item.li];
    function openingTurn() {
      if (!alive) return;
      redraw = openingTurn;
      if (ply >= book.length) return openingDone(true);
      const my = token;
      const guided = saved().opts.mode === 'guided';
      const want = book[ply];
      const mine = game.turn() === me;
      tag.textContent = 'Opening';
      const note = lastNote();
      show(h('div.card', head(`${item.course.name} · you are ${SIDE[me]}`, line().name), note,
        h('p.small.muted', mine ? (guided ? `Play ${want.san}.${want.note ? ` ${want.note}` : ''}` : 'Play your move from memory.') : 'Their move…')));
      bar(mine ? btn('Show move', () => { slips++; hintMove(want.san); toast(`${want.san}${want.note ? `: ${want.note}` : ''}`); }, '', 'eye') : null,
        btn('Skip to middlegame', skipOpening, '', 'right'), coachBtn());
      if (!mine) {
        deaf();
        setTimeout(() => {
          if (!live(my) || coach) return;
          const fen = game.fen();
          const mv = playOn(uciOf(new Chess(fen).move(want.san)));
          last = { label: `They played ${moveNo(fen, mv.san)}.`, note: want.note, make: () => captionOf(fen, uciOf(mv), false) };
          ply++; openingTurn();
        }, 220);
        return;
      }
      if (guided) hintMove(want.san);
      listen(game.fen(), (mv) => {
        if (mv.san !== want.san) {
          slips++; wrongHere++; sfx('bad'); board.shake();
          if (wrongHere >= 2) hintMove(want.san);
          toast(wrongHere >= 2 ? `This line plays ${want.san}.` : `${mv.san} is not this line. Try again.`);
          return false;
        }
        const fen = game.fen();
        deaf(); wrongHere = 0;
        playOn(uciOf(mv));
        last = { label: `${moveNo(fen, mv.san)} ✓`, note: want.note, make: () => captionOf(fen, uciOf(mv), true) };
        ply++; openingTurn();
        return true;
      });
    }
    function hintMove(san) {
      try { const m = new Chess(game.fen()).move(san); board.setArrows([{ from: m.from, to: m.to, color: GREEN, opacity: 0.9 }]); } catch (e) { /* not legal here */ }
    }
    function skipOpening() {
      if (!alive) return;
      token++; deaf(); closeCoach();
      let lastMv = null, fen = null;
      while (ply < book.length) { fen = game.fen(); try { lastMv = game.move(book[ply].san); } catch (e) { break; } ply++; }
      if (lastMv) { draw(game.fen(), uciOf(lastMv), true); const u = uciOf(lastMv), before = fen; last = lastMv.color !== me ? { label: `They played ${moveNo(before, lastMv.san)}.`, make: () => captionOf(before, u, false) } : null; }
      trail();
      openingDone(false);
    }
    async function openingDone(played) {
      const my = token;
      deaf();
      const mode = saved().opts.mode;
      if (played && mode !== 'skip') {
        recordAttempt(item.course.id, item.key, mode === 'guided' ? 'study' : slips ? 'slips' : 'clean');
        noteTraining('opening');
        sfx(slips ? 'good' : 'win');
        toast(slips ? `Line complete with ${slips} slip${slips === 1 ? '' : 's'}.` : 'Line complete, no slips.', 'good');
      }
      if (game.isGameOver()) return finished('The line ends the game', '');
      if (game.turn() === me) return decide();
      // the book stops after your move: let the engine answer, then the decisions start
      show(h('div.card', head('Out of the book', 'Your opponent is thinking…'), spinner('Finding their best move…')));
      bar();
      try {
        const e = await engine();
        const fen = game.fen();
        const r = await withTimeout(e.go({ fen, depth: 16, movetime: 1800 }), 20000, 'Thinking');
        if (!live(my)) return;
        const u = r.lines[0] ? r.lines[0].pv[0] : r.bestmove;
        const mv = playOn(u);
        last = { label: `They played ${moveNo(fen, mv.san)}.`, make: () => captionOf(fen, u, false) };
        decide();
      } catch (err) { if (live(my)) noEngine(() => openingDone(false)); }
    }
    function noEngine(again) {
      show(h('div.card', head('Engine', 'The engine did not answer'), h('p.small', 'Try again, or move on to another position.')));
      bar(btn('Try again', again, '.primary.grow'), btn('Next position', newPosition));
    }

    /* ------------------------------------------------------------ 2. read the position, list candidates */
    async function survey(fen) {
      const e = await engine();
      const r = await withTimeout(e.go({ fen, depth: 14, movetime: 1200 }), 20000, 'Reading the position');
      let threat = null;
      const pf = passFen(fen);
      if (pf && engineSafe(pf) && r.lines[0]) {
        const t = await withTimeout(e.go({ fen: pf, depth: 12, movetime: 800 }), 15000, 'Reading their threat');
        const l = t.lines[0];
        if (l && threatIsReal(r.lines[0].white, l.white, me)) threat = { fen: pf, pv: l.pv };
      }
      return { eval: r.lines[0] ? r.lines[0].white : null, threat };
    }
    function decide() {
      if (!alive) return;
      if (game.isGameOver()) return finished(game.isCheckmate() ? (game.turn() === me ? 'Checkmate: they got you' : 'Checkmate. Well played') : 'Drawn position', '');
      const fen = game.fen();
      decision++; cands = []; rows = null; info = survey(fen); info.catch(() => {});
      readStep();
    }
    function readStep() {
      const my = token, fen = game.fen();
      redraw = readStep;
      draw(fen, lastUci());
      tag.textContent = retry ? 'Missed position' : `Decision ${decision}/${limit}`;
      const extra = h('div.dl-extra');
      const tell = (...kids) => extra.replaceChildren(...kids.filter(Boolean));
      // a hint takes the board back from the coach before drawing on it
      const reclaim = () => { if (closeCoach()) { draw(fen); paint(); } };
      const chipRow = h('div.chips.mt-s');
      const paint = () => {
        board.setArrows(cands.map((c) => arrow(c.uci, BLUE, 0.75)));
        chipRow.replaceChildren(...cands.map((c) => h('button.chip', { type: 'button', title: 'Remove', onclick: () => { cands.splice(cands.indexOf(c), 1); paint(); } }, `${c.san} ✕`)));
      };
      const threat = async () => {
        reclaim();
        tell(spinner('Looking at what they want…'));
        let s = null; try { s = await info; } catch (e) { s = null; }
        if (!live(my)) return;
        const t = s && s.threat;
        const direct = threatsOf(fen);
        if (t) {
          board.setArrows([arrow(t.pv[0], RED)]);
          tell(h('p.small', h('b', `They want ${sanFor(t.fen, t.pv[0])}. `), captionOf(t.fen, t.pv[0], false)), h('p.xs.muted', `If you ignore it: ${pvToSan(t.fen, t.pv, 5)}`));
        } else if (direct.length) {
          board.setArrows([{ from: direct[0].from, to: direct[0].to, color: RED, opacity: 0.85 }]);
          tell(h('p.small', h('b', `Watch ${direct[0].san}. `), direct[0].mate ? 'It would be mate.' : 'It would win material.'));
        } else tell(h('p.small', s ? 'No urgent threat. This is the moment to improve your position.' : 'The engine is not available, so check their checks and captures yourself.'));
      };
      const plan = () => {
        reclaim();
        const items = planFor(fen, me, { max: 3 });
        board.setArrows(items.length ? items[0].arrows.map((a) => ({ ...a, color: AMBER, opacity: 0.85 })) : []);
        board.setMarks(Object.fromEntries((items.length ? items[0].squares : []).map((q) => [q, 'warn'])));
        tell(...items.map((p) => h('div.dl-idea', h('b', p.title), h('div.small', p.text), p.how ? h('div.xs.muted', p.how) : null)));
      };
      const scan = () => {
        reclaim();
        const s = positionScan(fen, me);
        const col = (title, list) => h('div', h('b.small', title), h('ul.plain.small', list.length ? list.map((x) => h('li', { class: x.tone }, `${x.tone === 'good' ? '+ ' : '− '}${x.text}`)) : h('li.muted', 'Nothing stands out.')));
        tell(col('You', s.mine), col('Them', s.theirs));
      };
      show(h('div.card', head(`${SIDE[me]} to move`, 'What are your candidate moves?'),
        lastNote(),
        h('p.small.muted', 'Play two to four moves on the board. Each one snaps back.'), chipRow,
        h('div.row.tight.mt-s', h('button.chip', { type: 'button', onclick: threat }, 'Their threat'), h('button.chip', { type: 'button', onclick: scan }, 'Strengths and weaknesses'), h('button.chip', { type: 'button', onclick: plan }, 'Plan')),
        extra));
      bar(btn('See where they lead', () => {
        if (!cands.length) return toast('Play a move on the board first.');
        if (cands.length < 2 && new Chess(fen).moves().length > 1) return toast('Add a second candidate. The first move you see is rarely the best.');
        return explore();
      }, '.primary.grow', 'right'), past.length ? btn('Back a move', takeBack, '', 'undo') : null, coachBtn());
      paint();
      listen(fen, (mv) => {
        const u = uciOf(mv);
        if (!cands.some((c) => c.uci === u)) {
          if (cands.length >= MAX_CANDIDATES) toast('Four is plenty. Remove one to add another.');
          else {
            cands.push({ uci: u, san: mv.san }); sfx('move');
            // think ahead: by the time the list is finished most of the checking is done
            engine().then((e) => { if (live(my)) return evaluateMove(e, fen, u); }).catch(() => {});
          }
        }
        const next = fenAfter(fen, [u]);
        board.setInteractive(false); board.clearOverlays();
        board.setPosition(next, { lastMove: move(u), animate: [move(u)], check: checkSquare(new Chess(next)) });
        setTimeout(() => { if (live(my) && accept) { board.setPosition(fen, { check: checkSquare(new Chess(fen)), animate: [{ from: mv.to, to: mv.from }] }); board.setInteractive(true); paint(); } }, 450);
        return true;
      });
    }
    const lastUci = () => { const m = game.history({ verbose: true }).at(-1); return m ? uciOf(m) : null; };
    function takeBack() {
      const prev = past.pop();
      if (!prev) return;
      token++; deaf(); closeCoach(); abandonEngineWork();
      while (game.history().length > prev.len) game.undo();
      last = prev.last; decision = prev.decision - 1;
      trail(); decide();
    }

    /* ------------------------------------------------------------ 3. follow each candidate to the position it creates */
    async function explore() {
      const my = token, fen = game.fen();
      deaf(); redraw = () => (rows ? candidateView() : readStep());
      draw(fen);
      const progress = h('span.muted', 'Finding the moves worth comparing…');
      show(h('div.card', head('Calculating', 'Checking every move properly…'), h('div.row', h('span.spinner'), progress),
        h('p.xs.muted', 'Each move is played out and searched on its own, so this takes a few seconds. While you wait: what is their best answer to each?')));
      bar();
      const onProgress = ({ uci, done, total, confirming }) => { if (live(my)) progress.textContent = `${confirming ? 'Close call, looking deeper at' : 'Checking'} ${sanFor(fen, uci)} (${done + 1} of ${total})`; };
      let got = null;
      try {
        const e = await engine();
        got = await withTimeout(compareCandidates(e, fen, cands.map((c) => c.uci), { onProgress }), 90000, 'Calculating');
        for (const r of got || []) {
          if (r.pv.length >= 6) continue;          // a short line says little about where the move leads: extend it
          const end = fenAfter(fen, r.pv);
          if (new Chess(end).isGameOver() || !engineSafe(end)) continue;
          const more = await withTimeout(e.go({ fen: end, depth: 12, movetime: 600 }), 10000, 'Calculating');
          if (more.lines[0]) r.pv = [...r.pv, ...more.lines[0].pv].slice(0, 10);
        }
      } catch (err) { got = null; }
      if (!live(my)) return;
      if (!got || !cands.every((c) => got.some((r) => r.uci === c.uci))) return noEngine(explore);
      rows = got;
      stories = cands.map((c) => storyOf(fen, c.uci));
      at = 0; seenTo = cands.map(() => 1); seen = cands.map((_, i) => stories[i].steps.length <= 1); reads = cands.map(() => null);
      replies = cands.map(() => null);
      guessed = cands.map((_, i) => !saved().opts.findReply || stories[i].steps.length < 2);
      candidateView();
    }
    const storyOf = (fen, uci) => lineStory(fen, rows.find((r) => r.uci === uci).pv, { min: 4, max: 8 });
    /** Open the coach with `ucis` already on the board, so their answers can be tried and argued about. */
    function discuss(ucis) {
      closeCoach();
      draw(game.fen());
      askCoach({ play: ucis });
    }
    function candidateView() {
      redraw = candidateView;
      deaf();
      const fen = game.fen(), story = stories[at], n = story.steps.length;
      const k = seenTo[at];
      const step = story.steps[k - 1];
      draw(step.fen, step.uci, true);
      if (step.mateThreat || step.threat) {
        const t = threatsOf(step.fen)[0];
        if (t) board.setArrows([{ from: t.from, to: t.to, color: step.mine ? GREEN : RED, opacity: 0.7 }]);
      }
      const tabs = h('div.chips', cands.map((c, i) => h('button.chip', { type: 'button', class: i === at ? 'active' : '', onclick: () => { at = i; candidateView(); } }, `${c.san}${reads[i] ? ' ✓' : ''}`)));
      if (!guessed[at] && k === 1) return guessReply(tabs);
      const plies = h('div.ac-actions.ac-steps', story.steps.map((s, i) => h('button.chip', { type: 'button', class: i === k - 1 ? 'active' : '', onclick: () => { seenTo[at] = i + 1; if (i + 1 === n) seen[at] = true; candidateView(); } }, i + 1 <= k || seen[at] ? s.san : '…')));
      const atEnd = k === n;
      if (atEnd) seen[at] = true;
      let judge = null;
      if (atEnd) {
        const changes = story.changes;
        judge = h('div.dl-result', h('b', 'This is where the line ends up.'),
          h('p.small', reads[at] ? `You judged it ${READ_WORDS[reads[at]]}.` : 'Check both kings, your worst piece and the pawns. How is it for you?'),
          h('div.chips', ['good', 'level', 'bad'].map((r) => h('button.chip', { type: 'button', class: reads[at] === r ? 'active' : '', onclick: () => { reads[at] = r; candidateView(); } }, r === 'good' ? 'Good for me' : r === 'level' ? 'Level' : 'Worse for me'))),
          reads[at] ? h('div.mt-s', h('b.small', 'What changed from where you started'),
            h('ul.plain.small', changes.length ? changes.map((c) => h('li', { class: c.tone }, h('button.dl-change', { type: 'button', onclick: () => board.setMarks(Object.fromEntries(c.squares.map((q) => [q, c.tone === 'good' ? 'good' : 'bad']))) }, `${c.tone === 'good' ? '+ ' : '− '}${c.text}`))) : h('li.muted', 'Nothing structural: material, kings and pawns are much as before.'))) : null);
      }
      const g = replies[at];
      const found = g && k >= 2 ? h('p.small', { class: g.ok ? 'dl-ok' : 'dl-no' }, g.text) : null;
      const card = h('div.card', tabs, plies, found,
        h('p.small.mt-s', h('b', `${step.mine ? 'You' : 'They'}: ${moveNo(step.fenBefore, step.san)}. `), step.text),
        h('div.row.tight',
          h('button.chip', { type: 'button', onclick: () => discuss([cands[at].uci]) }, `What can they do after ${cands[at].san}?`),
          g && g.uci !== g.best ? h('button.chip', { type: 'button', onclick: () => discuss([cands[at].uci, g.uci]) }, `Why not ${g.san}?`) : null,
          k > 1 ? h('button.chip', { type: 'button', onclick: () => discuss(story.steps.slice(0, k).map((x) => x.uci)) }, 'Ask about this position') : null),
        judge);
      show(card);
      const go = (d) => { seenTo[at] = Math.max(1, Math.min(n, k + d)); candidateView(); };
      const nextUnseen = cands.findIndex((_, i) => !reads[i]);
      bar(k > 1 ? btn('Back', () => go(-1), '', 'left') : btn('Edit list', () => { rows = null; readStep(); }, '', 'undo'),
        !atEnd ? btn('Next move', () => go(1), '.primary.grow', 'right')
          : reads[at] && nextUnseen >= 0 ? btn(`Now ${cands[nextUnseen].san}`, () => { at = nextUnseen; candidateView(); }, '.primary.grow', 'right') : null,
        btn('Choose', () => {
          if (nextUnseen >= 0) { at = nextUnseen; seenTo[at] = stories[at].steps.length; candidateView(); return toast(`Judge where ${cands[at].san} leads first.`); }
          return chooseStep();
        }, nextUnseen < 0 ? '.primary.grow' : '', 'check'));
      if (atEnd && !reads[at] && judge.scrollIntoView) judge.scrollIntoView({ block: 'nearest' });
    }
    function guessReply(tabs) {
      const my = token, i = at, story = stories[i], mine = story.steps[0], reply = story.steps[1];
      const done = () => { guessed[i] = true; seenTo[i] = 2; if (stories[i].steps.length === 2) seen[i] = true; };
      draw(mine.fen, mine.uci, true);
      show(h('div.card', tabs, head(`After ${mine.san}`, 'Play their best reply'), h('p.small', 'Look at their checks, then captures, then threats. Then ask what your move stopped defending.')));
      bar(btn('Edit list', () => { rows = null; readStep(); }, '', 'undo'), btn('Show me', () => { done(); candidateView(); }, '.primary.grow', 'eye'));
      listen(mine.fen, (mv) => {
        deaf();
        const u = uciOf(mv), position = game.fen();
        draw(fenAfter(mine.fen, [u]), u, true);
        (async () => {
          let ok = u === reply.uci, best = reply.uci, gap = 0;
          if (!ok) {
            show(h('div.card', tabs, spinner(`Checking ${mv.san} against their strongest answer…`)));
            try {
              const e = await engine();
              const got = await withTimeout(judgeMoves(e, mine.fen, [u, reply.uci]), 60000, 'Checking');
              const theirs = got.find((r) => r.uci === u), expected = got.find((r) => r.uci === reply.uci);
              ok = !!theirs.ok; gap = theirs.gap; best = got[0].uci;
              // their guess (or another move) turned out stronger than the line we had: follow the stronger one
              if (expected && !expected.ok) {
                const row = rows.find((r) => r.uci === cands[i].uci);
                row.pv = [cands[i].uci, ...got[0].pv]; row.eval = got[0].eval;
                stories[i] = storyOf(position, cands[i].uci);
              }
            } catch (err) { ok = false; }
          }
          if (!live(my)) return;
          const theirBest = stories[i].steps[1];
          const same = u === theirBest.uci;
          save((d, s) => { d.stats.replies++; if (ok) d.stats.repliesRight++; logSkill(s, `reply-${moveKind(mine.fen, theirBest.uci)}`, ok); });
          sfx(ok ? 'good' : 'bad');
          replies[i] = { ok, uci: u, san: mv.san, best: same || ok ? u : theirBest.uci,
            text: same ? `✓ ${mv.san} is their best reply.` : ok ? `✓ ${mv.san} is as strong as ${theirBest.san}.`
              : `✗ You expected ${mv.san}. Stronger for them is ${theirBest.san}${gap >= 20 ? ` (by ${(gap / 100).toFixed(1)} pawns)` : ''}.` };
          done(); at = i; candidateView();
        })();
        return true;
      });
    }

    /* ------------------------------------------------------------ 4. choose, then the verdict */
    function chooseStep() {
      redraw = chooseStep;
      deaf(); draw(game.fen());
      board.setArrows(cands.map((c) => arrow(c.uci, BLUE, 0.75)));
      show(h('div.card', head('Your decision', 'Which position would you rather play?'),
        h('div.dl-picks', cands.map((c, i) => h('button.btn.block', { type: 'button', onclick: () => verdict(i) }, h('b', c.san), h('span.small.muted', ` you judged it ${READ_WORDS[reads[i]]}`))))));
      bar(btn('Look again', candidateView, '', 'left'), coachBtn());
    }
    function verdict(i) {
      const fen = game.fen(), chosen = cands[i];
      const d = diagnose(fen, rows, chosen.uci, cands.map((c) => c.uci));
      const ok = d.type === 'right';
      const best = rows[0];
      const listed = cands.some((c) => rows.some((r) => r.uci === c.uci && r.ok));
      const judged = cands.map((c, j) => { const e = rows.find((r) => r.uci === c.uci).eval; return { j, truth: readOf(e, me), fits: readFits(e, me, reads[j]) }; });
      tally.n++; if (ok) tally.best++;
      save((dl, s) => {
        dl.stats.decisions++; if (ok) dl.stats.best++; if (listed) dl.stats.listed++;
        for (const x of judged) { dl.stats.reads++; if (x.fits) dl.stats.readsRight++; }
        if (d.type !== 'unseen') logSkill(s, 'choice', ok);
        logSkill(s, `cand-${moveKind(fen, best.uci)}`, d.type !== 'unseen');
        if (retry) gradeRetry(s, fen, ok);
        else if (!ok && d.loss > 4) addRetry(s, { fen, best: best.uci, also: rows.filter((r) => r.ok).map((r) => r.uci), why: d.type, source: 'lines' });
      });
      if (!ok && d.loss > 4) recordMiss({ source: 'lines', fen, best: best.uci, played: chosen.uci, san: chosen.san, bestSan: sanFor(fen, best.uci), loss: d.loss, tag: 'positional' });
      result('calc:best', ok, { label: 'Opening → Middlegame: choosing the move', href: '#/train/lines' });
      noteTraining('calc');
      sfx(ok ? 'good' : 'bad');
      verdictView(i, d, judged);
    }
    function verdictView(i, d, judged) {
      redraw = () => verdictView(i, d, judged);
      deaf();
      const fen = game.fen(), chosen = cands[i], best = rows[0], ok = d.type === 'right';
      const bestSan = sanFor(fen, best.uci);
      draw(fen);
      board.setArrows([arrow(best.uci, GREEN), ...(chosen.uci !== best.uci ? [arrow(chosen.uci, ok ? BLUE : RED, 0.7)] : [])]);
      const title = ok ? (chosen.uci === best.uci ? `${chosen.san} is the best move` : `${chosen.san} is as good as the best move`)
        : d.type === 'chose' ? `You saw ${sanFor(fen, d.best)} and chose ${chosen.san}` : `${bestSan} was not on your list`;
      const read = judged.find((x) => x.j === i);
      const summary = ok ? (read.fits ? 'You chose well and read the position correctly.' : `Good choice, but you called the position ${READ_WORDS[reads[i]]}. It is ${judgeWords(rows.find((r) => r.uci === chosen.uci).eval, me)}.`)
        : d.type === 'chose' ? 'You found the right move but misjudged the positions. Compare the two endings below.'
          : `The missing candidate is a ${moveKind(fen, best.uci) === 'quiet' ? 'quiet move' : moveKind(fen, best.uci)}. Compare where it leads with your choice.`;
      const ideas = moveIdeas(fen, best.uci, { max: 2 }).map((x) => x.text);
      const bestGains = positionChanges(fen, lineStory(fen, best.pv, { min: 4, max: 8 }).endFen, me).filter((c) => c.tone === 'good').slice(0, 2).map((c) => c.text);
      const card = (r) => {
        const j = cands.findIndex((c) => c.uci === r.uci);
        const san = sanFor(fen, r.uci);
        const note = h('div.xs.muted');
        const why = r === best ? [captionOf(fen, r.uci, true), ...ideas, ...bestGains] : r.ok ? [captionOf(fen, r.uci, true)] : whyWorse(fen, r.pv, best.pv, { gap: r.eval.mate == null && best.eval.mate == null ? r.gap : null });
        const story = lineStory(fen, r.pv, { min: 4, max: 8 });
        const fits = j >= 0 && readFits(r.eval, me, reads[j]);
        const worse = r === best || r.ok ? '' : r.gap >= 20 && r.eval.mate == null && best.eval.mate == null ? `, ${(r.gap / 100).toFixed(1)} pawns behind ${bestSan}` : '';
        const answer = story.steps[1];
        return h('div.calc-row', { class: r.ok ? 'good' : r.uci === chosen.uci ? 'bad' : '' },
          h('div.row.between', h('b', `${san}${r.uci === chosen.uci ? ' (your choice)' : j < 0 ? ' (not on your list)' : ''}`), h('span.xs.muted', `${r === best ? 'best' : GRADE_WORDS[r.grade]}${worse}`)),
          h('div.small', judgeWords(r.eval, me)),
          answer ? h('div.small', h('b', `Their best reply: ${answer.san}. `), answer.text) : null,
          j >= 0 ? h('div.xs', { class: fits ? 'dl-ok' : 'dl-no' }, fits ? '✓ You read this position correctly.' : `✗ You called it ${READ_WORDS[reads[j]]}. The engine says otherwise.`) : null,
          h('ul.small.dl-why', [...new Set(why.filter(Boolean))].map((t) => h('li', t))),
          h('div.ac-actions.ac-steps', story.steps.map((s) => h('button.chip', { type: 'button', onclick: () => { draw(s.fen, s.uci, true); note.textContent = `${s.san}: ${s.text}`; } }, s.san))),
          note,
          h('button.btn.small', { type: 'button', onclick: () => discuss([r.uci]) }, icon('graduation', 14), `Ask about ${san}`));
      };
      const order = [best, ...rows.filter((r) => r !== best && r.uci === chosen.uci), ...rows.filter((r) => r !== best && r.uci !== chosen.uci)];
      show(h('div.card', head('Verdict', title), h('p.small', summary), ...order.map(card),
        h('button.btn.small.mt-s', { type: 'button', onclick: () => { draw(fen); board.setArrows([arrow(best.uci, GREEN)]); } }, icon('undo', 14), 'Back to the position')));
      const follow = (r) => () => advance(r);
      if (retry) return bar(btn('Next missed position', newPosition, '.primary.grow', 'right'), coachBtn());
      const chosenRow = rows.find((r) => r.uci === chosen.uci);
      return bar(ok ? btn(`Play ${chosen.san}`, follow(chosenRow), '.primary.grow', 'right') : btn(`Play ${bestSan}`, follow(best), '.primary.grow', 'right'),
        ok ? null : btn(`Play ${chosen.san} anyway`, follow(chosenRow)), coachBtn());
    }

    /* ------------------------------------------------------------ 5. the game goes on */
    async function advance(row) {
      token++; deaf(); closeCoach();
      const my = token;
      redraw = () => {};
      past.push({ len: game.history().length, last, decision });
      const fen = game.fen();
      draw(fen);
      const mine = playOn(row.pv[0]);
      const why = h('p.small');
      setTimeout(() => { if (live(my)) why.textContent = captionOf(fen, row.pv[0], true); }, 260);
      show(h('div.card', head('You played', moveNo(fen, mine.san)), why, spinner('Their turn…')));
      bar();
      if (game.isGameOver()) return finished(game.isCheckmate() ? 'Checkmate. Well played' : 'Drawn position', '');
      try {
        await wait(650);
        if (!live(my)) return;
        const before = game.fen();
        let u = row.pv[1];
        if (!u) { const e = await engine(); const r = await withTimeout(e.go({ fen: before, depth: 14, movetime: 1400 }), 20000, 'Thinking'); if (!live(my)) return; u = r.lines[0] ? r.lines[0].pv[0] : r.bestmove; }
        const theirs = playOn(u);
        last = { label: `They played ${moveNo(before, theirs.san)}.`, make: () => captionOf(before, u, false) };
      } catch (err) { if (live(my)) noEngine(() => { while (game.history().length > past.at(-1).len) game.undo(); past.pop(); advance(row); }); return; }
      await wait(350);
      if (!live(my)) return;
      if (decision >= limit) return finished(`${limit} decisions done`, `You chose the best move ${tally.best} of ${tally.n} times in this position.`, true);
      decide();
    }
    function finished(title, text, more = false) {
      deaf(); redraw = () => finished(title, text, more);
      const plan = more && !game.isGameOver() ? planFor(game.fen(), me, { max: 2 }) : [];
      show(h('div.card', head('Position complete', title), text ? h('p.small', text) : null,
        plan.length ? h('div', h('b.small', 'What the position asks for now'), ...plan.map((p) => h('div.dl-idea', h('b', p.title), h('div.small', p.text)))) : null));
      bar(more && !game.isGameOver() ? btn('Play 6 more', () => { limit += 6; decide(); }, '', 'play') : null,
        retry && !myRetries().some((x) => !usedRetries.has(x.fen)) ? btn('Setup', home, '.primary.grow') : btn('Next position', newPosition, '.primary.grow', 'right'),
        game && past.length ? btn('Back a move', takeBack, '', 'undo') : null);
    }

    newPosition();
    return () => { if (!alive) return; alive = false; token++; accept = null; closeCoach(); board.destroy(); document.body.classList.remove('in-learn'); };
  }

  if (ctx.query && ctx.query.course && courseById(ctx.query.course)) {
    save((d) => { d.opts.courses = [ctx.query.course]; });
  }
  home();
  return () => teardown();
}
