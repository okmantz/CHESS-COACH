// Elo rating vs. the 10 computer levels, with fast-moving provisional ratings at the start and gains that fade against weak opponents.
import { LEVELS } from './bot.js';
export const START_RATING = 600;
export const PROVISIONAL_GAMES = 10;

export function kFactor(games) {
  if (games < 5) return 64;
  if (games < PROVISIONAL_GAMES) return 48;
  if (games < 25) return 32;
  if (games < 60) return 24;
  return 16;
}

export const expectedScore = (r, opp) => 1 / (1 + Math.pow(10, (opp - r) / 400));

/*
 * Adaptive rating. Plain Elo keeps paying a few points for every win, even against someone far below you, so a 1200 player
 * could farm an 800 bot for ever. Here the reward for a win or draw fades as the opponent falls behind you:
 *   gap <= SOFT_GAP  -> the normal Elo gain
 *   SOFT_GAP..HARD_GAP -> the gain shrinks linearly
 *   gap >= HARD_GAP  -> no gain at all (a loss still costs the full, large Elo penalty)
 * Rating therefore only grows by beating opponents close to, or above, your level: you climb the ladder, you do not farm it.
 */
export const SOFT_GAP = 100;
export const HARD_GAP = 250;
export function gainFactor(r, opp) {
  const gap = r - opp;
  if (gap <= SOFT_GAP) return 1;
  if (gap >= HARD_GAP) return 0;
  return (HARD_GAP - gap) / (HARD_GAP - SOFT_GAP);
}

/** score: 1 win, 0.5 draw, 0 loss. Returns {rating, delta, expected, k, factor, capped}. */
export function updateRating(r, gamesPlayed, oppElo, score) {
  const k = kFactor(gamesPlayed);
  const e = expectedScore(r, oppElo);
  let delta = k * (score - e);
  let factor = 1;
  if (delta > 0) { factor = gainFactor(r, oppElo); delta *= factor; }
  const next = Math.max(100, r + delta);
  return { rating: next, delta: next - r, expected: e, k, factor, capped: factor < 1 && k * (score - e) > 0 };
}

/** The computer level a player should face next: the closest one at or slightly above their rating. */
export function suggestOpponent(r) {
  const target = r + 50;
  let best = LEVELS[0];
  for (const lv of LEVELS) if (Math.abs(lv.elo - target) < Math.abs(best.elo - target)) best = lv;
  return best;
}

/** Why a game gained (or lost) what it did, in plain words. Empty when nothing needs explaining. */
export function explainChange(u, { oppName, oppElo, rating, score }) {
  if (u.capped && u.factor === 0) {
    const nx = suggestOpponent(rating);
    return `${oppName} (${oppElo}) is ${Math.round(rating - oppElo)} points below you, so this win no longer raises your rating. Try ${nx.who} (${nx.elo}).`;
  }
  if (u.capped) return `${oppName} is a long way below your rating, so the gain was reduced. You climb fastest against opponents near or above your level.`;
  if (score === 0 && u.expected > 0.8) return `Losing to someone rated well below you costs a lot: the rating expected you to win this game.`;
  return '';
}

/**
 * Puzzle rating: the same idea. K shrinks as you solve more puzzles, a solve that was easy for you pays little or nothing,
 * and solving the same puzzle again never raises the rating (only failing it can lower it).
 */
export function updatePuzzleRating(r, attempts, puzzleR, solved, { again = false } = {}) {
  const pr = puzzleR || r;
  const k = attempts < 20 ? 40 : attempts < 100 ? 28 : 20;
  const e = expectedScore(r, pr);
  let delta = k * ((solved ? 1 : 0) - e);
  if (delta > 0) delta *= again ? 0 : gainFactor(r, pr);
  return Math.max(400, Math.round(r + delta));
}

// Rank titles line up with the ten opponents on the 600 -> 2600 ladder.
export const RANKS = [
  { min: 0, name: 'Newcomer', color: '#9aa0a6' },
  { min: 600, name: 'Beginner', color: '#34d399' },
  { min: 800, name: 'Novice', color: '#38bdf8' },
  { min: 1000, name: 'Amateur', color: '#818cf8' },
  { min: 1200, name: 'Casual', color: '#f87171' },
  { min: 1400, name: 'Intermediate', color: '#c084fc' },
  { min: 1600, name: 'Advanced', color: '#60a5fa' },
  { min: 1800, name: 'Expert', color: '#fbbf24' },
  { min: 2000, name: 'Master', color: '#4ade80' },
  { min: 2200, name: 'Candidate Master', color: '#cbd5e1' },
  { min: 2600, name: 'Grandmaster', color: '#f5c451' },
];

export function rankOf(r) {
  let cur = RANKS[0];
  for (const x of RANKS) if (r >= x.min) cur = x;
  const i = RANKS.indexOf(cur);
  const next = RANKS[i + 1] || null;
  return { ...cur, next, progress: next ? (r - cur.min) / (next.min - cur.min) : 1 };
}
