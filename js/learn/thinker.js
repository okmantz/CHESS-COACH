// "Think it through": the middlegame thinking-process trainer.
//
// More puzzles teach patterns; they do not teach what to do when there is no tactic. This screen trains the routine
// itself, one step at a time, on positions from YOUR games (your own middlegame mistakes) and engine-checked positions
// near your rating:
//   1. Threat check: what would they play if it were their move?
//   2. Read the position: the imbalances for both sides, then which plan fits.
//   3. Candidates: two or three moves, played on the board, before choosing.
//   4. Choose: pick one, then see every candidate checked by the engine, with what the best move stops and prepares.
// Every step is graded on its own and saved, so the coach can tell you which step costs you points, and the next
// positions are chosen to train that step. Next is always one tap away; no step can lock the screen.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { Board } from '../board.js';
import { TRAINBANK } from '../data/trainbank.js';
import { positionScan } from '../ideas.js';
import { planMenu, movesForPlan, passFen } from '../talklogic.js';
import { narrateLine } from '../explain.js';
import { moveIdea, ideaSentences } from '../moveidea.js';
import { effectiveLoss, fmtEval } from '../evalmath.js';
import { legalTargetsFor, checkSquare, uciOf, engineSafe } from '../chessutil.js';
import { sanOf } from '../program/feedback.js';
import { withTimeout } from '../safeengine.js';
import { coachPanel } from '../coachpanel.js';
import { continuePlay } from './continueplay.js';
import { recordMiss, result } from '../adapt.js';
import { play as sfx } from '../sound.js';
import { STEPS, emptyThink, recordThink, weakestStep, patternText, pickPosition, threatIsReal, threatOptions, gradeThreat, plansThatFit, gradeCandidates, gradeChoice, choiceWords } from '../thinking.js';

const SIDE = { w: 'White', b: 'Black' };
const legalUci = (fen, uci) => {
  try { return !!uci && new Chess(fen).moves({ verbose: true }).some((m) => m.from + m.to + (m.promotion || '') === uci); } catch { return false; }
};
const ratingOf = (s) => (s.profile.ext && s.profile.ext.rating) || (s.rating && s.rating.games >= 3 ? s.rating.value : 1200);

