// Where the drill screen gets its positions from.
import * as store from '../store.js';
import { PUZZLES } from '../data/puzzles.js';
import { makeRound } from '../learn/safecheck.js';
import { pickItems, loadPuzzlePack, itemId } from './items.js';
import { srsDue } from './plan.js';
import { SKILLS, TEST_OFFSET } from './model.js';
import * as P from './state.js';

/** A live "safe or blunder?" item, checked by the engine. */
export async function safetyItem(ctx, level, rand = Math.random) {
  const engine = await ctx.engine();
  for (let tries = 0; tries < 30; tries++) {
    const p = PUZZLES[Math.floor(rand() * PUZZLES.length)];
    const id = 'safety ' + p.f.split(' ')[0];
    if (P.prog().seen[id]) continue;
    const r = await makeRound(engine, p.f, rand() < 0.5 ? 'blunder' : 'safe');
    if (!r) continue;
    const rating = r.want === 'safe' ? 1000 : r.j.playedPv && r.j.playedPv[1] && r.j.playedPv[1].slice(2, 4) === r.to ? 700 : 1300;
    return { ...r, id, type: 'safety', skill: 'safety', rating };
  }
  return null;
}

/** One new item for a skill at the player's level (slightly above it when training: that is where learning happens). */
export async function skillItem(ctx, skill, { push = 40, exclude = new Set() } = {}) {
  await loadPuzzlePack();
  const p = P.prog();
  const k = p.skills[skill];
  if (skill === 'safety' && k.mu < 1500) { const it = await safetyItem(ctx, k.mu); if (it) return it; }
  const pool = skill === 'safety' ? 'tactics' : skill;
  const [it] = pickItems(pool, k.mu + push, 1, { seen: p.seen, exclude });
  return it ? { ...it, skill } : null;
}

export function drillSource(ctx, skill) {
  const used = new Set();
  return async () => { const it = await skillItem(ctx, skill, { exclude: used }); if (it) used.add(it.id); return it; };
}

export function reviewSource() {
  const due = srsDue(P.prog().queue).map((e) => e.item);
  return (i) => due[i] || null;
}

/** Adaptive assessment: always ask about the skill we know least, at the level we currently think you are. */
export function testSource(ctx, total) {
  const used = new Set();
  return async (i, results) => {
    const p = P.prog();
    const asked = {}; for (const r of results) asked[r.item.skill] = (asked[r.item.skill] || 0) + 1;
    const order = SKILLS.map((s) => ({ id: s.id, need: (p.skills[s.id].sd * (0.5 + 4 * s.weight)) / (1 + 1.4 * (asked[s.id] || 0)) })).sort((a, b) => b.need - a.need);
    for (const o of order) {
      // start from the running average so one lucky guess does not send the next question to the moon
      const all = results.length ? SKILLS.reduce((a, s) => a + p.skills[s.id].mu, 0) / SKILLS.length : p.skills[o.id].mu;
      const aim = (p.skills[o.id].mu + all) / 2;
      let it = null;
      if (o.id === 'safety' && aim < 1500) it = await safetyItem(ctx, aim);
      else [it] = pickItems(o.id === 'safety' ? 'tactics' : o.id, aim + TEST_OFFSET / 2, 1, { seen: p.seen, exclude: used });
      if (it) { used.add(it.id); return { ...it, skill: o.id }; }
    }
    return null;
  };
}
export { itemId, store };
