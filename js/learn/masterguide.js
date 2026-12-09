// The coach behind "Guess the move" in the grandmaster section. Everything here is derived from the board (no engine needed),
// so it works instantly on every move of every game:
//   briefing(fen, color, master)      what is going on and what to look for BEFORE you move
//   hintLadder(fen, uci, master, ...) four steps of help, from a nudge to the answer
//   explainReveal(fen, uci, master)   why the master's move is good, in plain words, with squares to show
//   explainWrong(fen, uci, expected, master)  why YOUR move is not the one, and what it misses
//   explainReply(fen, uci)            what the opponent's move did (for the moves played between your turns)
import { Chess } from '../../vendor/chess.js';
import { planFor, positionScan, moveIdeas, analyzePosition } from '../ideas.js';
import { moveInsight, narrateInsight, threatsAgainst } from '../insight.js';
import { checkMove } from '../masterrules.js';
import { temptingMoves } from '../explain.js';
import { moveOverlay } from '../visual.js';
import { uciOf } from '../chessutil.js';
import { see } from '../see.js';

const opp = (c) => (c === 'w' ? 'b' : 'w');
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const last = (m) => m.name.split(' ').pop();
const sentence = (t) => { t = String(t || '').trim(); return t && !/[.!?]$/.test(t) ? `${t}.` : t; };
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
// stock sentences the tactical narrator falls back on when a move has no tactic: useless as an explanation
const GENERIC = /^(an? )?(pawn|knight|bishop|rook|queen|king) move to |cannot go back|check which squares it leaves behind|^a quiet move/i;
const safe = (fn, d) => { try { const r = fn(); return r == null ? d : r; } catch (e) { return d; } };
const san = (fen, uci) => safe(() => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san, uci);

/** Which master rule is most relevant for this move: the one that said "yes", else the first that applied. */
function rulesFor(fen, uci, master) {
  const res = safe(() => checkMove(fen, uci, master.rules.map((r) => r.check)), []);
  return res.filter((x) => x.status).map((x) => ({ ...x, label: (master.rules.find((r) => r.check === x.id) || {}).label || x.id }));
}

/* ------------------------------------------------------------------ before you move */

/**
 * A short, concrete read of the position for the side to move: danger first, then the best targets, then the plan.
 * @returns {{headline:string, lines:{tone:'bad'|'good'|'info', text:string, squares:string[]}[], squares:string[]}}
 */
export function briefing(fen, color, master) {
  const lines = [];
  const threats = safe(() => threatsAgainst(fen, color, { limit: 2 }), []);
  const check = safe(() => new Chess(fen).inCheck(), false);
  if (check) lines.push({ tone: 'bad', text: 'You are in check, so the move must deal with that first.', squares: [] });
  for (const t of threats.filter((x) => x.kind !== 'check')) lines.push({ tone: 'bad', text: `Watch out: ${t.text}`, squares: t.squares || [] });
  // material on offer for the side to move: pieces that can be taken with a gain
  const gains = safe(() => {
    const c = new Chess(fen);
    if (c.turn() !== color) return [];
    const seen = new Set();
    return c.moves({ verbose: true }).filter((x) => x.captured && !seen.has(x.to) && seen.add(x.to))
      .map((x) => ({ x, g: see(fen, x.to, color, { from: x.from }) })).filter((o) => o.g >= 1).sort((a, b) => b.g - a.g).slice(0, 1);
  }, []);
  for (const o of gains) lines.push({ tone: 'good', text: `A chance: you can win material by taking the ${NAME[o.x.captured]} on ${o.x.to}. Check it before anything else.`, squares: [o.x.from, o.x.to] });
  const plan = safe(() => planFor(fen, color, { max: 4 }), []);
  for (const p of plan.slice(0, 2)) lines.push({ tone: 'info', text: sentence(`${p.title}: ${p.text}`), squares: p.squares || [] });
  const scan = safe(() => positionScan(fen, color), null);
  if (scan) {
    const goodTheirs = scan.theirs.find((x) => x.tone === 'bad');
    if (goodTheirs) lines.push({ tone: 'good', text: cap(sentence(`A target: ${goodTheirs.text}`)), squares: goodTheirs.squares || [] });
    const myBad = scan.mine.find((x) => x.tone === 'bad');
    if (myBad) lines.push({ tone: 'bad', text: cap(sentence(`Your weakness: ${myBad.text}`)), squares: myBad.squares || [] });
  }
  const phase = scan ? scan.phase : 'middlegame';
  const rule = master.rules[0];
  const headline = gains.length ? 'There is material on offer — look at the captures.' : threats.length || check ? 'Safety first — then the plan.'
    : phase === 'opening' ? 'Opening: finish development and fight for the centre.'
      : phase === 'endgame' ? 'Endgame: activate your king and make a passed pawn.'
        : `Ask what ${last(master)} would ask: ${rule ? rule.label.toLowerCase() : 'what improves my worst piece?'}`;
  const squares = [...new Set(lines.flatMap((l) => l.squares))].slice(0, 6);
  return { headline, lines: lines.slice(0, 5), squares };
}

