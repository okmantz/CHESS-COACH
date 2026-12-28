// The eye trainer: run CCTA (Checks, Captures, Threats, Activate) on real positions, either as quick drills or while playing a
// game, with the coach marking what you saw and what you missed.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { Board } from '../board.js';
import { botMove } from '../bot.js';
import { judgeMove } from '../judge.js';
import { STEPS, checksIn, capturesIn, threatsIn, leastActive, activityScore, grade, moveUses } from '../ccta.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe, gameOverReason } from '../chessutil.js';
import { classBadge } from '../components.js';
import { moveInsight, narrateInsight, hangingPieces } from '../insight.js';
import { explainPanel, whyNotPanel } from '../explainui.js';
import { currentRung, tier } from '../ladder.js';
import { PUZZLES } from '../data/puzzles.js';
import { play as sfx, playForMove } from '../sound.js';
import { createRecorder, resultOf } from '../gamelog.js';
import { revealBelow } from '../playout.js';
import { markDaily } from '../daily.js';

const GREEN = '#5fc88f', RED = '#ef6b6b', BLUE = '#62b8ff';

export const eyeStats = () => store.get().eye || {};
function tally(step, hit, total) {
  store.update((s) => { s.eye = s.eye || {}; const e = s.eye[step] || (s.eye[step] = { hit: 0, total: 0 }); e.hit += hit; e.total += total; });
  if (total) store.observe({ skill: step === 'best' ? 'tactics' : 'safety', level: 1100, score: hit / total, weight: 0.4 });
}

