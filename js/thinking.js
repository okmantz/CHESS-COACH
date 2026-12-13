// The thinking-process trainer's pure logic (no DOM, no engine): which position to practise next, how each step of the
// routine is graded, and what the running record says about where your thinking breaks down.
//
// The routine is the one strong players use on every non-forced move:
//   1. Threat check: what would they do if it were their move?
//   2. Read the position: what are the imbalances, so which plan fits?
//   3. Candidates: name two or three moves before you pick one.
//   4. Choose and check: pick a candidate and compare it with the engine.
// Each position grades every step separately, so the record shows WHICH step costs you points, not just "you missed it".
import { Chess } from '../vendor/chess.js';
import { povWin } from './evalmath.js';

export const STEPS = {
  threat: { name: 'Threat check', short: 'Threats', tip: 'Before every move, ask: if it were their move, what would they do? Their last move usually tells you.' },
  plan: { name: 'Plan', short: 'Plan', tip: 'Name the imbalances first (king safety, weak pawns, the worst piece, open files), then choose the plan that uses them.' },
  candidates: { name: 'Candidate moves', short: 'Candidates', tip: 'Write down two or three moves before you calculate any of them: checks, captures and threats first, then the move your plan wants.' },
  choice: { name: 'Choosing the move', short: 'Choice', tip: 'Compare your candidates by what the opponent answers to each, not by how the move looks.' },
};
export const STEP_IDS = Object.keys(STEPS);

/** A fresh record. */
export const emptyThink = () => ({ n: 0, steps: Object.fromEntries(STEP_IDS.map((k) => [k, { n: 0, ok: 0 }])), recent: [], seen: {} });

/** Fold one position's result into the record (returns the same object, changed). `res[step]` is true/false, or null when not graded. */
export function recordThink(t, res, { id = null, now = Date.now() } = {}) {
  const r = t && t.steps ? t : emptyThink();
  for (const k of STEP_IDS) if (!r.steps[k]) r.steps[k] = { n: 0, ok: 0 };
  r.n = (r.n || 0) + 1;
  for (const k of STEP_IDS) {
    if (res[k] == null) continue;
    r.steps[k].n++; if (res[k]) r.steps[k].ok++;
  }
  r.recent = [...(r.recent || []), { ...Object.fromEntries(STEP_IDS.map((k) => [k, res[k] == null ? null : !!res[k]])), at: now }].slice(-30);
  if (id) { r.seen = r.seen || {}; r.seen[id] = now; }
  return r;
}

/** Success rate of each step over the recent positions (falls back to all-time counts). */
export function stepRates(t) {
  const out = {};
  const recent = (t && t.recent) || [];
  for (const k of STEP_IDS) {
    const graded = recent.filter((x) => x[k] != null);
    if (graded.length >= 3) out[k] = { n: graded.length, rate: graded.filter((x) => x[k]).length / graded.length };
    else { const s = (t && t.steps && t.steps[k]) || { n: 0, ok: 0 }; out[k] = { n: s.n, rate: s.n ? s.ok / s.n : null }; }
  }
  return out;
}

/** The step that costs you most (needs at least 3 graded tries), or null while there is too little to say. */
export function weakestStep(t) {
  const rates = stepRates(t);
  let worst = null;
  for (const k of STEP_IDS) {
    const r = rates[k];
    if (r.rate == null || r.n < 3) continue;
    if (!worst || r.rate < rates[worst].rate) worst = k;
  }
  return worst && rates[worst].rate < 0.75 ? worst : null;
}

/** Plain sentences on what the record shows (empty while there is too little to say). */
export function patternText(t) {
  const rates = stepRates(t);
  const out = [];
  const weak = weakestStep(t);
  if (weak) {
    const r = rates[weak];
    out.push(`${STEPS[weak].name} is where most of your points go: right in ${Math.round(r.rate * r.n)} of your last ${r.n} positions.`);
    out.push(STEPS[weak].tip);
  }
  const strong = STEP_IDS.filter((k) => rates[k].n >= 3 && rates[k].rate >= 0.8);
  if (strong.length) out.push(`Solid so far: ${strong.map((k) => STEPS[k].short.toLowerCase()).join(', ')}.`);
  return out;
}

