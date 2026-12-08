// "Today's session": the three things to do on the Train page, and whether each has been done today.
import * as store from './store.js';

export function dailyState() {
  const d = store.get().daily;
  return d && d.date === store.today() ? d : { date: store.today(), eye: false, puzzle: 0, mistake: false };
}
export function markDaily(kind) {
  store.update((s) => {
    const d = s.daily && s.daily.date === store.today() ? s.daily : (s.daily = { date: store.today(), eye: false, puzzle: 0, mistake: false });
    if (kind === 'puzzle') d.puzzle++; else d[kind] = true;
  });
}
export const PUZZLE_GOAL = 5;