/** Menu: play a game with the scan, or drill positions. */
export function eyeTrainer(root, ctx, back) {
  let teardown = () => {};
  const menu = () => {
    teardown(); teardown = () => {};
    document.body.classList.remove('in-learn');
    const st = eyeStats();
    const pct = (k) => (st[k] && st[k].total ? `${Math.round((100 * st[k].hit) / st[k].total)}%` : '—');
    root.replaceChildren(
      h('button.back', { onclick: back }, icon('left', 16), 'Train'),
      h('h1', 'Train your eye: CCTA'),
      h('p.muted', 'Before every move, look for Checks, Captures and Threats, then Activate your worst piece. Do it slowly here until it happens by itself in real games.'),
      h('div.card.mb.grid.g4', ...STEPS.map((s) => h('div.stat', h('b', pct(s.id)), h('span', s.name)))),
      h('div.grid.g2',
        h('button.card.click', { onclick: () => game(true) }, h('b', 'Play a game: full scan'), h('div.small.muted', `Play ${tier(currentRung()).who}. Before each move you work through all four steps.`)),
        h('button.card.click', { onclick: () => game(false) }, h('b', 'Play a game: quick scan'), h('div.small.muted', 'Just move. The coach then tells you which check, capture or threat you walked past.')),
        h('button.card.click', { onclick: () => drill() }, h('b', 'Position drill (5 positions)'), h('div.small.muted', 'No opponent. Pure pattern spotting on sharp positions.'))),
      h('div.card.flat.mt', h('b', 'The order matters'), h('ol.small.muted', STEPS.map((s) => h('li', h('b', `${s.letter} · ${s.name}. `), s.ask)))));
  };

  /* ------------------------------------------------ shared scan on one position */
  function makeScreen(label, side) {
    const settings = store.get().settings;
    const board = new Board(h('div'), { orientation: side, coords: settings.coords, legalDots: settings.legalDots, animate: settings.animations, autoQueen: true, interactive: false });
    const rail = h('div.ccta-rail'), prompt = h('div'), feed = h('div.cp-feed'), actions = h('div.row.tight'), extra = h('div'), stat = h('div.small.muted');
    document.body.classList.add('in-learn');
    root.replaceChildren(h('div.row.between.learn-top', h('button.back', { onclick: () => menu() }, icon('left', 16), 'Eye training'), h('span.tag.accent', label)),
      h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), stat),
        h('div.side-col', h('div.card', rail, prompt, actions, feed), extra)));
    const say = (node, kind = '') => { const b = h('div.say', { class: kind }, node); feed.prepend(b); while (feed.children.length > 5) feed.lastChild.remove(); revealBelow(b); };
    const drawRail = (at, scores = {}) => rail.replaceChildren(...STEPS.map((s, i) => h('div.ccta-pill', { class: i === at ? 'on' : scores[s.id] != null ? 'done' : '' }, h('b', s.letter), h('span', s.name), scores[s.id] != null ? h('i', scores[s.id]) : null)));
    return { board, rail, prompt, feed, actions, extra, stat, say, drawRail };
  }

  /** Walk the four steps on `chess`, then call done(). */
  function runScan(ui, chess, done, alive) {
    const { board, prompt, actions, say, drawRail } = ui;
    const fen = chess.fen();
    const scores = {}, facts = {};
    let i = 0;
    const next = () => { i++; if (i >= STEPS.length) { board.setSquareMode(null); board.clearOverlays(); drawRail(-1, scores); done(scores, facts); } else step(); };
    function step() {
      if (!alive()) return;
      const s = STEPS[i];
      drawRail(i, scores);
      board.setSquareMode(null); board.setInteractive(false); board.clearOverlays();
      const count = h('span.tag');
      prompt.replaceChildren(h('div.task-ask', icon('eye', 18), h('span', s.ask)), count);
      const picked = new Set();
      if (s.id === 'checks' || s.id === 'captures') {
        const truth = s.id === 'checks' ? checksIn(fen) : capturesIn(fen);
        facts[s.id] = truth;
        const keys = truth.map((t) => t.key);
        const paint = () => { count.textContent = `Found ${picked.size}`; board.setArrows([...picked].map((k) => ({ from: k.slice(0, 2), to: k.slice(2, 4), color: GREEN, opacity: 0.85 }))); };
        board.o.canSelect = (sq) => !!chess.get(sq) && chess.get(sq).color === chess.turn();
        board.o.legalTargets = (sq) => legalTargetsFor(chess, sq);
        board.o.onMove = (m) => {
          const k = m.from + m.to;
          if (keys.includes(k)) { picked.add(k); sfx('good'); setTimeout(paint, 0); }
          else { sfx('bad'); say(`That move is not a ${s.id === 'checks' ? 'check' : 'capture'}.`, 'bad'); }
          return false;
        };
        board.setInteractive(true); paint();
        actions.replaceChildren(h('button.btn.primary', { onclick: () => {
          const g = grade([...picked], keys);
          tally(s.id, g.hit.length, keys.length);
          scores[s.id] = `${g.hit.length}/${keys.length}`;
          board.setInteractive(false);
          board.setArrows(truth.map((t) => ({ from: t.from, to: t.to, color: g.hit.includes(t.key) ? GREEN : RED, opacity: 0.85 })));
          const line = (t) => s.id === 'checks'
            ? `${t.san}${t.mate ? ' — it is MATE' : t.safe ? ' — safe check' : ' — but the piece can be taken'}`
            : `${t.san} — ${t.verdict === 'wins' ? 'wins material' : t.verdict === 'trade' ? 'an even trade' : 'loses material'}`;
          say(h('div', h('b', !keys.length ? `Correct: there are no ${s.id} here.` : g.missed.length ? `You missed ${g.missed.length}.` : `All ${keys.length} found.`), keys.length ? h('ul.ex-points', truth.map((t) => h('li', { class: g.hit.includes(t.key) ? '' : 'missed' }, line(t)))) : null), g.missed.length ? 'bad' : 'good');
          actions.replaceChildren(h('button.btn.primary', { onclick: next }, 'Next step', icon('right', 16)));
        } }, picked.size ? 'Done' : 'Done / there are none'));
        return;
      }
      // tap steps
      const info = s.id === 'threats' ? threatsIn(fen) : leastActive(fen);
      facts[s.id] = info;
      const paint = () => { count.textContent = `Marked ${picked.size}`; board.setMarks(Object.fromEntries([...picked].map((q) => [q, 'info']))); };
      board.setSquareMode((q) => {
        const p = chess.get(q);
        if (!p || p.color !== chess.turn()) return;
        if (s.id === 'activate') picked.clear();
        if (picked.has(q)) picked.delete(q); else picked.add(q);
        paint();
      });
      paint();
      actions.replaceChildren(h('button.btn.primary', { onclick: () => {
        board.setSquareMode(null);
        let ok, hit, total;
        if (s.id === 'threats') {
          const g = grade([...picked], info.squares);
          hit = g.hit.length; total = Math.max(info.squares.length, 1); ok = !g.missed.length && !g.extra.length;
          if (!info.squares.length) hit = picked.size ? 0 : 1;
          const marks = {}; info.squares.forEach((q) => { marks[q] = 'ring-bad'; }); g.extra.forEach((q) => { marks[q] = 'ring-warn'; });
          board.setMarks(marks);
          say(h('div', h('b', !info.squares.length ? (picked.size ? 'Nothing of yours can be won right now.' : 'Correct: nothing of yours can be won right now.') : ok ? 'You saw every threat.' : `In danger: ${info.squares.join(', ')}.`),
            info.notes.length ? h('ul.ex-points', info.notes.slice(0, 3).map((n) => h('li', n))) : null), ok ? 'good' : 'bad');
          scores[s.id] = `${hit}/${total}`;
        } else {
          ok = !info.squares.length || info.squares.some((q) => picked.has(q));
          hit = ok ? 1 : 0; total = 1;
          board.setMarks(Object.fromEntries(info.squares.map((q) => [q, 'ring-good'])));
          say(h('div', h('b', ok ? 'Yes. ' : 'Look again. '), info.why, ' Ask: where would it like to be?'), ok ? 'good' : 'bad');
          scores[s.id] = ok ? '✓' : '✗';
        }
        tally(s.id, hit, total);
        drawRail(i, scores);
        actions.replaceChildren(h('button.btn.primary', { onclick: next }, i === STEPS.length - 1 ? 'Now choose your move' : 'Next step', icon('right', 16)));
      } }, 'Done'));
    }
    step();
  }

  /* ------------------------------------------------ drill */
  function drill() {
    teardown();
    let alive = true, n = 0, explain = null;
    const pool = PUZZLES.filter((p) => { try { return checksIn(p.f).length && capturesIn(p.f).length > 1; } catch (e) { return false; } });
    const ui = makeScreen('Position drill', 'w');
    const load = () => {
      const p = pool[Math.floor(Math.random() * pool.length)];
      const chess = new Chess(p.f);
      ui.board.flip(chess.turn()); ui.board.setSquareMode(null); ui.board.clearOverlays();
      ui.board.setPosition(p.f, { animate: false, check: checkSquare(chess) });
      ui.feed.replaceChildren(); ui.extra.replaceChildren();
      ui.stat.textContent = `Position ${n + 1} of 5 · ${chess.turn() === 'w' ? 'White' : 'Black'} to move`;
      runScan(ui, chess, (scores, facts) => {
        n++;
        if (n >= 5) markDaily('eye');
        ui.extra.replaceChildren(scanSummaryCard(facts));
        findBestMove(ui, chess, p, () => alive, (explainRef) => { explain = explainRef; }, () => { if (explain) explain.cancel(); explain = null; if (n >= 5) menu(); else load(); }, n >= 5);
      }, () => alive);
    };
    load();
    teardown = () => { alive = false; if (explain) explain.cancel(); ui.board.destroy(); };
  }

  /** What the four steps turned up, as a short candidate list: the bridge between "scanning" and "choosing". */
  function scanSummaryCard(f) {
    const rows = [];
    const mate = (f.checks || []).find((c) => c.mate);
    if (mate) rows.push(['Checks', `${mate.san} is checkmate.`]);
    else if ((f.checks || []).length) { const safe = f.checks.filter((c) => c.safe).map((c) => c.san); rows.push(['Checks', safe.length ? `Safe: ${safe.join(', ')}.` : 'Only checks where the piece can be taken back.']); }
    else rows.push(['Checks', 'None available.']);
    const win = (f.captures || []).filter((c) => c.verdict === 'wins').map((c) => c.san);
    rows.push(['Captures', win.length ? `Win material: ${win.join(', ')}.` : (f.captures || []).length ? 'Only even trades or losing captures.' : 'None available.']);
    const th = f.threats || { squares: [] };
    rows.push(['Threats', th.squares.length ? `Your piece on ${th.squares.join(', ')} can be won.` : 'Nothing of yours can be won right now.']);
    const act = f.activate || { squares: [] };
    rows.push(['Activate', act.squares.length ? `Worst piece: ${act.squares.join(', ')}.` : 'Everything is working.']);
    return h('div.card', h('h4', 'What your scan found'), h('ul.ex-points', rows.map(([k, v]) => h('li', h('b', `${k}: `), v))), h('div.small.muted', 'The best move usually uses one of these. Pick it now.'));
  }

  /**
   * After the scan: the player makes the move. The position's engine-verified best move counts, and so does any move the engine
   * rates as good as it. Anything weaker is explained, and the player can try again or see why the best move works.
   */
  function findBestMove(ui, chess, p, alive, setExplain, next, last) {
    const { board, prompt, actions, say, extra } = ui;
    const fen = p.f, side = chess.turn(), bestUci = p.m[0];
    const bestSan = (() => { try { return new Chess(fen).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }).san; } catch (e) { return bestUci; } })();
    let busy = false, solved = false, tries = 0;
    const ready = () => {
      board.setSquareMode(null); board.clearOverlays();
      board.setPosition(fen, { animate: false, check: checkSquare(chess) });
      board.o.canSelect = (sq) => !busy && !solved && !!chess.get(sq) && chess.get(sq).color === side;
      board.o.legalTargets = (sq) => legalTargetsFor(chess, sq);
      board.o.onMove = (m) => attempt(m);
      board.setInteractive(true);
      prompt.replaceChildren(h('div.task-ask', icon('target', 18), h('span', 'Scan complete. Now play the best move on the board.')));
      const hintBtn = h('button.btn', { onclick: () => {
        const uses = moveUses(fen, bestUci);
        say(uses.length ? `Hint: the best move uses ${uses.join(' and ')}.` : 'Hint: no check or capture here. Look for the move that improves your worst piece or stops their threat.', 'hint');
        if (tries >= 1) board.setHint([bestUci.slice(0, 2)]);
      } }, icon('bulb', 16), 'Hint');
      actions.replaceChildren(hintBtn, h('button.btn', { onclick: () => showBest(false) }, icon('eye', 16), 'Show the best move'));
    };
    const showBest = (afterTry) => {
      solved = true; board.setInteractive(false);
      board.setPosition(fen, { animate: false, check: checkSquare(chess) });
      board.setArrows([{ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), color: GREEN, opacity: 0.9 }]);
      const ex = explainPanel({ ctx, board, fen, known: p.m }); setExplain(ex);
      extra.replaceChildren(h('div.card', ex.el));
      prompt.replaceChildren(h('div.task-ask', icon('info', 18), h('span', `The best move is ${bestSan}.`)));
      actions.replaceChildren(h('button.btn.primary', { onclick: next }, last ? 'Finish' : 'Next position', icon('right', 16)));
    };
    async function attempt(m) {
      if (busy || solved || !alive()) return false;
      const uci = m.from + m.to + (m.promotion || '');
      const after = new Chess(fen); let mv;
      try { mv = after.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
      busy = true; tries++;
      board.setInteractive(false); board.clearOverlays();
      board.setPosition(after.fen(), { lastMove: { from: mv.from, to: mv.to }, animate: false, check: checkSquare(after) });
      playForMove(mv, after.inCheck());
      const uses = moveUses(fen, uci);
      let j = null;
      if (uci !== bestUci) {
        prompt.replaceChildren(h('div.small.muted', 'Checking your move against the engine…')); actions.replaceChildren();
        try { const e = await ctx.engine(); if (engineSafe(fen)) j = await judgeMove(e, fen, uci, { depth: 14, movetime: 1500, verify: true }); } catch (e) { j = null; }
        if (!alive()) return true;
      }
      const best = uci === bestUci || (j && (j.isTop || j.loss <= 2));
      if (best) {
        solved = true; tally('best', 1, 1); sfx('good');
        board.setMarks({ [mv.to]: 'ring-good' });
        say(h('div', h('b', uci === bestUci ? `${mv.san} — the best move.` : `${mv.san} — as strong as ${bestSan}.`),
          h('div.small', narrateInsight(moveInsight(fen, uci), { max: 2 }).join(' ')),
          h('div.row.tight.mt-s', uses.length ? uses.map((u) => h('span.tag.good', u)) : h('span.tag', 'A quiet move'))), 'good');
        const ex = explainPanel({ ctx, board, fen, known: uci === bestUci ? p.m : [uci], title: `Why ${mv.san} works` }); setExplain(ex);
        extra.replaceChildren(h('div.card', ex.el));
        prompt.replaceChildren(h('div.task-ask', icon('award', 18), h('span', tries === 1 ? 'Found it on the first try.' : `Found it on try ${tries}.`)));
        actions.replaceChildren(h('button.btn.primary', { onclick: next }, last ? 'Finish' : 'Next position', icon('right', 16)));
      } else {
        tally('best', 0, 1); sfx('bad');
        const close = j && j.loss <= 6;
        say(h('div', h('b', close ? `${mv.san} is playable, but not the best.` : `${mv.san} is not the best move.`),
          h('div.small', close ? 'A stronger move exists. Look at your scan again.' : 'Check what your scan found: does this move use a check, a capture, a threat or an activation?')), close ? '' : 'bad');
        prompt.replaceChildren(h('div.task-ask', icon('info', 18), h('span', 'Try again, or see what was wrong with that move.')));
        extra.replaceChildren(h('div.card', whyNotPanel({ ctx, fen, uci, bestUci })));
        busy = false;
        actions.replaceChildren(
          h('button.btn.primary', { onclick: () => { extra.replaceChildren(); ready(); } }, icon('undo', 15), 'Try again'),
          h('button.btn', { onclick: () => showBest(true) }, icon('eye', 16), 'Show the best move'));
      }
      return true;
    }
    ready();
  }

  /* ------------------------------------------------ game */
  function game(full) {
    teardown();
    let alive = true, token = 0, explain = null, moves = 0;
    const me = 'w';
    const level = currentRung();
    const chess = new Chess();
    const glog = createRecorder({ source: 'eye', title: full ? 'Eye trainer: full scan game' : 'Eye trainer: quick scan game', color: me, opp: `${tier(level).who}`, oppElo: Number(tier(level).elo) || undefined, level });
    let ended = false;
    const ui = makeScreen(full ? 'Full scan' : 'Quick scan', me);
    const { board, prompt, actions, say, extra, stat, drawRail } = ui;
    const show = (mv) => board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: false, check: checkSquare(chess) });
    const clearExplain = () => { if (explain) { explain.cancel(); explain = null; } extra.replaceChildren(); };
    const live = (t) => () => alive && token === t;
    // premoves only in the quick game: the full scan asks you to look at the position before every move
    if (!full) board.o.premove = { color: me, active: () => alive && !ended && !explain && chess.turn() !== me };

    function myMove() {
      board.setSquareMode(null);
      board.o.canSelect = (sq) => !!chess.get(sq) && chess.get(sq).color === me && chess.turn() === me;
      board.o.legalTargets = (sq) => legalTargetsFor(chess, sq);
      board.o.onMove = (m) => play(m);
      board.setInteractive(true);
      prompt.replaceChildren(h('div.task-ask', icon('target', 18), h('span', full ? 'Now make your move: does it check, capture, threaten or activate?' : 'Your move. Run C-C-T-A in your head first.')));
      actions.replaceChildren(h('button.btn.small', { onclick: () => restart() }, icon('repeat', 15), 'New game'));
      board.playPremove();
    }
    function turn() {
      if (!alive || finished()) return;
      if (chess.turn() !== me) return reply();
      board.clearOverlays();
      // the opening move has nothing to scan
      if (full && moves >= 1) { const t = ++token; runScan(ui, chess, (scores, facts) => { if (live(t)()) { extra.replaceChildren(scanSummaryCard(facts)); myMove(); } }, live(t)); } else { drawRail(-1); myMove(); }
    }
    async function play(m) {
      if (chess.turn() !== me) return false;
      const before = chess.fen();
      let mv; try { mv = chess.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
      const t = ++token; moves++; glog.sync(chess.history());
      if (moves === 10) markDaily('eye');
      clearExplain(); board.setInteractive(false); board.clearOverlays(); playForMove(mv, chess.inCheck()); show(mv);
      prompt.replaceChildren(h('div.small.muted', 'Checking your move…')); actions.replaceChildren();
      const uses = moveUses(before, uciOf(mv));
      let j = null;
      try { const e = await ctx.engine(); if (engineSafe(before) && !chess.isGameOver()) j = await judgeMove(e, before, uciOf(mv), { depth: 14, movetime: 1500, verify: true }); } catch (e) { j = null; }
      if (!live(t)()) return true;
      const ins = moveInsight(before, uciOf(mv));
      const gain = activityScore(chess.fen(), me) - activityScore(before, me);
      const missed = [];
      if (!full) {
        const mate = checksIn(before).find((c) => c.mate); if (mate && mate.uci !== uciOf(mv)) missed.push(`${mate.san} was checkmate.`);
        const win = capturesIn(before).filter((c) => c.verdict === 'wins' && c.uci !== uciOf(mv)); if (win.length && !mv.captured) missed.push(`You could have won material with ${win.map((c) => c.san).join(' or ')}.`);
        const danger = threatsIn(before).squares; const still = hangingPieces(chess.fen(), me).map((x) => x.square);
        if (danger.some((q) => still.includes(q))) missed.push(`Your piece on ${danger.filter((q) => still.includes(q)).join(', ')} is still hanging.`);
      }
      const good = !j || j.loss <= 5;
      let bestSan = null;
      if (j && !j.isTop) bestSan = new Chess(before).move({ from: j.best.slice(0, 2), to: j.best.slice(2, 4), promotion: j.best[4] }).san;
      say(h('div', h('div.row.tight', j ? classBadge(j.cls) : null, h('b', mv.san)),
        h('div.small', narrateInsight(ins, { max: 2 }).join(' ')),
        h('div.row.tight.mt-s', uses.length ? uses.map((u) => h('span.tag.good', u)) : h('span.tag.warn', 'No check, capture, threat or activation')),
        h('div.xs.muted.mt-s', gain > 0 ? `Your pieces gained ${gain} square${gain === 1 ? '' : 's'} of activity.` : gain < 0 ? `Your pieces lost ${-gain} square${gain === -1 ? '' : 's'} of activity.` : 'Your piece activity is unchanged.'),
        missed.length ? h('ul.ex-points', missed.map((x) => h('li.missed', x))) : null), good ? 'good' : 'bad');
      sfx(good ? 'good' : 'bad');
      if (!good && bestSan) {
        // stop here so the learner can look, take it back, or carry on
        prompt.replaceChildren(h('div.task-ask', icon('info', 18), h('span', `There was a stronger move: ${bestSan}.`)));
        actions.replaceChildren(
          h('button.btn.primary', { onclick: () => { board.clearPremoves(); clearExplain(); chess.undo(); moves--; show(null); board.setArrows([{ from: j.best.slice(0, 2), to: j.best.slice(2, 4), color: BLUE, opacity: 0.85 }]); myMove(); explain = explainPanel({ ctx, board, fen: before, known: [j.best] }); extra.replaceChildren(h('div.card', explain.el)); } }, icon('undo', 15), 'Take back and show why'),
          h('button.btn', { onclick: () => { clearExplain(); reply(); } }, 'Play on'));
        return true;
      }
      if (!finished()) reply();
      return true;
    }
    async function reply() {
      const t = ++token;
      board.setInteractive(false); actions.replaceChildren(); stat.textContent = 'They are thinking…';
      try {
        const e = await ctx.engine();
        const r = await botMove(e, chess.fen(), level);
        if (!live(t)()) return;
        await new Promise((res) => setTimeout(res, 350)); if (!live(t)()) return;
        const before = chess.fen();
        const mv = chess.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), promotion: r.uci[4] });
        glog.sync(chess.history());
        playForMove(mv, chess.inCheck()); show(mv);
        stat.textContent = `They played ${mv.san}`;
        say(h('div', h('b', `They play ${mv.san}. `), narrateInsight(moveInsight(before, r.uci), { max: 1, mine: false }).join(' ')));
        turn();
      } catch (er) { stat.textContent = 'The engine is not available.'; }
    }
    function finished() {
      const r = gameOverReason(chess);
      if (!r) return false;
      token++; board.clearPremoves(); board.setInteractive(false); markDaily('eye');
      if (!ended) { ended = true; glog.finish(chess.history(), resultOf(chess, me)); }
      prompt.replaceChildren(h('div.task-ask', icon('award', 18), h('span', chess.isCheckmate() ? (chess.turn() === me ? 'Checkmated. Next game: check their checks first.' : 'Checkmate — you win!') : `Draw by ${r}.`)));
      actions.replaceChildren(h('button.btn.primary', { onclick: () => restart() }, 'New game'), h('button.btn', { onclick: () => menu() }, 'Done'));
      return true;
    }
    function restart() { game(full); }
    stat.textContent = `You are White against ${tier(level).who} (${tier(level).elo}).`;
    show(null); turn();
    if (full) say('Open however you like. The four-step scan starts from your second move.');
    teardown = () => { if (!ended) glog.leave(chess.history()); alive = false; token++; clearExplain(); board.destroy(); };
  }

  menu();
  return () => { teardown(); document.body.classList.remove('in-learn'); };
}
