// Endgame shuffle: the pure part (no DOM, tested in Node). The screen is js/learn/shuffle.js.
import { ENDGAMES, endgameById } from '../data/endgames.js';

/** A fresh random order that does not start with the endgame you practised last. Pure, so it is tested. */
export function shuffleOrder(ids, last = null, rand = Math.random) {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.length > 1 && a[0] === last) { const k = 1 + Math.floor(rand() * (a.length - 1)); [a[0], a[k]] = [a[k], a[0]]; }
  return a;
}
/** The ids to shuffle: an explicit list, a category, or every endgame. Unknown ids are dropped. */
export function shufflePool({ ids = null, cat = null } = {}) {
  let list = ids && ids.length ? ids.filter((id) => endgameById(id)) : [];
  if (!list.length && cat) list = ENDGAMES.filter((e) => e.cat === cat).map((e) => e.id);
  if (!list.length) list = ENDGAMES.map((e) => e.id);
  return [...new Set(list)];
}
