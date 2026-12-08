// "Learn to play like ..." — a hub of grandmasters, and for each one their setup and rules plus two ways to practise:
// guess the moves of one of their real games, or play your own game with their rules checked on every move.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, pageHead } from '../ui.js';
import { Board } from '../board.js';
import { MASTERS, masterById } from '../data/masters.js';
import { MASTER_GAMES } from '../data/mastergames.js';
import { courseById } from '../data/openings.js';
import { checkMove, styleScore } from '../masterrules.js';
import { countAttack } from '../attackcount.js';
import { botMove } from '../bot.js';
import { currentRung, tier } from '../ladder.js';
import { judgeMove } from '../judge.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe, gameOverReason } from '../chessutil.js';
import { classBadge } from '../components.js';
import { moveInsight, narrateInsight } from '../insight.js';
import { explainPanel } from '../explainui.js';
import { play as sfx, playForMove } from '../sound.js';
import { revealBelow } from '../playout.js';

const record = (id) => (store.get().lessons.masters || {})[id] || { guess: 0, style: 0, games: 0 };
const save = (id, patch) => store.update((s) => { s.lessons.masters = s.lessons.masters || {}; s.lessons.masters[id] = { ...record(id), ...patch }; });

export function mastersHub(crumb, searchInput) {
  const list = h('div');
  const draw = (q = '') => {
    const words = q.toLowerCase().trim();
    const hit = MASTERS.filter((m) => !words || `${m.name} ${m.tag} ${m.style} ${m.title}`.toLowerCase().includes(words));
    const card = (m) => {
      const r = record(m.id);
      return h('a.card.click.lesson-row', { href: `#/learn/masters/${m.id}` }, h('div.row.nowrapr',
        h('div.course-icon', initials(m.name)),
        h('div.grow', h('b', `Play like ${m.name}`), h('div.xs.muted', m.tag), h('div.xs.faint', m.title)),
        r.guess || r.games ? h('span.tag.good', r.guess ? `${r.guess}%` : 'Started') : icon('right', 15)));
    };
    list.replaceChildren(...['World champions', 'Other greats'].flatMap((g) => {
      const items = hit.filter((m) => m.group === g);
      return items.length ? [h('h3', g), h('div.grid.g2.mb', items.map(card))] : [];
    }));
    if (!hit.length) list.append(h('div.card.flat.center', h('b', 'No player found')));
  };
  draw();
  return h('div', crumb('Grandmasters', `${MASTERS.length} players`),
    h('p.muted', 'Pick a player. Study their setup and rules, guess their moves in a real game, then play your own game their way.'),
    h('div.mb', searchInput('Search a player or a style…', draw)), list);
}
const initials = (n) => n.split(' ').map((w) => w[0]).slice(0, 2).join('');