/* ------------------------------------------------------------------ the hint ladder */

/**
 * Four levels of help for the move the master played. Each level gives away a bit more; the last one is the answer.
 * @returns {{level:number, title:string, text:string, squares:string[], moves?:{uci:string,san:string}[]}[]}
 */
export function hintLadder(fen, uci, master, { later = [] } = {}) {
  const from = uci.slice(0, 2), to = uci.slice(2, 4);
  const ch = new Chess(fen);
  const piece = ch.get(from);
  const ideas = safe(() => moveIdeas(fen, uci, { max: 2 }), []);
  const ins = safe(() => moveInsight(fen, uci), null);
  const rules = rulesFor(fen, uci, master).filter((x) => x.status === 'yes');
  const theme = rules[0] ? `${rules[0].label}` : null;
  const tactical = ins && ins.themes && ins.themes.length;

  // 1: what kind of move is it
  let kind;
  if (ins && ins.themes && ins.themes.includes('mate')) kind = 'A forcing move: look at the enemy king and at checks.';
  else if (ins && ins.captured) kind = 'This is a capture or an exchange. Count what each side can take.';
  else if (tactical) kind = 'There is a tactic here. Look for forks, pins and loose pieces.';
  else if (ins && ins.themes && ins.themes.includes('castle')) kind = 'A king-safety move: your king is not safe where it stands.';
  else if (ideas[0]) kind = `A quiet, positional move. Think about: ${theme ? theme.toLowerCase() : ideas[0].kind || 'improving a piece'}.`;
  else kind = `A quiet move. Ask what ${last(master)} always asks: ${theme ? theme.toLowerCase() : 'which of my pieces is doing the least?'}`;
  const steps = [{ level: 1, title: 'What to look for', text: kind, squares: [] }];

  // 2: which piece
  steps.push({ level: 2, title: 'Which piece', text: `Move the ${NAME[piece.type]} on ${from}.`, squares: [from] });

  // 3: a shortlist of three
  const tempt = safe(() => temptingMoves(fen, uci, { later, max: 2 }), []);
  const pool = [{ uci, san: san(fen, uci) }, ...tempt.map((t) => ({ uci: t.uci, san: t.san }))];
  const list = pool.slice(0, 3).sort((a, b) => a.san.localeCompare(b.san));
  steps.push({ level: 3, title: 'Narrowed down', text: `It is one of these ${list.length}: ${list.map((x) => x.san).join(', ')}. Which one does the job?`, squares: [from], moves: list });

  // 4: the answer
  steps.push({ level: 4, title: 'The move', text: `${last(master)} played ${san(fen, uci)}.`, squares: [from, to] });
  return steps;
}