/* ------------------------------------------------------------------ choosing a position */

const BANK_CATS = new Set(['middlegame', 'positional', 'attack', 'conversion', 'defence', 'calculation', 'tactics']);
/** Which bank themes help most with each weak step. */
const THEME_FOR = { threat: ['defence', 'tactics'], plan: ['positional', 'conversion', 'attack'], candidates: ['tactics', 'calculation', 'attack'], choice: ['positional', 'calculation', 'defence'] };

const usable = (fen) => {
  try { const c = new Chess(fen); return !c.isGameOver() && !c.inCheck() && c.moves().length >= 2; } catch (e) { return false; }
};
const middlegameish = (m) => (m.phase ? m.phase === 'middlegame' : (+m.moveNo || +String(m.fen).split(' ')[5] || 0) >= 10);

/**
 * The next position: about 60% of the time one of YOUR middlegame mistakes from your own games (or earlier training),
 * the rest from the engine-checked bank near your rating, themed toward your weakest step.
 * @returns {{id:string, fen:string, color:'w'|'b', best:string, also:string[], source:string, own:boolean, played?:string, san?:string}|null}
 */
export function pickPosition({ mistakes = [], bank = [], rating = 1200, weak = null, seen = {}, rand = Math.random, lastId = null } = {}) {
  const own = mistakes.filter((m) => m && m.fen && m.best && middlegameish(m) && usable(m.fen) && m.id !== lastId);
  // your games first, then your own training slips; least recently practised first
  const ownSorted = own.map((m) => ({ m, w: (m.gameId ? 0 : 1) * 1e13 + (seen[`own:${m.id}`] || 0) })).sort((a, b) => a.w - b.w).map((x) => x.m);
  const fromOwn = ownSorted.length && (rand() < 0.6 || !bank.length);
  if (fromOwn) {
    const pool = ownSorted.slice(0, Math.max(1, Math.min(6, ownSorted.length)));
    const m = pool[Math.floor(rand() * pool.length)];
    const color = m.fen.split(' ')[1];
    return { id: `own:${m.id}`, fen: m.fen, color, best: m.best, also: [], own: true, played: m.played, san: m.san, gameId: m.gameId || null,
      source: m.gameId ? `From one of your games${m.moveNo ? `, move ${m.moveNo}` : ''}` : 'From a position you missed in training' };
  }
  const near = (x) => Math.abs((+x.r || 1000) - rating);
  let pool = bank.filter((x) => BANK_CATS.has(x.c) && x.f && x.b && usable(x.f) && `bank:${x.f}` !== lastId);
  if (!pool.length) return null;
  const themes = weak ? THEME_FOR[weak] : null;
  if (themes) { const t = pool.filter((x) => themes.includes(x.c) || themes.includes(x.m)); if (t.length >= 5) pool = t; }
  pool.sort((a, b) => near(a) - near(b) || (seen[`bank:${a.f}`] || 0) - (seen[`bank:${b.f}`] || 0));
  const fresh = pool.filter((x) => !seen[`bank:${x.f}`]);
  const top = (fresh.length >= 5 ? fresh : pool).slice(0, 12);
  const x = top[Math.floor(rand() * top.length)];
  return { id: `bank:${x.f}`, fen: x.f, color: x.f.split(' ')[1], best: x.b, also: x.a || [], own: false, source: 'An engine-checked training position' };
}

/* ------------------------------------------------------------------ grading */

/**
 * Is there a real threat? `e0` is the evaluation of the position (you to move), `eThem` the evaluation after their best
 * move if they could move twice (both White-pov). Real when a free move would gain them at least `swing` win-% points.
 */
export function threatIsReal(e0, eThem, me, swing = 10) {
  if (!e0 || !eThem) return false;
  return povWin(e0, me) - povWin(eThem, me) >= swing;
}