/** @returns teardown */
export function masterPage(root, ctx, id, back) {
  const m = masterById(id);
  const game = MASTER_GAMES[id];
  let teardown = () => {};

  function overview() {
    teardown(); teardown = () => {};
    document.body.classList.remove('in-learn');
    const r = record(id);
    const setupRow = (label, moves) => h('div.row.between.setup-row', h('span.small.muted', label), h('b', moves.split(' ').join('  ')));
    root.replaceChildren(
      h('button.back', { onclick: back }, icon('left', 16), 'Grandmasters'),
      h('div.eyebrow', m.title), h('h1', `Play like ${m.name}`), h('p', m.style),
      h('div.grid.g2.mb',
        game ? h('button.card.click', { onclick: () => guess() }, h('b', '1. Guess the move'), h('div.small.muted', `${game.white} – ${game.black}, ${game.site} ${game.year}. Find ${m.name.split(' ').pop()}'s moves.`), r.guess ? h('span.tag.good.mt-s', `Best ${r.guess}%`) : null) : null,
        h('button.card.click', { onclick: () => playLike('w') }, h('b', `${game ? '2' : '1'}. Play like ${m.name.split(' ').pop()} (White)`), h('div.small.muted', 'Your own game. Every move is checked against the rules below.'), r.style ? h('span.tag.good.mt-s', `Best style score ${r.style}%`) : null),
        h('button.card.click', { onclick: () => playLike('b') }, h('b', `${game ? '3' : '2'}. Play like ${m.name.split(' ').pop()} (Black)`), h('div.small.muted', 'The same rules from the other side of the board.'))),
      h('h3', 'The rules'),
      h('ol.master-rules', m.rules.map((x) => h('li', h('b', x.label), h('div.small.muted', x.how)))),
      h('p.xs.faint', 'These are teaching rules distilled from the player’s style, not quotations.'),
      h('h3', 'The setup'),
      h('div.card.mb', setupRow('As White, first moves', m.setup.white), setupRow('As Black against 1.e4', m.setup.vsE4), setupRow('As Black against 1.d4', m.setup.vsD4),
        h('div.small.muted.mt', 'Study these openings:'), h('div.chip-row', m.courses.map(courseById).filter(Boolean).map((c) => h('a.chip', { href: `#/learn/openings/${c.id}` }, c.name)))));
  }

  function screen(label, side) {
    const st = store.get().settings;
    const board = new Board(h('div'), { orientation: side, coords: st.coords, legalDots: st.legalDots, animate: st.animations, autoQueen: true, interactive: false });
    const stat = h('div.small.muted'), prompt = h('div'), meter = h('div'), feed = h('div.cp-feed'), actions = h('div.row.tight'), extra = h('div');
    document.body.classList.add('in-learn');
    root.replaceChildren(h('div.row.between.learn-top', h('button.back', { onclick: () => overview() }, icon('left', 16), m.name), h('span.tag.accent', label)),
      h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), stat),
        h('div.side-col', h('div.card', prompt, meter, actions, feed), extra,
          h('details.card', h('summary', h('b', `${m.name.split(' ').pop()}'s rules`)), h('ol.small.master-rules', m.rules.map((x) => h('li', h('b', x.label), ` — ${x.how}`)))))));
    const say = (node, kind = '') => { const b = h('div.say', { class: kind }, node); feed.prepend(b); while (feed.children.length > 4) feed.lastChild.remove(); revealBelow(b); };
    return { board, stat, prompt, meter, feed, actions, extra, say };
  }
  const ruleList = (res) => {
    const said = res.filter((x) => x.status);
    return said.length ? h('ul.rule-checks', said.map((x) => h('li', { class: x.status }, h('b', m.rules.find((r) => r.check === x.id).label), ` — ${x.text}`))) : h('div.xs.muted', 'None of the rules applied to this move.');
  };

  /* ------------------------------------------------ guess the move */
  function guess() {
    teardown();
    let alive = true, token = 0, explain = null, ply = 0, total = 0, points = 0, tries = 0;
    const moves = game.moves.split(' ');
    const side = game.side;
    const chess = new Chess();
    const ui = screen('Guess the move', side);
    const { board, stat, prompt, actions, extra, say, meter } = ui;
    // skip the first opening moves so that guessing starts where there is something to think about
    const start = Math.min(12, Math.max(0, moves.length - 12)) + (side === 'b' ? 1 : 0);
    let last = null;
    while (ply < start) last = chess.move(moves[ply++]);
    const show = (mv) => board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: false, check: checkSquare(chess) });
    const clear = () => { if (explain) { explain.cancel(); explain = null; } extra.replaceChildren(); };

    function ask() {
      if (!alive) return;
      if (ply >= moves.length) return done();
      if (chess.turn() !== side) { const mv = chess.move(moves[ply++]); playForMove(mv, chess.inCheck()); show(mv); return ask(); }
      tries = 0;
      stat.textContent = `Move ${Math.floor(ply / 2) + 1} · score ${total ? Math.round((100 * points) / total) : 0}%`;
      prompt.replaceChildren(h('div.task-ask', icon('target', 18), h('span', `What did ${m.name.split(' ').pop()} play?`)));
      actions.replaceChildren(h('button.btn.small', { onclick: () => reveal(null) }, icon('eye', 15), 'Show me'));
      board.o.canSelect = (q) => !!chess.get(q) && chess.get(q).color === side;
      board.o.legalTargets = (q) => legalTargetsFor(chess, q);
      board.o.onMove = (mv) => attempt(mv);
      board.setInteractive(true);
    }
    function attempt(input) {
      const probe = new Chess(chess.fen());
      let mv; try { mv = probe.move({ from: input.from, to: input.to, promotion: input.promotion }); } catch (e) { return false; }
      if (mv.san.replace(/[+#]/g, '') === moves[ply].replace(/[+#]/g, '')) { sfx('good'); reveal(tries ? 'second' : 'first'); return false; }
      tries++; sfx('bad');
      const first = checkMove(chess.fen(), uciOf(mv), m.rules.map((r) => r.check)).find((x) => x.status === 'no');
      say(h('div', h('b', `Not ${mv.san}. `), first ? first.text : tries === 1 ? 'Think about the rules: which one fits here?' : 'Look at the piece that is doing the least, and at their king.'), 'bad');
      if (tries >= 2) reveal(null);
      return false;
    }
    function reveal(how) {
      const before = chess.fen();
      board.setInteractive(false); clear();
      const mv = chess.move(moves[ply++]); show(mv);
      total += 1; points += how === 'first' ? 1 : how === 'second' ? 0.5 : 0;
      const ins = moveInsight(before, uciOf(mv));
      say(h('div', h('b', `${how ? 'Yes: ' : 'The game went '}${mv.san}. `), narrateInsight(ins, { max: 2, mine: false }).join(' '), ruleList(checkMove(before, uciOf(mv), m.rules.map((r) => r.check)))), how ? 'good' : '');
      if (m.rules.some((r) => r.check === 'attackers')) {
        const a = countAttack(chess.fen(), side === 'w' ? 'b' : 'w');
        meter.replaceChildren(a ? h('div.attack-count', h('span.tag', { class: a.verdict === 'attack' ? 'good' : a.verdict === 'even' ? 'warn' : '' }, `Around their king: ${a.attackers.length} attackers, ${a.defenders.length} defenders`)) : null);
      }
      prompt.replaceChildren(h('div.task-ask', icon('bulb', 18), h('span', 'Read why, then continue.')));
      actions.replaceChildren(
        h('button.btn.small', { onclick: () => { clear(); explain = explainPanel({ ctx, board, fen: before, known: [uciOf(mv)], title: `Engine check of ${mv.san}` }); extra.replaceChildren(h('div.card', explain.el)); } }, icon('eye', 15), 'Go deeper'),
        h('button.btn.primary', { onclick: () => { if (explain) explain.restore(); clear(); board.clearOverlays(); ask(); } }, 'Continue', icon('right', 16)));
    }
    function done() {
      const pct = total ? Math.round((100 * points) / total) : 0;
      save(id, { guess: Math.max(record(id).guess, pct) });
      board.setInteractive(false); sfx('win');
      prompt.replaceChildren(h('div.task-ask', icon('award', 18), h('span', `Game finished (${game.result}). You found ${pct}% of the moves.`)));
      actions.replaceChildren(h('button.btn.primary', { onclick: () => playLike(side) }, 'Now play like this'), h('button.btn', { onclick: () => overview() }, 'Done'));
    }
    show(last);
    say(`${game.white} – ${game.black}, ${game.site} ${game.year}. The opening moves are already played.`);
    ask();
    teardown = () => { alive = false; token++; clear(); board.destroy(); };
  }

  /* ------------------------------------------------ play like */
  function playLike(side) {
    teardown();
    let alive = true, token = 0, explain = null, mine = 0;
    const chess = new Chess();
    const level = currentRung();
    const all = [];
    const history = [];
    const ui = screen(`Play like ${m.name.split(' ').pop()}`, side);
    const { board, stat, prompt, meter, actions, extra, say } = ui;
    const show = (mv) => board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: false, check: checkSquare(chess) });
    const clear = () => { if (explain) { explain.cancel(); explain = null; } extra.replaceChildren(); };
    const ids = m.rules.map((r) => r.check);

    function setupHint() {
      if (mine >= 4) return null;
      const played = chess.history();
      const list = (side === 'w' ? m.setup.white : (played[0] === 'e4' ? m.setup.vsE4 : m.setup.vsD4)).split(' ');
      const legal = new Chess(chess.fen()).moves().map((s) => s.replace(/[+#]/g, ''));
      const left = list.filter((s) => legal.includes(s));
      return left.length ? `${m.name.split(' ').pop()}'s setup here: ${left.join(' or ')}.` : null;
    }
    function status() {
      const score = styleScore(all);
      stat.textContent = `Against ${tier(level).who} (${tier(level).elo})${score == null ? '' : ` · style score ${score}%`}`;
      const a = ids.includes('attackers') && chess.history().length >= 14 ? countAttack(chess.fen(), side === 'w' ? 'b' : 'w') : null;
      meter.replaceChildren(a ? h('span.tag', { class: a.verdict === 'attack' ? 'good' : a.verdict === 'even' ? 'warn' : '' }, `Their king: ${a.attackers.length} attackers vs ${a.defenders.length} defenders`) : '');
    }
    function myTurn() {
      board.o.canSelect = (q) => !!chess.get(q) && chess.get(q).color === side && chess.turn() === side;
      board.o.legalTargets = (q) => legalTargetsFor(chess, q);
      board.o.onMove = (x) => play(x);
      board.setInteractive(true);
      prompt.replaceChildren(h('div.task-ask', icon('target', 18), h('span', setupHint() || 'Your move. Which rule applies right now?')));
      actions.replaceChildren(
        h('button.btn.small', { onclick: () => takeback() }, icon('undo', 15), 'Take back'),
        h('button.btn.small', { onclick: () => start() }, icon('repeat', 15), 'New game'));
      status();
    }
    async function play(input) {
      if (chess.turn() !== side) return false;
      const before = chess.fen();
      let mv; try { mv = chess.move({ from: input.from, to: input.to, promotion: input.promotion }); } catch (e) { return false; }
      const t = ++token; mine++; history.push(before);
      clear(); board.setInteractive(false); board.clearOverlays(); playForMove(mv, chess.inCheck()); show(mv);
      prompt.replaceChildren(h('div.small.muted', 'Checking…'));
      const res = checkMove(before, uciOf(mv), ids);
      let j = null;
      try { const e = await ctx.engine(); if (engineSafe(before) && !chess.isGameOver()) j = await judgeMove(e, before, uciOf(mv), { depth: 14, movetime: 1500, verify: true }); } catch (e) { j = null; }
      if (!alive || t !== token) return true;
      const bad = j && j.loss > 8;
      // a move that loses does not count as playing in the master's style, whatever habits it shows
      all.push(...(bad ? res.map((x) => ({ ...x, status: x.status ? 'no' : null })) : res));
      let bestSan = null;
      if (j && !j.isTop) bestSan = new Chess(before).move({ from: j.best.slice(0, 2), to: j.best.slice(2, 4), promotion: j.best[4] }).san;
      say(h('div', h('div.row.tight', j ? classBadge(j.cls) : null, h('b', mv.san)),
        bad ? h('div.small', `Soundness first: this loses ground${bestSan ? `, ${bestSan} was needed` : ''}. No grandmaster rule excuses that.`) : null,
        ruleList(res),
        j && !j.isTop && bestSan ? h('button.play-chip.mt-s', { onclick: () => { takeback(); explain = explainPanel({ ctx, board, fen: before, known: [j.best] }); extra.replaceChildren(h('div.card', explain.el)); } }, icon('eye', 14), `Take back and show why ${bestSan}`) : null), bad ? 'bad' : 'good');
      status();
      if (!finished()) reply();
      return true;
    }
    async function reply() {
      const t = ++token;
      board.setInteractive(false); prompt.replaceChildren(h('div.small.muted', 'They are thinking…'));
      try {
        const e = await ctx.engine();
        const r = await botMove(e, chess.fen(), level);
        if (!alive || t !== token) return;
        await new Promise((res) => setTimeout(res, 300));
        if (!alive || t !== token) return;
        const mv = chess.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), promotion: r.uci[4] });
        playForMove(mv, chess.inCheck()); show(mv);
        if (!finished()) myTurn();
      } catch (er) { prompt.replaceChildren(h('div.small.muted', 'The engine is not available.')); }
    }
    function takeback() {
      if (!history.length) return;
      token++; clear(); chess.load(history.pop()); mine = Math.max(0, mine - 1); all.splice(-ids.length, ids.length);
      board.clearOverlays(); show(null); myTurn();
    }
    function finished() {
      const r = gameOverReason(chess);
      if (mine >= 10) { const score = styleScore(all); if (score != null) save(id, { style: Math.max(record(id).style, score) }); }
      if (!r) return false;
      token++; board.setInteractive(false); save(id, { games: record(id).games + 1 });
      prompt.replaceChildren(h('div.task-ask', icon('award', 18), h('span', `${chess.isCheckmate() ? (chess.turn() === side ? 'Checkmated.' : 'Checkmate — you win!') : `Draw by ${r}.`} Style score ${styleScore(all) ?? '—'}%.`)));
      actions.replaceChildren(h('button.btn.primary', { onclick: () => start() }, 'New game'), h('button.btn', { onclick: () => overview() }, 'Done'));
      return true;
    }
    function start() { playLike(side); }
    teardown = () => { alive = false; token++; clear(); board.destroy(); };
    show(null);
    if (side === 'w') myTurn(); else reply();
  }

  overview();
  return () => { teardown(); document.body.classList.remove('in-learn'); };
}
