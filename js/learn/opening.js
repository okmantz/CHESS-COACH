// Guided opening trainer: Watch (coach plays the line and explains) -> Practice (you play, with variations) -> Drill.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, toast } from '../ui.js';
import { Board } from '../board.js';
import { OPENINGS, parseLine, buildTree, lineNodes, isLearnerPly } from '../data/openings.js';
import { stagePlan, stageText, outcomeOf } from './stageplan.js';
import { placesOf } from '../data/coverage.js';
import { guidedLesson } from './guided.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe } from '../chessutil.js';
import { winPct, fmtEval } from '../analysis.js';
import { makeHint } from '../coach.js';
import { play as sfx, playForMove } from '../sound.js';
import { trackPlan } from '../plan.js';
import { tabs } from '../ui.js';
import { progress } from '../ui.js';
import { playChip, revealBelow, isPhone } from '../playout.js';
import { moveStrip } from '../gameui.js';
import { sansText } from '../pvutil.js';
import { judgeMove } from '../judge.js';
import { whyShort as positionalWhy } from '../ideas.js';
import { sanOf } from '../coach.js';
import { explorer } from './explorer.js';
import { studyPlan, TIERS } from '../openingorder.js';
import { inRepertoire, addToRepertoire, removeFromRepertoire, setLineActive, lineIsActive } from '../myrep.js';
import { keyFive, keyRank } from '../keylines.js';
import { askCoach } from '../askcoach.js';

export const lineStats = (courseId, li) => (store.get().lessons.openings[courseId] || { lines: {} }).lines[li] || { n: 0, ok: 0 };
export function courseProgress(course) {
  const done = course.lines.filter((_, i) => lineStats(course.id, i).ok >= 2).length;
  return done / course.lines.length;
}
function record(courseId, li, clean) {
  store.update((s) => { const c = s.lessons.openings[courseId] || (s.lessons.openings[courseId] = { lines: {} }); const l = c.lines[li] || (c.lines[li] = { n: 0, ok: 0 }); l.n++; if (clean) l.ok++; l.last = Date.now(); });
  store.logActivity('lessons'); store.tick('lesson');
  store.observe({ skill: 'openings', level: 1200, score: clean ? 1 : 0.3, weight: 0.4 });
  trackPlan({ kind: 'lesson', track: 'openings', id: courseId });
}

