// "Play together" — the pure (DOM-free) half of the talking coach.
//
//  - parseTalk(text, fen): turns what the player types ("why not Nf5?", "can I attack his king?", "what does he want?",
//    "is Bd3 better than Re1?") into an intent the coach can answer with the engine.
//  - planMenu(fen, color): the plans worth discussing in this position — the ideas.js plan finder first, then the
//    general plans a player tends to ask about (attack the king, play in the centre, the queenside, trade pieces...).
//  - movesForPlan(fen, color, plan): the legal moves that actually carry a plan out, so the engine can be asked
//    "what is the BEST way to do that?" (searchmoves) and the answer compared with the best move overall.
//  - verdict(lossWinPct): agree / playable / disagree, so the coach can argue honestly.
// Everything here is deterministic and tested in tests/talk.test.mjs.
import { Chess } from '../vendor/chess.js';
import { planFor } from './ideas.js';

const FILES = 'abcdefgh';
const fOf = (s) => FILES.indexOf(s[0]);
const rOf = (s) => +s[1] - 1;
const opp = (c) => (c === 'w' ? 'b' : 'w');
const cheb = (a, b) => Math.max(Math.abs(fOf(a) - fOf(b)), Math.abs(rOf(a) - rOf(b)));
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const uciOf = (m) => m.from + m.to + (m.promotion || '');
/** rank counted from `color`'s side: 0 = own back rank */
const relRank = (color, s) => (color === 'w' ? rOf(s) : 7 - rOf(s));

