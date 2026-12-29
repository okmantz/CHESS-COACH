import * as store from '../store.js';
import { h, icon, progress, pageHead } from '../ui.js';
import { ACADEMY, ACADEMY_PARTS, academyById } from '../data/academy.js';
import { OPENINGS, courseById, parseLine } from '../data/openings.js';
import { ENDGAMES, ENDGAME_CATS, endgameById } from '../data/endgames.js';
import { MIDDLEGAMES, middlegameById } from '../data/middlegames.js';
import { BASICS, BASICS_PARTS, basicById } from '../data/basics.js';
import { TACTICS, TACTICS_PARTS, tacticById, STRATEGY, STRATEGY_PARTS, strategyById } from '../data/tactics.js';
import { GLOSSARY } from '../data/glossary.js';
import { Board } from '../board.js';
import { currentRung, tier, progressFor } from '../ladder.js';
import { openingCourse, courseProgress, lineStats } from '../learn/opening.js';
import { openingHub } from '../learn/openinghub.js';
import { FASTTRACK, fastTrackById } from '../data/fasttrack.js';
import { MASTERCLASS, MASTER_PARTS, masterById } from '../data/masterclass.js';
import { gym } from '../learn/gym.js';
import { thinker, thinkSummary } from '../learn/thinker.js';
import { drillGrid } from '../learn/drillgrid.js';
import { guidedLesson, lessonDone } from '../learn/guided.js';
import { lessonPlayer } from '../learn/lesson.js';
import { sansText } from '../pvutil.js';
import { mastersHub, masterPage } from '../learn/masters.js';
import { MASTERS, masterById as grandmasterById } from '../data/masters.js';
import { repertoireStatus } from '../myrep.js';
import { endgameShuffle } from '../learn/shuffle.js';
import * as Prep from '../prep.js';
import { fundamentalsPage } from '../learn/fundamentals.js';
import { courseProgressValue } from '../fundplan.js';
import '../lessons.js';

const SECTIONS = [
  ['fundamentals', 'Fundamentals', '🧱'], ['basics', 'Basics', '🎓'], ['tactics', 'Tactics', '⚔️'], ['strategy', 'Strategy', '🧠'], ['openings', 'Openings', '📖'], ['masters', 'Grandmasters', '👑'],
  ['middlegames', 'Middlegames', '🧭'], ['endgames', 'Endgames', '🏁'], ['glossary', 'Glossary', '📚'],
];

