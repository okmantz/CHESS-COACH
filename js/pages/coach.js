// Progress: what the coach knows about you, and where that knowledge comes from.
import * as store from '../store.js';
import { h, icon, modal, toast } from '../ui.js';
import { TAGS } from '../coach.js';
import { SKILLS } from '../program/model.js';
import { importGames, studyGames, unstudied } from '../importer.js';
import { styleProfile, playerLevel, nextGoal, focusSkills } from '../brain.js';

const NS = 'http://www.w3.org/2000/svg';
function lineChart(points) {
  if (points.length < 2) return h('p.muted', 'Play two rated games to see the trend.');
  const W = 600, H = 120, pad = 6, lo = Math.min(...points) - 20, hi = Math.max(...points) + 20;
  const x = (i) => pad + (i / (points.length - 1)) * (W - 2 * pad), y = (v) => H - pad - ((v - lo) / Math.max(1, hi - lo)) * (H - 2 * pad);
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'pr-chart');
  path.setAttribute('d', points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '));
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  return h('div', svg, h('div.row.between.xs.muted', h('span', String(Math.round(points[0]))), h('span', `Now ${Math.round(points[points.length - 1])}`)));
}

export default async function progressPage(view, ctx) {
  let alive = true, working = false;
  const root = h('div.page.pr-page');
  view.replaceChildren(root);
  const status = h('div.pr-status', { 'aria-live': 'polite' });
  const bar = h('div.pr-bar', h('i'));

  async function study() {
    const list = unstudied(8);
    if (!list.length || working) return;
    working = true;
    bar.classList.add('on');
    status.textContent = `Studying game 1 of ${list.length}. Keep this screen open.`;
    try {
      const n = await studyGames(ctx, list, { shouldStop: () => !alive, onProgress: (p, i, total) => { bar.firstChild.style.width = `${Math.round(p * 100)}%`; status.textContent = `Studying game ${Math.min(i, total)} of ${total}. Keep this screen open.`; } });
      if (!alive) return;
      toast(`Studied ${n} game${n === 1 ? '' : 's'}`, 'good');
      working = false; draw();
      status.textContent = unstudied(1).length && n === 0 ? 'Those games could not be studied. Try the Analyze tab.' : '';
    } catch (e) { working = false; status.textContent = `Could not study: ${e.message || e}`; }
  }

  function importCard() {
    const ext = store.get().profile.ext || {};
    let site = ext.site || 'chesscom';
    const user = h('input', { type: 'text', value: ext.user || '', placeholder: 'Username', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, 'aria-label': 'Username' });
    const sites = h('div.seg-pills');
    const drawSites = () => sites.replaceChildren(...[['chesscom', 'Chess.com'], ['lichess', 'Lichess']].map(([id, label]) => h('button', { type: 'button', class: id === site ? 'active' : '', onclick: () => { site = id; drawSites(); } }, label)));
    drawSites();
    const go = h('button.btn.primary', { type: 'submit' }, 'Import and study');
    const waiting = unstudied(8).length;
    return h('section.pr-block',
      h('h3', 'Your games'),
      h('p.muted', 'The coach learns from your real games. Import your latest ten, then it reviews up to eight at a time.'),
      sites,
      h('form.pr-form', { onsubmit: async (e) => {
        e.preventDefault();
        if (working) return;
        go.disabled = true; status.textContent = 'Fetching your games…';
        try {
          const r = await importGames(site, user.value, 10);
          if (!alive) return;
          status.textContent = r.added ? `Added ${r.added} game${r.added === 1 ? '' : 's'}.` : 'No new games since last time.';
          go.disabled = false;
          await study();
        } catch (err) { go.disabled = false; status.textContent = err instanceof TypeError ? 'Could not reach the site. Check your connection, or paste a PGN on the Analyze tab.' : String(err.message || err); }
      } }, user, go),
      waiting && !working ? h('button.btn.block', { type: 'button', onclick: study }, `Study ${waiting} waiting game${waiting === 1 ? '' : 's'}`) : null,
      bar, status);
  }

  function setRating() {
    const s = store.get();
    const box = h('input', { type: 'number', inputmode: 'numeric', min: 100, max: 3000, value: (s.profile.ext && s.profile.ext.rating) || '', placeholder: '1300', 'aria-label': 'Your rating' });
    const m = modal(h('form.col', { onsubmit: (e) => {
      e.preventDefault();
      const v = Math.round(+box.value);
      if (!(v >= 100 && v <= 3000)) return toast('Enter a number between 100 and 3000', 'bad');
      store.setOwnRating(v);
      store.flush(); m.close(); draw();
    } }, h('p.muted', 'Your rating from Chess.com, Lichess or over the board. It sets your training level.'), box, h('button.btn.primary', { type: 'submit' }, 'Save')), { title: 'Your rating' });
  }

  function draw() {
    const s = store.get();
    const level = playerLevel(s), goal = nextGoal(level);
    const style = styleProfile(s.games);
    const skills = (s.program && s.program.skills) || {};
    const order = focusSkills(s);
    const measured = SKILLS.filter((k) => skills[k.id] && skills[k.id].n);
    const tags = {};
    for (const m of s.mistakes) { const t = tags[m.tag] || (tags[m.tag] = { tag: m.tag, count: 0, last: m }); t.count++; }
    const top = Object.values(tags).sort((a, b) => b.count - a.count).slice(0, 5);
    const skillRow = (f) => {
      const k = skills[f.id];
      const v = k && k.n ? Math.max(100, k.mu - 100) : null;
      return h('a.pr-skill', { href: `#/program/drill/${f.id}` }, h('span', f.name), h('span.pr-meter', h('i', { style: { width: v ? `${Math.min(100, (v / Math.max(goal + 400, 1600)) * 100)}%` : '0%' } })), h('b', v ? String(Math.round(v / 10) * 10) : '—'));
    };
    const phaseLine = Object.entries(style.phases).filter(([, p]) => p.acc != null).map(([k, p]) => h('div', h('b', `${p.acc}%`), h('small', k)));

    root.replaceChildren(...[
      h('header.pr-head', h('h1', 'Progress'), h('button.btn.small', { onclick: setRating }, `Playing at ${level}. Edit`)),
      ctx.query.import || !s.games.some((g) => g.review) ? importCard() : null,
      h('section.pr-block',
        h('h3', 'Skills'),
        h('p.muted', measured.length ? 'Weakest first. Tap one to train it. Estimates sharpen as you play and drill.' : 'Nothing measured yet. Play, drill or import games, or take the level test.'),
        h('div', order.map(skillRow)),
        h('a.btn.block', { href: '#/program' }, icon('target', 16), 'Level test and road plan')),
      style.games ? h('section.pr-block',
        h('h3', 'How you play'),
        h('p.muted', `From ${style.games} reviewed game${style.games === 1 ? '' : 's'}.`),
        phaseLine.length ? h('div.pr-phases', phaseLine) : null,
        style.traits.length ? h('ul.pr-traits', style.traits.map((t) => h('li', t))) : h('p', 'A few more games and your habits will show.'),
        style.structures.length ? h('div', h('h4', 'Positions you keep reaching'), style.structures.slice(0, 4).map((x) => h('a.pr-row', { href: '#/teacher?from=patterns' }, h('span.grow', h('b', x.name), h('small', `${x.games} game${x.games === 1 ? '' : 's'}, ${Math.round(x.errRate * 100)}% of moves are mistakes`)), h('span.pr-tag', { class: x.lift >= 1.25 ? 'bad' : '' }, x.lift >= 1.25 ? 'Weak spot' : 'Fine')))) : null,
        style.openings.length ? h('div', h('h4', 'Your openings'), style.openings.slice(0, 4).map((o) => h('div.pr-row', h('span.grow', h('b', o.name), h('small', `${o.color === 'w' ? 'White' : 'Black'}, ${o.games} game${o.games === 1 ? '' : 's'}`)), h('span.pr-tag', { class: o.score != null && o.score < 0.4 ? 'bad' : '' }, o.score == null ? '—' : `${Math.round(o.score * 100)}%`)))) : null) : null,
      top.length ? h('section.pr-block',
        h('h3', 'Mistakes that repeat'),
        top.map((w) => h('a.pr-row', { href: `#/train/mistakes?tag=${w.tag}` }, h('span.grow', h('b', (TAGS[w.tag] || {}).label || w.tag), h('small', (TAGS[w.tag] && TAGS[w.tag].consider[0]) || `Last: ${w.last.san}, better was ${w.last.bestSan}`)), h('span.pr-tag', `${w.count}×`)))) : null,
      h('section.pr-block', h('h3', 'Rating in this app'), lineChart(s.rating.history.map((x) => x.r).slice(-60))),
      !(ctx.query.import || !s.games.some((g) => g.review)) ? importCard() : null,
    ].filter(Boolean));
  }
  draw();
  if (ctx.query.study) study();
  return () => { alive = false; };
}