function safe(fen) { try { return new Chess(fen); } catch (e) { return null; } }
function kingSq(ch, color) {
  for (const row of ch.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}

/* ------------------------------------------------------------------ general plans */

/** Plans a player can always ask about, independent of what the plan finder found. */
export const GENERAL_PLANS = [
  { id: 'attack-king', title: 'Attack their king', words: /\b(attack|mate|mating|storm|go for (the |his |her |their )?king|kingside attack|sac|sacrifice)\b/i },
  { id: 'center', title: 'Fight for the centre', words: /\b(cent(er|re)|central|middle|d4|d5|e4|e5 push)\b/i },
  { id: 'queenside', title: 'Expand on the queenside', words: /\b(queen ?side|minority attack|a-?pawn|b-?pawn|c-?file)\b/i },
  { id: 'kingside', title: 'Gain space on the kingside', words: /\b(king ?side|f-?pawn|g-?pawn|h-?pawn|push (my )?pawns)\b/i },
  { id: 'trade', title: 'Trade pieces and simplify', words: /\b(trade|exchange|swap|simplif|liquidat)/i },
  { id: 'develop', title: 'Finish development', words: /\b(develop|get (my )?pieces out|connect (the |my )?rooks)\b/i },
  { id: 'castle', title: 'Castle and tuck the king away', words: /\b(castle|castling|king safety|o-o)\b/i },
  { id: 'defend', title: 'Defend and tidy up', words: /\b(defen[cd]|protect|safe|solid|consolidat|careful)\b/i },
  { id: 'rooks', title: 'Activate the rooks', words: /\b(rook|open file|half-open|7th|seventh)\b/i },
];

/**
 * The plans worth discussing: concrete ones from the plan finder (with their reasons and squares), then the general ones
 * that are not already covered. Each item: {id, title, text?, how?, squares, arrows, source:'position'|'general'}.
 */
export function planMenu(fen, color, { max = 7 } = {}) {
  let found = [];
  try { found = planFor(fen, color, { max: 5 }); } catch (e) { found = []; }
  const out = [];
  for (const p of found) {
    // the plan finder may describe one piece twice ("bad bishop" and "worst piece"): keep the first
    if ((p.id === 'bad-bishop' || p.id === 'worst-piece') && out.some((q) => (q.id === 'bad-bishop' || q.id === 'worst-piece') && q.squares[0] === p.squares[0])) continue;
    out.push({ ...p, source: 'position' });
  }
  const covered = new Set(out.map((p) => familyOf(p.id)));
  for (const g of GENERAL_PLANS) {
    if (out.length >= max) break;
    if (covered.has(familyOf(g.id))) continue;
    if (g.id === 'castle' && !canStillCastle(fen, color)) continue;
    if (g.id === 'develop' && undeveloped(fen, color).length === 0) continue;
    out.push({ id: g.id, title: g.title, squares: [], arrows: [], source: 'general' });
  }
  return out.slice(0, max);
}
/** Plans that are really the same idea (so the menu does not list both "pawn storm" and "attack their king"). */
export function familyOf(id) {
  if (/attack-king|pawn-storm/.test(id)) return 'attack';
  if (/^file$|^double$|seventh|rooks/.test(id)) return 'rooks';
  if (/castle|king-centre/.test(id)) return 'castle';
  if (/defend|safety|prophylaxis/.test(id)) return 'defend';
  if (/trade/.test(id)) return 'trade';
  return id;
}
function canStillCastle(fen, color) { const c = fen.split(' ')[2] || '-'; return color === 'w' ? /[KQ]/.test(c) : /[kq]/.test(c); }
/** Minor pieces still on their starting squares. */
export function undeveloped(fen, color) {
  const ch = safe(fen); if (!ch) return [];
  const home = color === 'w' ? ['b1', 'g1', 'c1', 'f1'] : ['b8', 'g8', 'c8', 'f8'];
  return home.filter((s) => { const p = ch.get(s); return p && p.color === color && (p.type === 'n' || p.type === 'b'); });
}

/* ------------------------------------------------------------------ which moves carry out a plan? */

/**
 * Legal moves that serve `plan` (an item from planMenu). Ordered by how directly they serve it; at most `max`.
 * Empty when nothing on the board does it right now (the coach then says so instead of pretending).
 */
export function movesForPlan(fen, color, plan, { max = 10 } = {}) {
  const ch = safe(fen); if (!ch || ch.turn() !== color) return [];
  const moves = ch.moves({ verbose: true });
  const e = opp(color);
  const myK = kingSq(ch, color), theirK = kingSq(ch, e);
  const sq = plan.squares || [];
  const id = plan.id;
  const scored = [];
  const after = (m) => { const c2 = new Chess(fen); c2.move(m); return c2; };
  const attackersAfter = (m, target, by) => { try { return after(m).attackers(target, by).length; } catch (er) { return 0; } };
  const centre = ['c3', 'c4', 'c5', 'c6', 'd3', 'd4', 'd5', 'd6', 'e3', 'e4', 'e5', 'e6', 'f3', 'f4', 'f5', 'f6'];
  const undev = undeveloped(fen, color);

  for (const m of moves) {
    let s = 0;
    const isPawn = m.piece === 'p';
    const cap = m.captured ? VAL[m.captured] : 0;
    switch (familyOf(id) === 'attack' ? 'attack' : id) {
      case 'safety': {
        const target = sq[0];
        if (m.from === target) s = 6;
        else if (sq.slice(1).includes(m.to) && m.captured) s = 8;
        else if (target && attackersAfter(m, target, color) > ch.attackers(target, color).length) s = 4;
        break;
      }
      case 'castle': case 'king-centre':
        if (m.flags.includes('k') || m.flags.includes('q')) s = 10;
        else if ((m.piece === 'n' || m.piece === 'b') && undev.includes(m.from)) s = 4;
        else if (id === 'king-centre' && m.piece === 'r') s = 2;
        break;
      case 'defend-king': case 'defend':
        if (m.captured && sq.includes(m.to)) s = 8;
        else if (myK && m.piece !== 'k' && cheb(m.to, myK) <= 2 && !isPawn) s = 4;
        else if (m.piece === 'k' && id === 'defend') s = 2;
        else if (id === 'defend' && myK && m.piece !== 'p' && attackersAfter(m, m.to, e) === 0 && cheb(m.to, myK) <= 3) s = 1;
        break;
      case 'target-isolated': case 'target-backward': case 'target-doubled': {
        const t = sq[0]; if (!t) break;
        if (m.to === t && m.captured) s = 9;
        else if (sq[1] && m.to === sq[1]) s = 6;
        else if (attackersAfter(m, t, color) > ch.attackers(t, color).length) s = 5;
        break;
      }
      case 'worst-piece':
        if (m.from === sq[0]) s = (plan.route && (m.to === plan.route.to || m.to === plan.route.via)) ? 9 : 5;
        else if (isPawn && sq[0] && mobilityAfter(fen, m, sq[0], color) > mobility(fen, sq[0], color)) s = 6;
        break;
      case 'file': case 'double': case 'seventh': case 'rooks':
        if (m.piece === 'r') { s = 3; if (sq.length && sq.includes(m.to)) s = 9; else if (sq.length && sq.some((x) => x[0] === m.to[0])) s = 6; if (id === 'seventh' && relRank(color, m.to) === 6) s = 9; if (id === 'rooks' && m.from[0] !== m.to[0]) s = 4; }
        else if (id === 'rooks' && (m.flags.includes('k') || m.flags.includes('q'))) s = 5;
        else if (id === 'rooks' && (m.piece === 'n' || m.piece === 'b') && undev.includes(m.from)) s = 3;
        break;
      case 'outpost': case 'keep-outpost': case 'prophylaxis-outpost': {
        const t = sq[0]; if (!t) break;
        if (m.to === t) s = 9;
        else if (m.piece === 'n' && knightHop(m.to, t)) s = 6;
        else if (id !== 'outpost' && attackersAfter(m, t, color) > ch.attackers(t, color).length) s = 4;
        break;
      }
      case 'break': case 'prophylaxis-break':
        if (isPawn && m.from === sq[0] && m.to === sq[1]) s = 10;
        else if (sq[1] && attackersAfter(m, sq[1], color) > ch.attackers(sq[1], color).length) s = 4;
        break;
      case 'bad-bishop':
        if (m.from === sq[0]) s = 5;
        else if (isPawn && sq[0] && mobilityAfter(fen, m, sq[0], color) > mobility(fen, sq[0], color)) s = 6;
        else if (m.piece === 'b' || isPawn) s = 1;
        break;
      case 'bishop-pair': case 'their-bad-bishop':
        if (m.piece === 'b') s = 4; else if (isPawn) s = 2;
        break;
      case 'attack': {
        if (!theirK) break;
        const d = cheb(m.to, theirK), d0 = cheb(m.from, theirK);
        if (m.san.includes('+')) s = 6;
        if (m.captured && d <= 2) s = Math.max(s, 8);
        if (isPawn && Math.abs(fOf(m.from) - fOf(theirK)) <= 2 && !m.captured) s = Math.max(s, 5);
        else if (!isPawn && m.piece !== 'k' && d < d0 && d <= 3) s = Math.max(s, 5);
        else if (m.piece === 'r' && relRank(color, m.to) >= 2 && relRank(color, m.from) === 0 && relRank(color, m.to) <= 3) s = Math.max(s, 4); // rook lift
        break;
      }
      case 'kingside':
        if (isPawn && fOf(m.from) >= 5) s = 6; else if (!isPawn && m.piece !== 'k' && fOf(m.to) >= 5 && relRank(color, m.to) >= 2) s = 3;
        break;
      case 'queenside':
        if (isPawn && fOf(m.from) <= 2) s = 6; else if (!isPawn && m.piece !== 'k' && fOf(m.to) <= 2) s = 3;
        break;
      case 'center':
        if (isPawn && fOf(m.from) >= 2 && fOf(m.from) <= 5) s = (m.to[0] === 'd' || m.to[0] === 'e') ? 7 : 5;
        else if (!isPawn && m.piece !== 'k' && centre.includes(m.to)) s = 4;
        if (m.captured && centre.includes(m.to)) s = Math.max(s, 6);
        break;
      case 'develop':
        if ((m.piece === 'n' || m.piece === 'b') && undev.includes(m.from)) s = 8;
        else if (m.flags.includes('k') || m.flags.includes('q')) s = 7;
        else if (m.piece === 'q' && relRank(color, m.from) === 0 && relRank(color, m.to) <= 1) s = 3;
        else if (m.piece === 'r' && relRank(color, m.to) === 0) s = 3;
        break;
      case 'trade': case 'trade-down':
        if (m.captured && VAL[m.captured] >= VAL[m.piece] && m.piece !== 'p') s = 8;
        else if (m.captured && m.piece !== 'p') s = 5;
        else if (m.piece !== 'p' && m.piece !== 'k') {
          // offering a trade: an enemy piece of the same kind attacks the destination and it is defended
          const c2 = after(m);
          const offerers = c2.attackers(m.to, e).map((x) => c2.get(x)).filter((p) => p && p.type === m.piece);
          if (offerers.length && c2.attackers(m.to, color).length) s = 6;
        }
        break;
      case 'keep-tension':
        if (!m.captured && !isPawn) s = 3;
        break;
      case 'passer': case 'stop-passer': {
        const t = sq[0]; if (!t) break;
        if (m.from === t) s = 9;
        else if (sq[1] && m.to === sq[1]) s = 8;
        else if (m.piece === 'k' && cheb(m.to, t) < cheb(m.from, t)) s = 5;
        else if (m.piece === 'r' && m.to[0] === t[0]) s = 6;
        break;
      }
      case 'king-active':
        if (m.piece === 'k') { const dc = (x) => Math.max(Math.abs(fOf(x) - 3.5), Math.abs(rOf(x) - 3.5)); if (dc(m.to) < dc(m.from)) s = 7; }
        break;
      default: // improve / unknown: piece moves, worst first is not known here
        if (!isPawn && m.piece !== 'k') s = 2;
    }
    if (!s) continue;
    // never offer a move that simply drops the piece for nothing (the engine would say so anyway, but keep the list honest)
    if (!m.captured && m.piece !== 'p' && m.piece !== 'k') { const c2 = after(m); if (c2.attackers(m.to, e).length && !c2.attackers(m.to, color).length) s -= 3; }
    s += cap * 0.1;
    if (s > 0) scored.push({ uci: uciOf(m), san: m.san, s });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, max);
}
/** Number of moves the piece on `square` would have if `color` were to move. */
function mobility(fen, square, color) {
  const p = fen.split(' '); p[1] = color; p[3] = '-';
  const ch = safe(p.join(' ')); if (!ch) return 0;
  try { return ch.moves({ square }).length; } catch (e) { return 0; }
}
function mobilityAfter(fen, m, square, color) {
  const ch = safe(fen); if (!ch) return 0;
  try { ch.move(m); } catch (e) { return 0; }
  return mobility(ch.fen(), square, color);
}
function knightHop(a, b) { const df = Math.abs(fOf(a) - fOf(b)), dr = Math.abs(rOf(a) - rOf(b)); return (df === 1 && dr === 2) || (df === 2 && dr === 1); }

/* ------------------------------------------------------------------ reading what the player types */

const SAN_RE = /\b(O-O-O|O-O|0-0-0|0-0|[KQRBNkqrbn][a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBNqrbn])?[+#]?|[a-h]x[a-h][1-8](?:=?[QRBNqrbn])?[+#]?|[a-h][1-8](?:=?[QRBNqrbn])?[+#]?)/g;
const WORD_PIECE = { knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K', pawn: '' };

/** Every legal move mentioned in a piece of text, in order: SAN ("Nf5", "nf5", "exd5", "O-O") or words ("knight to f5", "push h4"). */
export function movesInText(text, fen) {
  const ch = safe(fen); if (!ch) return [];
  const legal = ch.moves({ verbose: true });
  const out = [];
  const push = (m) => { if (m && !out.some((x) => x.uci === uciOf(m))) out.push({ uci: uciOf(m), san: m.san }); };
  const t = String(text || '');
  // "knight to f5", "bishop takes c6", "rook on e1"
  for (const mm of t.matchAll(/\b(knight|bishop|rook|queen|king|pawn)s?\s+(?:to|on|takes|captures|x|into|onto|goes to)?\s*([a-h][1-8])\b/gi)) {
    const letter = WORD_PIECE[mm[1].toLowerCase()];
    const to = mm[2].toLowerCase();
    const c = legal.filter((m) => m.to === to && (letter ? m.piece === letter.toLowerCase() : m.piece === 'p'));
    if (c.length >= 1) push(c[0]);
  }
  for (const mm of t.matchAll(SAN_RE)) {
    let tok = mm[1].replace(/0/g, 'O').replace(/[+#]$/, '');
    // lower-case piece letters typed on phones ("nf5"): a pawn move never starts with n/r/q/k, and "b" is ambiguous (bxc6 vs Bc4)
    if (/^[nrqk][a-h]/.test(tok)) tok = tok[0].toUpperCase() + tok.slice(1);
    let m = legal.find((x) => x.san.replace(/[+#]$/, '') === tok);
    if (!m && /^b[a-h1-8]/.test(tok)) { const up = 'B' + tok.slice(1); m = legal.find((x) => x.san.replace(/[+#]$/, '') === up); }
    if (!m && /^[a-h][1-8]$/.test(tok)) {
      // a bare square: a pawn move there, else the only piece that can go there
      const to = legal.filter((x) => x.to === tok);
      m = to.find((x) => x.piece === 'p') || (to.length === 1 ? to[0] : null);
    }
    if (!m && /^[KQRBN]x?[a-h][1-8]/.test(tok)) { const to = tok.slice(-2); const pc = tok[0].toLowerCase(); const c = legal.filter((x) => x.to === to && x.piece === pc); if (c.length === 1) m = c[0]; }
    if (m) push(m);
  }
  return out;
}

/**
 * What did the player mean? Returns one of
 *   {type:'compare', moves:[a,b]}   "is Bd3 better than Re1?", "Nf5 or h4?"
 *   {type:'move', move, pushback}   "why not Nf5?", "what about h4", "I want to play Qb3" (pushback: "but…", "I still think…")
 *   {type:'threat'}                 "what does he want?", "any threats?"
 *   {type:'plan', planId}           "can I attack the king?", "should I trade queens?"
 *   {type:'illegal', token}       a move that is not legal here ("Nf5" when no knight reaches f5)
 *   {type:'plans'} {type:'best'} {type:'steps'} {type:'eval'} {type:'help'}
 */
export function parseTalk(text, fen) {
  const t = String(text || '').trim();
  if (!t) return { type: 'help' };
  const low = t.toLowerCase();
  if (/\b(hanging|en prise|undefended|loose pieces?|(is|are) my [a-z0-9 ]{1,20}safe|can i (take|capture|win) (anything|something|a piece)|anything to (take|capture)|free pieces?)\b/i.test(t)) return { type: 'safety' };
  if (/\b(why was (that|it)|what did i do wrong|was (that|it) (a )?(good|bad|mistake|blunder)|my last move)\b/i.test(t)) return { type: 'last' };
  const mv = movesInText(t, fen);
  const pushback = /\b(but|still|disagree|i think|i believe|no[,!.]|really\?|are you sure|not convinced|i prefer|isn'?t|doesn'?t|wouldn'?t|surely)\b/i.test(t);
  if (mv.length >= 2 && /\b(or|vs\.?|versus|better than|instead of|compared|than)\b/i.test(t)) return { type: 'compare', moves: mv.slice(0, 2) };
  if (mv.length >= 1) return { type: 'move', move: mv[0], pushback };
  const tok = (t.match(/\b([KQRBNkqrbn]x?[a-h][1-8]|O-O(?:-O)?)\b/) || [])[1];
  if (tok && !/^b[a-h][1-8]$/.test(tok)) return { type: 'illegal', token: /^b/.test(tok) ? tok : tok[0].toUpperCase() + tok.slice(1) };
  if (/\b(threat|threaten|what does (he|she|it|they|my opponent|the bot|black|white) want|their (idea|plan)|his (idea|plan)|her (idea|plan)|opponent'?s? (idea|plan)|danger|what is (he|she|it|they) doing|why did (he|she|it|they))\b/i.test(t)) return { type: 'threat' };
  if (/\b(eval|evaluation|who('?s| is) better|am i (winning|losing|better|worse)|score)\b/i.test(t)) return { type: 'eval' };
  for (const g of GENERAL_PLANS) if (g.words.test(t)) return { type: 'plan', planId: g.id, pushback };
  if (/\b(stuck|lost|no idea|don'?t know|what now|what next|help|step by step|walk me|how do i continue|what should i (do|think))\b/i.test(low)) return { type: 'steps' };
  if (/\b(plan|plans|idea|ideas|strategy|strategic)\b/i.test(low)) return { type: 'plans' };
  if (/\b(best|candidate|good move|which move|what move|recommend|suggest|what would you play|your move)\b/i.test(low)) return { type: 'best' };
  return { type: 'help' };
}

/* ------------------------------------------------------------------ verdicts */

/** How the coach feels about an idea that costs `loss` win-percentage points against the best move (from evalmath.effectiveLoss). */
export function verdict(loss) {
  if (loss <= 2.5) return { tone: 'agree', label: 'I agree', short: 'as good as my choice' };
  if (loss <= 6) return { tone: 'close', label: 'Playable', short: 'a little less accurate than my choice' };
  if (loss <= 14) return { tone: 'doubt', label: 'I have doubts', short: 'clearly weaker than my choice' };
  return { tone: 'disagree', label: 'I disagree', short: 'a real mistake' };
}

/** Readable evaluation from the player's side, e.g. "about equal", "you are better (+1.2)". e is White-pov {cp}|{mate}. */
export function evalWords(e, color) {
  if (!e) return 'unclear';
  if (e.mate != null) { const mine = (e.mate > 0) === (color === 'w'); return mine ? `you have a forced mate in ${Math.abs(e.mate)}` : `you are getting mated in ${Math.abs(e.mate)}`; }
  const v = (color === 'w' ? e.cp : -e.cp) / 100;
  const s = `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
  const a = Math.abs(v), who = v > 0 ? 'you' : 'they';
  if (a < 0.25) return `about equal (${s})`;
  if (a < 0.7) return `about level, ${who} have a small edge (${s})`;
  if (a < 1.5) return `${who} are better (${s})`;
  if (a < 3) return `${who} are clearly better (${s})`;
  return `${v > 0 ? 'you are winning' : 'you are in trouble'} (${s})`;
}

/** A FEN with the other side to move (for "what would they do if it were their turn?"). Null if that is illegal (side not to move in check). */
export function passFen(fen) {
  const p = fen.split(' ');
  p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-';
  const f = p.join(' ');
  const ch = safe(f);
  if (!ch) return null;
  // the side that just "passed" must not be giving check to the king that is now to move... and the mover must not be in check
  const before = safe(fen);
  if (!before || before.inCheck()) return null;
  return f;
}
