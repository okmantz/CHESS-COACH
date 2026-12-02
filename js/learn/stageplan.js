// Stage-aware plans for the opening trainer. Pure (no DOM): it only reads the board, so every sentence is true of the
// position it is shown for. This replaces fixed "plan" text that was written once per course and went stale — telling a player
// to push d3 when d3 was already on the board, or to develop a queen that had long since been traded.
//
//   stagePlan(fen, side) -> { stage, label, title, plan:[{text, squares}], watch:[{text, squares}] }
//
// `plan` is what `side` should do next (checklist while developing, then the positional plan from ideas.js);
// `watch` is the tactical picture: loose pieces, pins, the f7/f2 weak point and the opponent's threats.
import { Chess } from '../../vendor/chess.js';
import { analyzePosition, planFor, listSquares } from '../ideas.js';
import { hangingPieces, threatsAgainst } from '../insight.js';
import { nonPawnMaterial, boardMap } from '../themes.js';

const opp = (c) => (c === 'w' ? 'b' : 'w');
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const FILES = 'abcdefgh';
const HOME = { w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] } };
const piecesAt = (map, sqs, type, color) => sqs.filter((s) => map[s] && map[s].type === type && map[s].color === color);

/** 'opening' | 'middlegame' | 'queenless' | 'endgame' | 'over' */
export function stageOf(fenOrChess) {
  const ch = typeof fenOrChess === 'string' ? new Chess(fenOrChess) : fenOrChess;
  if (ch.isGameOver()) return { id: 'over', label: 'Game over' };
  const np = nonPawnMaterial(ch);
  if (np.total <= 26) return { id: 'endgame', label: 'Endgame' };
  if (np.queens === 0) return { id: 'queenless', label: 'Middlegame (queens off)' };
  const map = boardMap(ch);
  const full = +ch.fen().split(' ')[5] || 1;
  const rights = ch.fen().split(' ')[2];
  let pending = 0;
  for (const c of ['w', 'b']) {
    pending += piecesAt(map, HOME[c].n, 'n', c).length + piecesAt(map, HOME[c].b, 'b', c).length;
    if (c === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights)) pending += 1;
  }
  // still "the opening" while pieces are at home or a king can still castle, up to move 16
  if (full <= 16 && pending >= 2) return { id: 'opening', label: 'Opening' };
  return { id: 'middlegame', label: 'Middlegame' };
}

/** Castling status for one side, read from the board: {castled, rights:{k,q}, clear:{k,q}}. */
function castling(map, ch, color) {
  const rank = color === 'w' ? '1' : '8';
  const rights = ch.fen().split(' ')[2];
  const hasK = color === 'w' ? rights.includes('K') : rights.includes('k');
  const hasQ = color === 'w' ? rights.includes('Q') : rights.includes('q');
  const empty = (files) => files.every((f) => !map[f + rank]);
  const king = Object.keys(map).find((s) => map[s].type === 'k' && map[s].color === color);
  const castled = !!king && king[1] === rank && (king[0] === 'g' || king[0] === 'c' || king[0] === 'b') && !hasK && !hasQ;
  return { castled, king, rights: { k: hasK, q: hasQ }, clear: { k: empty(['f', 'g']), q: empty(['b', 'c', 'd']) }, rank };
}

const DIRS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]], q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] };
/** Pieces of `victim` pinned by an enemy slider: {pinned, behind, by, absolute}. */
function pinsAgainst(map, victim) {
  const out = [];
  for (const s in map) {
    const sl = map[s];
    if (sl.color === victim || !DIRS[sl.type]) continue;
    for (const [df, dr] of DIRS[sl.type]) {
      let f = FILES.indexOf(s[0]) + df, r = +s[1] + dr, first = null;
      while (f >= 0 && f < 8 && r >= 1 && r <= 8) {
        const sq = FILES[f] + r, p = map[sq];
        if (p) {
          if (!first) { if (p.color !== victim || p.type === 'k' || p.type === 'p') break; first = { sq, type: p.type }; }
          else { if (p.color === victim && (p.type === 'k' || VAL[p.type] > VAL[first.type])) out.push({ pinned: first, behind: { sq, type: p.type }, by: { sq: s, type: sl.type }, absolute: p.type === 'k' }); break; }
        }
        f += df; r += dr;
      }
    }
  }
  return out;
}

/** The f7/f2 weak point: only the king guards it and a piece of `attacker` already eyes it. */
function weakPoint(map, ch, attacker) {
  const target = attacker === 'w' ? 'f7' : 'f2';
  const p = map[target];
  if (!p || p.type !== 'p' || p.color === attacker) return null;
  const hit = ch.attackers(target, attacker).filter((s) => map[s].type !== 'p');
  if (!hit.length) return null;
  const defenders = ch.attackers(target, opp(attacker));
  if (!defenders.every((s) => map[s].type === 'k')) return null;
  return { target, by: hit };
}