export default async function learnPage(view, ctx) {
  const [track, id] = ctx.params;
  const root = h('div.page.learn-page');
  view.replaceChildren(root);
  let teardown = () => {};
  let searchIndex = null;
  const toHub = (t) => () => { ctx.navigate(t ? `#/learn/${t}` : '#/learn'); };
  const done = (t, i) => lessonDone(t, i);
  const frac = (list, t) => (list.length ? list.filter((x) => done(t, x.id)).length / list.length : 0);

  if (!track) { root.append(learnNav(null), hub()); return; }
  if (track === 'fundamentals') {
    if (!id) root.append(learnNav('fundamentals'));
    teardown = fundamentalsPage(root, ctx, id);
    return () => teardown();
  }
  if (track === 'basics') {
    const l = id && basicById(id);
    if (l) { const k = BASICS.indexOf(l); const nx = BASICS[k + 1]; teardown = lessonPlayer(root, ctx, { track: 'basics', lesson: l, back: toHub('basics'), backLabel: 'How to play', nextLesson: nx ? { name: nx.name, href: `#/learn/basics/${nx.id}` } : null }); return () => teardown(); }
    root.append(learnNav('basics'), basicsList()); return;
  }
  if (track === 'tactics') {
    const l = id && tacticById(id);
    if (l) { const ordered = orderedTactics(); const k = ordered.indexOf(l); const nx = ordered[k + 1]; teardown = lessonPlayer(root, ctx, { track: 'tactics', lesson: l, back: toHub('tactics'), backLabel: 'Tactics', nextLesson: nx ? { name: nx.name, href: `#/learn/tactics/${nx.id}` } : null }); return () => teardown(); }
    root.append(learnNav('tactics'), tacticsList()); return;
  }
  if (track === 'strategy') {
    const l = id && strategyById(id);
    if (l) { const ordered = STRATEGY_PARTS.flatMap((_, p) => STRATEGY.filter((t) => t.part === p)); const k = ordered.indexOf(l); const nx = ordered[k + 1]; teardown = lessonPlayer(root, ctx, { track: 'strategy', lesson: l, back: toHub('strategy'), backLabel: 'Strategy', nextLesson: nx ? { name: nx.name, href: `#/learn/strategy/${nx.id}` } : null }); return () => teardown(); }
    root.append(learnNav('strategy'), strategyList()); return;
  }
  if (track === 'masters') {
    if (id && grandmasterById(id)) { teardown = masterPage(root, ctx, id, toHub('masters')); return () => teardown(); }
    root.append(learnNav('masters'), mastersHub(crumb, searchInput)); return;
  }
  if (track === 'glossary') { root.append(learnNav('glossary'), glossaryPage()); return; }
  if (track === 'openings') {
    if (id && courseById(id)) { teardown = openingCourse(root, ctx, courseById(id), toHub('openings')); return () => teardown(); }
    root.append(learnNav('openings'), openingList()); return;
  }
  if (track === 'academy') {
    if (id && academyById(id)) { const l = academyById(id); const k = ACADEMY.indexOf(l); teardown = lessonPlayer(root, ctx, { track: 'academy', lesson: l, back: () => ctx.navigate(l.part === 0 ? '#/learn/endgames' : '#/learn/middlegames'), backLabel: l.part === 0 ? 'Endgames' : 'Middlegames', nextLesson: ACADEMY[k + 1] && ACADEMY[k + 1].part === l.part ? ACADEMY[k + 1] : null }); return () => teardown(); }
    ctx.navigate('#/learn'); return;
  }
  if (track === 'endgames') {
    if (id === 'shuffle') {
      const fromPrep = ctx.query.from === 'prep';
      const inRun = fromPrep && Prep.isRun();
      teardown = endgameShuffle(root, ctx, { ids: ctx.query.ids ? ctx.query.ids.split(',').filter(Boolean) : null, cat: ctx.query.cat || null,
        back: fromPrep ? () => ctx.navigate('#/prep/endgames') : toHub('endgames'), backLabel: fromPrep ? 'Back to prep' : 'Endgames',
        // the last stage of a run: the summary ends it
        finish: inRun ? {
          label: () => { const rs = Prep.runStatus(); return rs && rs.complete ? 'Finish run' : 'Back to prep'; },
          run: () => { const rs = Prep.runStatus(); if (rs && rs.complete) { Prep.finishSession(); ctx.navigate('#/prep'); } else ctx.navigate('#/prep'); },
        } : null });
      return () => teardown();
    }
    if (id && endgameById(id)) { teardown = guidedLesson(root, ctx, 'endgames', endgameById(id), toHub('endgames')); return () => teardown(); }
    root.append(learnNav('endgames'), endgameList()); return;
  }
  if (track === 'middlegames') {
    if (id === 'think') {
      const fromPrep = ctx.query.from === 'prep';
      teardown = thinker(root, ctx, {
        back: fromPrep ? () => ctx.navigate('#/prep/middlegame') : toHub('middlegames'),
        // from Tournament prep each finished position ticks the stage's "Think it through" item
        onDone: fromPrep ? () => Prep.recordThink() : null,
        goal: fromPrep && ctx.query.flow ? Math.max(1, +ctx.query.goal || 1) : 0,
        onContinue: fromPrep && ctx.query.flow ? () => ctx.navigate(Prep.continueHref('mid', 'think')) : null,
      });
      return () => teardown();
    }
    if (id === 'gym') {
      // ?c=italian,sicilian practises positions from those openings' Key lines; &from=prep reports back to Tournament prep
      const courses = (ctx.query.c || '').split(',').map((x) => courseById(x)).filter(Boolean);
      const fromPrep = ctx.query.from === 'prep';
      teardown = gym(root, ctx, {
        back: fromPrep ? () => ctx.navigate('#/prep/middlegame') : toHub('middlegames'),
        courses: courses.length ? courses : null,
        kind: ctx.query.kind || null,
        onRound: fromPrep ? ({ courseId, score }) => Prep.recordGym(courseId, score) : null,
        // a Tournament prep step: after `goal` rounds the panel offers "Continue" and the stage page moves on to the next part
        goal: fromPrep && ctx.query.flow ? Math.max(1, +ctx.query.goal || 1) : 0,
        onContinue: fromPrep && ctx.query.flow ? () => ctx.navigate(Prep.continueHref('mid', 'gym')) : null,
        counts: () => (Prep.session() || {}).gym || {},
        ideasFor: courses.length ? (id2) => { const c = courseById(id2); return c ? Prep.middlegameFor(c).ideas : []; } : null,
      });
      return () => teardown();
    }
    if (id && masterById(id)) { const l = masterById(id); const k = MASTERCLASS.indexOf(l); const nx = MASTERCLASS[k + 1]; teardown = lessonPlayer(root, ctx, { track: 'middlegames', lesson: l, back: toHub('middlegames'), backLabel: 'Middlegames', nextLesson: nx ? { name: nx.name, href: `#/learn/middlegames/${nx.id}` } : { name: 'Middlegame Gym', href: '#/learn/middlegames/gym' } }); return () => teardown(); }
    if (id && fastTrackById(id)) { const l = fastTrackById(id); const k = FASTTRACK.indexOf(l); const nx = FASTTRACK[k + 1]; teardown = lessonPlayer(root, ctx, { track: 'middlegames', lesson: l, back: toHub('middlegames'), backLabel: 'Middlegames', nextLesson: nx ? { name: nx.name, href: `#/learn/middlegames/${nx.id}` } : { name: 'Middlegame Gym', href: '#/learn/middlegames/gym' } }); return () => teardown(); }
    if (id && middlegameById(id)) {
      const flowOn = ctx.query.from === 'prep' && ctx.query.flow;
      teardown = guidedLesson(root, ctx, 'middlegames', middlegameById(id), flowOn ? () => ctx.navigate('#/prep/middlegame') : toHub('middlegames'),
        flowOn ? { backLabel: 'Tournament prep', exitLabel: 'Tournament prep', next: { label: 'Continue your prep', run: () => ctx.navigate(Prep.continueHref('mid', `les:middlegames/${id}`)) } } : {});
      return () => teardown();
    }
    root.append(learnNav('middlegames'), middlegameList()); return;
  }
  root.append(learnNav(null), hub());
  return () => teardown();

  function orderedTactics() { return TACTICS_PARTS.flatMap((_, p) => TACTICS.filter((t) => t.part === p)); }

  /* ---------------------------------------------------------------- shared pieces */
  /** A scrollable switcher between the Learn sections, so you never have to go back to the hub to change topic. */
  function learnNav(active) {
    const chip = (href, label, on) => h('a.learn-chip', { href, class: on ? 'active' : '', 'aria-current': on ? 'page' : null }, label);
    const nav = h('nav.learn-nav', { 'aria-label': 'Learn sections' }, chip('#/learn', '🏠 All', !active), ...SECTIONS.map(([k, l, ic]) => chip(`#/learn/${k}`, `${ic} ${l}`, active === k)));
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { const a = nav.querySelector('.active'); if (a && nav.scrollTo) nav.scrollTo({ left: Math.max(0, a.offsetLeft - 16) }); });
    return nav;
  }
  function crumb(t, sub, p) {
    return h('div.page-head.learn-head', h('button.back', { onclick: toHub() }, icon('left', 16), 'Learn'), h('h1', t), sub ? h('span.muted.small', sub) : null,
      p != null ? h('div.list-progress', progress(p, { height: 6 })) : null);
  }
  function searchInput(placeholder, onInput, value = '') {
    return h('div.search-box', icon('search', 18), h('input', { type: 'search', placeholder, 'aria-label': placeholder, enterkeyhint: 'search', autocomplete: 'off', value, oninput: (e) => onInput(e.target.value) }));
  }

  /* ---------------------------------------------------------------- hub */
  function buildIndex() {
    const mk = (arr, tr, label, href, extra) => arr.map((l) => ({ label: extra ? extra(l) : label, name: l.name, sub: l.summary || l.tagline || '', icon: l.icon, href: href(l), hay: `${l.name} ${l.summary || l.tagline || ''} ${l.cat || ''} ${l.level || ''} ${tr}`.toLowerCase() }));
    return [
      ...mk(BASICS, 'basics', 'How to play', (l) => `#/learn/basics/${l.id}`),
      ...mk(TACTICS, 'tactics', 'Tactics', (l) => `#/learn/tactics/${l.id}`),
      ...mk(STRATEGY, 'strategy', 'Strategy', (l) => `#/learn/strategy/${l.id}`),
      ...OPENINGS.map((c) => ({ label: `Opening · ${c.side === 'w' ? 'White' : 'Black'}`, name: c.name, sub: c.tagline, icon: c.icon, href: `#/learn/openings/${c.id}`, hay: `${c.name} ${c.tagline} ${c.level} ${c.lines.map((x) => x.name).join(' ')} opening`.toLowerCase() })),
      ...MASTERS.map((x) => ({ label: 'Grandmaster', name: `Play like ${x.name}`, sub: x.tag, icon: '👑', href: `#/learn/masters/${x.id}`, hay: `${x.name} ${x.tag} ${x.style} grandmaster play like`.toLowerCase() })),
      ...mk(MIDDLEGAMES, 'middlegames', 'Middlegame', (l) => `#/learn/middlegames/${l.id}`),
      ...mk(ENDGAMES, 'endgames', 'Endgame', (l) => `#/learn/endgames/${l.id}`),
      ...GLOSSARY.map((g) => ({ label: 'Glossary', name: g.term, sub: g.def, icon: '📚', href: `#/learn/glossary?q=${encodeURIComponent(g.term)}`, hay: `${g.term} ${g.def}`.toLowerCase() })),
    ];
  }
  function searchResults(q) {
    if (!searchIndex) searchIndex = buildIndex();
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = searchIndex.filter((it) => words.every((w) => it.hay.includes(w)))
      .map((it) => ({ it, score: (it.name.toLowerCase().startsWith(words[0]) ? 0 : it.name.toLowerCase().includes(words[0]) ? 1 : 2) }))
      .sort((a, b) => a.score - b.score).slice(0, 30).map((x) => x.it);
    if (!hits.length) return h('div.card.flat.center', h('b', 'Nothing found'), h('div.small.muted.mt-s', 'Try a shorter word, like “fork”, “Sicilian” or “rook”.'));
    return h('div.col', hits.map((it) => h('a.card.click.result', { href: it.href }, h('div.row.nowrapr', h('div.course-icon', it.icon || '♞'), h('div.grow', h('b', it.name), h('div.xs.muted.clamp2', it.sub)), h('span.tag', it.label)))));
  }

  /** The unfinished lesson you touched most recently. */
  function resumeCard() {
    const L = store.get().lessons; let best = null;
    [['basics', BASICS], ['tactics', TACTICS], ['strategy', STRATEGY]].forEach(([t, list]) => list.forEach((l) => {
      const s = (L[t] || {})[l.id];
      if (s && !s.done && s.step > 0 && s.last && (!best || s.last > best.s.last)) best = { t, l, s };
    }));
    if (!best) return null;
    return h('a.card.click.resume-card', { href: `#/learn/${best.t}/${best.l.id}` },
      h('div.row.nowrapr', h('div.course-icon', best.l.icon || '▶'), h('div.grow', h('div.eyebrow', 'Pick up where you left off'), h('b', best.l.name), h('div.xs.muted', `Step ${best.s.step + 1} · ${best.t === 'basics' ? 'How to play' : best.t[0].toUpperCase() + best.t.slice(1)}`)), h('span.btn.primary.small', 'Resume', icon('right', 15))));
  }

  function hub() {
    const op = OPENINGS.reduce((a, c) => a + courseProgress(c), 0) / OPENINGS.length;
    const st = frac(STRATEGY, 'strategy'), bs = frac(BASICS, 'basics'), tc = frac(TACTICS, 'tactics'), en = frac(ENDGAMES, 'endgames'), mg = frac(MIDDLEGAMES.concat(FASTTRACK, MASTERCLASS), 'middlegames');
    const nextBasic = BASICS.find((b) => !done('basics', b.id));
    const tile = (ic, title, text, p, href, meta) => h('a.card.click.tile', { href },
      h('div.tile-top', h('div.course-icon', ic), p != null ? h('span.tile-pct', `${Math.round(p * 100)}%`) : null),
      h('b.tile-title', title), h('div.tile-text.small.muted', text),
      p != null ? h('div.tile-bar', progress(p, { height: 5 })) : null, h('div.xs.muted.tile-meta', meta));
    const total = STRATEGY.length + BASICS.length + TACTICS.length + ENDGAMES.length + MIDDLEGAMES.length + OPENINGS.length;
    const main = h('div',
      resumeCard(),
      h('a.card.click.hero-card', { href: '#/learn/fundamentals' },
        h('div.row.nowrapr', h('div.course-icon.big', '🧱'), h('div.grow', h('div.eyebrow', 'Five-video course'), h('h2', { style: { margin: '2px 0 4px' } }, 'Chess Fundamentals'), h('div.small.muted.hero-text', 'Undefended pieces, coordination, typical mistakes, pawn play and trades. Drill each skill until it sticks.')), h('span.btn.primary.hero-btn', courseProgressValue(store.get()) > 0 ? 'Continue' : 'Begin', icon('right', 16))),
        h('div.mt', progress(courseProgressValue(store.get()), { height: 6 }))),
      h('a.card.click.hero-card', { href: nextBasic ? `#/learn/basics/${nextBasic.id}` : '#/learn/basics' },
        h('div.row.nowrapr', h('div.course-icon.big', '🎓'), h('div.grow', h('div.eyebrow', bs >= 1 ? 'Course complete' : bs > 0 ? 'Continue' : 'Start here'), h('h2', { style: { margin: '2px 0 4px' } }, 'How to Play Chess'), h('div.small.muted.hero-text', 'New to chess? A step-by-step course from how the pieces move to the three golden rules: control the centre, develop your pieces, connect your rooks.')), h('span.btn.primary.hero-btn', bs > 0 ? 'Continue' : 'Begin', icon('right', 16))),
        h('div.mt', progress(bs, { height: 6 })), h('div.xs.muted.mt-s', `${BASICS.filter((b) => done('basics', b.id)).length} of ${BASICS.length} lessons`)),
      pathCard(),
      repHubCard(), prepCard(),
      h('h3.mt', 'Courses'),
      h('div.tile-grid',
        tile('👑', 'Grandmasters', 'Play like Tal, Alekhine, Kasparov and more: their rules and setups.', null, '#/learn/masters', `${MASTERS.length} players`),
        tile('⚔️', 'Tactics', 'Forks, pins, skewers, mating patterns and more.', tc, '#/learn/tactics', `${TACTICS.length} lessons`),
        tile('🧠', 'Strategy', 'Plans, pawns, files, outposts, king safety.', st, '#/learn/strategy', `${STRATEGY.length} lessons`),
        tile('📖', 'Openings', 'Every main variation, for White and Black.', op, '#/learn/openings', `${OPENINGS.length} openings`),
        tile('🧭', 'Middlegames', 'Plans and typical structures, scored move by move.', mg, '#/learn/middlegames', `${MIDDLEGAMES.length + FASTTRACK.length + MASTERCLASS.length} lessons`),
        tile('🏁', 'Endgames', 'Mating patterns, pawn and rook endings.', en, '#/learn/endgames', `${ENDGAMES.length} lessons`),
        tile('📚', 'Glossary', 'Plain-English terms with a board example.', null, '#/learn/glossary', `${GLOSSARY.length} terms`)),
      h('a.card.click.mt', { href: '#/coach-play' }, h('div.row.nowrapr', h('div.course-icon', '🤝'), h('div.grow', h('b', 'Play a game with Coach'), h('div.small.muted', 'Apply what you learn in a real game. The coach asks questions instead of giving answers, and builds a report of your habits.')), icon('right', 18))),
      h('div.card.flat.mt', h('b', 'How a lesson works'), h('ol.small.muted', { style: { paddingLeft: '18px', margin: '6px 0 0' } }, h('li', 'Watch — the coach explains the idea and shows it on the board.'), h('li', 'Do — you play the move, tap the squares or answer the question; wrong tries get a specific explanation.'), h('li', 'Practice — drills and puzzles make the pattern stick.'), h('li', 'Stuck? Tap a suggested move and it is played for you.'))));
    const results = h('div.hidden');
    const onSearch = (v) => {
      const q = v.trim();
      if (q.length < 2) { results.classList.add('hidden'); main.classList.remove('hidden'); return; }
      results.replaceChildren(searchResults(q)); results.classList.remove('hidden'); main.classList.add('hidden');
    };
    return h('div',
      pageHead('Learn', { eyebrow: 'Library', sub: `${total} courses and lessons \u2014 from your first moves to master-level endgames.` }),
      searchInput('Search lessons, openings, endgames, terms…', onSearch), h('div.mb'),
      results, main);
  }
  function repHubCard() {
    const st = repertoireStatus();
    return h('a.card.click.mt.rep-banner', { href: '#/repertoire' }, h('div.row.nowrapr', h('div.course-icon', '🎯'),
      h('div.grow', h('b', 'My repertoire'), h('div.small.muted', st.list.length ? `${st.list.length} opening${st.list.length === 1 ? '' : 's'} · ${st.due} due · ${st.new} new` : 'Pick the openings you play (Vienna, Dragon, King\u2019s Indian…) and drill them')), st.due ? h('span.tag.warn', `${st.due} due`) : icon('right', 18)));
  }
  function prepCard() {
    return h('a.card.click.mt.rep-banner', { href: '#/prep' }, h('div.row.nowrapr', h('div.course-icon', '🏆'),
      h('div.grow', h('b', 'Tournament prep'), h('div.small.muted', 'Your Key 5 openings, the middlegames they lead to, and the key endgames. Come back before every event.')), icon('right', 16)));
  }
  function pathCard() {
    const n = currentRung(), t = tier(n), pf = progressFor(n);
    const nextStep = pf.steps.find((x) => !x.done);
    return h('div.card.mt.path-card', { style: { '--tier': t.color } },
      h('div.eyebrow', `Your learning path · road to ${t.elo}`),
      h('b', nextStep ? `Next: ${nextStep.label}` : `You have studied everything for ${t.who}`),
      h('div.small.muted', nextStep ? `One of ${pf.steps.length - pf.studied} steps left before you face ${t.who} (${t.elo}).` : 'Go and play your next opponent!'),
      h('div.row.mt', nextStep ? h('a.btn.primary', { href: nextStep.href }, icon('play', 16), 'Start') : h('a.btn.primary', { href: '#/coach-play' }, icon('play', 16), 'Play now'), h('a.btn', { href: '#/coach-play' }, 'See the road')));
  }

  /* ---------------------------------------------------------------- lists */
  function lessonCard(tr, l, isNext) { return h('a.card.click.lesson-row', { href: `#/learn/${tr}/${l.id}` }, h('div.row.nowrapr', h('div.course-icon', l.icon), h('div.grow', h('b', l.name), h('div.xs.muted.clamp2', l.summary)), done(tr, l.id) ? h('span.tag.good', 'Done') : isNext ? h('span.tag.accent', 'Next') : h('span.tag', l.time || l.level))); }
  function groupedList(tr, list, parts, intro, title) {
    const nextId = (list.find((b) => !done(tr, b.id)) || {}).id;
    return h('div', crumb(title, `${list.filter((b) => done(tr, b.id)).length}/${list.length}`, frac(list, tr)), intro ? h('p.muted.mb', intro) : null,
      ...parts.map((label, p) => h('div.mb', h('h3', label), h('div.grid.g2', list.filter((b) => b.part === p).map((b) => lessonCard(tr, b, b.id === nextId))))));
  }
  function basicsList() { return groupedList('basics', BASICS, BASICS_PARTS, null, 'How to Play Chess'); }
  function tacticsList() { return groupedList('tactics', TACTICS, TACTICS_PARTS, 'Tactics are short, forcing combinations. Learn the patterns, then train them with puzzles.', 'Tactics'); }
  function strategyList() { return groupedList('strategy', STRATEGY, STRATEGY_PARTS, 'Tactics win material; strategy tells you which move to play when nothing is hanging. Each lesson explains the why and then makes you apply it.', 'Strategy'); }

  function glossaryPage() {
    const list = h('div.col');
    const draw = (v = '') => {
      const qy = v.trim().toLowerCase();
      const items = GLOSSARY.filter((g) => !qy || g.term.toLowerCase().includes(qy) || g.def.toLowerCase().includes(qy));
      list.replaceChildren(...(items.length ? items.map((g) => {
        const card = h('div.card.gloss', h('div.row.nowrapr', h('div.grow', h('b', g.term), h('p.small.muted', { style: { margin: '4px 0 0' } }, g.def), g.note ? h('p.xs.muted', g.note) : null)));
        if (g.fen) {
          const holder = h('div.gloss-board'); card.firstChild.append(holder);
          const b = new Board(h('div'), { orientation: 'w', interactive: false, coords: false, animate: false });
          holder.append(b.el); b.setPosition(g.fen, { animate: false });
          b.setMarks(Object.fromEntries((g.hl || []).map((s) => [s, 'warn'])));
          b.setArrows((g.arrows || []).map((a) => { const [m, c] = a.split(':'); return { from: m.slice(0, 2), to: m.slice(2, 4), color: c === 'r' ? '#ef6b6b' : '#5fc88f', opacity: 0.9 }; }));
        }
        return card;
      }) : [h('div.card.flat.center', h('b', 'No matching terms'))]));
    };
    const q0 = ctx.query.q || '';
    draw(q0);
    return h('div', crumb('Glossary', `${GLOSSARY.length} terms`), h('div.mb', searchInput('Search terms…', draw, q0)), list);
  }

  function openingList() { return openingHub({ crumb, searchInput }); }
  function academyBlock(part) {
    const list = ACADEMY.filter((l) => l.part === part);
    return h('div.mb', h('h3', ACADEMY_PARTS[part]), h('div.small.muted.mb', 'Learn the idea, see it, apply it, repeat on new positions, then check what stuck.'), h('div.grid.g2', list.map((l) => h('a.card.click.lesson-row', { href: `#/learn/academy/${l.id}` }, h('div.row.nowrapr', h('div.course-icon', l.icon), h('div.grow', h('b', l.name), h('div.xs.muted.clamp2', l.summary), h('div.xs.faint', `${l.level} · ${l.time}`)), done('academy', l.id) ? icon('check', 18) : icon('right', 16))))));
  }
  /** Practice mode: every endgame in random order (js/learn/shuffle.js). */
  function shuffleCard() {
    return h('div.card.mb.mg-hero',
      h('div.eyebrow', 'Practice mode'), h('h3.m0', 'Endgame shuffle'),
      h('p.muted.small', `All ${ENDGAMES.length} endgames in a random order. Each one opens in Practice against the engine and the coach scores your moves.`),
      h('div.row', h('a.btn.primary', { href: '#/learn/endgames/shuffle' }, icon('repeat', 16), `Shuffle all ${ENDGAMES.length}`)),
      h('div.small.muted.mt-s', 'Or shuffle just one kind:'),
      h('div.chips.mt-s', ENDGAME_CATS.map((c) => h('a.chip', { href: `#/learn/endgames/shuffle?cat=${encodeURIComponent(c)}` }, c))));
  }
  function endgameList() {
    return h('div', crumb('Endgames', `${ENDGAMES.length} lessons`, frac(ENDGAMES, 'endgames')), shuffleCard(), academyBlock(0), ...ENDGAME_CATS.map((cat) => h('div.mb', h('h3', cat), h('div.grid.g2', ENDGAMES.filter((e) => e.cat === cat).map((e) => h('a.card.click.lesson-row', { href: `#/learn/endgames/${e.id}` }, h('div.row.nowrapr', h('div.course-icon', e.icon), h('div.grow', h('b', e.name), h('div.xs.muted.clamp2', e.summary)), done('endgames', e.id) ? h('span.tag.good', 'Done') : h('span.tag', e.level))))))));
  }
  /** A section that folds away, so long lists do not bury what comes after them. */
  function fold(title, note, open, ...body) {
    return h('details.fold', { open }, h('summary', h('b', title), h('span.xs.muted', note), icon('right', 16)), ...body);
  }
  function thinkCard(href = '#/learn/middlegames/think') {
    const t = thinkSummary(store.get());
    return h('a.card.click.think-hero', { href },
      h('div.row.nowrapr', h('div.course-icon', '🧠'), h('div.grow', h('b', 'Think it through'),
        h('div.xs.muted', 'When there is no tactic: threat check, read the position, choose a plan, name your candidates, then pick. Positions come from your own games first, and each step is scored so you see where your thinking breaks down.'),
        t ? h('div.xs.mt-s', h('span.tag', t.text)) : null), icon('right', 16)));
  }
  function middlegameList() {
    const ftDone = FASTTRACK.filter((l) => done('middlegames', l.id)).length;
    const nextFt = FASTTRACK.find((l) => !done('middlegames', l.id));
    const g = store.get().gym || { rounds: 0, best: 0 };
    const row = (e, href, tag) => h('a.card.click.lesson-row', { href }, h('div.row.nowrapr', h('div.course-icon', e.icon), h('div.grow', h('b', e.name), h('div.xs.muted.clamp2', e.summary)), done('middlegames', e.id) ? h('span.tag.good', 'Done') : h('span.tag', tag || e.level)));
    return h('div', crumb('Middlegames', `${FASTTRACK.length} fast-track · ${MASTERCLASS.length} masterclass · ${MIDDLEGAMES.length} scenarios`, frac(MIDDLEGAMES.concat(FASTTRACK, MASTERCLASS), 'middlegames')),
      h('div.card.mg-hero', h('div.eyebrow', 'Fast-Track + Masterclass'), h('h3.m0', 'Fix your middlegame — then master it'), h('p.muted.small', 'Start with one routine: what changed, worst piece, pawn-structure plan. Then the Masterclass: breaks, outposts, prophylaxis, the IQP, the Greek Gift, and how Morphy, Fischer, Kasparov, Carlsen, Tal and Nakamura actually play the middlegame.'),
        h('div.row', nextFt ? h('a.btn.primary', { href: `#/learn/middlegames/${nextFt.id}` }, ftDone ? `Continue: ${nextFt.name}` : 'Start lesson 1') : h('a.btn.primary', { href: '#/learn/middlegames/gym' }, 'Train in the Gym'), h('span.small.muted', `${ftDone}/${FASTTRACK.length} lessons`))),
      thinkCard(),
      academyBlock(1),
      fold('1. Fast-Track lessons', `${ftDone}/${FASTTRACK.length} done`, ftDone < FASTTRACK.length, h('div.grid.g2.mb', FASTTRACK.map((l, i) => row(l, `#/learn/middlegames/${l.id}`, `${i + 1}`)))),
      fold('2. Masterclass: think like the greats', `${MASTERCLASS.length} lessons`, false, h('div.small.muted.mb', 'Kasparov, Fischer, Morphy, Tal, Carlsen and Nakamura, one idea each, on real positions with the attacker/defender meter.'),
        ...MASTER_PARTS.flatMap((pt, pi) => [h('div.xs.muted', pt), h('div.grid.g2.mb', MASTERCLASS.filter((l) => l.part === pi).map((l) => row(l, `#/learn/middlegames/${l.id}`, l.time)))])),
      h('h3', '3. Tactical and strategic drills'), h('div.small.muted.mb', `Fresh positions past opening theory. ${g.rounds} drill${g.rounds === 1 ? '' : 's'} done.`), drillGrid('#/learn/middlegames/gym?'),
      fold('4. Play it out: scenarios with the coach', `${MIDDLEGAMES.length} positions`, false, h('div.grid.g2', MIDDLEGAMES.map((e) => row(e, `#/learn/middlegames/${e.id}`)))));
  }
}
