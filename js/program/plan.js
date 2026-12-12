// Today's session, spaced repetition and the "how you think" diagnosis. Pure: tested in Node.
import { SKILLS, skillById, rankSkills, stageFor } from './model.js';

export const DAY = 86400000;
const SRS_DAYS = [0, 1, 3, 7, 16];

/** A missed position goes into the review queue; each later success pushes it further away, and after the last step it leaves. */
export function srsUpdate(queue, item, score, now = Date.now()) {
  const q = queue.filter((e) => e.id !== item.id);
  const old = queue.find((e) => e.id === item.id);
  if (score >= 0.75) {
    if (!old) return q;                                   // solved first time: nothing to repeat
    const box = old.box + 1;
    return box >= SRS_DAYS.length ? q : [...q, { ...old, box, due: now + SRS_DAYS[box] * DAY }];
  }
  return [...q, { id: item.id, item, box: 0, due: now + 10 * 60000 }].slice(-150);
}
export const srsDue = (queue, now = Date.now()) => queue.filter((e) => e.due <= now).sort((a, b) => a.box - b.box || a.due - b.due);

/** Why an answer went wrong: the habit to fix, not just the move. */
export const HABITS = {
  threat: { name: 'Missing their threat', fix: 'Start every move with their idea: what would they do if it were their turn?' },
  notSeen: { name: 'Best move never considered', fix: 'Widen the candidate list: checks, captures, threats, then your worst piece.' },
  judged: { name: 'Saw it, rejected it', fix: 'Calculate each candidate one move further before you compare them.' },
  rushed: { name: 'Moving too fast', fix: 'Sit on your hands. Check the reply to your move before you play it.' },
  overconfident: { name: 'Sure, but wrong', fix: 'When a move looks obvious, look for their best answer to it once more.' },
};
export function diagnose({ score, ms, threatOk = null, candidates = [], best = null, sure = null }) {
  const out = [];
  if (threatOk === false) out.push('threat');
  if (score >= 0.75) return out;
  if (best && candidates.length) out.push(candidates.includes(best) ? 'judged' : 'notSeen');
  if (ms != null && ms < 8000) out.push('rushed');
  if (sure === true) out.push('overconfident');
  return out;
}

/**
 * The session for today. Weakest skills get the most work; one further skill rotates through so nothing is forgotten.
 * @returns {Array<{id,type,title,why,skill?,n?,href?}>}
 */
export function buildSession(skills, { minutes = 30, due = 0, rating = 800, dayIndex = 0, gamesToReview = null } = {}) {
  const ranked = rankSkills(skills);
  const stage = stageFor(rating);
  // weakness first, with a push toward what matters at this stage
  const order = ranked.slice().sort((a, b) => (a.gap - (stage.focus.includes(a.id) ? 90 : 0)) - (b.gap - (stage.focus.includes(b.id) ? 90 : 0)));
  const scale = minutes <= 15 ? 0.6 : minutes >= 60 ? 1.8 : 1;
  const n = (x) => Math.max(3, Math.round(x * scale));
  const [first, second] = order;
  const rest = order.slice(2);
  const rotate = rest[dayIndex % rest.length];
  const steps = [];
  if (due) steps.push({ id: 'review', type: 'review', title: 'Repair old mistakes', why: `${due} position${due === 1 ? '' : 's'} you missed before`, n: Math.min(due, n(6)) });
  steps.push({ id: 'warm', type: 'drill', skill: 'safety', title: 'Warm-up: is it safe?', why: 'The habit that saves the most points', n: n(4) });
  steps.push({ id: 'main', type: 'drill', skill: first.id, title: `Main work: ${first.name}`, why: `Your weakest area right now. ${first.habit}`, n: n(8) });
  if (minutes > 15) steps.push({ id: 'second', type: 'drill', skill: second.id, title: second.name, why: second.habit, n: n(5) });
  steps.push({ id: 'rotate', type: 'drill', skill: rotate.id, title: `Keep sharp: ${rotate.name}`, why: 'Rotates daily so no skill goes rusty', n: n(4) });
  const masters = skillById(first.id).masters;
  const master = masters[dayIndex % masters.length];
  if (minutes >= 30) steps.push({ id: 'model', type: 'link', title: 'Study a model game', why: `Guess the moves: a player who was superb at ${first.short.toLowerCase()}`, href: `#/learn/masters/${master}`, master });
  if (minutes >= 30) {
    if (gamesToReview) steps.push({ id: 'review-game', type: 'link', title: 'Analyse your last game', why: 'Write down what you think went wrong before reading the coach', href: `#/analyze?game=${gamesToReview}` });
    else steps.push({ id: 'spar', type: 'link', title: 'Play a training game', why: `Apply it against the level ${stage.bot} opponent`, href: '#/coach-play' });
  }
  if (minutes >= 60) {
    const les = skillById(first.id).lessons;
    const [track, id] = les[dayIndex % les.length];
    steps.push({ id: 'lesson', type: 'link', title: 'Lesson for your weakness', why: first.what, href: `#/learn/${track}/${id}` });
  }
  return steps;
}
export { SKILLS };
