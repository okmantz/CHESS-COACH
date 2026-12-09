// The Openings list: filter by colour (both / White / Black), level and search, sort several ways, and see a picture of the
// setup you are aiming for on every card. A "Recommended for you" row comes from the coach's diagnosis of your own games.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon, progress } from '../ui.js';
import { OPENINGS, parseLine } from '../data/openings.js';
import { miniBoard } from '../miniboard.js';
import { sansText } from '../pvutil.js';
import { courseProgress, lineStats } from './opening.js';
import { recommendOpenings } from '../journey.js';
import { repertoireMap } from './repertoiremap.js';
import { studyPlan } from '../openingorder.js';
import { inRepertoire, addToRepertoire, removeFromRepertoire, repertoireStatus } from '../myrep.js';

/** How many plies of the course's first line to play to reach the picture that shows its character. */
const SETUP_PLY = {
  principles: 10, 'ruy-lopez': 10, london: 10, 'queens-gambit': 9, sicilian: 10, qgd: 9, 'kings-indian': 10, english: 10, colle: 10, evans: 10, petroff: 10,
  'two-knights': 9, dragon: 10, grunfeld: 10, scandinavian: 6,
};

/** The characteristic position of a course (after the first few moves of its main line). */
export function setupOf(course) {
  const mv = parseLine(course.lines[studyPlan(course).main].moves).map((x) => x.san);
  const n = Math.min(mv.length, course.setupPly || SETUP_PLY[course.id] || 8);
  const ch = new Chess(); const played = [];
  let last = null;
  for (let i = 0; i < n; i++) { try { last = ch.move(mv[i]); played.push(mv[i]); } catch (e) { break; } }
  return { fen: ch.fen(), sans: played, from: last && last.from, to: last && last.to, text: sansText(played, played.length) };
}

export function openingThumb(course, { size = null } = {}) {
  const s = setupOf(course);
  return miniBoard(s.fen, { orientation: course.side, from: s.from, to: s.to, size, label: `${course.name}: ${s.text}` });
}

const LEVEL_ORDER = { 'Start here': 0, Beginner: 1, Intermediate: 2, Advanced: 3 };
const SIDES = [['all', 'Both'], ['w', 'White'], ['b', 'Black']];
const SORTS = [['recommended', 'Best for me'], ['level', 'Easiest first'], ['name', 'A–Z'], ['progress', 'Progress']];

function view() {
  const v = (store.get().settings.openingsView) || {};
  return { side: v.side || 'all', level: v.level || 'all', sort: v.sort || 'recommended', view: v.view || 'list', q: '' };
}
function saveView(f) { store.update((s) => { s.settings.openingsView = { side: f.side, level: f.level, sort: f.sort, view: f.view }; }); }

