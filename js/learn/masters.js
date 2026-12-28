// "Learn to play like ..." — a hub of grandmasters, and for each one their setup and rules plus two ways to practise:
// guess the moves of one of their real games, or play your own game with their rules checked on every move.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, pageHead, toast } from '../ui.js';
import { portrait, savePhoto, removePhoto, hasOwnPhoto, matchMaster, pickFiles } from '../portraits.js';
import { Board } from '../board.js';
import { MASTERS, masterById } from '../data/masters.js';
import { gamesOf } from '../data/mastergames.js';
import { courseById } from '../data/openings.js';
import { checkMove, styleScore } from '../masterrules.js';
import { countAttack } from '../attackcount.js';
import { botMove } from '../bot.js';
import { currentRung, tier } from '../ladder.js';
import { judgeMove, searchPosition } from '../judge.js';
import { whyMove } from '../visual.js';
import { createRecorder, resultOf } from '../gamelog.js';
import { briefing, hintLadder, explainReveal, explainWrong, explainReply } from './masterguide.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe, gameOverReason } from '../chessutil.js';
import { classBadge } from '../components.js';
import { moveInsight, narrateInsight } from '../insight.js';
import { explainPanel } from '../explainui.js';
import { coachPanel } from '../coachpanel.js';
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
      return h('a.gm-card', { href: `#/learn/masters/${m.id}` },
        portrait(m, 'gm-face'),
        h('div.gm-info', h('b', m.name), h('span.gm-tag', m.tag), h('span.gm-title', m.title)),
        r.guess || r.games ? h('span.gm-score', r.guess ? `${r.guess}%` : 'Started') : null);
    };
    list.replaceChildren(...['World champions', 'Other greats'].flatMap((g) => {
      const items = hit.filter((m) => m.group === g);
      return items.length ? [h('h3.gm-group', g, h('span', String(items.length))), h('div.gm-grid', items.map(card))] : [];
    }));
    if (!hit.length) list.append(h('div.card.flat.center', h('b', 'No player found')));
  };
  draw();
  // add many photos at once: each file is matched to a player by its name
  const addPhotos = () => pickFiles({ multiple: true }, async (files) => {
    let added = 0; const skipped = [];
    for (const f of files) {
      const m = matchMaster(f.name, MASTERS);
      if (m && await savePhoto(m.id, f)) added++; else skipped.push(f.name);
    }
    draw();
    toast(`${added} photo${added === 1 ? '' : 's'} added${skipped.length ? `. Not matched or not saved: ${skipped.join(', ')}` : ''}`, added ? 'good' : 'warn');
  });
  return h('div.gm-page', crumb('Grandmasters', `${MASTERS.length} players`),
    h('p.muted', 'Pick a player. Study their setup and rules, guess their moves in a real game, then play your own game their way.'),
    h('div.mb', searchInput('Search a player or a style…', draw)),
    h('div.gm-tools', h('button.btn.small', { onclick: addPhotos }, icon('upload', 15), 'Add player photos'),
      h('span.xs.faint', 'Name each file after the player, for example “Tal.jpg”. Photos stay on this device.')),
    list);
}

