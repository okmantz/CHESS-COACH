// Bring in your real games (Chess.com or Lichess public data) and have the coach study them, so the training is built on how you
// actually play. Only your public username is sent, and only to the site you choose.
import * as store from './store.js';
import { parseGame, reviewGame, compactReview, buildPgn, DEPTHS, START_FEN } from './analysis.js';
import { splitPgn, engineSafe } from './chessutil.js';
import { gameToReviewInput } from './brain.js';

const hashId = (s) => { let a = 5381; for (let i = 0; i < s.length; i++) a = ((a << 5) + a + s.charCodeAt(i)) | 0; return (a >>> 0).toString(36); };

/** One PGN -> a saved-game record from `user`'s side, or null if it is not a usable standard game. */
export function recordFromPgn(pgn, user, site) {
  let p;
  try { p = parseGame(pgn); } catch (e) { return null; }
  const hd = p.headers || {};
  if (p.startFen !== START_FEN || (hd.Variant && !/^standard$/i.test(hd.Variant)) || p.sans.length < 12) return null;
  const me = user.toLowerCase();
  const color = (hd.White || '').toLowerCase() === me ? 'w' : (hd.Black || '').toLowerCase() === me ? 'b' : null;
  if (!color) return null;
  const outcome = p.result === '1/2-1/2' ? 'draw' : p.result === '*' ? undefined : (p.result === '1-0') === (color === 'w') ? 'win' : 'loss';
  const stamp = `${hd.UTCDate || hd.Date || ''} ${hd.UTCTime || ''}`.trim();
  const date = Date.parse(stamp.replace(/\./g, '-').replace(' ', 'T') + (hd.UTCTime ? 'Z' : '')) || Date.now();
  return {
    id: 'x' + hashId(site + stamp + p.sans.join(' ')), source: 'import', color, sans: p.sans, moves: p.sans.length, startFen: p.startFen, headers: hd,
    result: p.result, outcome, date, pgn: buildPgn({ sans: p.sans, headers: { ...hd } }),
    myElo: +(color === 'w' ? hd.WhiteElo : hd.BlackElo) || null,
  };
}

async function getText(url, accept) {
  let res;
  try { res = await fetch(url, accept ? { headers: { Accept: accept } } : undefined); }
  catch (e) { throw new Error(navigator.onLine ? 'Could not reach the site. Try again in a moment.' : "You're offline. Importing needs a connection."); }
  if (res.status === 404) throw new Error('No account with that username.');
  if (res.status === 429) throw new Error('The site is rate limiting. Wait a minute and try again.');
  if (!res.ok) throw new Error(`The site answered ${res.status}. Try again, or paste a PGN on the Analyze page.`);
  return res.text();
}

/** Latest standard games, newest first. */
export async function fetchGames(site, user, max = 10) {
  const u = encodeURIComponent(user.trim());
  if (!u) throw new Error('Enter your username first.');
  let pgns = [];
  if (site === 'lichess') {
    pgns = splitPgn(await getText(`https://lichess.org/api/games/user/${u}?max=${max * 2}&perfType=bullet,blitz,rapid,classical`, 'application/x-chess-pgn'));
  } else {
    const list = JSON.parse(await getText(`https://api.chess.com/pub/player/${u.toLowerCase()}/games/archives`)).archives || [];
    for (const url of list.slice(-4).reverse()) {
      const month = (JSON.parse(await getText(url)).games || []).filter((g) => g.rules === 'chess' && g.pgn && g.time_class !== 'daily');
      pgns.push(...month.reverse().map((g) => g.pgn));
      if (pgns.length >= max) break;
    }
  }
  return pgns.map((p) => recordFromPgn(p, user.trim(), site)).filter(Boolean).slice(0, max);
}

/** Fetch, save (without duplicates) and remember the account and rating. */
export async function importGames(site, user, max = 10) {
  const games = await fetchGames(site, user, max);
  if (!games.length) throw new Error('No standard games found for that username.');
  let added = 0;
  for (const g of games.slice().reverse()) { if (!store.getGame(g.id)) { store.saveGame(g, { flush: false }); added++; } }
  const rating = games.find((g) => g.myElo);
  if (rating) store.setOwnRating(rating.myElo, { site, user: user.trim() });
  else store.update((s) => { s.profile.ext = { ...(s.profile.ext || {}), site, user: user.trim() }; });
  store.flush();
  return { added, total: games.length, rating: rating ? rating.myElo : null };
}

export const unstudied = (max = 6) => store.get().games.filter((g) => !g.review && !g.unfinished && (g.color === 'w' || g.color === 'b') && g.sans && g.sans.length >= 12).slice(0, max);

/** Review games one after another; each one teaches the player model. */
export async function studyGames(ctx, games, { onProgress = () => {}, shouldStop = () => false } = {}) {
  const { extractMistakes } = await import('./pages/analyze.js');
  const engine = await ctx.engine();
  let done = 0;
  for (const g of games) {
    if (shouldStop()) break;
    try {
      const input = gameToReviewInput(g, g.startFen && g.startFen !== START_FEN ? g.startFen : undefined);
      if (engineSafe(input.fens[0])) {
        const review = await reviewGame(engine, input, { depth: DEPTHS.quick, shouldStop, onProgress: (p) => onProgress((done + p) / games.length, done + 1, games.length) });
        if (shouldStop()) break;
        store.saveGame({ id: g.id, review: compactReview(review), depth: 'quick' });
        store.setGameMistakes(g.id, extractMistakes(review, g.color));
      }
    } catch (e) {
      if (shouldStop() || String(e.message) === 'cancelled') break;
      console.warn('Could not study a game', e);
    }
    done++;
    onProgress(done / games.length, done, games.length);
  }
  return done;
}