/** A plain-words point for quiet moves: what squares the piece now controls and what it takes away from the opponent. */
function spaceNote(fen, uci) {
  const c = new Chess(fen);
  const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const them = opp(mv.color);
  const reach = [];
  const probe = new Chess(c.fen());
  for (const f of 'abcdefgh') for (const r of '12345678') {
    const q = f + r, occ = probe.get(q);
    if (occ && occ.color === mv.color) continue;
    if (probe.attackers(q, mv.color).includes(mv.to)) reach.push(q);
  }
  const forward = reach.filter((q) => (mv.color === 'w' ? +q[1] >= 4 : +q[1] <= 5));
  const key = (forward.length ? forward : reach).slice(0, 2);
  if (mv.piece === 'p') {
    return key.length ? `The pawn gains space: it now controls ${key.join(' and ')}, squares the opponent's pieces can no longer use comfortably.` : 'The pawn advances to gain space and restrict the opponent.';
  }
  if (!key.length) return '';
  return `The ${NAME[mv.piece]} lands on a more active square, where it eyes ${key.join(' and ')}.`;
}

/* ------------------------------------------------------------------ after the answer */

function ownerRule(fen, uci, master) {
  const r = rulesFor(fen, uci, master);
  return { yes: r.filter((x) => x.status === 'yes'), no: r.filter((x) => x.status === 'no') };
}

/**
 * Why the master's move is good.
 * @param extra { engineLine?: string }  optional engine sentence from the caller (best move/eval)
 * @returns {{headline:string, points:{kind:string,text:string}[], overlay:object|null, squares:string[], rules:object[]}}
 */
export function explainReveal(fen, uci, master, { engineLine = '' } = {}) {
  const ins = safe(() => moveInsight(fen, uci), null);
  const sn = san(fen, uci);
  const points = [];
  const seen = new Set();
  const add = (kind, text) => { const t = sentence(text); const k = t.toLowerCase().replace(/[^a-z0-9]/g, ''); if (t && !seen.has(k)) { seen.add(k); points.push({ kind, text: t }); } };

  // 1) what it does tactically
  if (ins) for (const t of narrateInsight(ins, { max: 3, mine: false }).filter((x) => !GENERIC.test(x.trim()))) add('tactic', t);
  // 2) the positional point: what changed for the mover
  const ideas = safe(() => moveIdeas(fen, uci, { max: 3 }), []);
  for (const i of ideas.filter((x) => x.weight >= 1).slice(0, 2)) add('idea', i.text);
  // 3) which threat it answers
  const mover = safe(() => new Chess(fen).turn(), 'w');
  const before = safe(() => threatsAgainst(fen, mover, { limit: 2 }).filter((t) => t.kind !== 'check'), []);
  const after = safe(() => { const c = new Chess(fen); c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return threatsAgainst(c.fen(), mover, { limit: 2 }).filter((t) => t.kind !== 'check'); }, []);
  if (before.length && !after.length) add('threat', `It also answers the threat: ${before[0].text}`);
  // 4) the master's rule it follows
  const { yes } = ownerRule(fen, uci, master);
  for (const r of yes.slice(0, 2)) add('rule', `${last(master)}'s rule “${r.label}”: ${r.text}`);
  // 5) what to expect next
  const opts = safe(() => moveInsight(fen, uci), null);
  if (opts && opts.threatensMate) add('next', 'It threatens checkmate next move.');
  if (engineLine) add('engine', engineLine);
  if (points.every((x) => x.kind === 'rule' || x.kind === 'engine')) {
    const q = safe(() => spaceNote(fen, uci), '');
    if (q) points.unshift({ kind: 'idea', text: q });
  }
  if (!points.length) add('idea', `A solid move: the ${NAME[(ins && ins.piece) || 'p'] || 'piece'} goes to a better square without leaving anything hanging.`);
  const overlay = safe(() => moveOverlay(fen, uci, { when: 'after' }), null);
  const headline = (ins && ins.themes && ins.themes.includes('mate')) ? 'A forcing blow.'
    : ins && ins.captured ? 'A capture with a point.'
      : ideas[0] ? cap(ideas[0].text.split('.')[0]) + '.' : `${last(master)}'s idea`;
  return { headline, san: sn, points: points.slice(0, 5), overlay, squares: [uci.slice(0, 2), uci.slice(2, 4)], rules: yes };
}