/** @returns teardown */
export function masterPage(root, ctx, id, back) {
  const m = masterById(id);
  const games = gamesOf(id);
  let game = games[0];
  const scoreKey = (i) => (i ? `guess${i}` : 'guess');
  let teardown = () => {};

  function overview() {
    teardown(); teardown = () => {};
    document.body.classList.remove('in-learn');
    const r = record(id);
    const setupRow = (label, moves) => h('div.row.between.setup-row', h('span.small.muted', label), h('b', moves.split(' ').join('  ')));
    root.replaceChildren(
      h('button.back', { onclick: back }, icon('left', 16), 'Grandmasters'),
      h('div.gm-hero', photoBox(), h('div.grow', h('div.eyebrow', m.title), h('h1', `Play like ${m.name}`), h('p', m.style))),
      h('div.grid.g2.mb',
        games.map((g, i) => h('button.card.click', { onclick: () => { game = g; guess(); } }, h('b', games.length > 1 ? `Guess the move: ${g.title || `${g.white} – ${g.black}`}` : '1. Guess the move'), h('div.small.muted', `${g.white} – ${g.black}, ${g.site} ${g.year}. Find ${m.name.split(' ').pop()}'s moves.`), r[scoreKey(i)] ? h('span.tag.good.mt-s', `Best ${r[scoreKey(i)]}%`) : null)),
        h('button.card.click', { onclick: () => playLike('w') }, h('b', `${games.length === 1 ? '2. ' : ''}Play like ${m.name.split(' ').pop()} (White)`), h('div.small.muted', 'Your own game. Every move is checked against the rules below.'), r.style ? h('span.tag.good.mt-s', `Best style score ${r.style}%`) : null),
        h('button.card.click', { onclick: () => playLike('b') }, h('b', `${games.length === 1 ? '3. ' : ''}Play like ${m.name.split(' ').pop()} (Black)`), h('div.small.muted', 'The same rules from the other side of the board.'))),
      h('h3', 'The rules'),
      h('ol.master-rules', m.rules.map((x) => h('li', h('b', x.label), h('div.small.muted', x.how)))),
      h('p.xs.faint', 'These are teaching rules distilled from the player’s style, not quotations.'),
      h('h3', 'The setup'),
      h('div.card.mb', setupRow('As White, first moves', m.setup.white), setupRow('As Black against 1.e4', m.setup.vsE4), setupRow('As Black against 1.d4', m.setup.vsD4),
        h('div.small.muted.mt', 'Study these openings:'), h('div.chip-row', m.courses.map(courseById).filter(Boolean).map((c) => h('a.chip', { href: `#/learn/openings/${c.id}` }, c.name)))));
  }

  /** The player's portrait with its add / change / remove controls. */
  function photoBox() {
    const change = () => pickFiles({}, async ([f]) => { if (await savePhoto(m.id, f)) overview(); else toast('That picture could not be saved', 'warn'); });
    return h('div.gm-photo', portrait(m, 'gm-big'),
      h('div.gm-photo-actions', h('button.btn.small.ghost', { onclick: change }, hasOwnPhoto(m.id) ? 'Change photo' : 'Add photo'),
        hasOwnPhoto(m.id) ? h('button.btn.small.ghost', { onclick: () => { removePhoto(m.id); overview(); } }, 'Remove') : null));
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
    let alive = true, token = 0, explain = null, ply = 0, total = 0, points = 0, tries = 0, hints = 0, pre = null, saved = false;
    const moves = game.moves.split(' ');
    const side = game.side, them = side === 'w' ? 'b' : 'w';
    const chess = new Chess();
    const ui = screen('Guess the move', side);
    const { board, stat, prompt, actions, extra, say, meter } = ui;
    const notes = {};
    const surname = m.name.split(' ').pop();
    const glog = createRecorder({ source: 'master-guess', title: `Guess ${surname}'s moves: ${game.white} – ${game.black}`, color: 'none', names: [game.white, game.black], extra: { master: id, site: game.site, year: game.year } });
    // skip the first opening moves so that guessing starts where there is something to think about
    const start = Math.min(12, Math.max(0, moves.length - 12)) + (side === 'b' ? 1 : 0);
    let last = null;
    const openingFens = [];
    while (ply < start) { openingFens.push(chess.fen()); last = chess.move(moves[ply++]); }
    const show = (mv) => board.setPosition(chess.fen(), { lastMove: mv ? { from: mv.from, to: mv.to } : null, animate: false, check: checkSquare(chess) });
    const clear = () => { if (explain) { explain.cancel(); explain = null; } extra.replaceChildren(); };
    const briefOn = () => store.get().settings.masterBrief !== false;
    const flash = (sqs) => { if (sqs && sqs.length) board.flashSquares(sqs); };

    // keep the whole game (with what the coach said about each move) so it can be replayed and reviewed later
    function keep(final) {
      if (!total && !final) return;
      const sans = moves.slice(0, Math.max(ply, start));
      const full = final ? moves : sans;
      const extraInfo = { notes, guessScore: total ? Math.round((100 * points) / total) : 0, ofMoves: total };
      if (final) { glog.finish(full, { result: game.result, ...extraInfo }); saved = true; }
      else if (!saved) { glog.leave(full, extraInfo); }
    }

    function openingWalk() {
      const items = [];
      let c = new Chess();
      for (let i = 0; i < start; i++) {
        const fen = c.fen(), mv = c.move(moves[i]);
        const txt = i % 2 === (side === 'w' ? 0 : 1) ? explainReveal(fen, uciOf(mv), m).points.map((p) => p.text).slice(0, 1).join(' ') : explainReply(fen, uciOf(mv));
        items.push(h('li', h('b', `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}${mv.san}`), txt ? ` — ${txt}` : ''));
      }
      return h('details.card.opening-walk', h('summary', h('b', 'Why the opening went this way')), h('ol.small.walk', { start: 1 }, items));
    }

    function toggleBrief() { store.update((s) => { s.settings.masterBrief = !briefOn(); }); ask(true); }

    function brief(fen) {
      const b = briefing(fen, side, m);
      return h('div.brief',
        h('div.brief-head', icon('search', 16), h('b', b.headline)),
        h('ul.brief-list', b.lines.map((l) => h('li', { class: l.tone, onclick: () => flash(l.squares), title: l.squares.length ? 'Show on the board' : '' }, l.text))));
    }

    function ask(again) {
      if (!alive) return;
      if (ply >= moves.length) return done();
      if (chess.turn() !== side) {
        const before = chess.fen();
        const mv = chess.move(moves[ply++]); playForMove(mv, chess.inCheck()); show(mv);
        const why = explainReply(before, uciOf(mv));
        notes[ply - 1] = { cls: 'book', text: `${game[them === 'w' ? 'white' : 'black']} played ${why}` };
        say(h('div', h('b', `${game[them === 'w' ? 'white' : 'black']}: `), why), '');
        return ask();
      }
      if (!again) { tries = 0; hints = 0; }
      const fen = chess.fen(), want = moves[ply];
      const wantMv = new Chess(fen).move(want), wantUci = uciOf(wantMv);
      const ladder = hintLadder(fen, wantUci, m, { later: moves.slice(ply + 1, ply + 5).map((s) => { try { const p = new Chess(fen); return uciOf(p.move(s)); } catch (e) { return ''; } }) });
      if (!again) pre = prefetch(fen);
      stat.textContent = `Move ${Math.floor(ply / 2) + 1} · score ${total ? Math.round((100 * points) / total) : 0}%`;
      prompt.replaceChildren(h('div.task-ask', icon('target', 18), h('span', `What did ${surname} play?`)),
        briefOn() ? brief(fen) : null,
        hints ? hintBox(ladder, fen, wantUci) : null);
      const help = hints >= 3 ? null : h('button.btn.small', { onclick: () => { hints++; ask(true); const s = ladder[hints]; if (s && s.squares.length) flash(s.squares); } }, icon('bulb', 15), hints ? 'Another hint' : 'Hint');
      actions.replaceChildren(help,
        h('button.btn.small', { onclick: toggleBrief }, icon('search', 15), briefOn() ? 'Hide the briefing' : 'Show the briefing'),
        h('button.btn.small', { onclick: () => reveal(null) }, icon('eye', 15), 'Show me'));
      board.o.canSelect = (q) => !!chess.get(q) && chess.get(q).color === side;
      board.o.legalTargets = (q) => legalTargetsFor(chess, q);
      board.o.onMove = (mv) => attempt(mv);
      board.setInteractive(true);
      board.setHint(hints >= 2 ? [wantUci.slice(0, 2)] : []);
      if (!again && ply === start && openingFens.length) extra.replaceChildren(openingWalk());
    }

    function hintBox(ladder, fen, wantUci) {
      const steps = ladder.slice(0, Math.min(hints, 3));
      return h('div.hint-box', steps.map((s) => h('div.hint-step', h('b', `${s.level}. ${s.title}: `), s.text,
        s.moves ? h('div.chip-row.mt-s', s.moves.map((x) => h('button.chip', { onclick: () => attempt({ from: x.uci.slice(0, 2), to: x.uci.slice(2, 4), promotion: x.uci[4] }) }, x.san))) : null)));
    }

    function prefetch(fen) {
      const t = token;
      return (async () => { try { const e = await ctx.engine(); if (!alive || t !== token || !engineSafe(fen)) return null; return await searchPosition(e, fen, { depth: 13, movetime: 1200, multipv: 3 }); } catch (e) { return null; } })();
    }

    function attempt(input) {
      const fen = chess.fen();
      const probe = new Chess(fen);
      let mv; try { mv = probe.move({ from: input.from, to: input.to, promotion: input.promotion }); } catch (e) { return false; }
      if (mv.san.replace(/[+#]/g, '') === moves[ply].replace(/[+#]/g, '')) { sfx('good'); reveal(tries || hints ? 'second' : 'first'); return false; }
      tries++; sfx('bad');
      const w = explainWrong(fen, uciOf(mv), uciOf(new Chess(fen).move(moves[ply])), m);
      board.flashSquares(w.squares, 900);
      say(h('div', h('b', `${w.text} `), h('ul.ex-points', w.points.map((p) => h('li', p))),
        tries < 3 ? h('div.small.muted', tries === 1 ? 'Try again — or press Hint for a nudge.' : 'One more try. A hint will narrow it down.') : null), 'bad');
      if (tries === 2 && hints < 1) { hints = 1; ask(true); }
      if (tries >= 3) reveal(null);
      return false;
    }

    function pointList(pts) { return h('ul.ex-points', pts.map((p) => h('li', p.text))); }

    async function reveal(how) {
      const before = chess.fen();
      const t = ++token;
      board.setInteractive(false); board.setHint([]); clear();
      const mv = chess.move(moves[ply++]); show(mv);
      const uci = uciOf(mv);
      total += 1; points += how === 'first' ? 1 : how === 'second' ? 0.5 : 0;
      const ex = explainReveal(before, uci, m);
      if (ex.overlay) board.setOverlay({ arrows: ex.overlay.arrows, marks: ex.overlay.marks });
      const engineBox = h('div.engine-box', h('div.small.muted', icon('cpu', 14), ' Checking with the engine…'));
      notes[ply - 1] = { cls: how === 'first' ? 'best' : how === 'second' ? 'good' : 'book', text: `${how ? 'You found it. ' : `${surname}'s move. `}${ex.points.map((p) => p.text).join(' ')}` };
      say(h('div', h('b', `${how ? 'Yes: ' : `${surname} played `}${mv.san}. `), h('span', ex.headline), pointList(ex.points),
        ruleList(checkMove(before, uci, m.rules.map((r) => r.check))), engineBox), how ? 'good' : '');
      if (m.rules.some((r) => r.check === 'attackers')) {
        const a = countAttack(chess.fen(), them);
        meter.replaceChildren(a ? h('div.attack-count', h('span.tag', { class: a.verdict === 'attack' ? 'good' : a.verdict === 'even' ? 'warn' : '' }, `Around their king: ${a.attackers.length} attackers, ${a.defenders.length} defenders`)) : null);
      }
      prompt.replaceChildren(h('div.task-ask', icon('bulb', 18), h('span', 'Read why, then continue.')));
      actions.replaceChildren(
        h('button.btn.small', { onclick: () => { clear(); explain = explainPanel({ ctx, board, fen: before, known: [uci], title: `Engine check of ${mv.san}` }); extra.replaceChildren(h('div.card', explain.el)); } }, icon('eye', 15), 'Go deeper'),
        h('button.btn.small', { onclick: () => askAbout(mv) }, icon('graduation', 15), 'Ask the coach'),
        h('button.btn.primary', { onclick: () => { if (explain) explain.restore(); clear(); board.clearOverlays(); ask(); } }, 'Continue', icon('right', 16)));
      // engine opinion: is the master's move the engine's choice, and by how much?
      try {
        const r = await (pre || prefetch(before));
        if (!alive || !r || t !== token) { if (alive && t === token) engineBox.remove(); return; }
        const w = whyMove({ fen: before, uci, lines: r.lines });
        const eng = w.points.filter((p) => ['engine', 'material', 'threat'].includes(p.kind)).slice(0, 3).map((p) => ({ ...p, text: p.text.replace(/ \(\)/g, '') }));
        engineBox.replaceChildren(h('div.row.tight', h('b.small', 'Engine check'), w.label ? h('span.tag', { class: w.label.tone }, w.label.text) : null), eng.length ? pointList(eng) : null);
        if (eng.length) notes[ply - 1].text += ` Engine: ${eng.map((p) => p.text).join(' ')}`;
      } catch (e) { engineBox.remove(); }
    }

    // step through the game so far, ask why a move was played, or try your own move (or the opponent's) and compare
    function askAbout(mv) {
      clear();
      const c = new Chess(); const played = [];
      for (const san of moves.slice(0, ply)) { try { played.push(c.move(san)); } catch (e) { break; } }
      const panel = coachPanel({ ctx, board, host: extra, startFen: new Chess().fen(), moves: played, focusIndex: played.length - 1, title: `Ask about ${mv.san}`,
        onClose: () => { explain = null; extra.replaceChildren(); show(mv); } });
      explain = { cancel: () => panel.close(true), restore: () => {} };
    }

    function done() {
      const pct = total ? Math.round((100 * points) / total) : 0;
      const key = scoreKey(Math.max(0, games.indexOf(game)));
      save(id, { [key]: Math.max(record(id)[key] || 0, pct) });
      keep(true);
      board.setInteractive(false); sfx('win');
      prompt.replaceChildren(h('div.task-ask', icon('award', 18), h('span', `Game finished (${game.result}). You found ${pct}% of the moves.`)),
        h('div.small.muted', 'The game and the coach’s notes are saved in My games, so you can replay it any time.'));
      actions.replaceChildren(h('button.btn.primary', { onclick: () => playLike(side) }, 'Now play like this'),
        h('a.btn', { href: `#/games?replay=${glog.id}` }, 'Replay with notes'), h('button.btn', { onclick: () => overview() }, 'Done'));
    }
    show(last);
    say(`${game.white} – ${game.black}, ${game.site} ${game.year}. The opening moves are already played; press Hint whenever you are lost.`);
    ask();
    teardown = () => { alive = false; token++; clear(); keep(false); board.destroy(); };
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
    const surname = m.name.split(' ').pop();
    const notes = {};
    const sans = [], lens = [];       // chess.load() forgets the move list, so the game record keeps its own
    const sansNow = () => sans.slice();
    board.o.premove = { color: side, active: () => alive && !over && chess.turn() !== side && !explain };
    let over = false;
    const glog = createRecorder({ source: 'master', title: `Playing like ${surname} (${side === 'w' ? 'White' : 'Black'})`, color: side, opp: tier(level).who, oppElo: tier(level).elo, level, extra: { master: id } });
    const styleExtra = () => ({ notes, styleScore: styleScore(all) });

    function setupHint() {
      if (mine >= 4) return null;
      const played = sans;
      const list = (side === 'w' ? m.setup.white : (played[0] === 'e4' ? m.setup.vsE4 : m.setup.vsD4)).split(' ');
      const legal = new Chess(chess.fen()).moves().map((s) => s.replace(/[+#]/g, ''));
      const left = list.filter((s) => legal.includes(s));
      return left.length ? `${m.name.split(' ').pop()}'s setup here: ${left.join(' or ')}.` : null;
    }
    function status() {
      const score = styleScore(all);
      stat.textContent = `Against ${tier(level).who} (${tier(level).elo})${score == null ? '' : ` · style score ${score}%`}`;
      const a = ids.includes('attackers') && sans.length >= 14 ? countAttack(chess.fen(), side === 'w' ? 'b' : 'w') : null;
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
      board.playPremove();
    }
    async function play(input) {
      if (chess.turn() !== side) return false;
      const before = chess.fen();
      let mv; try { mv = chess.move({ from: input.from, to: input.to, promotion: input.promotion }); } catch (e) { return false; }
      const t = ++token; mine++; history.push(before); lens.push(sans.length); sans.push(mv.san);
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
      notes[sans.length - 1] = { cls: j ? j.cls : undefined, best: bestSan || undefined,
        text: `${bad ? `This loses ground${bestSan ? `; ${bestSan} was needed` : ''}. ` : ''}${res.filter((x) => x.status).map((x) => `${m.rules.find((r) => r.check === x.id).label}: ${x.text}`).join(' ')}`.trim() };
      glog.sync(sansNow(), styleExtra());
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
        sans.push(mv.san); playForMove(mv, chess.inCheck()); show(mv);
        glog.sync(sansNow(), styleExtra());
        if (!finished()) myTurn();
      } catch (er) { prompt.replaceChildren(h('div.small.muted', 'The engine is not available.')); }
    }
    function takeback() {
      if (!history.length) return;
      token++; board.clearPremoves(); clear(); chess.load(history.pop()); over = false; sans.length = lens.pop(); for (const k of Object.keys(notes)) if (+k >= sans.length) delete notes[k]; mine = Math.max(0, mine - 1); all.splice(-ids.length, ids.length);
      board.clearOverlays(); show(null); myTurn();
    }
    function finished() {
      const r = gameOverReason(chess);
      if (mine >= 10) { const score = styleScore(all); if (score != null) save(id, { style: Math.max(record(id).style, score) }); }
      if (!r) return false;
      over = true; token++; board.clearPremoves(); board.setInteractive(false); save(id, { games: record(id).games + 1 });
      glog.finish(sansNow(), { ...resultOf(chess, side), ...styleExtra() });
      prompt.replaceChildren(h('div.task-ask', icon('award', 18), h('span', `${chess.isCheckmate() ? (chess.turn() === side ? 'Checkmated.' : 'Checkmate — you win!') : `Draw by ${r}.`} Style score ${styleScore(all) ?? '—'}%.`)));
      actions.replaceChildren(h('button.btn.primary', { onclick: () => start() }, 'New game'), h('button.btn', { onclick: () => overview() }, 'Done'));
      return true;
    }
    function start() { playLike(side); }
    teardown = () => { alive = false; token++; clear(); if (!glog.finished) glog.leave(sansNow(), styleExtra()); board.destroy(); };
    show(null);
    if (side === 'w') myTurn(); else reply();
  }

  overview();
  return () => { teardown(); document.body.classList.remove('in-learn'); };
}
