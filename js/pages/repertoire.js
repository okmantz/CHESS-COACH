// My Repertoire: pick the openings you actually play, then drill their variations (spaced repetition).
//   #/repertoire         the dashboard: what is due, each opening's strength, add or remove openings
//   #/repertoire/drill   the drill session (?mode=due|new|weak|all|surprise  &c=vienna,dragon  to limit to some openings)
import * as store from '../store.js';
import { h, icon, progress, pageHead, toast } from '../ui.js';
import { OPENINGS, courseById } from '../data/openings.js';
import { repertoireDrill, MODE_INFO } from '../learn/repdrill.js';
import * as Prep from '../prep.js';
import { keyLineKeys } from '../keylines.js';
import { addToRepertoire, removeFromRepertoire, setScope, repertoireStatus, repertoireCourses, inRepertoire, nextAction, drillStreak, scopeOf, activeLines, keysOf, lineState, statOf, setLineActive, lineIsActive } from '../myrep.js';
import { studyPlan, TIERS } from '../openingorder.js';
import { parseLine } from '../data/openings.js';

/** Popular choices, one tap to add. */
const QUICK = ['vienna', 'dragon', 'kings-indian', 'italian', 'ruy-lopez', 'sicilian', 'queens-gambit', 'london', 'caro-kann', 'french', 'english', 'scotch'];

