// "Safe or blunder?" — the habit that decides most games below master level: check a move BEFORE you play it.
// Every answer is verified twice: by counting captures (see.js) and by Stockfish, so the verdict is never a guess.
import { Chess } from '../../vendor/chess.js';
import * as store from '../store.js';
import { h, icon } from '../ui.js';
import { Board } from '../board.js';
import { PUZZLES } from '../data/puzzles.js';
import { see, pieceValue } from '../see.js';
import { hangingPieces } from '../insight.js';
import { judgeMove } from '../judge.js';
import { uciOf } from '../chessutil.js';
import { markDaily } from '../daily.js';
import { play as sfx } from '../sound.js';

const ROUNDS = 10;
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Candidate moves by what simple capture counting says about them. */
export function candidates(fen) {
  const chess = new Chess(fen);
  const me = chess.turn(), them = me === 'w' ? 'b' : 'w';
  const safe = [], loses = [];
  for (const m of chess.moves({ verbose: true })) {
    const after = new Chess(fen); after.move(m);
    if (after.isGameOver()) continue;
    const took = m.captured ? pieceValue(m.captured) : 0;
    if (see(after.fen(), m.to, them) - took >= 2) loses.push(m);
    else if (!hangingPieces(after.fen(), me).some((x) => x.gain >= 2)) safe.push(m);
  }
  return { safe, loses };
}

/** One verified round, or null if this position does not give a clear-cut answer. */
export async function makeRound(engine, fen, want) {
  const { safe, loses } = candidates(fen);
  const list = shuffle((want === 'blunder' ? loses : safe).slice()).slice(0, 4);
  for (const m of list) {
    const uci = uciOf(m);
    const j = await judgeMove(engine, fen, uci, { depth: 12, movetime: 700, verify: false });
    if (want === 'blunder' ? j.loss >= 20 : j.loss <= 4) return { fen, uci, san: m.san, from: m.from, to: m.to, piece: m.piece, want, j };
  }
  return null;
}

async function nextRound(engine, seen) {
  for (let tries = 0; tries < 25; tries++) {
    const p = pick(PUZZLES);
    if (seen.has(p.f)) continue;
    seen.add(p.f);
    const r = await makeRound(engine, p.f, Math.random() < 0.5 ? 'blunder' : 'safe');
    if (r) return r;
  }
  throw new Error('Could not build a position. Try again.');
}

export function safeDrill(root, ctx, back) {
  const s = store.get().settings;
  const board = new Board(h('div'), { interactive: false, coords: s.coords, legalDots: false, animate: s.animations });
  const status = h('div.pz-status');
  const detail = h('div.small');
  const score = h('span.tag.accent');
  const bSafe = h('button.btn.big.grow', { onclick: () => answer('safe') }, icon('check', 18), 'Safe');
  const bBad = h('button.btn.big.grow', { onclick: () => answer('blunder') }, icon('x', 18), 'Blunder');
  const bNext = h('button.btn.primary.big.block.hidden', { onclick: () => next() }, 'Next', icon('right', 16));
  const answers = h('div.row.nowrapr', bSafe, bBad);
  const seen = new Set();
  let alive = true, round = null, n = 0, right = 0, upcoming = null, engine = null;

  document.body.classList.add('in-learn');
  root.replaceChildren(
    h('div.row.between.learn-top', h('button.back', { onclick: back }, icon('left', 16), 'Train'), score),
    h('div.game-layout.learn-layout.drill-layout',
      h('div.board-col', h('div.board-box', board.el)),
      h('div.side-col', status, detail, h('div.learn-actions', answers, bNext))));

  const prepare = () => { upcoming = nextRound(engine, seen); upcoming.catch(() => {}); };
  const arrow = (u, color, dash) => ({ from: u.slice(0, 2), to: u.slice(2, 4), color, opacity: 0.9, dash });
  const sanAt = (fen, u) => { try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch (e) { return u; } };

  async function next() {
    if (!alive) return;
    if (n >= ROUNDS) return finish();
    round = null; bSafe.disabled = bBad.disabled = true;
    bNext.classList.add('hidden'); answers.classList.remove('hidden'); detail.replaceChildren();
    status.className = 'pz-status'; status.replaceChildren(icon('cpu', 18), 'Setting up…');
    try {
      const r = await upcoming;
      if (!alive) return;
      round = r; n++; prepare();
      const me = r.fen.split(' ')[1];
      board.flip(me); board.clearOverlays(); board.setPosition(r.fen, { animate: false });
      board.setArrows([arrow(r.uci, '#62b8ff')]);
      score.textContent = `${n}/${ROUNDS} · ${right} right`;
      status.replaceChildren(icon('eye', 18), `${me === 'w' ? 'White' : 'Black'} wants to play ${r.san}. Is it safe?`);
      bSafe.disabled = bBad.disabled = false;
    } catch (e) {
      if (!alive) return;
      status.className = 'pz-status bad'; status.replaceChildren(String(e.message || e));
      detail.replaceChildren(h('button.btn', { onclick: () => { prepare(); next(); } }, 'Retry'));
    }
  }

  function answer(a) {
    if (!round || bSafe.disabled) return;
    bSafe.disabled = bBad.disabled = true;
    const ok = a === round.want;
    if (ok) right++;
    store.observe({ skill: 'safety', level: round.want === 'safe' ? 1000 : 1200, score: ok ? 1 : 0, guess: 0.45, weight: 0.6 });
    sfx(ok ? 'good' : 'bad');
    score.textContent = `${n}/${ROUNDS} · ${right} right`;
    status.className = 'pz-status ' + (ok ? 'good' : 'bad');
    status.replaceChildren(icon(ok ? 'check' : 'x', 18), `${ok ? 'Correct' : 'Not quite'}: ${round.san} ${round.want === 'safe' ? 'is safe.' : 'is a blunder.'}`);
    answers.classList.add('hidden'); bNext.classList.remove('hidden');
    if (round.want === 'blunder') {
      const after = new Chess(round.fen); after.move({ from: round.from, to: round.to, promotion: round.uci[4] });
      const reply = round.j.playedPv[1];
      if (reply) {
        board.setArrows([arrow(round.uci, '#62b8ff'), arrow(reply, '#ef6b6b', true)]);
        const hit = after.get(reply.slice(2, 4));
        detail.replaceChildren(`The punishment is ${sanAt(after.fen(), reply)} (red)${hit ? `, taking the ${NAME[hit.type]}` : ''}. Before moving, ask what they can capture, check or fork.`);
      }
    } else detail.replaceChildren('No capture wins material afterwards, and the engine rates it as good as its best choice or very close.');
  }

  function finish() {
    markDaily('eye');
    const best = Math.max(right, store.get().safeBest || 0);
    store.update((st) => { st.safeBest = best; });
    board.clearOverlays();
    answers.classList.add('hidden'); bNext.classList.add('hidden');
    status.className = 'pz-status good'; status.replaceChildren(icon('award', 18), `${right} of ${ROUNDS} right · best ${best}`);
    detail.replaceChildren(h('button.btn.primary.block', { onclick: () => { n = 0; right = 0; next(); } }, 'Go again'));
  }

  (async () => {
    status.replaceChildren(icon('cpu', 18), 'Starting engine…');
    try { engine = await ctx.engine(); } catch (e) { status.className = 'pz-status bad'; status.replaceChildren(String(e.message || e)); return; }
    if (!alive) return;
    prepare(); next();
  })();
  return () => { alive = false; board.destroy(); document.body.classList.remove('in-learn'); };
}