export function openingCourse(root, ctx, course, back) {
  const tree = buildTree(course);
  const plan = studyPlan(course);      // main line first, then key variations, then sub-lines
  const st = { mode: 'watch', li: 0 };
  let teardown = () => {};
  const head = h('div');
  const body = h('div');
  let repBarEl = null;
  const mastery = (li) => { const s = lineStats(course.id, li); return h('span.mastery', [1, 2, 3].map((k) => h('i', { class: s.ok >= k ? 'on' : '' }))); };

  /** Add or remove this opening from "My repertoire" (changes in place). */
  function repBar() {
    const btn = h('button.btn.small', { type: 'button', onclick: () => { if (inRepertoire(course.id)) removeFromRepertoire(course.id); else addToRepertoire(course.id); paint(); } });
    const go = h('a.btn.small.primary', { href: `#/repertoire/drill?mode=due&c=${course.id}` }, icon('zap', 15), 'Drill it');
    const paint = () => { const on = inRepertoire(course.id); btn.replaceChildren(icon(on ? 'check' : 'plus', 15), on ? 'In my repertoire' : 'Add to my repertoire'); btn.classList.toggle('primary', !on); go.style.display = on ? '' : 'none'; };
    paint();
    return h('div.row.tight.mb', btn, go, h('a.btn.small', { href: '#/repertoire' }, 'My repertoire'));
  }

  function draw() {
    teardown(); teardown = () => {};
    const p = courseProgress(course);
    head.replaceChildren(
      h('button.back', { onclick: back }, icon('left', 16), 'Openings'),
      h('div.row.nowrapr.mb', h('div.course-icon', course.icon), h('div.grow', h('h2', { style: { margin: 0 } }, course.name), h('div.small.muted', course.tagline)), h('span.tag', course.side === 'w' ? 'As White' : 'As Black')),
      (repBarEl = repBar()),
      h('div.card.flat.mb', h('div.row.between', h('b', 'Key ideas'), h('span.xs.muted', `${Math.round(p * 100)}% learned`)), h('ul.ex-list.small', { style: { margin: '6px 0 0', paddingLeft: '18px' } }, course.ideas.map((i) => h('li', i))), h('div.mt', progress(p, { height: 6 }))));
    body.replaceChildren(mapNote(), course.deep ? deepGuide() : null, keyFiveCard(), startCard(), variationList());
  }


  /** The five variations to know cold: learn them, then drill them again and again. */
  function keyFiveCard() {
    const five = keyFive(course);
    const idx = five.map((k) => k.li), keys = five.map((k) => k.key);
    const learned = idx.filter((i) => lineStats(course.id, i).ok >= 1).length;
    const row = (k) => h('div.key-row', { onclick: () => { st.li = k.li; start('learn'); } },
      h('span.key-badge.big', icon('keystar', 16), h('i', String(k.rank))),
      h('div.grow', h('b', k.label), h('div.xs.muted', k.why), h('div.opening-moves.xs', sansText(parseLine(course.lines[k.li].moves).map((x) => x.san), 12))),
      mastery(k.li));
    return h('div.card.mb.key-five',
      h('div.row.between.nowrapr', h('div.row.tight.nowrapr', icon('keystar', 20), h('b', `The Key 5`)), h('span.xs.muted', `${learned} of ${five.length} learned`)),
      h('div.small.muted.mt-s', `Know these five variations of the ${course.name} cold and you are ready for most of what you will meet. Learn them in order, then drill them on repeat until the moves are automatic.`),
      h('div.key-list.mt-s', ...five.map(row)),
      h('div.row.mt', h('button.btn.primary', { onclick: () => learnSet(idx) }, icon('play', 16), 'Learn the Key 5'),
        h('button.btn', { onclick: () => start('drill', { only: idx }) }, icon('zap', 16), 'Drill the Key 5'),
        h('a.btn', { href: `#/repertoire/drill?mode=repeat&c=${course.id}&line=${keys.join(',')}&reps=3`, title: 'Each key line three times in a row, from memory' }, icon('repeat', 16), 'Repeat x3')));
  }

  /** Where this course sits on the repertoire map: what it answers and which other courses complete the picture. */
  function mapNote() {
    const spots = placesOf(course.id);
    if (!spots.length) return null;
    const byId = Object.fromEntries(OPENINGS.map((c) => [c.id, c]));
    const rows = spots.slice(0, 2).map(({ track, group, role }) => {
      const others = [...group.main, ...group.also, ...(group.starter ? [group.starter] : [])].filter((id) => id !== course.id && byId[id]);
      const lead = role === 'also' ? `Completes your ${group.name} repertoire` : role === 'starter' ? `A good starting point for ${group.name}` : `Answers ${group.name}`;
      const what = group.main.includes(course.id) && group.main.length > 1 ? ' (one of several alternatives)' : '';
      return h('div.small.mt-s', h('b', `${track.title} · ${lead}`), what,
        others.length ? h('div.map-chips.mt-s', h('span.xs.muted.map-or', group.also.includes(course.id) ? 'goes with:' : 'also see:'), ...others.map((id) => h('a.map-chip', { href: `#/learn/openings/${id}` }, h('span.map-chip-name', byId[id].name)))) : null);
    });
    return h('div.card.flat.mb.map-note', h('div.eyebrow', 'Repertoire map'), ...rows, h('div.mt-s', h('a.small', { href: '#/learn/openings', onclick: () => store.update((s) => { s.settings.openingsView = { ...(s.settings.openingsView || {}), view: 'map' }; }) }, 'See the whole map →')));
  }

  const learnedIn = (set) => set.filter((i) => lineStats(course.id, i).ok >= 1).length;
  const learnSet = (set) => { st.li = set.find((i) => lineStats(course.id, i).ok < 1) ?? set[0]; start('learn', { chapter: set }); };

  /** What to do next, and the three levels of the opening with your progress in each. */
  function startCard() {
    const next = plan.sequence.find((i) => lineStats(course.id, i).ok < 1);
    const learned = learnedIn(plan.sequence);
    const level = (t, k) => {
      const set = plan.tiers[k];
      if (!set.length) return null;
      const n = learnedIn(set), done = n === set.length;
      return h('div.level-row', { class: done ? 'done' : next != null && plan.tierOf(next) === t.id ? 'next' : '' },
        h('span.today-num', done ? icon('check', 15) : String(t.id)),
        h('div.grow', h('b', t.name), h('div.xs.muted', `${n} of ${set.length} learned. ${t.hint}`)),
        h('div.row.tight', h('button.chip', { onclick: () => learnSet(set) }, 'Learn'), h('button.chip', { onclick: () => start('drill', { only: set }) }, 'Drill')));
    };
    return h('div.card.mb.op-start',
      h('div.row.between', h('b', next == null ? 'Every variation learned — keep them sharp' : learned ? 'Continue where you left off' : 'Start here'), h('span.xs.muted', `${learned} of ${course.lines.length} learned`)),
      next != null ? h('div.small.muted.mt-s', `Next up (${TIERS[plan.tierOf(next) - 1].name.replace(/s$/, '').toLowerCase()}): ${course.lines[next].name}`) : null,
      h('div.row.mt', next != null ? h('button.btn.primary', { onclick: () => { st.li = next; start('learn', { chapter: plan.sequence }); } }, icon('play', 16), 'Learn next variation') : null,
        h('button.btn' + (next == null ? '.primary' : ''), { onclick: () => start('drill') }, icon('zap', 16), 'Drill all ' + course.lines.length),
        h('button.btn', { onclick: () => start('explore') }, icon('sliders', 16), 'Explore'),
        h('button.btn', { onclick: () => start('explore', { quiz: true }) }, icon('target', 16), 'Quiz me')),
      h('div.level-list.mt', TIERS.map(level)));
  }

  /** Every variation in study order: the main line, the key variations, then sub-lines grouped under what they branch from. */
  function variationList() {
    const wrap = h('div'); const listBox = h('div');
    const f = { q: '', only: 'all' };
    const rowOf = (i) => {
      const l = course.lines[i], br = plan.branch(i);
      const inRep = inRepertoire(course.id) && lineIsActive(course, i);
      const rep = h('button.icon-btn.sm.line-pick', { type: 'button', 'aria-pressed': String(inRep), title: inRep ? 'In my repertoire: tap to remove' : 'Add this line to my repertoire',
        onclick: (e) => { e.stopPropagation(); const on = !(inRepertoire(course.id) && lineIsActive(course, i)); setLineActive(course.id, i, on); toast(on ? `Added to your repertoire: ${l.name}` : `Removed: ${l.name}`, on ? 'good' : undefined);
          rep.replaceChildren(icon(on ? 'check' : 'plus', 16)); rep.setAttribute('aria-pressed', String(on)); const nb = repBar(); repBarEl.replaceWith(nb); repBarEl = nb; } }, icon(inRep ? 'check' : 'plus', 16));
      const kr = keyRank(course, i);
      return h('div.card.var-row', { class: (i === plan.main ? 'is-main' : '') + (kr ? ' is-key' : ''), onclick: () => { st.li = i; start('learn'); } },
        h('div.row.between.nowrapr', h('div.row.tight.nowrapr', rep, kr ? h('span.key-badge', { title: `Key variation ${kr} of 5: know this one cold` }, icon('keystar', 14), h('i', String(kr))) : null, h('b.var-name', (l.trap ? '🪤 ' : '') + l.name)), mastery(i)),
        br ? h('div.xs.var-branch', br.text) : null,
        h('div.opening-moves', sansText(parseLine(l.moves).map((x) => x.san), i === plan.main ? 16 : 10)),
        h('div.row.mt-s.tight', ...[['Watch', 'watch'], ['Learn', 'learn'], ['Practice', 'practice']].map(([t, m]) => h('span.chip', { onclick: (e) => { e.stopPropagation(); st.li = i; start(m); } }, t)), h('span.xs.muted', `${lineStats(course.id, i).n} attempts`)));
    };
    const drawList = () => {
      const q = f.q.trim().toLowerCase();
      const ok = (i) => { const l = course.lines[i]; return (f.only === 'all' || (f.only === 'todo' ? lineStats(course.id, i).ok < 1 : f.only === 'traps' ? !!l.trap : lineStats(course.id, i).ok >= 1)) && (!q || `${l.name} ${l.moves.replace(/\{[^}]*\}/g, '')}`.toLowerCase().includes(q)); };
      const blocks = [];
      const [mains, keys, subs] = plan.tiers.map((t) => t.filter(ok));
      if (mains.length) blocks.push(h('div.tier', h('h3', '1 · Main line'), ...mains.map(rowOf)));
      if (keys.length) blocks.push(h('div.tier', h('h3', '2 · Key variations'), h('div.var-list', ...keys.map(rowOf))));
      if (subs.length) {
        blocks.push(h('h3', '3 · Sub-lines'));
        for (const ch of plan.chapters) {
          const set = new Set(plan.tiers[2]);
          const all = ch.lines.filter((i) => set.has(i)), idx = all.filter(ok);
          if (!idx.length) continue;
          blocks.push(h('details.card.chapter', { open: !!q || f.only !== 'all' },
            h('summary', h('div.row.between.nowrapr', h('b', `Branches in ${ch.name}`), h('span.xs.muted', `${learnedIn(all)}/${all.length}`))),
            ch.plan ? h('div.small.muted.chapter-plan', ch.plan) : null,
            h('div.row.tight.mt-s', h('span.chip', { onclick: () => learnSet(ch.lines) }, 'Learn this group'), h('span.chip', { onclick: () => start('drill', { only: ch.lines }) }, 'Drill this group')),
            h('div.var-list.mt-s', ...idx.map(rowOf))));
        }
      }
      listBox.replaceChildren(...(blocks.length ? blocks : [h('div.card.flat.center', h('b', 'No variations match'))]));
    };
    const filters = h('div.chip-row', ...[['all', 'All'], ['todo', 'Not learned'], ['done', 'Learned'], ...(course.lines.some((l) => l.trap) ? [['traps', 'Traps']] : [])].map(([k, l]) => h('button.learn-chip', { class: k === f.only ? 'active' : '', onclick: (e) => { f.only = k; filters.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.currentTarget)); drawList(); } }, l)));
    const search = h('div.search-box', icon('search', 18), h('input', { type: 'search', placeholder: 'Find a variation — e.g. Bc4, Yugoslav, h4…', oninput: (e) => { f.q = e.target.value; drawList(); } }));
    drawList();
    wrap.append(h('h3', `All ${course.lines.length} variations`), search, filters, listBox);
    return wrap;
  }

  function deepGuide() {
    const d = course.deep;
    const sec = (t, items) => items && items.length ? h('div.coach-sec', h('h4', t), h('ul', items.map((x) => h('li', x)))) : null;
    return h('div.card.mb', h('div.card-title', icon('book', 18), 'Study guide'), h('p', d.overview), sec('Plans for both sides', d.plans), sec('Typical mistakes', d.mistakes), sec('Traps and tricks to know', d.traps));
  }

  function start(mode, opts = {}) {
    teardown();
    st.mode = mode;
    if (mode === 'explore') {
      const t = explorer(root, ctx, course, { initial: opts.quiz ? 'quiz' : 'explore', back: () => { draw(); root.replaceChildren(head, body); }, setMode: (k) => start(k), practiceLine: (li) => { st.li = li; start('practice'); }, record });
      teardown = () => { t(); document.body.classList.remove('in-learn'); };
      return;
    }
    const t = player(mode, opts);
    teardown = () => { t(); document.body.classList.remove('in-learn'); };
  }

  /* the board + coach for one session */
  function player(mode, opts) {
    const settings = store.get().settings;
    const chess = new Chess();
    let node = tree, alive = true, mistakes = 0, locked = true, hintLevel = 0, finished = false, lineIdx = st.li, pendingChoice = false;
    let choose = !!opts.choose;
    const learnerSide = course.side;
    const lineMoves = mode === 'drill' ? null : lineNodes(tree, course.lines[lineIdx]);
    const chapterQueue = opts.chapter || null; // learn a whole chapter, variation after variation
    // DRILL covers EVERY variation: weakest first, and among equals the most important first; each once per round
    const queue = mode === 'drill' ? (opts.only || plan.sequence).slice().sort((a, b) => (lineStats(course.id, a).ok - lineStats(course.id, b).ok) || (plan.rank(a) - plan.rank(b))) : [];
    let qi = 0; const roundResults = [];
    const board = new Board(h('div'), { orientation: learnerSide, coords: settings.coords, legalDots: settings.legalDots, animate: settings.animations, autoQueen: true, interactive: mode !== 'watch',
      canSelect: (sq) => !locked && chess.get(sq) && chess.get(sq).color === chess.turn(),
      legalTargets: (sq) => legalTargetsFor(chess, sq), onMove: (m) => userMove(m) });
    const say = h('div');
    const choices = h('div.variation-chips');
    const stageBox = h('div.stage-box');
    // "Ask the coach": why this move, why not that one, which rook — answered from the board and checked by the engine
    const uciFromSan = (fen, san) => { try { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion || ''); } catch (e) { return null; } };
    const asker = askCoach({ ctx, board,
      getFens: () => {
        const out = [chess.fen()]; const hist = chess.history({ verbose: true });
        if (hist.length) { const c = new Chess(); hist.slice(0, -1).forEach((m) => c.move(m)); out.push(c.fen()); }
        return out;
      },
      getBook: () => {
        const out = []; const fen = chess.fen();
        for (const c of (node && node.children) || []) { const u = uciFromSan(fen, c.san); if (u) out.push({ fen, uci: u, san: c.san }); }
        const hist = chess.history({ verbose: true });
        if (hist.length) { const c = new Chess(); hist.slice(0, -1).forEach((m) => c.move(m)); out.push({ fen: c.fen(), uci: hist[hist.length - 1].from + hist[hist.length - 1].to + (hist[hist.length - 1].promotion || ''), san: hist[hist.length - 1].san }); }
        return out;
      } });
    const title = h('div.row.between', h('b', mode === 'drill' ? 'Drill' : course.lines[lineIdx].name), h('span.tag.accent', mode === 'watch' ? 'Watching' : mode === 'learn' ? 'Learning' : mode === 'drill' ? 'Drill' : 'Practice'));
    const stat = h('div.small.muted');
    const ctrl = h('div.row');
    const sel = h('div.seg', [['watch', 'Watch'], ['learn', 'Learn'], ['practice', 'Practice'], ['drill', 'Drill'], ['explore', 'Explore']].map(([k, l]) => h('button', { class: k === mode ? 'active' : '', onclick: () => start(k) }, l)));
    const boardCol = h('div.board-col', h('div.board-box', board.el), stat);
    document.body.classList.add('in-learn');
    root.replaceChildren(h('div.row.between.learn-top', h('button.back', { onclick: () => { alive = false; draw(); root.replaceChildren(head, body); } }, icon('left', 16), course.name), sel),
      h('div.game-layout.learn-layout', boardCol,
        h('div.side-col', h('div.card', title, say, choices), stageBox, asker.el, h('div.learn-actions', ctrl))));
    const bubble = (txt, kind = '') => { if (!txt) return; const b = h('div.say', { class: kind }, txt); say.prepend(b); while (say.children.length > 4) say.lastChild.remove(); revealBelow(b); };
    const show = (mv, anim = true) => { board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: anim && mv ? [{ from: mv.from, to: mv.to }] : false, check: checkSquare(chess) }); drawStage(); };
    /** The stage plan card: built from the position on the board, so it never describes a move that was already played.
     *  Watch and Learn show it as you go; Practice and Drill hold it back until the line is finished (it would give the answers away). */
    function drawStage() {
      asker.refresh();
      if (!(mode === 'watch' || mode === 'learn' || finished)) { stageBox.replaceChildren(); return; }
      if (!chess.history().length) { stageBox.replaceChildren(); return; }
      let sp; try { sp = stagePlan(chess.fen(), learnerSide); } catch (e) { sp = null; }
      if (!sp || (!sp.plan.length && !sp.watch.length)) { stageBox.replaceChildren(); return; }
      const li = (it) => h('li', h('b', it.head || ''), it.head ? ' ' : '', it.text);
      stageBox.replaceChildren(h('details.coach-more.stage-plan', { open: !isPhone() },
        h('summary', `${sp.label}: your plan`),
        h('div.small.muted', sp.title),
        sp.plan.length ? h('ul.stage-list', sp.plan.map(li)) : null,
        sp.watch.length ? h('div', h('div.xs.muted.mt-s', 'Tactics to watch'), h('ul.stage-list', sp.watch.map((w) => h('li', w.text)))) : null));
    }
    const plyNo = () => chess.history().length;
    const playSan = (san) => { const m = chess.move(san); playForMove(m, chess.inCheck()); show(m); return m; };
    const moveLabel = (n) => { const ply = n.ply; return `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${n.san}`; };

    /* ---------------- WATCH ---------------- */
    // Watch is passive playback: the coach steps through the line and explains each move.
    // (Learn is guided play and lives with the interactive modes below.)
    if (mode === 'watch') {
      let i = 0, timer = null, auto = false;
      const prev = h('button.btn', { onclick: () => step(-1) }, icon('left', 18)), next = h('button.btn.primary.grow', { onclick: () => step(1) }, 'Next move', icon('right', 18));
      const autoBtn = h('button.btn', { onclick: () => toggleAuto() }, icon('play', 16), 'Auto');
      // every move of the line is a button: tap one to jump straight to it
      const strip = moveStrip({ nav: false, onSelect: (k) => { stopAuto(); go(k + 1); const m = lineMoves[k]; bubble(`${moveLabel({ ply: k + 1, san: m.san })}${m.note ? ' — ' + m.note : ''}`, isLearnerPly(course, k + 1) ? 'good' : ''); } });
      boardCol.append(strip.el);
      const practiceBtn = h('button.btn', { onclick: () => start('practice') }, 'Your turn');
      ctrl.replaceChildren(prev, next, autoBtn, practiceBtn);
      const go = (n) => {
        chess.reset(); say.replaceChildren(); i = 0;
        for (let k = 0; k < n; k++) { const m = chess.move(lineMoves[k].san); i++; if (k === n - 1) show(m, false); }
        if (n === 0) show(null, false);
        board.clearOverlays(); update();
      };
      function update() {
        const m = lineMoves[i - 1];
        stat.textContent = i === 0 ? 'Press Next to start' : `Move ${Math.ceil(i / 2)} of ${Math.ceil(lineMoves.length / 2)}`;
        prev.disabled = i === 0; next.disabled = i >= lineMoves.length;
        strip.setMoves(lineMoves.map((x) => x.san), i - 1);
      }
      function step(d) {
        if (d < 0) { go(Math.max(0, i - 1)); if (i > 0 && lineMoves[i - 1].note) bubble(`${moveLabel({ ply: i, san: lineMoves[i - 1].san })}: ${lineMoves[i - 1].note}`); return; }
        if (i >= lineMoves.length) return;
        const mv = lineMoves[i];
        const m = playSan(mv.san); i++;
        const mine = isLearnerPly(course, i);
        bubble(`${mine ? 'You' : 'Opponent'} play ${moveLabel({ ply: i, san: mv.san })}${mv.note ? ' — ' + mv.note : '.'}`, mine ? 'good' : '');
        update();
        if (i >= lineMoves.length) { finishWatch(); }
      }
      function finishWatch() {
        const out = outcomeOf(course.lines[lineIdx].plan);
        bubble(`${out ? out + ' ' : ''}End of the line. The plan card shows what the position asks for from here. Now try it yourself from memory.`, 'good');
        record(course.id, lineIdx, false); stopAuto(); ctrl.replaceChildren(prev, next, autoBtn, practiceBtn, h('button.btn', { onclick: () => playItOut() }, icon('play', 16), 'Play it out'));
      }
      function toggleAuto() { auto ? stopAuto() : (auto = true, autoBtn.classList.add('primary'), tick()); }
      function stopAuto() { auto = false; autoBtn.classList.remove('primary'); clearTimeout(timer); }
      function tick() { if (!auto || !alive) return; if (i >= lineMoves.length) return stopAuto(); step(1); timer = setTimeout(tick, 1800); }
      go(0);
      bubble(`Watch the coach play the ${course.lines[lineIdx].name}. Each move comes with the idea behind it.`);
      return () => { alive = false; clearTimeout(timer); board.destroy(); };
    }

    /* ---------------- LEARN / PRACTICE / DRILL ---------------- */
    // Learn is guided play on this same scaffolding: the coach names your move and the
    // idea, you play it, the reply is played and explained. Wrong moves get a gentle
    // correction only — no mistake count, no engine verdict, no failure state.
    if (mode === 'drill') { lineIdx = queue[0]; }
    const hintBtn = h('button.btn', { onclick: () => hint() }, icon('bulb', 16), 'Hint');
    const undoBtn = h('button.btn', { onclick: () => restart() }, icon('repeat', 16), 'Restart');
    const showBtn = h('button.btn', { onclick: () => revealMove() }, icon('eye', 16), 'Show move');
    const chooseTog = h('label.chip', h('input', { type: 'checkbox', checked: choose, style: { marginRight: '6px' }, onchange: (e) => { choose = e.target.checked; } }), 'I choose their replies');
    if (mode === 'learn') ctrl.replaceChildren(undoBtn); // no Hint / Show move in Learn — the coach already names the move
    else { ctrl.replaceChildren(hintBtn, showBtn, undoBtn, mode === 'practice' ? chooseTog : null); hintBtn.disabled = mode === 'drill'; }

    function expectedChild() {
      const ch = node.children;
      if (!ch.length) return null;
      if (isLearnerPly(course, node.ply + 1)) return ch[0];
      // opponent: follow the target line (learn / practice) or the line being drilled, so every variation gets visited
      if ((mode === 'practice' && !choose) || mode === 'drill' || mode === 'learn') { const c = ch.find((x) => x.lineIds.includes(lineIdx)); if (c) return c; }
      return ch[Math.floor(Math.random() * ch.length)];
    }
    function restart() {
      chess.reset(); node = tree; mistakes = 0; hintLevel = 0; finished = false; pendingChoice = false; choices.replaceChildren();
      if (mode === 'drill') lineIdx = queue[qi];
      title.firstChild.textContent = mode === 'drill' ? `Drill · variation ${qi + 1} of ${queue.length}` : course.lines[lineIdx].name;
      say.replaceChildren(); board.clearOverlays(); show(null, false);
      if (mode === 'learn') {
        const out = outcomeOf(course.lines[lineIdx].plan);
        bubble(`Learn the ${course.lines[lineIdx].name}. I'll name each of your moves and the idea behind it — you play it on the board, then I'll play their reply and explain it. The plan card keeps track of the position as it changes.`);
        if (out) bubble(out, 'good');
      } else bubble(mode === 'drill' ? `Drill ${qi + 1} of ${queue.length}: your opponent will steer into one of the variations of this opening. Play the repertoire from memory — every variation gets its turn.` : `Play the ${course.lines[lineIdx].name} from memory. I'll step in if you go astray.`);
      advance();
    }
    /** LEARN: the coach names your next move and the idea behind it — then you play it yourself. */
    function promptLearn() {
      const want = node.children[0];
      const idea = want.note || '';
      bubble(h('div', 'Play ', h('b', want.san), idea ? ` — ${idea}` : ''), 'good');
    }
    function advance() {
      stat.textContent = mode === 'learn' ? 'Guided play — I name the move, you play it' : `Mistakes: ${mistakes}`;
      if (!node.children.length) return complete();
      if (isLearnerPly(course, node.ply + 1)) { locked = false; board.setInteractive(true); if (mode === 'learn') promptLearn(); return; }
      locked = true; board.setInteractive(false);
      if (mode === 'practice' && choose && node.children.length > 1) {
        pendingChoice = true; choices.replaceChildren(h('div.xs.muted', 'Your opponent could play:'), ...node.children.map((c) => h('button.chip', { onclick: () => { choices.replaceChildren(); pendingChoice = false; oppPlay(c); } }, c.san)));
        return;
      }
      setTimeout(() => { if (alive) oppPlay(expectedChild()); }, 550);
    }
    function oppPlay(child) {
      const m = playSan(child.san); node = child;
      if (mode === 'learn') {
        bubble(child.note ? `They play ${moveLabel(child)} — ${child.note}` : `They play ${moveLabel(child)}. Play on — your next move is coming up.`);
      } else if (child.note) bubble(`${moveLabel(child)} — ${child.note}`);
      advance();
    }
    async function userMove(m) {
      if (locked || finished) return false;
      const want = node.children[0];
      const probe = new Chess(chess.fen()); let mv; try { mv = probe.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
      if (mv.san !== want.san && probe.isCheckmate()) {
        chess.move(mv.san); playForMove(mv, true); show(mv, false); board.clearOverlays(); finished = true; locked = true; board.setInteractive(false);
        sfx('win');
        bubble(h('div', h('b', `${mv.san} is checkmate!`), ` That is even better than the course move ${want.san}. Always look for forcing wins first — the course teaches ${want.san} only when no mate is on.`), 'good');
        stat.textContent = `Mistakes: ${mistakes}`;
        (node.lineIds.length ? node.lineIds : [lineIdx]).forEach((li) => record(course.id, li, mistakes === 0));
        choices.replaceChildren(h('div.row', h('button.btn.primary', { onclick: () => { if (mode === 'drill') { qi = Math.min(qi + 1, queue.length - 1); } restart(); } }, icon('repeat', 16), mode === 'drill' ? 'Next variation' : 'Again')));
        return true;
      }
      if (mode === 'learn') {
        if (mv.san === want.san) {
          chess.move(mv.san); playForMove(mv, chess.inCheck()); show(mv, false); board.clearOverlays(); node = want;
          bubble(`${moveLabel(want)} ✓ — exactly the move of the line.`, 'good');
          advance(); return true;
        }
        // gentle correction only: name the right move and why, board stays live for another try —
        // no mistake counter, no engine verdict, no failure state
        const idea = want.note || '';
        bubble(h('div', 'Not quite — in this line you play ', h('b', want.san), idea ? `. ${idea}` : '.', ' Have another go.'));
        board.setPosition(chess.fen(), { animate: false, check: checkSquare(chess) });
        return false;
      }
      if (mv.san === want.san) {
        chess.move(mv.san); playForMove(mv, chess.inCheck()); show(mv, false); board.clearOverlays(); node = want; hintLevel = 0;
        bubble(`${moveLabel(want)} ✓ ${want.note || ''}`, 'good');
        advance(); return true;
      }
      // not the repertoire move. Checkmate always wins; otherwise ask the engine, and give ONE honest verdict.
      locked = true; board.setPosition(chess.fen(), { animate: false, check: checkSquare(chess) });
      const wantUci = uciOf(new Chess(chess.fen()).move(want.san));
      const box = h('div', h('b', `${mv.san} is not the course move.`), ' Checking it with the engine…');
      const b = h('div.say', box); say.prepend(b); revealBelow(b);
      const verdict = await engineVerdict(mv, wantUci, want);
      if (!alive) return false;
      const tail = h('div.row.tight.mt-s', playChip(`Play ${want.san}`, () => playSuggested(want.san)));
      if (verdict && verdict.fine) { b.className = 'say good'; stat.textContent = `Mistakes: ${mistakes}`; }
      else { mistakes++; board.shake(); sfx('bad'); b.className = 'say bad'; stat.textContent = `Mistakes: ${mistakes}`; }
      box.replaceChildren(...(verdict ? verdict.nodes : [h('b', `${mv.san} is not the course move.`)]), h('div.small.mt-s', 'The course plays ', h('b', want.san), want.note ? ` — ${want.note}` : '.'), tail);
      locked = false; board.setArrows([]);
      return false;
    }
    /** One search for both moves. Returns {fine, nodes}: "fine" means the move you played is sound too, so it is not scored as a mistake. */
    async function engineVerdict(mv, wantUci, want) {
      try {
        const e = await ctx.engine(); if (!alive) return null;
        const base = chess.fen(); const after = new Chess(base); after.move(mv.san);
        if (!engineSafe(base) || !engineSafe(after.fen())) return null;
        const j = await judgeMove(e, base, uciOf(mv), { depth: 15, movetime: 2000, verify: true });
        const loss = j.loss, ev = fmtEval(j.playedEval);
        const why = positionalWhy(base, j.best);
        const bestSan = sanOf(base, j.best);
        if (loss <= 10) return { fine: true, nodes: [h('b', `${mv.san} is a sound move too (${ev}).`), ' It is not scored as a mistake — but this course teaches the move below so every line stays consistent.'] };
        if (loss <= 40) return { fine: false, nodes: [h('b', `${mv.san} is playable (${ev}) but gives up part of your edge.`), j.best && bestSan !== want.san ? ` The engine prefers ${bestSan}${why ? ` — ${why}` : ''}.` : ''] };
        return { fine: false, nodes: [h('b', `${mv.san} is a mistake here (${ev}).`), j.best ? ` The engine's choice is ${bestSan}${why ? ` — ${why}` : ''}.` : ''] };
      } catch (er) { return null; }
    }
    function hint() {
      if (locked || finished || !node.children.length) return;
      hintLevel++;
      const want = node.children[0];
      const uci = uciOf(new Chess(chess.fen()).move(want.san));
      const hh = makeHint(chess.fen(), uci, Math.min(3, hintLevel));
      board.setHint([hh.from, hintLevel >= 3 ? hh.to : null].filter(Boolean));
      if (hintLevel >= 3) board.setArrows([{ from: hh.from, to: hh.to, color: '#62b8ff', opacity: 0.85 }]);
      mistakes += hintLevel >= 3 ? 1 : 0;
      bubble(hintLevel === 1 ? `Think about the plan: ${planHint()}` : hintLevel >= 3 ? h('div', hh.text, h('div.row.tight.mt-s', playChip(`Play ${want.san}`, () => playSuggested(want.san)))) : hh.text);
    }
    /** A one-line, position-true nudge for the first hint level. */
    function planHint() {
      try { const sp = stagePlan(chess.fen(), learnerSide, { max: 1 }); const p = sp.plan[0]; if (p) return `${p.head}${/[.!?]$/.test(p.head) ? '' : '.'} ${p.text}`; } catch (e) { /* fall through */ }
      return 'finish development, castle, and fight for the centre.';
    }
    function revealMove() {
      if (locked || finished || !node.children.length) return;
      const want = node.children[0]; const uci = uciOf(new Chess(chess.fen()).move(want.san));
      mistakes++; board.setArrows([{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: '#5fc88f', opacity: 0.9 }]);
      bubble(h('div', `The move is `, h('b', want.san), `.${want.note ? ' ' + want.note : ''}`, h('div.row.tight.mt-s', playChip(`Play ${want.san}`, () => playSuggested(want.san)))));
    }
    /** Play a suggested move for the learner (only while it is still the expected move of the position they are looking at). */
    function playSuggested(san) {
      if (locked || finished) return;
      const want = node.children[0];
      if (!want || want.san !== san) { toast('That suggestion was for an earlier position'); return; }
      let m; try { m = new Chess(chess.fen()).move(san); } catch (e) { return; }
      board.setArrows([]); board.setHint([]);
      userMove({ from: m.from, to: m.to, promotion: m.promotion });
    }
    /** The next variation after this one (inside the chapter being learned, else the whole course). */
    function nextInSet() { const set = chapterQueue || plan.sequence; const k = set.indexOf(lineIdx); return k >= 0 && k + 1 < set.length ? set[k + 1] : null; }
    /** Carry the position on into a coached middlegame against Stockfish. */
    function playItOut() {
      const out = outcomeOf(course.lines[lineIdx].plan);
      let sp = null; try { sp = stagePlan(chess.fen(), learnerSide, { max: 3 }); } catch (e) { sp = null; }
      const bullets = [...(out ? [out] : []), ...(sp ? sp.plan.map((p) => `${p.head}${/[.!?]$/.test(p.head) ? '' : '.'} ${p.text}`) : []), ...(sp ? sp.watch.slice(0, 1).map((w) => w.text) : []), 'Ask the 3 questions every move: what changed, which is my worst piece, what does the pawn structure say?'];
      const lesson = { id: `op-${course.id}-${lineIdx}`, name: `${course.name}: play it out`, icon: course.icon, summary: course.lines[lineIdx].name, side: learnerSide, moves: 12, fen: chess.fen(), plan: bullets };
      alive = false; teardown(); document.body.classList.remove('in-learn');
      teardown = guidedLesson(root, ctx, 'middlegames', lesson, () => { draw(); root.replaceChildren(head, body); }) || (() => {});
    }
    const playOutBtn = () => (chess.isGameOver() ? null : h('button.btn', { onclick: () => playItOut() }, icon('play', 16), 'Play it out vs Stockfish'));
    /** What the finished position asks for, built from the board plus where the line ends (engine evaluation). */
    function endPlanText(li) {
      const out = outcomeOf(course.lines[li].plan);
      let t = ''; try { t = stageText(stagePlan(chess.fen(), learnerSide)); } catch (e) { t = ''; }
      return [out, t].filter(Boolean).join(' ');
    }
    function complete() {
      finished = true; locked = true; board.setInteractive(false);
      const clean = mistakes === 0;
      const line = course.lines[lineIdx];
      // credit every line that passes through this leaf
      const credited = node.lineIds.length ? node.lineIds : [lineIdx];
      if (mode === 'learn') {
        credited.forEach((li) => record(course.id, li, false)); // guided play counts as study, not a clean recall
        sfx('good');
        bubble(`That's the whole ${line.name} — and you played every move yourself. Now try Practice, where you recall the moves without me naming them.`, 'good');
        drawStage();
        const endTxt = endPlanText(credited[0]); if (endTxt) bubble(endTxt);
        choices.replaceChildren(h('div.row', h('button.btn.primary', { onclick: () => start('practice') }, icon('target', 16), 'Practice this line'),
          nextInSet() != null ? h('button.btn', { onclick: () => { st.li = nextInSet(); start('learn', chapterQueue ? { chapter: chapterQueue } : {}); } }, 'Learn next variation') : null,
          playOutBtn(), h('button.btn', { onclick: () => start('drill') }, icon('zap', 16), 'Drill every variation')));
        stat.textContent = 'Guided play complete';
        return;
      }
      credited.forEach((li) => record(course.id, li, clean));
      sfx(clean ? 'win' : 'good');
      bubble(clean ? `Perfect! ${line.name} learned without a single mistake.` : `Line complete with ${mistakes} slip${mistakes === 1 ? '' : 's'}. Repeat it until you can play it cleanly.`, clean ? 'good' : '');
      drawStage();
      const endTxt = endPlanText(credited[0]); if (endTxt) bubble(`What next? ${endTxt}`);
      if (mode === 'drill') {
        roundResults.push({ li: lineIdx, clean, mistakes });
        const last = qi + 1 >= queue.length;
        if (last) {
          const cleanN = roundResults.filter((r) => r.clean).length;
          bubble(`Round complete: you drilled all ${queue.length} variations — ${cleanN} clean, ${queue.length - cleanN} with slips.`, cleanN === queue.length ? 'good' : '');
          choices.replaceChildren(h('div.card.flat', h('b', 'Round summary'), ...roundResults.map((r) => h('div.row.between.small', h('span', course.lines[r.li].name), h('span.tag', { class: r.clean ? 'good' : 'warn' }, r.clean ? 'Clean' : `${r.mistakes} slip${r.mistakes === 1 ? '' : 's'}`)))),
            h('div.row.mt', h('button.btn.primary', { onclick: () => start('drill') }, icon('repeat', 16), 'Another round'), h('button.btn', { onclick: () => { alive = false; draw(); root.replaceChildren(head, body); } }, 'Back to the course')));
        } else {
          choices.replaceChildren(h('div.row', h('button.btn.primary', { onclick: () => { qi++; restart(); } }, icon('right', 16), `Next variation (${qi + 2} of ${queue.length})`)));
        }
      } else {
        choices.replaceChildren(h('div.row', h('button.btn.primary', { onclick: () => restart() }, icon('repeat', 16), 'Again'),
          playOutBtn(), nextInSet() != null ? h('button.btn', { onclick: () => { st.li = nextInSet(); start('practice'); } }, 'Practice next variation') : null,
          h('button.btn', { onclick: () => start('drill') }, icon('zap', 16), 'Drill every variation')));
      }
      stat.textContent = `Mistakes: ${mistakes}`;
    }
    restart();
    return () => { alive = false; asker.destroy(); board.destroy(); };
  }

  draw();
  root.replaceChildren(head, body);
  st.li = plan.main;
  if (ctx.query.start) { st.li = ctx.query.line != null ? +ctx.query.line : plan.main; if (ctx.query.start === 'quiz') start('explore', { quiz: true }); else start(ctx.query.start); }
  return () => teardown();
}
