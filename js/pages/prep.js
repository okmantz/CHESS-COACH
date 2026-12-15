// Tournament prep
//   #/prep              start a Warm-up / Quick / Full run, or practise one stage on its own
//   #/prep/openings     stage 1: the Key lines of your tournament openings
//   #/prep/middlegame   stage 2: plans, practice positions from those lines, tactics and lessons
//   #/prep/endgames     stage 3: every endgame, shuffled
// A run walks through the three stages in order. Each stage page has ONE big button that plays the whole stage (see P.flowSteps);
// the checklist underneath is optional detail. Every row is a checklist item: it ticks itself when you do the thing
// (drill the line, play the position, solve the puzzles, win the endgame) and you can always tick it by hand.
import { drillGrid } from '../learn/drillgrid.js';
import * as store from '../store.js';
import { h, icon, progress, pageHead } from '../ui.js';
import { OPENINGS } from '../data/openings.js';
import { THEME_LABELS } from '../coach.js';
import * as P from '../prep.js';

const pct = (x) => Math.round(100 * x);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const themeName = (t) => THEME_LABELS[t] || t;

export default async function prepPage(view, ctx) {
  const root = h('div.page.tp-page');
  view.replaceChildren(root);
  const slug = ctx.params[0] || null;
  const stage = slug ? P.stageBySlug(slug) : null;
  if (slug && !stage) { ctx.navigate('#/prep'); return; }
  let editing = false, jumped = false;

  const draw = () => (stage ? drawStage() : drawHome());

  /* ================================================================ home */
  function drawHome() {
    const sched = P.schedule();
    const tour = P.tournamentOpenings();
    const list = [...tour.w, ...tour.b];
    const r = P.readiness();
    const prep = P.getPrep();
    if (list.length) P.maybeFinish(list);
    root.replaceChildren(
      pageHead('Tournament prep', { eyebrow: 'Get ready to compete', sub: 'Start a run, or practise one part.' }),
      hero(sched, r, prep),
      !list.length ? emptyPicks() : null,
      picker(tour),
      list.length ? h('div', runBanner(list), runCards(list, sched), practiceCards(list, r)) : null,
    );
  }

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
          h('div.tp-meters', meter('Openings', r.openings), meter('Middlegame', r.middlegame), meter('Endgames', r.endgame)))),
      h('div.row.tp-date', icon('calendar', 16), h('label.small.muted', 'Tournament date'), date,
        left != null && left >= 0 ? h('span.tag.accent', left === 0 ? 'Today' : `${left} day${left === 1 ? '' : 's'}`) : null,
        prep.date ? h('button.btn.small', { onclick: () => { P.setDate(''); draw(); } }, 'Clear') : null));
  }
  const meter = (label, v) => h('div.tp-meter', h('div.row.between.small', h('span', label), h('b', pct(v) + '%')), progress(v, { height: 6 }));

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

  /** What the three run sizes contain, in one line. */
  function contents(mode, list) {
    const c = P.MODES[mode];
    return [`${plural(c.per * list.length, 'Key line')}`, `${plural(c.gym * list.length, 'drill')}`, `${plural(c.puzzles, 'tactic')}`, `${plural(c.endgames, 'endgame')}`].join(' · ');
  }

  function runBanner(list) {
    const rs = P.runStatus(list);
    if (!rs) return null;
    const pill = (st) => h('span.tp-pill' + (st.complete ? '.done' : st.stage === rs.next ? '.now' : ''), st.complete ? icon('check', 12) : String(P.STAGE_INFO[st.stage].n), ' ', P.STAGE_INFO[st.stage].label);
    return h('div.card.tp-banner',
      h('div.row.between.nowrapr',
        h('div.grow', h('div.eyebrow', 'Run in progress'), h('b', `${P.MODES[rs.mode].label} run`), h('div.row.tight.mt-s', rs.stages.map(pill))),
        h('div.col.tight',
          rs.complete
            ? h('button.btn.primary', { onclick: () => { P.finishSession(); draw(); } }, icon('check', 16), 'Finish run')
            : h('a.btn.primary', { href: `${P.stageHref(rs.next)}?go=resume` }, icon('play', 16), `Continue: ${P.STAGE_INFO[rs.next].label}`),
          h('button.btn.small', { onclick: () => { P.endRun(); draw(); } }, 'End run'))));
  }

  function runCards(list, sched) {
    const rs = P.runStatus(list);
    const card = (id) => {
      const m = P.MODES[id];
      const rec = sched.mode === id;
      return h('div.card.tp-run' + (rec ? '.rec' : ''),
        h('div.row.between.nowrapr', h('div.eyebrow', rec ? 'Recommended today' : 'Run'), h('span.tag', `${m.min} min`)),
        h('h3', m.label),
        h('p.small.muted', m.blurb),
        h('div.xs.muted.tp-contents', contents(id, list)),
        h('button.btn.primary.block', {
          onclick: () => {
            if (rs && !window.confirm('A run is already in progress. Start a new one and clear its ticks?')) return;
            P.startRun(id);
            const go = P.stageStartHref('open', id, list);
            ctx.navigate(go || P.stageHref('open'));
          },
        }, icon('play', 16), `Start ${m.label.toLowerCase()}`));
    };
    return h('div.mt', h('h3.m0', 'Start a run'), h('div.small.muted.mb', 'One button starts your openings. Tap Next after each part: middlegame, then endgames.'), h('div.tp-runs', card('warmup'), card('quick'), card('full')));
  }

  function practiceCards(list, r) {
    const ss = P.session();
    const mode = P.currentMode();
    const card = (st, value, extra) => {
      const info = P.STAGE_INFO[st];
      const status = ss ? P.stageStatus(st, ss.mode, list) : null;
      return h('div.card.tp-practice',
        h('div.tp-stage-head', h('span.tp-n', status && status.complete ? icon('check', 16) : String(info.n)), h('div.grow', h('h3', info.label), h('div.small.muted', info.sub))),
        h('div.tp-meter', h('div.row.between.small', h('span.muted', 'Readiness'), h('b', pct(value) + '%')), progress(value, { height: 6 })),
        status ? h('div.xs.muted', `Today (${P.MODES[ss.mode].label}): ${status.done}/${status.required} ticked${status.complete ? ' · done' : ''}`) : h('div.xs.muted', 'Not started today'),
        h('a.btn.primary.block', { href: P.stageHref(st), onclick: () => {
          P.ensureSession(mode);
          // practising the openings again after finishing them brings the next variations, not the same ones
          if (st === 'open' && P.stageStatus('open', P.currentMode(), list).complete) P.redeal(P.currentMode());
        } }, icon('play', 16), `Practice ${info.label.toLowerCase()}`), extra);
    };
    return h('div.mt', h('h3.m0', 'Practise one part'), h('div.small.muted.mb', 'Work on just the openings, just the middlegame or just the endgames.'),
      h('div.tp-runs', card('open', r.openings), card('mid', r.middlegame), card('end', r.endgame, h('a.btn.block', { href: P.shuffleHref(P.ENDGAME_KEY.map((e) => e.id)), title: 'Every endgame in random order' }, icon('repeat', 16), `Shuffle all ${P.ENDGAME_KEY.length}`))));
  }

  /* ================================================================ one stage */
  function drawStage() {
    const tour = P.tournamentOpenings();
    const list = [...tour.w, ...tour.b];
    const info = P.STAGE_INFO[stage];
    if (!list.length) {
      root.replaceChildren(pageHead(info.label, { eyebrow: 'Tournament prep', back: { href: '#/prep', label: 'Tournament prep' } }), emptyPicks(), h('a.btn.primary', { href: '#/prep' }, 'Pick your openings'));
      return;
    }
    P.ensureSession();
    const mode = P.currentMode();
    // coming back from a finished step: carry on with the next one without another tap
    if (ctx.query.go && !jumped) {
      jumped = true;
      const step = P.nextFlowStep(stage, mode, list);
      if (step && step.id !== ctx.query.go) { ctx.navigate(step.href); return; }
    }
    const st = P.stageStatus(stage, mode, list);
    const rs = P.runStatus(list);
    const body = stage === 'open' ? openingsBody(st, mode, list) : stage === 'mid' ? middleBody(st, mode, list) : endBody(st, mode, list);
    root.replaceChildren(
      pageHead(info.label, { eyebrow: rs ? `${P.MODES[rs.mode].label} run · step ${info.n} of 3` : `Tournament prep · ${P.MODES[mode].label}`, sub: info.sub, back: { href: '#/prep', label: 'Tournament prep' } }),
      rs ? h('div.tp-steps', rs.stages.map((s) => h('a.tp-pill' + (s.complete ? '.done' : s.stage === stage ? '.now' : ''), { href: P.stageHref(s.stage) }, s.complete ? icon('check', 12) : String(P.STAGE_INFO[s.stage].n), ' ', P.STAGE_INFO[s.stage].label))) : null,
      sizeBar(mode, list),
      launchCard(st, mode, list),
      h('details.card.tp-details', h('summary', h('b', 'The checklist'), h('span.xs.muted', ` ${st.done} of ${st.required} done: tap to see each item or practise one on its own`)),
        h('div.xs.muted.mb', 'Items tick themselves when you do them. You can also tap a box to tick it yourself.'), body),
      footer(st, rs, list));
  }

  /** The one big button of a stage: plays everything in it, one part after another. */
  function launchCard(st, mode, list) {
    const info = P.STAGE_INFO[stage];
    const steps = P.flowSteps(stage, mode, list);
    const href = P.stageStartHref(stage, mode, list);
    const started = st.done > 0 && !st.complete;
    const label = st.complete ? `Do ${info.label.toLowerCase()} again` : started ? `Continue ${info.label.toLowerCase()}` : `Start ${info.label.toLowerCase()}`;
    return h('div.card.tp-launch',
      h('div.row.between.nowrapr', h('div.grow', h('div.eyebrow', `${P.MODES[mode].label} · about ${stageMinutes(mode)} min`), h('div.small', P.stageContents(stage, mode, list))), st.complete ? h('span.tag.good', 'Complete') : h('span.tag', `${st.done}/${st.required}`)),
      h('div.mt-s', progress(st.pct, { height: 8 })),
      stage === 'open' && st.complete ? h('button.btn.primary.block.big.mt', { onclick: () => { P.redeal(mode); ctx.navigate(P.stageStartHref('open', mode, list)); } }, icon('repeat', 18), 'Drill new variations') :
      href ? h('a.btn.primary.block.big.mt', { href }, icon('play', 18), label) : h('div.small.muted.mt', 'Nothing to practise yet.'),
      steps.length > 1 ? h('div.xs.muted.mt-s', 'In order: ' + steps.map((x) => x.label.toLowerCase()).join(', then ') + '.') : null);
  }
  /** Rough minutes for one stage: the whole run's time split by what the stage is worth. */
  const stageMinutes = (mode) => { const m = P.MODES[mode].min; return Math.max(3, Math.round(m * (stage === 'open' ? 0.4 : stage === 'mid' ? 0.4 : 0.2))); };

  function sizeBar(mode, list) {
    const opt = (id) => h('button.seg' + (mode === id ? '.on' : ''), { onclick: () => { P.setMode(id); draw(); } }, h('b', P.MODES[id].label), h('span.xs', `${P.MODES[id].min} min`));
    return h('div.tp-modes', opt('warmup'), opt('quick'), opt('full'));
  }

  const checkBtn = (it) => h('button.tp-check' + (it.checked ? '.on' : '') + (it.auto ? '.auto' : ''), {
    type: 'button', 'aria-pressed': it.checked ? 'true' : 'false', disabled: it.auto || null,
    'aria-label': `${it.checked ? 'Done' : 'Not done'}: ${it.label}`,
    title: it.auto ? 'Done: the app saw you do it' : it.manual ? 'Ticked by you. Tap to untick' : 'Tap to tick off',
    onclick: () => { P.toggleCheck(it.id); draw(); },
  }, it.checked ? icon('check', 14) : null);

  /* ---------------------------------------------------------------- stage 1 */
  function openingsBody(st, mode, list) {
    const cfg = P.MODES[mode];
    const left = st.items.filter((i) => !i.checked).length;
    const href = P.openingsDrillLink(mode, list, true);
    const groups = list.filter((c) => st.items.some((i) => i.course.id === c.id)).map((c) => {
      const rd = P.openingReadiness(c);
      const items = st.items.filter((i) => i.course.id === c.id);
      const unchecked = items.filter((i) => !i.checked);
      const dr = P.drillHref([c.id], (unchecked.length ? unchecked : items).map((i) => i.key), cfg.reps);
      return h('div.card.tp-group',
        h('div.row.between.nowrapr', h('div.grow', h('b', c.name), h('div.xs.muted', `${c.side === 'w' ? 'White' : 'Black'} · ${rd.known}/${rd.total} known${rd.due ? ` · ${rd.due} due` : ''}${rd.new ? ` · ${rd.new} new` : ''}`)),
          h('a.btn.small', { href: `#/learn/openings/${c.id}` }, 'Review'), h('a.btn.small.primary', { href: dr }, icon('play', 14), unchecked.length ? 'Drill' : 'Again')),
        h('div.tp-items', items.map((it) => h('div.tp-item' + (it.checked ? '.done' : ''), checkBtn(it), h('div.grow', h('div', it.label), h('div.xs.muted', it.sub)), it.role === 'main' ? h('span.tag.accent', 'Main line') : null))));
    });
    return h('div',
      left ? (href ? h('a.btn.primary.block.big', { href }, icon('play', 18), `Drill the ${plural(left, 'remaining line')}`) : null)
        : h('button.btn.primary.block.big', { onclick: () => { P.redeal(mode); ctx.navigate(P.openingsDrillLink(mode, list, true)); } }, icon('repeat', 18), 'Drill new variations'),
      h('div.xs.muted.mt-s', `${cfg.per} of the 5 Key variations of each opening, shuffled. Each is played ${cfg.reps} time${cfg.reps === 1 ? '' : 's'} in a row. The others come next time.`),
      cfg.per < 5 ? h('button.btn.small.mt-s.mb', { type: 'button', onclick: () => { P.redeal(mode); draw(); } }, icon('repeat', 14), 'Deal different variations now') : h('div.mb'),
      ...groups);
  }

  /* ---------------------------------------------------------------- stage 2 */
  function middleBody(st, mode, list) {
    const cfg = P.MODES[mode];
    const gymItems = st.items.filter((i) => i.group === 'positions');
    const puz = st.items.find((i) => i.id === 'puz');
    const lessons = st.items.filter((i) => i.group === 'lessons');
    const allGym = P.session() ? `#/learn/middlegames/gym?c=${list.map((c) => c.id).join(',')}&from=prep` : null;

    // 1. drills on positions past the opening, one card per opening (the plans fold away underneath)
    const drills = list.map((c) => {
      const m = P.middlegameFor(c);
      const it = gymItems.find((i) => i.course.id === c.id);
      return h('div.card.tp-group',
        it ? h('div.tp-item' + (it.checked ? '.done' : ''), checkBtn(it),
          h('div.grow', h('b', c.name), h('div.xs.muted', `${c.side === 'w' ? 'White' : 'Black'} · ${Math.min(it.have, it.need)}/${it.need} drills today`)),
          h('a.btn.small.primary', { href: it.href }, icon('play', 14), it.checked ? 'More' : 'Drill')) : h('b', c.name),
        h('details.gym-ideas', h('summary', 'Plans to aim for'), h('ul', m.ideas.map((t) => h('li', t)))));
    });

    // 2. tactics
    const tactics = puz ? h('div.card.tp-group',
      h('div.tp-item' + (puz.checked ? '.done' : ''), checkBtn(puz),
        h('div.grow', h('div', puz.label), h('div.xs.muted', `${Math.min(puz.have, puz.need)}/${puz.need} solved today`), h('div.chips.mt-s', puz.themes.map((t) => h('span.tag', themeName(t))))),
        h('a.btn.small.primary', { href: puz.href }, icon('zap', 14), puz.checked ? 'More' : 'Solve'))) : null;

    // 3. lessons
    const req = lessons.filter((l) => l.required), opt = lessons.filter((l) => !l.required);
    const lessonRow = (l) => h('div.tp-item' + (l.checked ? '.done' : ''), checkBtn(l),
      h('div.grow', h('div', l.label), h('div.xs.muted', [l.course ? `For ${l.course.name}` : '', l.time, l.done && !l.checked ? 'finished before' : ''].filter(Boolean).join(' · ')), l.sub ? h('div.xs.muted.clamp2', l.sub) : null),
      h('a.btn.small', { href: l.href }, icon(l.done ? 'check' : 'book', 14), l.checked ? 'Revisit' : 'Open'));
    const lessonBlock = h('div.card.tp-group',
      req.length ? h('div.small.muted.mb', `Required for a ${cfg.label.toLowerCase()} run (${req.filter((l) => l.checked).length}/${req.length})`) : h('div.small.muted.mb', `Lessons are optional in a ${cfg.label.toLowerCase()} run. Tick the ones you revisit.`),
      h('div.tp-items', req.map(lessonRow)),
      opt.length ? h('div.small.muted.mt', req.length ? 'More for your openings (optional)' : 'For your openings') : null,
      h('div.tp-items', opt.map(lessonRow)));

    const think = st.items.find((i) => i.id === 'think');
    const thinkBlock = think ? h('div.card.tp-group.think-hero',
      h('div.tp-item' + (think.checked ? '.done' : ''), checkBtn(think),
        h('div.grow', h('b', 'Think it through'), h('div.xs.muted', `${Math.min(think.have, think.need)}/${think.need} today. Where you get stuck: threat check, plan, candidates, choice, on positions from your own games first.`)),
        h('a.btn.small.primary', { href: think.href }, icon('target', 14), think.checked ? 'More' : 'Start'))) : null;
    return h('div',
      h('h3.tp-h', '1. Think it through'), thinkBlock,
      h('h3.tp-h', '2. Tactical and strategic drills'),
      h('div.small.muted.mb', 'These positions start where your opening lines end: threats, safety checks, best moves, plans and king attacks.'),
      ...drills,
      allGym ? drillGrid(`${allGym}&`) : null,
      h('h3.tp-h', '3. Tactics from your openings'), tactics,
      h('h3.tp-h', '4. Lessons for your openings'), lessonBlock);
  }

  /* ---------------------------------------------------------------- stage 3 */
  function endBody(st, mode, list) {
    const left = st.items.filter((i) => !i.checked);
    const ids = P.endgamesToShuffle(mode, list);
    const poolSize = st.items.length;
    return h('div',
      h('a.btn.primary.block.big', { href: P.shuffleHref(ids) }, icon('repeat', 18), left.length ? `Shuffle the ${plural(left.length, 'remaining endgame')}` : `Shuffle all ${poolSize} again`),
      h('div.xs.muted.mt-s.mb', `A ${P.MODES[mode].label.toLowerCase()} run covers ${poolSize} endgames. Win or hold each one to tick it.`),
      h('a.btn.block.mb', { href: P.shuffleHref(P.ENDGAME_KEY.map((e) => e.id)) }, icon('repeat', 16), `Shuffle all ${P.ENDGAME_KEY.length} endgames in the app`),
      h('div.card.tp-group', h('div.tp-items', st.items.map((it) => h('div.tp-item' + (it.checked ? '.done' : ''), checkBtn(it),
        h('div.grow', h('div', it.label), h('div.xs.muted', it.sub)),
        h('a.btn.small', { href: it.href }, icon('play', 14), it.checked ? 'Again' : 'Practise'))))));
  }

  /* ---------------------------------------------------------------- footer: finish the stage, move on */
  function footer(st, rs, list) {
    const info = P.STAGE_INFO[stage];
    const next = P.nextStage(stage);
    const markBtn = h('button.btn' + (st.complete && !st.manualDone ? '' : ''), { onclick: () => { P.setStageDone(stage, !st.manualDone); draw(); } }, icon('check', 16), st.manualDone ? `Undo "${info.label} done"` : st.complete ? `${info.label} complete` : `Mark ${info.label.toLowerCase()} as done`);
    const bits = [];
    if (rs) {
      if (next) bits.push(h('a.btn' + (st.complete ? '.primary' : ''), { href: P.stageHref(next) }, `Next: ${P.STAGE_INFO[next].label}`, icon('right', 16)));
      else bits.push(rs.complete ? h('button.btn.primary', { onclick: () => { P.finishSession(); ctx.navigate('#/prep'); } }, icon('check', 16), 'Finish run') : h('a.btn', { href: '#/prep' }, 'Back to prep'));
      bits.push(markBtn);
    } else {
      bits.push(h('a.btn.primary', { href: '#/prep' }, 'Back to Tournament prep'), markBtn);
    }
    return h('div.tp-finish', st.complete ? h('div.say.good', `${info.label} done. Nice work.`) : null, h('div.row', bits));
  }

  const onVis = () => draw();
  window.addEventListener('focus', onVis);
  draw();
  return () => window.removeEventListener('focus', onVis);
}
