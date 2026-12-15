// What the app has learned about you from every puzzle, drill, SCOPE position and game, and what to do about it.
// DOM-free and tested (tests/weakness.test.mjs). Everything works on the plain saved state object.
//
//  - logSkill(state, key, ok): one more piece of evidence about a skill ("did you see their reply?").
//  - retry queue: any position you got wrong comes back (spaced repetition) until you get it right several times.
//  - weakSpots(state): the few things costing you the most right now, each with the screen that trains it.
import { LETTERS, SCOPE } from './scope.js';
import { moveKind } from './calclogic.js';

const DAY = 86400000;
export const BOXES = [0, 1, 3, 7, 14, 30];
const KEEP = 40;        // latest tries per skill
const WINDOW = 12;      // judged on the latest ones, so improvement shows quickly
const MAX_RETRY = 120;

export const SKILLS = {
  'reply-check': { name: 'Seeing their checks', tip: 'Before you move, name every check they will have afterwards.', href: '#/train/calc' },
  'reply-capture': { name: 'Seeing their captures', tip: 'After your move, look at every capture they have, and count it to the end.', href: '#/train/calc' },
  'reply-threat': { name: 'Seeing their threats', tip: 'After your move, ask what they can attack: forks, pins and mate threats.', href: '#/train/calc' },
  'reply-quiet': { name: 'Finding their quiet replies', tip: 'When no check or capture works for them, look for the calm move that stops your idea.', href: '#/train/calc' },
  'follow-up': { name: 'Calculating your follow-up', tip: 'Do not stop at their reply. Find your next move before you play the first one.', href: '#/train/calc' },
  'cand-check': { name: 'Looking at your checks', tip: 'Start every candidate list with all your checks.', href: '#/train/calc' },
  'cand-capture': { name: 'Looking at your captures', tip: 'Put every capture on your candidate list, even ones that look like they lose.', href: '#/train/calc' },
  'cand-threat': { name: 'Looking at your threats', tip: 'Ask what each piece could attack next, and list those moves.', href: '#/train/calc' },
  'cand-quiet': { name: 'Finding quiet best moves', tip: 'Once checks, captures and threats are done, ask which piece is doing least and improve it.', href: '#/train/calc' },
  choice: { name: 'Choosing between good candidates', tip: 'Compare candidates by their best reply to each, not by how good your idea looks.', href: '#/train/calc' },
  puzzle: { name: 'Puzzle accuracy', tip: 'Calculate the whole line before you move the first piece.', href: '#/train/puzzles' },
};

export function logSkill(state, key, ok, at = Date.now()) {
  if (ok == null || !SKILLS[key]) return;
  const all = state.skills2 || (state.skills2 = {});
  const list = all[key] || (all[key] = []);
  list.push({ ok: !!ok, at });
  if (list.length > KEEP) list.splice(0, list.length - KEEP);
}

export function skillRate(state, key) {
  const list = ((state.skills2 || {})[key] || []).slice(-WINDOW);
  return { n: list.length, ok: list.filter((x) => x.ok).length, rate: list.length ? list.filter((x) => x.ok).length / list.length : null };
}

/* ------------------------------------------------------------------ positions to bring back */
export function addRetry(state, { fen, best, also = [], why = '', source = 'train' }, now = Date.now()) {
  if (!fen || !best) return;
  const q = state.retry || (state.retry = []);
  const have = q.find((x) => x.fen === fen);
  if (have) { have.box = 0; have.due = now; have.why = why || have.why; return; }
  q.push({ fen, best, also, why, source, box: 0, due: now, added: now });
  if (q.length > MAX_RETRY) q.splice(0, q.length - MAX_RETRY);
}
/** Right: it moves up a box and comes back later (and leaves after the last box). Wrong: it starts again. */
export function gradeRetry(state, fen, ok, now = Date.now()) {
  const q = state.retry || [];
  const i = q.findIndex((x) => x.fen === fen);
  if (i < 0) return;
  const x = q[i];
  if (!ok) { x.box = 0; x.due = now; return; }
  x.box++;
  if (x.box >= BOXES.length) { q.splice(i, 1); return; }
  x.due = now + BOXES[x.box] * DAY;
}
export function dueRetries(state, now = Date.now()) {
  return (state.retry || []).filter((x) => x.due <= now).sort((a, b) => a.box - b.box || a.due - b.due);
}

/* ------------------------------------------------------------------ what costs you most */
/**
 * Up to `max` weak spots, worst first: {id, name, why, tip, href, score}.
 * Evidence: the skills above, the SCOPE letters, and the mistakes from your games.
 */
export function weakSpots(state, { max = 3 } = {}) {
  const out = [];
  for (const [key, meta] of Object.entries(SKILLS)) {
    const r = skillRate(state, key);
    if (r.n < 3 || r.rate >= 0.75) continue;
    out.push({ id: key, name: meta.name, tip: meta.tip, href: meta.href, why: `Right ${r.ok} of your last ${r.n}.`, score: (0.75 - r.rate) * Math.min(1, r.n / 6) + 0.05 });
  }
  const letters = (state.scope && state.scope.recent) || [];
  for (const k of LETTERS) {
    const g = letters.filter((x) => x[k] != null).slice(-WINDOW);
    if (g.length < 3) continue;
    const ok = g.filter((x) => x[k]).length, rate = ok / g.length;
    if (rate >= 0.75) continue;
    out.push({ id: `scope:${k}`, name: `SCOPE ${SCOPE[k].letter}: ${SCOPE[k].name}`, tip: SCOPE[k].how[0], href: `#/train/scope?letter=${k}`, why: `Right ${ok} of your last ${g.length}.`, score: (0.75 - rate) * Math.min(1, g.length / 6) });
  }
  const mine = (state.mistakes || []).filter((m) => m && m.gameId).slice(-60);
  if (mine.length >= 4) {
    const by = {};
    for (const m of mine) by[m.phase] = (by[m.phase] || 0) + (m.cls === 'blunder' ? 2 : 1);
    const [phase, w] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    const total = Object.values(by).reduce((a, b) => a + b, 0);
    if (w / total >= 0.45) out.push({ id: `games:${phase}`, name: `Your ${phase}s in real games`, tip: 'Replay these positions until the better move is automatic.', href: '#/train/mistakes', why: `${Math.round((w / total) * 100)}% of your game mistakes happen there.`, score: (w / total) * 0.4 });
  }
  // what sort of move do you miss in real games?
  if (mine.length >= 5) {
    const kinds = {};
    for (const m of mine) { if (!m.fen || !m.best) continue; const k = moveKind(m.fen, m.best); kinds[k] = (kinds[k] || 0) + 1; }
    const top = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] / mine.length >= 0.35) {
      const meta = SKILLS[`cand-${top[0]}`];
      out.push({ id: `missed:${top[0]}`, name: `In games you miss ${top[0] === 'quiet' ? 'quiet moves' : `${top[0]}s`}`, tip: meta.tip, href: '#/train/mistakes', why: `${top[1]} of your last ${mine.length} game mistakes had a ${top[0] === 'quiet' ? 'quiet move' : top[0]} as the answer.`, score: (top[1] / mine.length) * 0.35 });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}
