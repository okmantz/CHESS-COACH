// Guided feedback: judge an answer and explain it the way a coach would. The engine decides what is true; this file says why.
import { Chess } from '../../vendor/chess.js';
import { judgeMove } from '../judge.js';
import { threatsAgainst, moveInsight, narrateInsight } from '../insight.js';
import { checkMove } from '../masterrules.js';
import { MASTERS, masterById } from '../data/masters.js';
import { skillById } from './model.js';

export const uciObj = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export function sanOf(fen, uci) { try { return new Chess(fen).move(uciObj(uci)).san; } catch (e) { return uci; } }
export function lineSan(fen, ucis, n = 6) {
  const c = new Chess(fen), out = [];
  for (const u of ucis.slice(0, n)) {
    const no = +c.fen().split(' ')[5], white = c.turn() === 'w';
    let m; try { m = c.move(uciObj(u)); } catch (e) { break; }
    out.push(white ? `${no}. ${m.san}` : out.length ? m.san : `${no}... ${m.san}`);
  }
  return out.join(' ');
}

/** The one real threat against the side to move (or null), used by the "what are they threatening?" step. */
export function realThreat(fen) {
  const side = fen.split(' ')[1];
  if (new Chess(fen).inCheck()) return null;
  const t = threatsAgainst(fen, side, { limit: 1 })[0];
  return t && t.severity >= 50 && (t.kind === 'mate' || t.kind === 'material' || t.kind === 'fork') ? t : null;
}

/** score 1 = best or just as good, 0.5 = playable, 0 = a mistake. */
export async function gradeMove(engine, fen, uci, item) {
  if (uci === item.best || (item.alt || []).includes(uci)) return { score: 1, exact: uci === item.best, j: null };
  if (!engine) return { score: 0, exact: false, j: null };
  const j = await judgeMove(engine, fen, uci, { depth: 14, movetime: 1800 });
  const score = j.loss <= 3 ? 1 : j.loss <= 9 ? (item.book ? 0.75 : 0.5) : 0;
  return { score, exact: false, j };
}

/** What the grandmaster associated with this skill would check, applied to the right move. */
export function masterLesson(fen, uci, skillId, salt = 0) {
  const ids = skillById(skillId).masters;
  for (let i = 0; i < ids.length; i++) {
    const m = masterById(ids[(i + salt) % ids.length]) || MASTERS[0];
    let hit = null;
    try { hit = checkMove(fen, uci, m.rules.map((r) => r.check)).find((c) => c.status === 'yes'); } catch (e) { /* position the rule can't read */ }
    if (hit) return { master: m, rule: m.rules.find((r) => r.check === hit.id), text: hit.text };
  }
  return null;
}

export function ideaText(fen, uci) {
  try { const ins = moveInsight(fen, uci); return ins ? narrateInsight(ins, { max: 2, mine: true }).join(' ') : ''; } catch (e) { return ''; }
}

/** After a wrong move: the reply that punishes it, in words. */
export function punishment(fen, uci, j) {
  if (!j || !j.playedPv || j.playedPv.length < 2) return '';
  const after = new Chess(fen);
  try { after.move(uciObj(uci)); } catch (e) { return ''; }
  const reply = j.playedPv[1];
  const why = ideaText(after.fen(), reply);
  return `They answer ${lineSan(after.fen(), j.playedPv.slice(1), 3)}. ${why}`;
}