export function openingHub({ crumb, searchInput }) {
  const f = view();
  const list = h('div'), recBox = h('div');
  const sideSeg = h('div.seg.seg-fill'), levelRow = h('div.mini-wrap'), sortRow = h('div.mini-wrap'), viewSeg = h('div.seg.seg-fill');
  const rating = store.get().rating.value || 600;
  const myLevel = rating < 1000 ? 'Beginner' : rating < 1500 ? 'Intermediate' : 'Advanced';

  /** The "In my repertoire" toggle: changes in place, so the list does not jump. */
  const repChip = (c) => {
    const b = h('button.chip.rep-toggle', { type: 'button', onclick: (e) => {
      e.preventDefault(); e.stopPropagation();
      if (inRepertoire(c.id)) removeFromRepertoire(c.id); else addToRepertoire(c.id);
      paint();
    } });
    const paint = () => { const on = inRepertoire(c.id); b.classList.toggle('on', on); b.textContent = on ? '✓ In my repertoire' : '+ My repertoire'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    paint();
    return b;
  };
  const buttons = (c) => h('div.row.tight.mt-s', ...[['Learn', ''], ['Explore', '?start=explore'], ['Quiz me', '?start=quiz']].map(([l, q]) => h('a.chip', { href: `#/learn/openings/${c.id}${q}`, onclick: (e) => e.stopPropagation() }, l)), repChip(c));
  const repBanner = () => {
    const st = repertoireStatus();
    return h('a.card.click.rep-banner', { href: '#/repertoire' }, h('div.row.nowrapr', h('div.course-icon', '🎯'),
      h('div.grow', h('b', 'My repertoire'), h('div.xs.muted', st.list.length ? `${st.list.length} opening${st.list.length === 1 ? '' : 's'} · ${st.due} due · ${st.new} new` : 'Pick the openings you play and drill them')),
      st.list.length && st.due ? h('span.tag.warn', `${st.due} due`) : icon('right', 16)));
  };
  const card = (c, { compact = false } = {}) => {
    const p = courseProgress(c), started = c.lines.some((_, i) => lineStats(c.id, i).n > 0);
    return h('a.card.click.opening-card.with-thumb', { href: `#/learn/openings/${c.id}` },
      h('div.thumb', openingThumb(c), h('span.thumb-side', { class: c.side === 'w' ? 'w' : 'b' }, c.side === 'w' ? 'White' : 'Black')),
      h('div.opening-info',
        h('div.row.nowrapr.between', h('b', c.name), h('span.tag', c.level)),
        h('div.xs.muted.clamp2', c.tagline),
        compact ? null : h('div.opening-moves', setupOf(c).text),
        h('div.mt-s', progress(p, { height: 5 })),
        h('div.xs.muted.mt-s', `Main line + ${studyPlan(c).tiers[1].length} key · ${c.lines.length} variations · ${Math.round(p * 100)}% learned${started && p < 1 ? ' · in progress' : ''}`),
        compact ? null : buttons(c)));
  };

  const sorter = () => {
    if (f.sort === 'name') return (a, b) => a.name.localeCompare(b.name);
    if (f.sort === 'level') return (a, b) => (LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]) || a.name.localeCompare(b.name);
    if (f.sort === 'progress') return (a, b) => (courseProgress(b) - courseProgress(a)) || a.name.localeCompare(b.name);
    // recommended: the player's own level first, unfinished before finished, then easy to hard
    const score = (c) => (courseProgress(c) >= 1 ? 50 : 0) + Math.abs(LEVEL_ORDER[c.level] - LEVEL_ORDER[myLevel]) * 10 + (c.level === 'Start here' ? -5 : 0);
    return (a, b) => score(a) - score(b) || a.name.localeCompare(b.name);
  };

  const draw = () => {
    viewSeg.replaceChildren(...[['list', 'All openings'], ['map', 'Repertoire map']].map(([k, l]) => h('button', { class: k === f.view ? 'active' : '', onclick: () => { f.view = k; saveView(f); draw(); } }, l)));
    sideSeg.replaceChildren(...SIDES.map(([k, l]) => { const n = OPENINGS.filter((c) => k === 'all' || c.side === k).length; return h('button', { class: k === f.side ? 'active' : '', onclick: () => { f.side = k; saveView(f); draw(); } }, `${l} · ${n}`); }));
    levelRow.style.display = sortRow.style.display = f.view === 'map' ? 'none' : '';
    const sel = (label, value, opts, on) => h('label.mini-select', h('span.xs.muted', label),
      h('select', { onchange: (e) => on(e.target.value) }, opts.map(([k, l]) => h('option', { value: k, selected: k === value }, l))));
    levelRow.replaceChildren(sel('Level', f.level, [['all', 'Any'], ['Beginner', 'Beginner'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']], (v) => { f.level = v; saveView(f); draw(); }));
    sortRow.replaceChildren(sel('Sort', f.sort, SORTS, (v) => { f.sort = v; saveView(f); draw(); }));
    if (f.view === 'map') { recBox.replaceChildren(); list.replaceChildren(repertoireMap({ side: f.side })); return; }
    const q = f.q.trim().toLowerCase();
    const match = (c) => (f.side === 'all' || c.side === f.side) && (f.level === 'all' || c.level === f.level) && (!q || `${c.name} ${c.tagline} ${c.lines.map((l) => l.name).join(' ')}`.toLowerCase().includes(q));
    // recommendations (only when nothing is being searched)
    let rec = [];
    try { rec = q ? [] : recommendOpenings({ side: f.side, max: 3 }); } catch (e) { rec = []; }
    recBox.replaceChildren(...(rec.length ? [h('div.card.rec-card.mb', h('div.eyebrow', 'Recommended for you'), h('div.small.muted.mb', rec[0].why), h('div.grid.g2', rec.map((r) => card(r.course, { compact: true }))))] : []));
    const groups = (f.side === 'all' ? [['w', 'Play as White'], ['b', 'Play as Black']] : [[f.side, f.side === 'w' ? 'Play as White' : 'Play as Black']]).map(([side, label]) => {
      const items = OPENINGS.filter((c) => c.side === side && match(c)).sort(sorter());
      return items.length ? h('div.mb', h('h3', `${label} · ${items.length}`), h('div.grid.g2', items.map((c) => card(c)))) : null;
    }).filter(Boolean);
    list.replaceChildren(...(groups.length ? groups : [h('div.card.flat.center', h('b', 'No openings match'), h('div.small.muted.mt-s', 'Clear the search or the filters.'))]));
  };
  draw();
  return h('div', crumb('Openings', `${OPENINGS.length} openings`, OPENINGS.reduce((a, c) => a + courseProgress(c), 0) / OPENINGS.length),
    repBanner(),
    h('div.filters', viewSeg, searchInput('Search openings — Sicilian, Italian, d4…', (v) => { f.q = v; if (f.view === 'map' && v.trim()) { f.view = 'list'; saveView(f); } draw(); }), sideSeg, h('div.mini-row', levelRow, sortRow)), recBox, list);
}
