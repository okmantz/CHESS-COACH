// Tournament prep: #/prep
// A short routine to come back to before every event: 1) your Key 5 openings, 2) the middlegame plans and tactics
// those openings lead to, 3) the endgames you must know cold. Progress is measured from what you actually do.
import * as store from '../store.js';
import { h, icon, progress, pageHead } from '../ui.js';
import { OPENINGS, courseById } from '../data/openings.js';
import { ENDGAMES } from '../data/endgames.js';
import { keyFive } from '../keylines.js';
import * as P from '../prep.js';

const pct = (x) => Math.round(100 * x);
const lessonHref = (l) => `#/learn/${l.track}/${l.id}`;
const eg = (id) => ENDGAMES.find((e) => e.id === id);
const lessonName = (l) => {
  const { track, id } = l;
  const src = track === 'endgames' ? ENDGAMES : null;
  if (src) { const e = src.find((x) => x.id === id); return e ? e.name : id; }
  return id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
};

export default async function prepPage(view, ctx) {
  const root = h('div.page.tp-page');
  view.replaceChildren(root);
  let mode = null;                       // null = the recommendation for today; or 'full' | 'quick' | 'warmup'
  let editing = false;

  function draw() {
    const sched = P.schedule();
    const use = mode || sched.mode;
    const tour = P.tournamentOpenings();
    const list = [...tour.w, ...tour.b];
    const r = P.readiness();
    const ss = P.sessionState();
    const prep = P.getPrep();
    root.replaceChildren(
      pageHead('Tournament prep', { eyebrow: 'Get ready to compete', sub: 'Your Key 5 lines, the middlegames they lead to, and the endgames you need. Come back every week, and every other day before an event.' }),
      hero(sched, r, prep),
      !list.length ? emptyPicks() : null,
      picker(tour),
      list.length ? h('div', {},
        modeBar(use, sched),
        stageOpenings(list, use, ss),
        stageMiddle(list, use, ss),
        stageEndgames(use, ss),
        finishBar(ss)) : null,
    );
  }

  /* ------------------------------------------------------------ hero */
  function hero(sched, r, prep) {
    const left = P.daysUntil(prep.date);
    const date = h('input.input', { type: 'date', value: prep.date || '', onchange: (e) => { P.setDate(e.target.value); draw(); }, 'aria-label': 'Tournament date' });
    return h('div.card.tp-hero',
      h('div.tp-hero-main',
        h('div.tp-ring', h('b', pct(r.total) + '%'), h('span.xs.muted', 'ready')),
        h('div.grow',
          h('div.eyebrow', sched.kind === 'warmup' || sched.kind === 'light' ? 'Today' : 'Recommended'),
          h('h2', sched.title),
          h('p.muted', sched.text),
          h('div.tp-meters',
            meter('Openings', r.openings), meter('Middlegame', r.middlegame), meter('Endgames', r.endgame)))),
      h('div.row.tp-date', icon('calendar', 16), h('label.small.muted', 'Tournament date'), date,
        left != null && left >= 0 ? h('span.tag.accent', left === 0 ? 'Today' : `${left} day${left === 1 ? '' : 's'}`) : null,
        prep.date ? h('button.btn.small', { onclick: () => { P.setDate(''); draw(); } }, 'Clear') : null));
  }
  const meter = (label, v) => h('div.tp-meter', h('div.row.between.small', h('span', label), h('b', pct(v) + '%')), progress(v, { height: 6 }));

  /* ------------------------------------------------------------ choosing openings */
  function emptyPicks() {
    return h('div.card.tp-empty', icon('trophy', 28), h('h3', 'Pick your tournament openings'),
      h('p.muted', 'Choose the openings you will play: usually one with White and two with Black. Add some to My repertoire and they are picked for you.'));
  }
  function picker(tour) {
    const row = (side, label, max) => {
      const chosen = tour[side].map((c) => c.id);
      const pool = OPENINGS.filter((c) => c.side === side);
      return h('div.tp-pick',
        h('div.small.muted.mb', `${label} (${chosen.length}/${max})`),
        h('div.chips', pool.map((c) => h('button.chip' + (chosen.includes(c.id) ? '.on' : ''), {
          onclick: () => {
            let next = chosen.includes(c.id) ? chosen.filter((x) => x !== c.id) : [...chosen, c.id];
            if (next.length > max) next = next.slice(next.length - max);
            P.setPicks(side, next); draw();
          },
        }, c.name))));
    };
    const summary = h('div.row.between',
      h('div', h('b', 'Your tournament openings'), h('div.small.muted', [...tour.w, ...tour.b].map((c) => c.name).join(' · ') || 'None picked yet')),
      h('button.btn.small', { onclick: () => { editing = !editing; draw(); } }, editing ? 'Done' : 'Change'));
    return h('div.card', summary, editing || !([...tour.w, ...tour.b].length) ? h('div.mt', row('w', 'As White', 1), row('b', 'As Black', 2)) : null);
  }

  function modeBar(use, sched) {
    const opt = (id, label, text) => h('button.seg' + (use === id ? '.on' : ''), { onclick: () => { mode = id; draw(); } }, h('b', label), h('span.xs', text));
    return h('div.tp-modes', opt('warmup', 'Warm-up', '10 min'), opt('quick', 'Quick', '25 min'), opt('full', 'Full', '45 min'));
  }

  /* ------------------------------------------------------------ stage 1: openings */
  function stageOpenings(list, use, ss) {
    const href = P.drillLinks(use);
    const done = ss.done.open;
    return stage(1, 'Openings', 'Repeat the Key 5 lines of each opening until your moves come without thinking.', done, ss.active ? `${ss.open} lines drilled today` : null,
      h('div.tp-openings', list.map((c) => {
        const rd = P.openingReadiness(c);
        const side = c.side === 'w' ? 'White' : 'Black';
        const keys = keyFive(c).map((k) => k.key);
        return h('div.tp-op',
          h('div.grow', h('b', c.name), h('div.xs.muted', `${side} · ${rd.known}/${rd.total} known${rd.due ? ` · ${rd.due} due` : ''}${rd.new ? ` · ${rd.new} new` : ''}`), progress(rd.pct, { height: 5 })),
          h('a.btn.small', { href: `#/learn/openings/${c.id}` }, 'Review'),
          h('a.btn.small', { href: `#/repertoire/drill?mode=repeat&c=${c.id}&line=${keys.join(',')}&reps=${use === 'full' ? 3 : 2}&from=prep` }, 'Drill'));
      })),
      h('a.btn.primary.block', { href }, icon('play', 16), `Drill all ${list.length * 5} key lines`));
  }

  /* ------------------------------------------------------------ stage 2: middlegame */
  function stageMiddle(list, use, ss) {
    const ideas = list.map((c) => ({ c, m: P.middlegameFor(c) }));
    const themes = [...new Set(ideas.flatMap((x) => x.m.themes))];
    const lessons = [];
    for (const { m } of ideas) for (const l of m.lessons) if (!lessons.some((x) => x.id === l.id && x.track === l.track)) lessons.push(l);
    const n = use === 'full' ? 12 : use === 'quick' ? 8 : 5;
    const shown = use === 'warmup' ? lessons.slice(0, 1) : use === 'quick' ? lessons.slice(0, 3) : lessons.slice(0, 5);
    const stored = store.get().lessons;
    const lessonDone = (l) => !!((stored[l.track] || {})[l.id] || {}).done;
    return stage(2, 'Middlegame', 'Learn the plans your openings lead to, then sharpen the tactics that go with them.', ss.done.mid, ss.active ? `${ss.mid} puzzles today` : null,
      h('div.tp-ideas', ideas.map(({ c, m }) => h('div.tp-idea', h('b', c.name), h('ul', m.ideas.map((t) => h('li', t)))))),
      h('div.tp-lessons', h('div.small.muted.mb', 'Lessons to revisit'), shown.map((l) => h('a.tp-lesson', { href: lessonHref(l) }, icon(lessonDone(l) ? 'check' : 'book', 16), h('span.grow', lessonName(l)), icon('right', 14)))),
      h('a.btn.primary.block', { href: `#/train/puzzles?theme=${themes.join(',')}&n=${n}&from=prep` }, icon('zap', 16), `${n} tactics from your openings`));
  }

  /* ------------------------------------------------------------ stage 3: endgames */
  function stageEndgames(use, ss) {
    const count = use === 'warmup' ? 2 : use === 'quick' ? 4 : ENDGAME_COUNT;
    const stored = store.get().lessons;
    const rows = P.ENDGAME_KEY.slice(0, count).map((k) => {
      const e = eg(k.id);
      const st = ((stored.endgames || {})[k.id]) || ((stored.academy || {})[k.id]) || {};
      return h('a.tp-lesson', { href: `#/learn/${e ? 'endgames' : 'academy'}/${k.id}` },
        icon(st.done ? 'check' : 'flag', 16), h('span.grow', h('b', e ? e.name : k.id), h('div.xs.muted', k.why)), icon('right', 14));
    });
    return stage(3, 'Endgames', 'The endings that decide tournament games. Each one is a short lesson you play out against the engine.', ss.done.end, null,
      h('div.tp-lessons', rows),
      ss.active && !ss.done.end ? h('button.btn.block', { onclick: () => { P.markStage('end'); draw(); } }, icon('check', 16), 'I reviewed these') : null);
  }
  const ENDGAME_COUNT = P.ENDGAME_KEY.length;

  function stage(n, title, sub, done, note, ...body) {
    return h('div.card.tp-stage' + (done ? '.done' : ''),
      h('div.tp-stage-head', h('span.tp-n', done ? icon('check', 16) : String(n)), h('div.grow', h('h3', title), h('div.small.muted', sub)), note ? h('span.tag', note) : null),
      ...body.filter(Boolean));
  }

  /* ------------------------------------------------------------ finishing */
  function finishBar(ss) {
    if (!ss.active) return h('div.card.tp-finish', h('p.muted', 'Start with the openings. Your progress is counted as you drill and solve.'), h('button.btn.primary', { onclick: () => { P.beginSession(); draw(); } }, icon('play', 16), 'Start today\'s prep'));
    const all = ss.done.open && ss.done.mid && ss.done.end;
    return h('div.card.tp-finish', h('p', all ? 'All three stages done. Nice work.' : 'Finish the stages above, or end the session when you are happy.'),
      h('button.btn' + (all ? '.primary' : ''), { onclick: () => { P.finishSession(); store.update((s) => { if (s.prep) s.prep.session = null; }); draw(); } }, icon('check', 16), 'Finish prep'));
  }

  const onVis = () => draw();
  window.addEventListener('focus', onVis);
  draw();
  return () => window.removeEventListener('focus', onVis);
}
