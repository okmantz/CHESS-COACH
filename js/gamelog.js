// One place that remembers EVERY game played anywhere in the app, so it can be found again in My games, replayed
// move by move and reviewed with the coach.
//
//   const rec = createRecorder({ source: 'master', title: 'Playing like Lasker', color: 'w', opp: 'Mara (1200)', level: 5 });
//   rec.sync(chess.history());                       // after every move: keeps the game safe as an unfinished game
//   rec.finish(chess.history(), resultOf(chess, 'w')) // when it ends: result, outcome and PGN are filled in
//   rec.leave(chess.history());                       // when the player walks away: keep what was played
//
// A game that is still going (or was left) is stored with `unfinished: true` and result '*'. It never counts toward
// rating, crowns or the coach's statistics until it is finished (see journey.js / crowns.js, which look at `outcome`).
// Pure apart from the store, so it is unit-tested in Node.
import * as store from './store.js';
import { buildPgn, START_FEN } from './analysis.js';
import { gameOverReason } from './chessutil.js';

/** Every kind of game the app can record. `group` drives the filters on the My games page. */
export const SOURCES = {
  play: { label: 'Vs computer', group: 'computer' },
  'coach-play': { label: 'With Coach', group: 'computer' },
  twoplayer: { label: 'Two players', group: 'friend' },
  master: { label: 'Play like a grandmaster', group: 'master' },
  'master-guess': { label: 'Guess the move', group: 'master' },
  eye: { label: 'Eye trainer', group: 'practice' },
  lesson: { label: 'Lesson game', group: 'practice' },
  keep: { label: 'Keep playing', group: 'practice' },
  analysis: { label: 'Analysis board', group: 'analysis' },
  import: { label: 'Imported', group: 'import' },
};
export const sourceLabel = (g) => (SOURCES[g && g.source] || SOURCES.import).label;
export const sourceGroup = (g) => (SOURCES[g && g.source] || SOURCES.import).group;
/** Games that belong in the win/loss record: finished games against a person or the computer (and old imports). Practice, lesson,
 *  grandmaster and analysis-board games are kept and reviewable, but are not "wins". */
const NOT_RECORD = new Set(['analysis', 'eye', 'lesson', 'keep', 'master', 'master-guess']);
export const countsAsGame = (g) => !!g && !g.unfinished && !NOT_RECORD.has(g.source);

const MIN_PLIES = 2;   // a single stray move is not worth a library entry; two plies (one exchange) is

/** Result, outcome and reason for a position that has ended. `color` is the human side ('w' | 'b' | 'none'). */
export function resultOf(chess, color = 'none', { resigned = null } = {}) {
  let result = '*';
  let reason = gameOverReason(chess);
  if (resigned) { result = resigned === 'w' ? '0-1' : '1-0'; reason = 'resignation'; }
  else if (chess.isCheckmate()) result = chess.turn() === 'b' ? '1-0' : '0-1';
  else if (reason) result = '1/2-1/2';
  return { result, reason: reason || undefined, outcome: outcomeFor(result, color) };
}
export function outcomeFor(result, color) {
  if (!color || color === 'none' || !result || result === '*') return undefined;
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (color === 'w') ? 'win' : 'loss';
}

/** Display title of a saved game. */
export function gameTitle(g) {
  if (g.title) return g.title;
  if (g.oppName) return `vs ${g.oppName}${g.oppElo ? ` (${g.oppElo})` : ''}`;
  const hd = g.headers || {};
  return `${hd.White && hd.White !== '?' ? hd.White : 'White'} – ${hd.Black && hd.Black !== '?' ? hd.Black : 'Black'}`;
}
/** [White name, Black name] for the review screen and the replay. */
export function namesOf(g) {
  const me = store.get().profile.name || 'You';
  const hd = g.headers || {};
  if (g.oppName && (g.color === 'w' || g.color === 'b')) return g.color === 'w' ? [me, g.oppName] : [g.oppName, me];
  const nm = (v, d) => (!v || v === '?' ? d : v);
  return [nm(hd.White, 'White'), nm(hd.Black, 'Black')];
}

/** Which unfinished games can still be resumed from the Play pages (they keep a copy of the position in localStorage). */
export function liveIds() {
  const out = {};
  for (const [key, href] of [['chesscoach.live', '#/play'], ['chesscoach.live2p', '#/two-player']]) {
    try { const st = JSON.parse(localStorage.getItem(key)); if (st && st.gameId) out[st.gameId] = href; } catch (e) { /* none */ }
  }
  return out;
}

/**
 * @param meta.source  one of SOURCES
 * @param meta.title   what to call it in the library
 * @param meta.color   the human's colour: 'w' | 'b' | 'none'
 * @param meta.opp     opponent label (shown as "vs …"); omitted for two-player / analysis games
 * @param meta.names   [White, Black] when both are people
 * @param meta.startFen  starting position (default: the normal one)
 * @param meta.id      re-use the id of a game being resumed
 * @param meta.extra   any other fields to keep on the record (level, oppElo, master id …)
 */
export function createRecorder(meta = {}) {
  const id = meta.id || store.uid();
  const date = meta.date || Date.now();
  const startFen = meta.startFen || START_FEN;
  const color = meta.color || 'none';
  const me = () => (store.get().profile.name || 'You');
  const names = () => (meta.names ? meta.names
    : color === 'w' ? [me(), meta.opp || 'Opponent'] : color === 'b' ? [meta.opp || 'Opponent', me()] : ['White', 'Black']);
  let done = false, lastSans = [];

  const record = (sans, result, reason, extra) => {
    const [w, b] = names();
    const headers = { Event: meta.title || (SOURCES[meta.source] || {}).label || 'Chess Coach game', White: w, Black: b, Result: result, ...(reason ? { Termination: reason } : {}), ...(meta.headers || {}) };
    let pgn = '';
    try { pgn = buildPgn({ sans, startFen, headers }); } catch (e) { pgn = ''; }
    return {
      id, date, source: meta.source, title: meta.title, color, startFen, headers,
      ...(meta.opp ? { oppName: meta.opp } : {}), ...(meta.oppElo ? { oppElo: meta.oppElo } : {}), ...(meta.level != null ? { level: meta.level } : {}),
      ...(meta.extra || {}), sans, moves: sans.length, result, pgn, ...extra,
    };
  };

  return {
    id,
    get finished() { return done; },
    /** Keep the game safe after a move. Does nothing for the first ply or after finish(). */
    sync(sans, extra = {}) {
      if (done || !sans || sans.length < MIN_PLIES) return false;
      lastSans = sans.slice();
      store.saveGame(record(lastSans, '*', null, { unfinished: true, outcome: undefined, ...extra }), { flush: false });
      return true;
    },
    /** The player walked away: keep it, flushed to disk. */
    leave(sans = lastSans, extra = {}) {
      if (done) return false;
      const ok = this.sync(sans, extra);
      if (ok) store.flush();
      return ok;
    },
    /** The game ended. Always saved, however short. Returns the id. */
    finish(sans = lastSans, info = {}) {
      done = true;
      const { result = '*', reason, outcome = outcomeFor(result, color), ...extra } = info;
      lastSans = sans.slice();
      return store.saveGame(record(lastSans, result, reason, { unfinished: false, outcome, ...extra }));
    },
  };
}