/**
 * Why `uci` (the player's guess) is not the master's move. Honest about the guess: if it is fine, says so.
 * @returns {{text:string, points:string[], squares:string[]}}
 */
export function explainWrong(fen, uci, expectedUci, master) {
  const mine = san(fen, uci), want = san(fen, expectedUci);
  const points = [];
  const ins = safe(() => moveInsight(fen, uci), null);
  const bad = ownerRule(fen, uci, master).no[0];
  const mover = safe(() => new Chess(fen).turn(), 'w');
  if (ins && ins.safe === false) points.push(`${mine} leaves the ${NAME[ins.piece] || 'piece'} on ${ins.to} to be taken.`);
  const before = safe(() => threatsAgainst(fen, mover, { limit: 2 }).filter((t) => t.kind !== 'check'), []);
  const after = safe(() => { const c = new Chess(fen); c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return threatsAgainst(c.fen(), mover, { limit: 2 }).filter((t) => t.kind !== 'check'); }, []);
  if (before.length && after.length) points.push(`It does not deal with the threat: ${before[0].text}`);
  if (bad) points.push(`${last(master)}'s rule “${(master.rules.find((r) => r.check === bad.id) || {}).label}”: ${bad.text}`);
  const goodIdea = safe(() => moveIdeas(fen, uci, { max: 1 }), [])[0];
  if (goodIdea && goodIdea.weight >= 3 && !points.length) points.push(`${mine} is a reasonable idea (${goodIdea.text.replace(/\.$/, '').toLowerCase()}), but the game move does more.`);
  const wantIns = safe(() => moveInsight(fen, expectedUci), null);
  const wantTac = wantIns ? narrateInsight(wantIns, { max: 2, mine: false }).filter((x) => !GENERIC.test(x.trim()))[0] : '';
  const wantIdea = safe(() => moveIdeas(fen, expectedUci, { max: 1 }), [])[0];
  if (wantTac) points.push(`The game move ${want} is stronger: ${wantTac.replace(/^It /, 'it ').replace(/\.$/, '')}.`);
  else if (wantIdea && wantIdea.weight >= 2) points.push(`The game move does something more useful: ${wantIdea.text.replace(/\.$/, '').replace(/^It /, 'it ')}.`);
  if (!points.length) points.push(`${mine} is not wrong in itself, but it misses what ${want} achieves.`);
  return { text: `Not ${mine}.`, points: points.slice(0, 3).map(sentence), squares: [uci.slice(0, 2), uci.slice(2, 4)] };
}

/** What the opponent's move did, and what it now threatens (for the moves played between your turns). */
export function explainReply(fen, uci) {
  const ins = safe(() => moveInsight(fen, uci), null);
  if (!ins) return '';
  const mover = safe(() => new Chess(fen).turn(), 'w');
  const sn = san(fen, uci);
  const parts = narrateInsight(ins, { max: 2, mine: false }).filter((x) => !GENERIC.test(x.trim())).slice(0, 1);
  const idea = safe(() => moveIdeas(fen, uci, { max: 1 }), [])[0];
  const c = safe(() => { const x = new Chess(fen); x.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return x; }, null);
  const th = c ? safe(() => threatsAgainst(c.fen(), opp(mover), { limit: 1 }).filter((t) => t.kind !== 'check'), []) : [];
  const said = [...parts.slice(0, 1), ...(idea && idea.weight >= 1 && !parts.length ? [idea.text] : [])];
  const text = `${said.map(sentence).join(' ')}${th.length ? ` Now: ${th[0].text}` : ''}`.trim();
  return text ? `${sn}. ${text}` : `${sn}.`;
}