export function thinker(root, ctx, { back, onDone = null, goal = 0, onContinue = null } = {}) {
  const set = store.get().settings;
  let alive = true, token = 0, pos = null, chess = null, phase = 'idle', res = {}, cands = [], choice = null, info = null, coach = null, lastId = null, count = 0, finished = 0, stopPlay = null;
  const board = new Board(h('div'), { coords: set.coords, legalDots: set.legalDots, animate: set.animations, autoQueen: true, interactive: false,
    canSelect: (sq) => phase === 'cands' && !!chess.get(sq) && chess.get(sq).color === chess.turn(),
    legalTargets: (sq) => legalTargetsFor(chess, sq), onMove: (m) => addCandidate(m) });
  const tag = h('span.tag.accent', 'Think it through');
  const status = h('div.small.muted');
  const panel = h('div.pg-panel');
  const actions = h('div.learn-actions');
  const leave = () => { alive = false; document.body.classList.remove('in-learn'); if (typeof back === 'function') back(); else location.hash = back || '#/learn/middlegames'; };
  document.body.classList.add('in-learn');
  root.append(
    h('div.row.between.learn-top', h('button.back', { type: 'button', onclick: leave }, icon('left', 16), 'Back'), tag),
    h('div.game-layout.learn-layout', h('div.board-col', h('div.board-box', board.el), status), h('div.side-col', panel, actions)));

  const show = (...kids) => { panel.replaceChildren(...kids.filter(Boolean)); if (panel.parentElement) panel.parentElement.scrollTop = 0; };
  const bar = (...kids) => actions.replaceChildren(h('div.row.pg-actions', ...kids.filter(Boolean)));
  const btn = (label, fn, cls = '', ic = null) => h('button.btn' + cls, { type: 'button', onclick: fn }, ic ? icon(ic, 16) : null, label);
  const nextBtn = (label = 'Next position') => btn(label, () => newPosition(), '.primary.grow', 'right');
  const skipBtn = () => btn('Skip position', () => newPosition(), '', 'right');
  const me = () => pos.color, them = () => (pos.color === 'w' ? 'b' : 'w');
  const stepHead = (n, id) => h('div.eyebrow', `Step ${n} of 4 · ${STEPS[id].name}`);
  const spinner = (text) => h('div.row', h('span.spinner'), h('span.muted', text));
  const record = () => store.get().thinking || emptyThink();
  const resetBoard = () => { board.clearOverlays(); board.setPosition(pos.fen, { check: checkSquare(chess) }); };
  const endPlay = () => { if (stopPlay) { try { stopPlay(); } catch (e) { console.warn(e); } stopPlay = null; } };
  // with no own games imported, every position is a training position: say once how to make them yours
  const hasOwn = () => (store.get().mistakes || []).some((m) => m && m.gameId);

  /* ------------------------------------------------------------------ engine work (all of it can fail without locking anything) */
  async function engine() { return withTimeout(ctx.engine(), 20000, 'Loading the engine'); }
  /** The position's best moves and, with a free move for them, their best idea. Runs while you look at the board. */
  async function analyse(fen, color) {
    const e = await engine();
    if (!engineSafe(fen)) return null;
    const r = await withTimeout(e.go({ fen, depth: 14, movetime: 1500, multipv: 3 }), 12000);
    const out = { lines: r.lines || [], best: r.lines && r.lines[0] ? r.lines[0].pv[0] : null, eval: r.lines && r.lines[0] ? r.lines[0].white : null, threat: null };
    const pf = passFen(fen);
    if (pf && engineSafe(pf)) {
      const t = await withTimeout(e.go({ fen: pf, depth: 12, movetime: 900 }), 10000);
      const l = t.lines && t.lines[0];
      if (l && threatIsReal(out.eval, l.white, color)) out.threat = { uci: l.pv[0], san: sanOf(pf, l.pv[0]), pv: l.pv, fen: pf, eval: l.white };
      else if (l) out.quietBest = { uci: l.pv[0], san: sanOf(pf, l.pv[0]) };
    }
    return out;
  }

  /* ------------------------------------------------------------------ a new position */
  function newPosition() {
    const my = ++token;
    endPlay();
    if (coach) { coach.close(true); coach = null; }
    const s = store.get();
    const t = record();
    const weak = weakestStep(t);
    pos = pickPosition({ mistakes: s.mistakes || [], bank: TRAINBANK, rating: ratingOf(s), weak, seen: t.seen || {}, lastId });
    if (!pos) { show(h('div.card', h('b', 'No positions available right now.'))); bar(btn('Back', leave, '.primary.grow')); return; }
    lastId = pos.id; count++;
    chess = new Chess(pos.fen);
    res = { threat: null, plan: null, candidates: null, choice: null };
    cands = []; choice = null; info = null;
    board.flip(pos.color); board.setInteractive(false); resetBoard();
    status.textContent = `${pos.source}. ${SIDE[pos.color]} to move.`;
    // the engine works in the background; every step below can go on without it
    info = analyse(pos.fen, pos.color).catch((e) => { console.warn(e); return null; });
    threatStep(my);
  }

  /* ------------------------------------------------------------------ step 1: threat check */
  async function threatStep(my) {
    phase = 'threat';
    const intro = h('div.small.muted', `You are ${SIDE[me()]}. Do not look for your move yet. First: if it were ${SIDE[them()]}'s move, what would they play?`);
    show(h('div.card', stepHead(1, 'threat'), h('h3.m0', 'What do they want?'), intro, spinner('The coach is looking at the position…')));
    bar(btn('Skip this step', () => { if (my === token) readStep(my); }), skipBtn());
    const a = await info;
    if (!alive || my !== token || phase !== 'threat') return;
    if (!a) {
      show(h('div.card', stepHead(1, 'threat'), h('h3.m0', 'What do they want?'), intro,
        h('p.small', 'The engine is not available right now, so I cannot check your answer here. Take ten seconds and name their most dangerous move to yourself, then go on.')));
      bar(btn('Read the position', () => readStep(my), '.primary.grow', 'right'), skipBtn());
      return;
    }
    const pf = passFen(pos.fen);
    const opts = pf ? threatOptions(pf, a.threat ? a.threat.uci : null) : [{ uci: 'none', label: 'Nothing serious' }];
    const pick = (o) => {
      if (my !== token || phase !== 'threat') return;
      res.threat = gradeThreat(o.uci, a.threat ? a.threat.uci : null);
      sfx(res.threat ? 'good' : 'bad');
      threatFeedback(my, a, o);
    };
    show(h('div.card', stepHead(1, 'threat'), h('h3.m0', 'What do they want?'), intro,
      h('div.chips.mt-s', opts.map((o) => h('button.chip', { type: 'button', onclick: () => pick(o) }, o.label)))));
    bar(skipBtn());
  }
  function threatFeedback(my, a, picked) {
    const t = a.threat;
    const kids = [stepHead(1, 'threat'), h('div.row.tight', h('span.tag', { class: res.threat ? 'good' : 'bad' }, res.threat ? 'Right' : 'Not quite'))];
    if (t) {
      const steps = narrateLine(t.fen, t.pv.slice(0, 4), { max: 4 });
      board.setArrows([{ from: t.uci.slice(0, 2), to: t.uci.slice(2, 4), color: '#ff6b6b', opacity: 0.85 }]);
      kids.push(h('p', h('b', `Their threat is ${t.san}.`), ` If you ignore it, the engine's line goes:`),
        h('ol.small', steps.map((s) => h('li', h('b', s.san), s.text ? ` ${s.text}` : ''))),
        h('p.small.muted', 'So your move has to deal with that first, or do something even stronger (a bigger threat of your own, or a check).'));
    } else {
      kids.push(h('p', h('b', 'No real threat.'), ` Even with a free move, ${SIDE[them()]} gains nothing serious${a.quietBest ? ` (their best would be ${a.quietBest.san})` : ''}.`),
        h('p.small.muted', 'That is the moment to spend your time on a plan instead of on defence.'));
      if (picked.uci !== 'none') kids.push(h('p.small', `${picked.label} looks scary, but it does not win anything here. Check what it really attacks before you spend a move on it.`));
    }
    show(h('div.card', ...kids));
    bar(btn('Read the position', () => { board.clearOverlays(); readStep(my); }, '.primary.grow', 'right'), skipBtn());
  }

  /* ------------------------------------------------------------------ step 2: read the position, choose a plan */
  function readStep(my) {
    if (my !== token) return;
    phase = 'plan';
    resetBoard();
    let scan = null, plans = [];
    try { scan = positionScan(pos.fen, me()); } catch (e) { scan = null; }
    try { plans = planMenu(pos.fen, me(), { max: 4 }); } catch (e) { plans = []; }
    const item = (x) => h('li', h('button.linkish', { type: 'button', onclick: () => x.squares && x.squares.length && board.flashSquares(x.squares) }, h('span.tag', { class: x.tone === 'good' ? 'good' : 'bad' }, x.tone === 'good' ? '+' : '−'), ' ', x.text));
    const scanBox = scan ? h('div.think-scan',
      h('div', h('b.small', 'You'), scan.mine.length ? h('ul.plain', scan.mine.map(item)) : h('div.xs.muted', 'Nothing stands out.')),
      h('div', h('b.small', 'Them'), scan.theirs.length ? h('ul.plain', scan.theirs.map(item)) : h('div.xs.muted', 'Nothing stands out.')),
      scan.material ? h('div.xs.muted', `Material: ${scan.material > 0 ? `you are ${scan.material} up` : `you are ${-scan.material} down`}.`) : h('div.xs.muted', 'Material is level.')) : null;
    if (!plans.length) { res.plan = null; return candStep(my); }
    const pick = async (p) => {
      if (my !== token || phase !== 'plan') return;
      phase = 'plan-wait';
      show(h('div.card', stepHead(2, 'plan'), spinner('Checking which plan the strongest move belongs to…')));
      const a = await info;
      if (my !== token) return;
      const good = new Set([pos.best, ...(pos.also || [])]);
      if (a && a.lines.length) {
        const top = a.lines[0].white;
        for (const l of a.lines) if (effectiveLoss(top, l.white, me()).loss <= 3) good.add(l.pv[0]);
        if (a.best) good.add(a.best);
      }
      const goodList = [...good].filter(Boolean);
      const fit = plansThatFit(plans, goodList, (q) => movesForPlan(pos.fen, me(), q, { max: 12 }).map((m) => m.uci || uciOf(m)));
      res.plan = fit.none ? null : fit.fits.includes(p.id);
      planFeedback(my, plans, p, fit, goodList);
    };
    show(h('div.card', stepHead(2, 'plan'), h('h3.m0', 'Read the position'),
      h('div.small.muted', 'Tap a line to see the squares. Then choose the plan that uses what you see.'), scanBox),
    h('div.card', h('b', 'Which plan fits best?'),
      h('div.think-plans', plans.map((p) => h('button.card.click.think-plan', { type: 'button', onclick: () => pick(p) }, h('b', p.title), p.text ? h('div.xs.muted', p.text) : null)))));
    bar(btn('Skip this step', () => { res.plan = null; candStep(my); }), skipBtn());
  }
  function planFeedback(my, plans, picked, fit, good) {
    const bestUci = good[0];
    const bestSan = bestUci ? sanOf(pos.fen, bestUci) : null;
    const right = plans.filter((p) => fit.fits.includes(p.id));
    const kids = [stepHead(2, 'plan')];
    if (res.plan == null) {
      kids.push(h('p', h('b', 'None of these plans is the point here.'), bestSan ? ` The strongest move, which you will look for next, is concrete: it is about the position right now, not a long-term plan.` : ''));
    } else {
      kids.push(h('div.row.tight', h('span.tag', { class: res.plan ? 'good' : 'bad' }, res.plan ? 'Good plan' : 'Another plan fits better')));
      const main = res.plan ? picked : right[0];
      kids.push(h('p', h('b', main.title), main.text ? `: ${main.text}` : '.'), main.how ? h('p.small', main.how) : null);
      if (!res.plan) kids.push(h('p.small.muted', `${picked.title} is not wrong as an idea, but none of the strongest moves here serves it.`));
      if (main.arrows && main.arrows.length) board.setArrows(main.arrows.map((a) => ({ ...a, color: '#62b8ff', opacity: 0.8 })));
      if (main.squares && main.squares.length) board.flashSquares(main.squares);
    }
    show(h('div.card', ...kids));
    bar(btn('Find candidate moves', () => candStep(my), '.primary.grow', 'right'), skipBtn());
  }

  /* ------------------------------------------------------------------ step 3: candidates */
  function candStep(my) {
    if (my !== token) return;
    phase = 'cands';
    resetBoard();
    board.setInteractive(true);
    renderCands(my);
  }
  function renderCands(my) {
    const list = cands.length
      ? h('div.chips.mt-s', cands.map((c, i) => h('span.chip', c.san, h('button.linkish', { type: 'button', 'aria-label': `Remove ${c.san}`, onclick: () => { cands.splice(i, 1); renderCands(my); } }, ' ×'))))
      : h('div.xs.muted.mt-s', 'No candidates yet.');
    show(h('div.card', stepHead(3, 'candidates'), h('h3.m0', 'Name your candidate moves'),
      h('div.small.muted', `Play up to three moves you would consider on the board. Each one is written down and the board goes back. Start with checks, captures and threats, then the move your plan wants.`),
      list));
    bar(btn(cands.length ? 'Choose between them' : 'Add a move first', () => { if (cands.length) chooseStep(my); }, cands.length ? '.primary.grow' : '.grow', 'right'), skipBtn());
  }
  function addCandidate(m) {
    if (phase !== 'cands') return false;
    let mv; try { mv = new Chess(pos.fen).move({ from: m.from, to: m.to, promotion: m.promotion }); } catch (e) { return false; }
    const u = uciOf(mv);
    if (!cands.some((c) => c.uci === u) && cands.length < 3) cands.push({ uci: u, san: mv.san });
    const my = token;
    setTimeout(() => { if (my === token && phase === 'cands') { resetBoard(); renderCands(my); if (cands.length >= 3) chooseStep(my); } }, 250);
    return true;
  }

  /* ------------------------------------------------------------------ step 4: choose, then everything is checked */
  function chooseStep(my) {
    if (my !== token) return;
    phase = 'choose';
    board.setInteractive(false); resetBoard();
    const scoring = scoreCandidates(my);
    if (cands.length === 1) return reveal(my, cands[0], scoring);
    show(h('div.card', stepHead(4, 'choice'), h('h3.m0', 'Which one do you play?'),
      h('div.small.muted', 'For each candidate, ask what they answer. Pick the one whose worst answer is best for you.'),
      h('div.chips.mt-s', cands.map((c) => h('button.chip', { type: 'button', onmouseenter: () => board.setArrows([{ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), color: '#62b8ff', opacity: 0.8 }]), onclick: () => reveal(my, c, scoring) }, c.san)))));
    bar(skipBtn());
  }
  /** One search for all your candidates, next to the engine's own best moves. */
  async function scoreCandidates(my) {
    try {
      const a = await info;
      const e = await engine();
      if (my !== token || !a || !a.lines.length) return null;
      // your candidates, plus the move you played in the game, so the summary can say what that move cost
      const extra = pos.own && pos.played && !cands.some((c) => c.uci === pos.played) && legalUci(pos.fen, pos.played) ? [pos.played] : [];
      const search = [...cands.map((c) => c.uci), ...extra];
      const r = await withTimeout(e.go({ fen: pos.fen, depth: 14, movetime: 1500, multipv: search.length, searchmoves: search }), 12000);
      const top = a.lines[0];
      let bestE = top.white;
      for (const l of r.lines) if (effectiveLoss(bestE, l.white, me()).loss < 0) bestE = l.white;
      const scored = cands.map((c) => {
        const l = r.lines.find((x) => x.pv[0] === c.uci) || a.lines.find((x) => x.pv[0] === c.uci);
        return l ? { ...c, eval: l.white, pv: l.pv, loss: effectiveLoss(bestE, l.white, me()).loss } : { ...c, eval: null, pv: [c.uci], loss: null };
      });
      let game = null;
      if (pos.own && pos.played) {
        const l = r.lines.find((x) => x.pv[0] === pos.played) || a.lines.find((x) => x.pv[0] === pos.played);
        game = { uci: pos.played, san: pos.san || sanOf(pos.fen, pos.played), eval: l ? l.white : null, pv: l ? l.pv : [pos.played], loss: l ? effectiveLoss(bestE, l.white, me()).loss : null };
      }
      return { scored, game, best: { uci: top.pv[0], san: sanOf(pos.fen, top.pv[0]), pv: top.pv, eval: top.white } };
    } catch (er) { console.warn(er); return null; }
  }
  async function reveal(my, picked, scoring) {
    if (my !== token || phase !== 'choose') return;
    phase = 'reveal'; choice = picked;
    show(h('div.card', stepHead(4, 'choice'), spinner(`The coach is checking ${picked.san} and your other candidates…`)));
    bar(skipBtn());
    const sc = await scoring;
    if (!alive || my !== token) return;
    if (!sc) {
      // the engine did not answer: still show the trainer's own answer for this position
      res.candidates = pos.best ? cands.some((c) => c.uci === pos.best || (pos.also || []).includes(c.uci)) : null;
      res.choice = pos.best ? (picked.uci === pos.best || (pos.also || []).includes(picked.uci)) : null;
      return summary(my, null, null);
    }
    const graded = sc.scored.filter((x) => x.loss != null);
    const gc = gradeCandidates(graded);
    res.candidates = graded.length ? gc.found : null;
    const mine = sc.scored.find((x) => x.uci === picked.uci);
    res.choice = mine && mine.loss != null ? gradeChoice(mine.loss) : null;
    sfx(res.choice ? 'good' : 'bad');
    if (mine && mine.loss != null && mine.loss > 14) recordMiss({ source: 'thinker', fen: pos.fen, best: sc.best.uci, played: mine.uci, san: mine.san, bestSan: sc.best.san, phase: 'middlegame', loss: mine.loss });
    summary(my, sc, mine);
  }

  /* ------------------------------------------------------------------ the result: what you did at each step, then the record */
  function summary(my, sc, mine) {
    phase = 'done';
    store.update((s) => { s.thinking = recordThink(s.thinking, res, { id: pos.id }); });
    result('think:routine', Object.values(res).filter((v) => v != null).every(Boolean), { label: 'Middlegame thinking', href: '#/learn/middlegames/think' });
    const rows = Object.keys(STEPS).map((k) => h('div.think-step', h('span.tag', { class: res[k] == null ? '' : res[k] ? 'good' : 'bad' }, res[k] == null ? '–' : res[k] ? '✓' : '✗'), ' ', STEPS[k].name));
    const kids = [h('div.eyebrow', 'Your thinking, step by step'), h('div.think-steps', rows)];
    if (sc) {
      const best = sc.best;
      const words = mine && mine.loss != null ? choiceWords(mine.loss) : null;
      kids.push(h('p', h('b', `You played ${choice.san}.`), words ? ` ${words.text}` : ''));
      kids.push(h('ul.plain.small', sc.scored.map((c) => h('li', h('b', c.san), c.loss == null ? ': not checked' : `: ${c.loss <= 2 ? 'best or equal' : c.loss <= 6 ? 'good' : c.loss <= 14 ? 'playable' : 'a mistake'} (${fmtEval(c.eval)})`))));
      const bestInList = sc.scored.some((c) => c.loss != null && c.loss <= 2);
      if (!bestInList) kids.push(h('p', h('b', `The engine's move is ${best.san}`), ` (${fmtEval(best.eval)}).`, res.candidates === false ? ' It was not on your list: that is the step to work on. The best move is usually one you never considered, not one you calculated badly.' : ''));
      const ideaBox = h('div.small', spinner('What the best move stops and prepares…'));
      kids.push(ideaBox);
      board.setArrows([{ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), color: '#5fc88f', opacity: 0.9 }, ...(mine && mine.uci !== best.uci ? [{ from: mine.uci.slice(0, 2), to: mine.uci.slice(2, 4), color: '#62b8ff', opacity: 0.7 }] : [])]);
      (async () => {
        try {
          const e = await engine();
          const idea = await withTimeout(moveIdea(e, pos.fen, best.uci, { movetime: 800, depth: 13 }), 12000);
          if (my !== token) return;
          const lines = idea ? ideaSentences(pos.fen, best.uci, idea) : [];
          const steps = narrateLine(pos.fen, best.pv.slice(0, 5), { max: 5 });
          ideaBox.replaceChildren(h('b', `Why ${best.san}`), lines.length ? h('ul.plain', lines.map((t) => h('li', t))) : null,
            steps.length ? h('ol', steps.map((s) => h('li', h('b', s.san), s.text ? ` ${s.text}` : ''))) : null);
        } catch (er) { if (my === token) ideaBox.replaceChildren(h('div.muted', 'The engine could not explain the best move just now. Ask the coach to try again.')); }
      })();
    } else {
      kids.push(h('p.small', 'The engine is not available right now, so only the trainer’s stored answer was used.', pos.best ? ` Its move here is ${sanOf(pos.fen, pos.best)}.` : ''));
    }
    if (pos.own && pos.san) {
      const g = sc && sc.game;
      if (g && g.loss != null) {
        const verdict = g.loss <= 2 ? 'that was fine, the engine agrees' : g.loss <= 6 ? 'a small slip' : g.loss <= 14 ? 'it gave away part of your edge' : 'a real mistake';
        kids.push(h('p.small', h('b', `In your game you played ${g.san}: `), `${verdict} (${fmtEval(g.eval)} against ${fmtEval(sc.best.eval)} for ${sc.best.san}).`,
          choice && choice.uci !== g.uci ? (mine && mine.loss != null && mine.loss < g.loss ? ' Today you found something better.' : '') : ' You chose the same move again today.',
          g.loss > 2 ? h('div', h('button.btn.small', { type: 'button', onclick: () => openCoach(sc, g) }, icon('graduation', 14), `Argue for ${g.san}`)) : null));
      } else kids.push(h('p.small.muted', `In your game you played ${pos.san} here.`));
    }
    if (!hasOwn()) kids.push(h('p.small.muted', 'These are training positions. ', h('a', { href: '#/coach?import=1' }, 'Import your games'), ' and most positions here will come from your own middlegames, where the habits that cost you points live.'));
    finished++;
    if (typeof onDone === 'function') { try { onDone(); } catch (e) { console.warn(e); } }
    const reached = goal > 0 && finished >= goal;
    if (goal > 0) kids.push(h('p.small.muted', reached ? `That is ${finished} of ${goal} for today's prep.` : `${finished} of ${goal} for today's prep.`));
    const playBox = h('div');
    const pattern = patternText(store.get().thinking);
    const card = h('div.card', ...kids);
    show(card, playBox, pattern.length ? h('div.card', h('b', 'What your answers show'), h('ul.plain.small', pattern.map((t) => h('li', t)))) : h('div.card.small.muted', 'After a few positions the coach shows which step of your thinking costs you the most, and picks positions to train it.'));
    const play = btn('Play it out', () => {
      if (stopPlay) return;
      if (coach) { coach.close(true); coach = null; }
      board.clearOverlays(); board.setPosition(pos.fen, { check: checkSquare(chess) });
      play.classList.add('hidden');
      stopPlay = continuePlay({ ctx, board, fen: pos.fen, side: pos.color, host: playBox,
        intro: 'Play your plan against the engine from the starting position. Try the best move, or your own, and see how the game goes.' });
    }, '', 'play');
    const cont = reached && typeof onContinue === 'function' ? btn('Continue your prep', () => { endPlay(); onContinue(); }, '.primary.grow', 'right') : null;
    bar(btn('Ask the coach', () => openCoach(sc, mine), '', 'graduation'), play, cont ? btn('Next position', () => newPosition(), '', 'right') : nextBtn(), cont);
  }
  function openCoach(sc, mine) {
    endPlay();
    if (coach) { coach.close(true); coach = null; }
    const best = sc ? sc.best.uci : pos.best;
    const host = h('div');
    panel.append(host);
    coach = coachPanel({ ctx, board, host, startFen: pos.fen, moves: [], side: pos.color, focusUci: mine ? mine.uci : choice && choice.uci, compareWith: best, title: 'Argue with the coach',
      onClose: () => { coach = null; host.remove(); resetBoard(); } });
  }

  newPosition();
  return () => { alive = false; token++; endPlay(); if (coach) coach.close(true); board.destroy(); document.body.classList.remove('in-learn'); };
}

export { thinkSummary } from '../thinking.js';