/**
 * Choices for "What do they want?": their real threat (if any), up to two other forcing moves of theirs (checks and
 * captures are what people fear), and "Nothing serious". Order is shuffled.
 * @param passedFen the position with THEM to move (talklogic.passFen)
 */
export function threatOptions(passedFen, threatUci, rand = Math.random) {
  let ch; try { ch = new Chess(passedFen); } catch (e) { return [{ uci: 'none', label: 'Nothing serious' }]; }
  const moves = ch.moves({ verbose: true });
  const uciOf = (m) => m.from + m.to + (m.promotion || '');
  const out = [];
  const add = (m) => { if (m && !out.some((o) => o.uci === uciOf(m))) out.push({ uci: uciOf(m), label: m.san, san: m.san }); };
  if (threatUci) add(moves.find((m) => uciOf(m) === threatUci));
  const forcing = moves.filter((m) => (m.captured || m.san.includes('+')) && uciOf(m) !== threatUci);
  const pool = forcing.length >= 2 ? forcing : forcing.concat(moves.filter((m) => !forcing.includes(m) && uciOf(m) !== threatUci));
  const shuffled = pool.slice().sort(() => rand() - 0.5);
  for (const m of shuffled) { if (out.length >= 3) break; add(m); }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  out.push({ uci: 'none', label: 'Nothing serious' });
  return out;
}
/** Right if you named their threat (or, with no real threat, said so). Any move landing on the same square with the same piece counts. */
export function gradeThreat(choice, threatUci) {
  if (!threatUci) return choice === 'none';
  if (choice === threatUci) return true;
  return !!choice && choice !== 'none' && choice.slice(0, 4) === threatUci.slice(0, 4);
}

/**
 * Which of the offered plans the engine's move serves. `planMoves(plan)` returns the legal moves (uci) that carry out a
 * plan (talklogic.movesForPlan). `good` are the moves that count as right (the best move and the equally good ones).
 * @returns {{fits:string[], none:boolean}} plan ids whose moves include a good move
 */
export function plansThatFit(plans, good, planMoves) {
  const fits = [];
  for (const p of plans) {
    let ms = [];
    try { ms = planMoves(p) || []; } catch (e) { ms = []; }
    const ucis = ms.map((m) => (typeof m === 'string' ? m : m.uci || (m.from + m.to + (m.promotion || ''))));
    if (good.some((g) => ucis.includes(g))) fits.push(p.id);
  }
  return { fits, none: fits.length === 0 };
}

/**
 * Grade the candidate list. `scored` holds every candidate with its loss against the engine's best (win-% points).
 * Candidates are right when one of them is within `ok` points of the best move.
 */
export function gradeCandidates(scored, { ok = 4 } = {}) {
  if (!scored.length) return { found: false, best: null };
  const best = scored.slice().sort((a, b) => a.loss - b.loss)[0];
  return { found: best.loss <= ok, best };
}

/** Right when the chosen move costs at most `ok` win-% points. */
export const gradeChoice = (loss, ok = 6) => loss != null && loss <= ok;

/** What to say about the move you chose, by how much it costs. */
export function choiceWords(loss) {
  if (loss <= 2) return { tone: 'good', text: 'As good as the engine’s choice.' };
  if (loss <= 6) return { tone: 'good', text: 'A good practical move, a little less precise than the engine’s choice.' };
  if (loss <= 14) return { tone: 'warn', text: 'Playable, but it gives away part of your position.' };
  return { tone: 'bad', text: 'This one is a real mistake.' };
}

/** For Today and the middlegame pages: one line on the record, or null before the first position. */
export function thinkSummary(state) {
  const t = state && state.thinking;
  if (!t || !t.n) return null;
  const weak = weakestStep(t);
  return { n: t.n, weak, text: weak ? `Your weak step: ${STEPS[weak].name.toLowerCase()}` : `${t.n} position${t.n === 1 ? '' : 's'} thought through` };
}
