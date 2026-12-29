// My games: every game you have played in the app (against the computer, a friend, a grandmaster, in a lesson or on the
// analysis board) plus imported ones. Open one to replay it move by move, or review it with the coach.
//   #/games                the library
//   #/games?replay=<id>    replay one game
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, toast, confirmDialog, download, pickFile, readFile } from '../ui.js';
import { gameRow } from './analyze.js';
import { emptyState, moveList, classBadge } from '../components.js';
import { parseGame, buildPgn, START_FEN } from '../analysis.js';
import { splitPgn, checkSquare } from '../chessutil.js';
import { Board } from '../board.js';
import { sourceGroup, sourceLabel, gameTitle, namesOf, liveIds } from '../gamelog.js';
import { playForMove } from '../sound.js';

const FILTERS = [
  ['all', 'All', () => true],
  ['computer', 'Vs computer', (g) => sourceGroup(g) === 'computer'],
  ['friend', 'Two players', (g) => sourceGroup(g) === 'friend'],
  ['master', 'Grandmasters', (g) => sourceGroup(g) === 'master'],
  ['practice', 'Practice', (g) => sourceGroup(g) === 'practice'],
  ['analysis', 'Analysis board', (g) => sourceGroup(g) === 'analysis'],
  ['import', 'Imported', (g) => sourceGroup(g) === 'import'],
  ['analyzed', 'Analyzed', (g) => !!g.review],
  ['unfinished', 'Unfinished', (g) => !!g.unfinished],
];

const PAGE_SIZE = 24;

export default async function gamesPage(view, ctx) {
  if (ctx.query && ctx.query.replay) return replayPage(view, ctx, ctx.query.replay);
  let filter = 'all';
  let shown = PAGE_SIZE; // drawing hundreds of cards at once makes the screen stutter
  const root = h('div.page');
  view.replaceChildren(root);
  const draw = () => {
    const s = store.get();
    const live = liveIds();
    const active = FILTERS.find((f) => f[0] === filter) || FILTERS[0];
    const list = s.games.filter(active[2]);
    // a filter chip is only shown when it has something in it
    const chips = FILTERS.filter(([k, , test]) => k === 'all' || k === filter || s.games.some(test));
    root.replaceChildren(
      h('div.page-head', h('div.ph-main', h('div.eyebrow', 'History'), h('h1', 'My games'), h('p.ph-sub', 'Every game you play in the app is saved here: replay it move by move, or review it with the coach.')),
        h('button.btn', { onclick: async () => { const f = await pickFile('.pgn,.txt'); if (!f) return; const t = await readFile(f); const parts = t.includes('[Event ') ? splitPgn(t) : [t]; let ok = 0; for (const p of parts) { try { const g = parseGame(p); store.saveGame({ source: 'import', color: 'none', sans: g.sans, startFen: g.startFen, headers: g.headers, result: g.result, moves: g.sans.length, pgn: p }); ok++; } catch (e) { /* skip */ } } toast(`Imported ${ok} game${ok === 1 ? '' : 's'}`, ok ? 'good' : 'bad'); draw(); } }, icon('upload', 16), 'Import PGN'),
        s.games.length ? h('button.btn', { onclick: () => download('chess-coach-games.pgn', s.games.map((g) => g.pgn).filter(Boolean).join('\n\n')) }, icon('download', 16), 'Export all') : null),
      h('div.row.mb.games-filters', chips.map(([k, l, test]) => h('button.chip', { class: filter === k ? 'active' : '', onclick: () => { filter = k; shown = PAGE_SIZE; draw(); } }, l, k === 'all' ? null : h('span.xs.muted', ` ${s.games.filter(test).length}`)))),
      list.length ? h('div.grid.g2', list.slice(0, shown).map((g) => h('div.card.col.game-card',
        gameRow(g, () => ctx.navigate(`#/games?replay=${g.id}`)),
        h('div.row.end.tight',
          live[g.id] ? h('a.btn.small.primary', { href: live[g.id] }, icon('play', 14), 'Resume') : null,
          h('button.btn.small', { onclick: () => ctx.navigate(`#/games?replay=${g.id}`) }, icon('eye', 14), 'Replay'),
          h('button.btn.small', { onclick: () => ctx.navigate(`#/analyze?game=${g.id}`) }, icon('search', 14), g.review ? 'Review' : 'Review with coach'),
          h('button.btn.small.ghost', { onclick: () => { download(`game-${g.id}.pgn`, g.pgn || ''); } }, icon('download', 14), 'PGN'),
          h('button.btn.small.ghost', { onclick: async () => { if (await confirmDialog('Delete this game and the mistakes extracted from it?', { ok: 'Delete', danger: true })) { store.deleteGame(g.id); draw(); } } }, icon('trash', 14), 'Delete'))))) :
        emptyState('list', 'No games here yet', filter === 'all' ? 'Play any game in the app and it is saved here automatically. You can also import a PGN.' : 'Nothing in this group yet.', h('a.btn.primary', { href: '#/play' }, 'Play a game')),
      list.length > shown ? h('button.btn.block.mt', { onclick: () => { shown += PAGE_SIZE; draw(); } }, `Show more (${list.length - shown} older)`) : null);
  };
  draw();
}