export default async function repertoirePage(view, ctx) {
  const sub = ctx.params[0];
  const root = h('div.page.rep-page');
  view.replaceChildren(root);
  let teardown = () => {};
  const openPickers = new Set();     // openings whose line list is expanded (kept across redraws)

  if (sub === 'drill') {
    const ids = ctx.query.c ? ctx.query.c.split(',').filter((id) => courseById(id)) : null;
    const mode = ctx.query.mode || 'due';
    const only = ctx.query.line ? ctx.query.line.split(',').filter(Boolean) : null;
    const reps = Math.max(1, Math.min(10, parseInt(ctx.query.reps, 10) || 3));
    const again = (m) => ctx.navigate(`#/repertoire/drill?mode=${m || mode}${ids ? `&c=${ids.join(',')}` : ''}${only ? `&line=${only.join(',')}` : ''}${mode === 'repeat' || only ? `&reps=${reps}` : ''}`);
    // inside a Tournament prep run the last screen leads on to the next stage
    const inRun = ctx.query.from === 'prep' && Prep.isRun();
    teardown = repertoireDrill(root, ctx, { mode, ids, only, reps, drillOnly: ctx.query.from === 'prep' || ctx.query.from === 'today', back: () => ctx.navigate(ctx.query.from === 'prep' ? '#/prep/openings' : ctx.query.from === 'today' ? '#/' : '#/repertoire'), again,
      next: inRun ? { label: `Next: ${Prep.STAGE_INFO[Prep.nextStage('open')].label}`, run: () => ctx.navigate(Prep.stageHref(Prep.nextStage('open'))) } : null });
    return () => teardown();
  }
  draw();
  return () => teardown();

  function draw() {
    const st = repertoireStatus();
    const sd = drillStreak();
    const next = nextAction();
    root.replaceChildren(
      pageHead('My repertoire', { eyebrow: 'Openings', sub: st.list.length ? `${st.list.length} opening${st.list.length === 1 ? '' : 's'} you play. A few minutes a day keeps every variation fresh.` : 'Add the openings you play and drill their key variations until they are automatic.' }),
      st.list.length ? summary(st, sd, next) : intro(),
      ...(st.list.length ? sideBlocks(st) : []),
      adder(st.list.length === 0));
  }

  /* ---------------------------------------------------------------- summary + start buttons */
  function summary(st, sd, next) {
    const mode = (m, label, ic, n) => h('a.chip.rep-mode', { href: `#/repertoire/drill?mode=${m}` }, icon(ic, 14), label, n != null ? h('b', ` ${n}`) : null);
    return h('div.card.mb.rep-summary',
      h('div.rep-stats',
        h('div', h('b.rep-big', String(st.due)), h('span.xs.muted', 'due now')),
        h('div', h('b.rep-big', String(st.new)), h('span.xs.muted', 'new')),
        h('div', h('b.rep-big', `${st.known}/${st.total}`), h('span.xs.muted', 'known')),
        h('div', h('b.rep-big', sd.streak ? `🔥${sd.streak}` : '0'), h('span.xs.muted', 'day streak'))),
      h('div.mt-s', progress(st.strength, { height: 6 })),
      h('div.small.muted.mt-s', next.text + (sd.today ? ` · ${sd.today} drilled today` : '')),
      h('a.btn.primary.big.block.mt', { href: next.href }, icon('zap', 18), next.cta),
      h('div.chip-row.mt-s', mode('new', 'New lines', 'sparkle', st.new), mode('weak', 'Weak spots', 'target'), mode('repeat', 'On repeat', 'repeat'), mode('surprise', 'Surprise me', 'swords'), mode('all', 'Everything', 'list')));
  }

  function intro() {
    return h('div.card.mb.rep-intro',
      h('h3.m0', 'Stay fresh in the openings you play'),
      h('p.small.muted', 'Pick an opening below. You will drill its main line and key variations: the app asks for each one from memory, brings the ones you forget back sooner, and mixes your openings together like a real game.'),
      h('div.xs.muted', 'Popular picks:'),
      h('div.chip-row.mt-s', QUICK.slice(0, 6).map((id) => { const c = courseById(id); return c ? h('button.learn-chip', { onclick: () => add(id) }, `+ ${c.name}`) : null; })));
  }

  /* ---------------------------------------------------------------- the openings you picked */
  function sideBlocks(st) {
    return [['w', 'As White'], ['b', 'As Black']].map(([side, label]) => {
      const rows = st.list.filter((x) => x.course.side === side);
      return rows.length ? h('div.mb', h('h3', label), h('div.col', rows.map(openingRow))) : null;
    }).filter(Boolean);
  }

  function openingRow(x) {
    const c = x.course;
    const scope = scopeOf(c.id);
    const total = c.lines.length, core = activeLines(c, 'core').length;
    let confirm = false;
    const del = h('button.icon-btn.sm', { 'aria-label': `Remove ${c.name}`, title: 'Remove from repertoire', onclick: (e) => {
      e.stopPropagation();
      if (!confirm) { confirm = true; del.replaceChildren(h('span.xs', 'Remove?')); del.classList.add('warn'); setTimeout(() => { if (del.isConnected) { confirm = false; del.classList.remove('warn'); del.replaceChildren(icon('x', 16)); } }, 3000); return; }
      removeFromRepertoire(c.id); toast(`${c.name} removed`); draw();
    } }, icon('x', 16));
    const scopeBtn = h('button.chip', { onclick: () => { setScope(c.id, scope === 'core' ? 'all' : 'core'); draw(); }, title: scope === 'core' ? 'Drill all variations' : 'Drill only the main and key variations' }, scope === 'core' ? `Key lines · ${core}` : `All lines · ${total}`);
    const bits = [x.due ? h('span.tag.warn', `${x.due} due`) : null, x.new ? h('span.tag', `${x.new} new`) : null, !x.due && !x.new && x.total ? h('span.tag.good', 'sharp') : null];
    return h('div.card.rep-row',
      h('div.row.nowrapr', h('div.course-icon', c.icon), h('div.grow', h('b', c.name), h('div.xs.muted.clamp2', c.tagline)), del),
      h('div.mt-s', progress(x.strength, { height: 5 })),
      h('div.row.between.mt-s', h('div.row.tight', ...bits, h('span.xs.muted', `${x.known}/${x.total} known`)), scopeBtn),
      h('div.row.mt-s',
        h('a.btn.primary.small.grow', { href: `#/repertoire/drill?mode=${x.due || x.new ? 'due' : 'surprise'}&c=${c.id}` }, icon('zap', 15), x.due ? `Drill ${x.due} due` : x.new ? 'Learn & drill' : 'Surprise me'),
        h('a.btn.small', { href: `#/repertoire/drill?mode=repeat&c=${c.id}&reps=3`, title: 'Play each line three times in a row' }, icon('repeat', 15), 'On repeat'),
        h('a.btn.small', { href: `#/repertoire/drill?mode=repeat&c=${c.id}&line=${keyLineKeys(c).join(',')}&reps=3`, title: 'The Key 5: the five variations to know cold, three times each' }, icon('keystar', 15), 'Key 5'),
        h('a.btn.small', { href: `#/learn/openings/${c.id}` }, icon('book', 15), 'Study')),
      linePicker(c));
  }

  /* ---------------------------------------------------------------- choose which variations you drill */
  function linePicker(c) {
    const plan = studyPlan(c), { keys } = keysOf(c);
    const active = new Set(activeLines(c));
    const tierName = (i) => (TIERS[plan.tierOf(i) - 1] || {}).name || '';
    const stateTag = (i) => {
      const st = lineState(c.id, keys[i]), t = statOf(c.id, keys[i]);
      return st === 'new' ? h('span.tag', 'new') : st === 'due' ? h('span.tag.warn', 'due') : st === 'known' ? h('span.tag.good', 'known') : h('span.tag', `box ${t ? t.box : 0}`);
    };
    const row = (i) => {
      const l = c.lines[i], on = active.has(i);
      const star = h('button.icon-btn.sm.line-pick', { 'aria-pressed': String(on), 'aria-label': on ? `Remove ${l.name} from my repertoire` : `Add ${l.name} to my repertoire`, title: on ? 'In my repertoire: tap to remove' : 'Add to my repertoire',
        onclick: () => { setLineActive(c.id, i, !on); openPickers.add(c.id); draw(); } }, icon(on ? 'star' : 'plus', 16));
      return h('div.pick-row', { class: on ? 'on' : '' }, star,
        h('div.grow', h('b.small', l.name), h('div.xs.muted.clamp2', parseLine(l.moves).slice(0, 12).map((x) => x.san).join(' '))),
        stateTag(i),
        h('a.chip', { href: `#/repertoire/drill?mode=repeat&c=${c.id}&line=${keys[i]}&reps=3`, title: 'Drill this line three times in a row' }, icon('repeat', 12), 'Drill'));
    };
    const groups = TIERS.map((t, k) => ({ t, items: plan.tiers[k] })).filter((g) => g.items.length);
    const det = h('details.rep-lines', { open: openPickers.has(c.id), ontoggle: (e) => { if (e.target.open) openPickers.add(c.id); else openPickers.delete(c.id); } },
      h('summary', h('b', 'Choose lines'), h('span.xs.muted', ` ${active.size} of ${c.lines.length} in your repertoire`)),
      h('p.xs.muted.mt-s', 'Tap + to add any variation to your repertoire, the star to take it out. Your picks are drilled together with the main and key lines.'),
      ...groups.map((g) => h('div.mt-s', h('div.xs.faint', g.t.name), h('div.col', g.items.map(row)))));
    return det;
  }

  /* ---------------------------------------------------------------- add openings */
  function adder(open) {
    const f = { q: '', side: 'all' };
    const list = h('div.col');
    const sideSeg = h('div.seg.seg-fill');
    const drawList = () => {
      sideSeg.replaceChildren(...[['all', 'All'], ['w', 'White'], ['b', 'Black']].map(([k, l]) => h('button', { class: k === f.side ? 'active' : '', onclick: () => { f.side = k; drawList(); } }, l)));
      const q = f.q.trim().toLowerCase();
      let items = OPENINGS.filter((c) => c.id !== 'principles' && (f.side === 'all' || c.side === f.side) && (!q || `${c.name} ${c.tagline}`.toLowerCase().includes(q)));
      if (!q) items = [...items.filter((c) => QUICK.includes(c.id)).sort((a, b) => QUICK.indexOf(a.id) - QUICK.indexOf(b.id)), ...items.filter((c) => !QUICK.includes(c.id))];
      list.replaceChildren(...(items.length ? items.map(addRow) : [h('div.card.flat.center', h('b', 'No opening matches'))]));
    };
    const addRow = (c) => {
      const on = inRepertoire(c.id);
      return h('div.card.add-row', h('div.row.nowrapr', h('div.course-icon', c.icon), h('div.grow', h('b', c.name), h('div.xs.muted', `${c.side === 'w' ? 'White' : 'Black'} · ${c.level}`)),
        on ? h('span.tag.good', icon('check', 12), ' Added') : h('button.btn.small.primary', { onclick: () => add(c.id) }, icon('plus', 14), 'Add')));
    };
    drawList();
    const search = h('div.search-box', icon('search', 18), h('input', { type: 'search', placeholder: 'Search: Vienna, Dragon, Indian…', enterkeyhint: 'search', autocomplete: 'off', oninput: (e) => { f.q = e.target.value; drawList(); } }));
    return h('details.card.rep-adder', { open }, h('summary', h('b', 'Add openings'), h('span.xs.muted', ` ${OPENINGS.length - 1} to choose from`)),
      h('div.mt-s', search), h('div.mt-s', sideSeg), h('div.mt-s', list));
  }

  function add(id) {
    if (addToRepertoire(id)) { toast(`${courseById(id).name} added to your repertoire`, 'good'); draw(); }
  }
}
export { repertoireCourses };