/** Pawns of `color` that face an enemy pawn in a mutual capture threat: [{mine, theirs}]. */
function tension(map, color) {
  const out = [];
  const d = color === 'w' ? 1 : -1;
  for (const s in map) {
    const p = map[s];
    if (p.type !== 'p' || p.color !== color) continue;
    const f = FILES.indexOf(s[0]), r = +s[1];
    for (const df of [-1, 1]) {
      const tf = f + df, tr = r + d;
      if (tf < 0 || tf > 7 || tr < 1 || tr > 8) continue;
      const t = FILES[tf] + tr, q = map[t];
      if (q && q.type === 'p' && q.color !== color) out.push({ mine: s, theirs: t });
    }
  }
  return out;
}

const centreFiles = ['d', 'e'];
const relRank = (color, sq) => (color === 'w' ? +sq[1] : 9 - +sq[1]);

function openingChecklist(A, ch, map, side) {
  const items = [];
  const me = A.side[side];
  const cs = castling(map, ch, side);
  const home = [...piecesAt(map, HOME[side].n, 'n', side).map((s) => ({ s, t: 'knight' })), ...piecesAt(map, HOME[side].b, 'b', side).map((s) => ({ s, t: 'bishop' }))];
  // 1) king safety
  if (!cs.castled && (cs.rights.k || cs.rights.q)) {
    if (cs.rights.k && cs.clear.k) items.push({ id: 'castle', priority: 92, head: 'Castle kingside', text: 'The squares between your king and rook are clear, so the king can be safe in one move.', squares: [cs.king] });
    else if (cs.rights.q && cs.clear.q && !cs.rights.k) items.push({ id: 'castle', priority: 90, head: 'Castle queenside', text: 'The squares are clear and the rook lands on the d-file.', squares: [cs.king] });
    else {
      const blockers = ['f', 'g'].map((f) => f + cs.rank).filter((s) => map[s]);
      if (cs.rights.k && blockers.length) items.push({ id: 'castle', priority: 88, head: 'Get ready to castle', text: `Move the ${blockers.map((s) => `${NAME[map[s].type]} on ${s}`).join(' and the ')} out of the way so you can castle kingside.`, squares: blockers });
    }
  } else if (!cs.castled && !cs.rights.k && !cs.rights.q && A.queens > 0) {
    items.push({ id: 'king-centre', priority: 84, head: 'Your king cannot castle any more', text: 'Keep the centre closed, connect your rooks and avoid opening files near the king.', squares: cs.king ? [cs.king] : [] });
  }
  // 2) development: name the pieces that are still at home
  if (home.length) items.push({ id: 'develop', priority: 86, head: 'Finish development', text: `The ${home.slice(0, 3).map((x) => `${x.t} on ${x.s}`).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${home.length > 1 ? 'are' : 'is'} still at home.`, squares: home.map((x) => x.s) });
  // 3) rooks, once the minor pieces are out
  if (!home.length && me.rooks.count === 2 && !me.rooks.connected) {
    const files = Object.entries(me.pawns.fileState).filter(([, v]) => v === 'open' || v === 'semi').map(([f]) => f);
    items.push({ id: 'rooks', priority: 70, head: 'Connect the rooks', text: files.length ? `Then put them on the ${files.length > 1 ? `${files.slice(0, 2).join('- or ')}-files` : `${files[0]}-file`}, where no pawn of yours blocks them.` : 'Then look for the file where the first pawn exchange will open lines.', squares: [] });
  }
  // 4) the centre
  const centre = Object.keys(map).filter((s) => map[s].type === 'p' && map[s].color === side && centreFiles.includes(s[0]) && relRank(side, s) >= 4);
  const tens = tension(map, side).filter((t) => centreFiles.includes(t.mine[0]) || centreFiles.includes(t.theirs[0]));
  if (tens.length) {
    const t = tens[0];
    items.push({ id: 'tension', priority: 66, head: 'Resolve the pawn tension', text: `Your pawn on ${t.mine} and their pawn on ${t.theirs} attack each other: decide whether to capture, push or support before the opponent chooses for you.`, squares: [t.mine, t.theirs] });
  } else if (!centre.length && !home.length) {
    items.push({ id: 'centre', priority: 55, head: 'Claim the centre', text: 'You have no pawn on d4/e4 (or d5/e5) yet: a central pawn break would give your pieces room.', squares: [] });
  }
  return items;
}