/* ------------------------------------------------------------------ replay */

const STEP_MS = 1100;

/** Replay one saved game on a board: step through it, see the coach's notes saved with it, and go on to review or play on. */
function replayPage(view, ctx, id) {
  const g = store.getGame(id);
  const root = h('div.page');
  view.replaceChildren(root);
  if (!g) {
    root.append(h('div.card', h('h3', 'Game not found'), h('p.muted', 'It may have been deleted.'), h('a.btn', { href: '#/games' }, 'Back to My games')));
    return () => {};
  }
  const startFen = g.startFen || START_FEN;
  const chess = new Chess(startFen === START_FEN ? undefined : startFen);
  const fens = [chess.fen()], moves = [];
  for (const san of g.sans || []) {
    try { const m = chess.move(san); moves.push({ san: m.san, from: m.from, to: m.to, color: m.color, mv: m }); fens.push(chess.fen()); } catch (e) { break; }
  }
  const n = moves.length;
  const notes = g.notes || [];
  const reviewMoves = g.review && g.review.moves ? g.review.moves : [];
  const clsAt = (i) => (reviewMoves[i] && reviewMoves[i].cls) || (notes[i] && notes[i].cls) || null;
  const startColor = startFen.split(' ')[1] === 'b' ? 'b' : 'w';
  const settings = store.get().settings;
  const names = namesOf(g);
  let ply = 0, auto = null, alive = true;

  const board = new Board(h('div'), { orientation: g.color === 'b' ? 'b' : 'w', coords: settings.coords, legalDots: settings.legalDots, animate: settings.animations, interactive: false });
  const stat = h('div.small.muted.stat-line');
  const note = h('div.card.replay-note');
  const listBox = h('div.card.flat.replay-moves');
  const bFirst = h('button.btn', { 'aria-label': 'First move', onclick: () => go(0) }, icon('first', 18));
  const bPrev = h('button.btn', { 'aria-label': 'Previous move', onclick: () => go(ply - 1) }, icon('left', 18));
  const bAuto = h('button.btn.primary', { 'aria-label': 'Play the game', onclick: () => toggleAuto() }, icon('play', 18));
  const bNext = h('button.btn', { 'aria-label': 'Next move', onclick: () => go(ply + 1) }, icon('right', 18));
  const bLast = h('button.btn', { 'aria-label': 'Last move', onclick: () => go(n) }, icon('last', 18));
  const bFlip = h('button.btn', { 'aria-label': 'Flip board', onclick: () => board.flip(board.orientation === 'w' ? 'b' : 'w') }, icon('flip', 18));

  const resultTag = (() => {
    if (g.unfinished) return h('span.tag.warn', 'Unfinished');
    const res = g.outcome === 'win' ? ['Win', 'good'] : g.outcome === 'loss' ? ['Loss', 'bad'] : g.outcome === 'draw' ? ['Draw', 'warn'] : [g.result && g.result !== '*' ? g.result : 'Game', ''];
    return h('span.tag', { class: res[1] }, res[0]);
  })();
  const live = liveIds()[g.id];

  function drawList() {
    const ml = moveList(moves.map((m, i) => ({ san: m.san, cls: clsAt(i) })), { current: ply - 1, onSelect: (i) => go(i + 1), startColor });
    listBox.replaceChildren(h('div.xs.muted.mb', 'Moves'), ml);
    ml.scrollToCurrent && setTimeout(() => ml.scrollToCurrent(), 0);
  }
  function drawNote() {
    if (ply === 0) { note.replaceChildren(h('b', 'Start of the game'), h('div.small.muted', n ? 'Use the arrows, tap a move, or press play to watch the game back.' : 'No moves were saved for this game.')); return; }
    const m = moves[ply - 1], nt = notes[ply - 1], rv = reviewMoves[ply - 1];
    const cls = clsAt(ply - 1);
    const label = `${Math.floor((ply - 1 + (startColor === 'b' ? 1 : 0)) / 2) + 1}${m.color === 'w' ? '.' : '…'} ${m.san}`;
    const best = (nt && nt.best) || (rv && rv.bestSan && rv.bestSan !== m.san ? rv.bestSan : null);
    note.replaceChildren(
      h('div.row.tight', cls ? classBadge(cls) : null, h('b', label)),
      nt && nt.text ? h('div.small.mt-s', nt.text) : null,
      best ? h('div.small.muted.mt-s', `The engine preferred ${best}.`) : null,
      !nt && !rv ? h('div.small.muted.mt-s', 'No coach note was saved for this move. Use "Review with coach" for the engine\'s verdict on every move.') : null);
  }
  function go(to, { sound = true } = {}) {
    to = Math.max(0, Math.min(n, to));
    const forward = to === ply + 1;
    ply = to;
    const m = ply ? moves[ply - 1] : null;
    const c = new Chess(fens[ply]);
    board.setPosition(fens[ply], { lastMove: m ? { from: m.from, to: m.to } : null, animate: forward && m ? [{ from: m.from, to: m.to }] : false, check: checkSquare(c) });
    if (forward && sound && m) { try { playForMove(m.mv, c.inCheck()); } catch (e) { /* sound is optional */ } }
    stat.textContent = ply ? `Move ${ply} of ${n}` : `${n} moves`;
    bFirst.disabled = bPrev.disabled = ply === 0; bNext.disabled = bLast.disabled = ply === n;
    drawNote(); drawList();
    if (ply === n && auto) toggleAuto(false);
  }
  function toggleAuto(on = !auto) {
    if (on && ply >= n) go(0, { sound: false });
    if (!on) { clearInterval(auto); auto = null; bAuto.replaceChildren(icon('play', 18)); return; }
    bAuto.replaceChildren(icon('pause', 18));
    auto = setInterval(() => { if (!alive || ply >= n) { toggleAuto(false); return; } go(ply + 1); }, STEP_MS);
  }
  const onKey = (e) => {
    if (/input|textarea/i.test((e.target && e.target.tagName) || '')) return;
    if (e.key === 'ArrowLeft') { go(ply - 1); e.preventDefault(); } else if (e.key === 'ArrowRight') { go(ply + 1); e.preventDefault(); } else if (e.key === 'Home') go(0); else if (e.key === 'End') go(n); else if (e.key === ' ') { toggleAuto(); e.preventDefault(); }
  };
  document.addEventListener('keydown', onKey);

  const sub = [sourceLabel(g), new Date(g.date).toLocaleDateString(), `${n} move${n === 1 ? '' : 's'}`, g.review ? `${Math.round(g.review.summary[g.color === 'b' ? 'b' : 'w'].acc)}% accuracy` : null].filter(Boolean).join(' · ');
  document.body.classList.add('in-learn');
  root.replaceChildren(
    h('div.row.between.learn-top', h('button.back', { onclick: () => ctx.navigate('#/games') }, icon('left', 16), 'My games'), resultTag),
    h('div.game-layout.learn-layout',
      h('div.board-col', h('div.board-box', board.el), stat),
      h('div.side-col',
        h('div.card', h('h3.m0', gameTitle(g)), h('div.small.muted', names.join(' – ')), h('div.xs.faint.mt-s', sub)),
        h('div.row.replay-ctrl', bFirst, bPrev, bAuto, bNext, bLast, bFlip),
        note,
        h('div.row.mt-s.replay-actions',
          live ? h('a.btn.primary.grow', { href: live }, icon('play', 16), 'Resume this game') : null,
          h('button.btn.grow', { class: live ? '' : 'primary', onclick: () => ctx.navigate(`#/analyze?game=${g.id}`) }, icon('search', 16), g.review ? 'Open the coach review' : 'Review with coach'),
          h('button.btn', { title: 'Play on from this position on the analysis board', onclick: () => ctx.navigate(`#/analyze?live=1&fen=${encodeURIComponent(fens[ply])}`) }, icon('swords', 16), 'Play on from here'),
          h('button.btn.ghost', { onclick: () => download(`game-${g.id}.pgn`, g.pgn || buildPgn({ sans: g.sans || [], startFen, headers: g.headers || {} })) }, icon('download', 16), 'PGN')),
        listBox)));
  go(0, { sound: false });
  return () => { alive = false; if (auto) clearInterval(auto); document.removeEventListener('keydown', onKey); document.body.classList.remove('in-learn'); board.destroy(); };
}