function tacticalWatch(fen, ch, map, side) {
  const e = opp(side);
  const out = [];
  const nm = (t) => NAME[t] || 'piece';
  for (const h of hangingPieces(fen, side).slice(0, 2)) out.push({ priority: 100, text: `Your ${nm(h.type)} on ${h.square} can be won${h.undefended ? ': nothing protects it.' : ' in the exchanges that follow.'}`, squares: [h.square, ...h.attackers] });
  for (const h of hangingPieces(fen, e).slice(0, 2)) out.push({ priority: 90, text: `Their ${nm(h.type)} on ${h.square} is loose: you can win it.`, squares: [h.square, ...h.attackers] });
  for (const p of pinsAgainst(map, side).slice(0, 2)) out.push({ priority: 80, text: `Your ${nm(p.pinned.type)} on ${p.pinned.sq} is pinned to your ${nm(p.behind.type)} on ${p.behind.sq} by their ${nm(p.by.type)} on ${p.by.sq}${p.absolute ? ' and cannot move' : ': moving it loses the piece behind it'}.`, squares: [p.pinned.sq, p.behind.sq, p.by.sq] });
  for (const p of pinsAgainst(map, e).slice(0, 1)) out.push({ priority: 70, text: `Their ${nm(p.pinned.type)} on ${p.pinned.sq} is pinned to their ${nm(p.behind.type)} on ${p.behind.sq} by your ${nm(p.by.type)} on ${p.by.sq}: pile on it.`, squares: [p.pinned.sq, p.behind.sq, p.by.sq] });
  const mine = weakPoint(map, ch, side), theirs = weakPoint(map, ch, e);
  if (mine) out.push({ priority: 75, text: `${mine.target} is guarded only by their king while your ${nm(map[mine.by[0]].type)} eyes it: look for a sacrifice there.`, squares: [mine.target, ...mine.by] });
  if (theirs) out.push({ priority: 74, text: `Your ${theirs.target} pawn is guarded only by the king and their ${nm(map[theirs.by[0]].type)} eyes it: do not let a sacrifice land on ${theirs.target}.`, squares: [theirs.target, ...theirs.by] });
  try {
    for (const t of threatsAgainst(fen, side, { limit: 3 })) { if (!['mate', 'material', 'fork'].includes(t.kind)) continue; out.push({ priority: t.severity || 50, text: `Their ${t.text}`, squares: t.squares || [] }); }
  } catch (err) { /* position without a legal continuation */ }
  const seen = new Set();
  return out.sort((a, b) => b.priority - a.priority).filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true))).slice(0, 3);
}

/**
 * The plan and tactical picture for `side` in `fen`.
 * @param {string} fen
 * @param {'w'|'b'} side  whose plan to describe (usually the learner)
 */
export function stagePlan(fen, side, { max = 3 } = {}) {
  const ch = new Chess(fen);
  const stage = stageOf(ch);
  if (stage.id === 'over') return { stage: stage.id, label: stage.label, title: stage.label, plan: [], watch: [] };
  const A = analyzePosition(ch);
  const map = A.map;
  let items = [];
  if (stage.id === 'opening') items.push(...openingChecklist(A, ch, map, side));
  // the positional plan from the ideas engine (its castle / king-centre items duplicate the checklist in the opening)
  let pos = [];
  try { pos = planFor(A, side, { max: 6 }); } catch (err) { pos = []; }
  const homeLeft = piecesAt(map, HOME[side].n, 'n', side).length + piecesAt(map, HOME[side].b, 'b', side).length > 0;
  pos = pos.filter((p) => !(stage.id === 'opening' && (p.id === 'castle' || p.id === 'king-centre' || (homeLeft && (p.id === 'worst-piece' || p.id === 'bad-bishop')))));
  if (stage.id === 'queenless' && A.side[side].king.square) items.push({ id: 'king-queenless', priority: 59, head: 'Queens are off: the king can step up', text: 'With no queens the king is far safer; bring it toward the centre once the rooks are active.', squares: [A.side[side].king.square] });
  const firstSentences = (t, n = 2) => ((t.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+/g) || [t]).slice(0, n).join('').replace(/\s+/g, ' ').trim());
  items.push(...pos.map((p) => ({ id: p.id, priority: p.priority, head: p.title, text: firstSentences(p.text), squares: p.squares || [] })));
  if (items.some((x) => x.id !== 'improve')) items = items.filter((x) => x.id !== 'improve');
  const seen = new Set();
  const plan = items.sort((a, b) => b.priority - a.priority).filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))).slice(0, max)
    .map((x) => ({ id: x.id, head: x.head, text: x.text, squares: x.squares }));
  const watch = tacticalWatch(fen, ch, map, side).map((x) => ({ text: x.text, squares: x.squares }));
  const title = stage.id === 'opening' ? 'Opening: develop, castle, fight for the centre' : stage.id === 'middlegame' ? 'Middlegame: find the plan' : stage.id === 'queenless' ? 'Queens are off: the middlegame is about activity and structure' : 'Endgame: activate the king, create a passed pawn';
  return { stage: stage.id, label: stage.label, title, plan, watch };
}

/** One readable block of text (for chat bubbles and the "play it out" hand-off). */
export function stageText(sp) {
  if (!sp || sp.stage === 'over') return '';
  const lines = [`${sp.label}.`];
  if (sp.plan.length) lines.push(`Plan: ${sp.plan.map((p) => `${p.head}${/[.!?]$/.test(p.head) ? '' : '.'} ${p.text}`).join(' ')}`);
  if (sp.watch.length) lines.push(`Watch: ${sp.watch.map((p) => p.text).join(' ')}`);
  return lines.join(' ');
}

/** "Where it ends: about equal for Black (+0.2)." extracted from a generated line plan (the rest of that text is a static chapter note). */
export function outcomeOf(plan) {
  if (!plan) return '';
  const m = /^Where it ends: .*?\)\./.exec(plan);
  return m ? m[0] : '';
}
