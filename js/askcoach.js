// "Ask the coach": a question box for any board screen (opening lessons, concept lessons, drills). Type what you are wondering —
//   "why Rfc8 instead of Rac8?"   "why not Nf5?"   "why this move?"   "what is the plan?"   "what does he threaten?"
// — and get an answer built from the board (js/explaindiff.js) and checked by Stockfish, with the lines playable on the board.
// The host screen supplies the positions it is showing; this module owns parsing, engine calls and the answer cards.
import { Chess } from '../vendor/chess.js';
import { h, icon } from './ui.js';
import { parseTalk, movesInText, verdict, evalWords } from './talklogic.js';
import { effectiveLoss } from './evalmath.js';
import { pvToSan, sanOf } from './coach.js';
import { moveInsight, narrateInsight, threatsAgainst } from './insight.js';
import { whyShort, planFor } from './ideas.js';
import { compareMoves, moveFacts, rivalsOf, dutyLine } from './explaindiff.js';
import { replayPv } from './pvutil.js';
import { checkSquare, engineSafe } from './chessutil.js';
import { moveIdea, ideaSentences, pawnIdeas, freeCaptures, whyNotTake, whyNotTakeText } from './moveidea.js';
import { judgeMoves, judgeWords, GRADE_WORDS } from './deepjudge.js';
import { parseReply, analyzeReply, replyText, replyOptionsFor, capturesOn, play } from './replies.js';

const QUICK = { depth: 16, movetime: 1800 };
const DEEP = { depth: 19, movetime: 3500 };
const uciOfSan = (fen, san) => { try { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion || ''); } catch (e) { return null; } };
const moveBetween = (from, to) => { try { for (const m of new Chess(from).moves({ verbose: true })) { const c = new Chess(from); c.move(m); if (c.fen().split(' ').slice(0, 2).join() === to.split(' ').slice(0, 2).join()) return m.from + m.to + (m.promotion || ''); } } catch (e) { /* ignore */ } return null; };
const sideName = (c) => (c === 'w' ? 'White' : 'Black');
const evalShort = (e, color) => { if (!e) return '?'; if (e.mate != null) return ((e.mate > 0) === (color === 'w') ? '#' : '-#') + Math.abs(e.mate); const v = (color === 'w' ? e.cp : -e.cp) / 100; return (v > 0 ? '+' : '') + v.toFixed(1); };
const ul = (items) => (items && items.length ? h('ul', items.map((t) => h('li', t))) : null);

/**
 * @param o.ctx        app context (ctx.engine())
 * @param o.board      the Board the host is showing
 * @param o.getFens    () => FEN[]   positions to read moves against, most relevant first (e.g. before the next book move, then now)
 * @param o.getBook    () => {fen, uci, san}[]   the course's own moves at those positions (optional)
 * @param o.title      heading text
 */
export function askCoach(o) {
  const { ctx, board } = o;
  let alive = true, busy = false, saved = null;
  let focus = null, focusAt = null;   // the move we are talking about {fen, uci, pv}, and the position it was asked in
  const setFocus = (f) => { focus = f; focusAt = (o.getFens() || [])[0] || null; };
  const learner = () => (o.getSide ? o.getSide() : null);
  const engine = () => ctx.engine();
  const input = h('input', { type: 'text', placeholder: 'Ask anything: "why can\'t they take it?", "what if they play Nxe4?"', 'aria-label': 'Ask the coach', enterkeyhint: 'send', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const chips = h('div.askcoach-chips');
  const log = h('div.askcoach-log');
  const back = h('button.btn.small.hidden', { type: 'button', onclick: () => restore() }, icon('undo', 14), 'Back to the position');
  const form = h('form.askcoach-form', { onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (t) { input.value = ''; ask(t); } } }, input, h('button.btn.primary.small', { type: 'submit', 'aria-label': 'Ask' }, icon('arrowRight', 16)));
  const el = h('div.askcoach', h('div.askcoach-head', icon('graduation', 18), o.title || 'Ask the coach'), form, chips, back, log);

  /* ------------------------------------------------------------ board preview of a line */
  function preview(fen, pv, upto) {
    if (!saved) saved = { fen: board.fen, lastMove: board.lastMove, check: board.checkSq, interactive: board.o.interactive, arrows: board.arrows, marks: board.marks };
    const { chess, last } = replayPv(fen, pv, upto);
    board.setInteractive(false); board.clearOverlays();
    board.setPosition(chess.fen(), { lastMove: last ? { from: last.from, to: last.to } : null, animate: false, check: checkSquare(chess) });
    back.classList.remove('hidden');
  }
  function restore() {
    if (!saved) return;
    board.setPosition(saved.fen, { lastMove: saved.lastMove, check: saved.check, animate: false });
    board.setArrows(saved.arrows || []); board.setMarks(saved.marks || {});
    board.setInteractive(saved.interactive); saved = null; back.classList.add('hidden');
  }
  const lineBtn = (label, fen, pv) => (pv && pv.length > 1 ? h('button.btn.small', { type: 'button', onclick: () => preview(fen, pv, pv.length - 1) }, icon('eye', 14), label) : null);

  /* ------------------------------------------------------------ answers */
  const push = (q, ...kids) => { const a = h('div.ac-a', ...kids.filter(Boolean)); log.prepend(a); if (q) log.prepend(h('div.ac-q', q)); if (a.scrollIntoView && !(window.matchMedia && matchMedia('(max-width: 700px)').matches)) a.scrollIntoView({ block: 'nearest' }); return a; };
  const waiting = (q, text) => push(q, h('div.ac-wait', icon('cpu', 14), ' ', text));
  const replace = (node, ...kids) => { node.replaceChildren(...kids.filter(Boolean)); };

  async function go(fen, opts) { const e = await engine(); return e.go({ fen, ...opts }); }

  /** Two moves, side by side: the board facts, the engine's numbers and the line that follows each. */
  async function compare(q, fen, a, b) {
    const sa = sanOf(fen, a), sb = sanOf(fen, b);
    const node = waiting(q, `Comparing ${sa} and ${sb}…`);
    const color = fen.split(' ')[1];
    let r;
    try {
      if (!engineSafe(fen)) throw new Error('unsafe');
      const rows = await judgeMoves(await engine(), fen, [a, b]);
      r = { lines: rows.filter((x) => x.uci === a || x.uci === b).map((x) => ({ pv: x.pv, white: x.eval, gap: x.gap })) };
    } catch (e) { r = null; }
    if (!alive) return;
    const facts = compareMoves(fen, a, b);
    setFocus({ fen, uci: a, pv: (r && (r.lines.find((l) => l && l.pv[0] === a) || {}).pv) || [a] });
    const ls = r ? r.lines.filter(Boolean) : [];
    const la = ls.find((l) => l.pv[0] === a), lb = ls.find((l) => l.pv[0] === b);
    let bestUci = null, loss = null;
    if (la && lb) { bestUci = ls[0].pv[0]; const W = bestUci === a ? la : lb, Lo = bestUci === a ? lb : la; loss = effectiveLoss(W.white, Lo.white, color).loss; }
    const close = loss != null && loss <= 2.8 && Math.abs((ls[0].white.cp ?? 0) - (ls[1].white.cp ?? 0)) <= 30;
    const col = (m, l, facts1) => {
      const isBest = bestUci === m.uci;
      return h('div', { class: isBest && !close ? 'pick' : '' },
        h('b', `${m.san}${l ? ` (${evalShort(l.white, color)})` : ''}`),
        facts1.gains.length ? h('div.xs', h('span.muted', 'Does: '), facts1.gains.join('; ') + '.') : null,
        facts1.costs.length ? h('div.xs', h('span.muted', 'Costs: '), facts1.costs.join('; ') + '.') : null,
        facts1.keeps.length ? h('div.xs', h('span.muted', 'Leaves: '), facts1.keeps.join('; ') + '.') : null,
        l && l.pv[1] ? h('div.xs', h('span.muted', 'Their best answer: '), replyNote(fen, m.uci, l.pv[1])) : null,
        l && l.pv.length > 1 ? h('div.xs.mt-s', h('span.muted', 'Line: '), pvToSan(fen, l.pv, 6)) : null);
    };
    if (!facts) { replace(node, h('p', 'I could not set those two moves side by side. Try asking about one of them.')); return; }
    const winner = bestUci ? (bestUci === a ? facts.a : facts.b) : null, loser = bestUci ? (bestUci === a ? facts.b : facts.a) : null;
    const wLine = bestUci === a ? la : lb, lLine = bestUci === a ? lb : la;
    const lines = [];
    // the bottom line, in words
    let bottom;
    if (!r || !la || !lb) bottom = 'The engine is not available right now, so this comparison is from the board only.';
    else if (close) bottom = facts.sameTarget ? `The engine sees no difference (${evalShort(wLine.white, color)} either way), so choose by the rule above: keep the piece that has the jobs, move the one that does not.` : `Both are good: the engine rates ${winner.san} (${evalShort(wLine.white, color)}) and ${loser.san} (${evalShort(lLine.white, color)}) about the same. Pick the one whose plan you understand; the notes above show what each one commits you to.`;
    else {
      const why = loser.costs[0] ? `${loser.san} ${loser.costs[0]}` : (lLine.pv[1] ? `after ${loser.san} they get ${sanOf(afterFen(fen, loser.uci), lLine.pv[1])}` : null);
      bottom = `${winner.san} is better: ${evalShort(wLine.white, color)} against ${evalShort(lLine.white, color)} after ${loser.san}. ${why ? `The problem with ${loser.san}: ${why}.` : ''} ${evalWords(wLine.white, color).replace(/^./, (c) => c.toUpperCase())} after ${winner.san}.`;
    }
    replace(node,
      h('h4', `${sa} or ${sb}?`),
      h('span.ac-verdict', { class: close || !bestUci ? 'good' : 'warn' }, close ? 'Both fine' : bestUci ? `${winner.san} is better` : 'Board comparison'),
      h('div.ac-compare', col(facts.a, la, facts.a), col(facts.b, lb, facts.b)),
      facts.sameTarget ? h('p', h('b', 'Which piece? '), facts.dutyA, ' ', facts.dutyB) : null,
      facts.rule ? h('p', facts.rule) : null,
      h('p', h('b', 'Bottom line: '), bottom),
      h('div.ac-actions', la ? lineBtn(`${sa} line`, fen, la.pv) : null, lb ? lineBtn(`${sb} line`, fen, lb.pv) : null));
    void lines;
  }
  /** "Bg5, which attacks the knight on f6": their reply and the one thing it does. */
  function replyNote(fen, uci, reply) {
    const f2 = afterFen(fen, uci); const rs = sanOf(f2, reply);
    let mf = null; try { mf = moveFacts(f2, reply); } catch (e) { mf = null; }
    const what = mf && (mf.gains[0] || null);
    return `${rs}${what ? `, which ${what}` : ''}`;
  }
  const afterFen = (fen, uci) => { const c = new Chess(fen); try { c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { /* ignore */ } return c.fen(); };

  /** One move: what it does, how it ranks, why the alternatives are worse, and the usual rival (the other rook, the other knight). */
  async function whyMove(q, fen, uci) {
    const san = sanOf(fen, uci), color = fen.split(' ')[1];
    const node = waiting(q, `Looking at ${san}…`);
    setFocus({ fen, uci, pv: [uci] });
    let rows = null;
    try { if (engineSafe(fen)) rows = await judgeMoves(await engine(), fen, [uci]); } catch (e) { rows = null; }
    if (!alive) return;
    const lines = (rows || []).map((x) => ({ pv: x.pv, white: x.eval }));
    const mine = lines.find((l) => l.pv[0] === uci);
    const row = rows && rows.find((x) => x.uci === uci);
    const best = lines[0];
    const isTop = row && row.grade === 'best';
    const v = row ? { label: GRADE_WORDS[row.grade].replace(/^./, (c) => c.toUpperCase()), tone: row.ok ? 'agree' : row.grade === 'playable' ? 'close' : 'no' } : null;
    setFocus({ fen, uci, pv: mine ? mine.pv : [uci] });
    const f = moveFacts(fen, uci);
    const ins = moveInsight(fen, uci);
    const said = ins ? narrateInsight(ins, { max: 3 }) : [];
    let pos = ''; try { pos = whyShort(fen, uci) || ''; } catch (e) { pos = ''; }
    const alts = lines.filter((l) => l.pv[0] !== uci).slice(0, 3).map((l) => {
      const asan = sanOf(fen, l.pv[0]);
      const gap = mine ? effectiveLoss(l.white, mine.white, color) : null;
      const af = moveFacts(fen, l.pv[0]);
      const rep = mine && mine.pv[1] ? sanOf(afterFen(fen, uci), mine.pv[1]) : null;
      const diff = gap && mine && l.white && l.white.cp != null && mine.white.cp != null ? (color === 'w' ? l.white.cp - mine.white.cp : mine.white.cp - l.white.cp) : null;
      const note = diff != null && Math.abs(diff) < 25 ? 'about the same' : diff != null && diff > 0 ? `${(diff / 100).toFixed(1)} pawns better for you` : diff != null ? `${(-diff / 100).toFixed(1)} pawns worse for you` : '';
      return h('li', h('b', asan), note ? ` (${note})` : '', af && af.gains[0] ? ` — ${af.gains[0]}` : '', rep && diff != null && diff > 25 ? '' : '');
    });
    const takers = (() => { const a = play(fen, [uci]); return a ? capturesOn(a.fen, a.moves[0].to) : []; })();
    const takeBox = takers.length ? h('div', h('div.ac-wait', icon('cpu', 14), ` They can take it with ${takers[0].san}. Checking why that is or is not a problem…`)) : null;
    const pi = pawnIdeas(fen, uci);
    const pawnBox = pi.does.length || pi.costs.length ? h('div', h('b', 'What the pawn move is for'), ul([...pi.does.map((x) => 'It ' + x.replace(/^it /, '') + '.'), ...pi.costs.map((x) => 'The cost: ' + x + '.')])) : null;
    const ideaBox = h('div', h('div.ac-wait', icon('cpu', 14), ' Checking what it stops and prepares…'));
    const free = freeCaptures(fen, { exclude: [uci] });
    const rivals = rivalsOf(fen, uci);
    const rival = rivals[0];
    const rivalCmp = rival ? compareMoves(fen, uci, rival.uci) : null;
    replace(node,
      h('h4', `Why ${san}?`),
      v ? h('span.ac-verdict', { class: isTop || v.tone === 'agree' ? 'good' : v.tone === 'close' ? 'warn' : 'bad' }, isTop ? 'Top choice' : v.label) : null,
      said.length ? h('p', said.join(' ')) : null,
      pos ? h('p', pos) : null,
      takeBox,
      f && f.gains.length ? h('div', h('b', 'What it does'), ul(f.gains.map((x) => x.charAt(0).toUpperCase() + x.slice(1) + '.'))) : null,
      f && f.costs.length ? h('div', h('b', 'What it gives up'), ul(f.costs.map((x) => x.charAt(0).toUpperCase() + x.slice(1) + '.'))) : null,
      mine ? h('p', h('b', 'Engine: '), `${judgeWords(mine.white, color)}. `, mine.pv.length > 1 ? `The line: ${pvToSan(fen, mine.pv, 6)}.` : '') : null,
      alts.length ? h('div', h('b', 'The other candidates'), h('ul', alts)) : null,
      rivalCmp && rival ? h('div', h('b', `Why not ${rival.san}?`), h('p', rivalCmp.rule), h('p', h('span.muted', `${rivalCmp.dutyA} ${rivalCmp.dutyB}`.trim())),
        h('div.ac-actions', h('button.btn.small', { type: 'button', onclick: () => compare(`${san} or ${rival.san}?`, fen, uci, rival.uci) }, icon('scale', 14), `Compare with ${rival.san}`))) : null,
      pawnBox,
      ideaBox,
      free.length ? h('div.ac-actions', free.slice(0, 2).map((c) => h('button.btn.small', { type: 'button', onclick: () => whyNot(`Why not ${c.san}?`, fen, c.uci, uci) }, icon('search', 14), `Why not ${c.san}?`))) : null,
      h('div.ac-actions',
        h('button.btn.small', { type: 'button', onclick: () => theirReplies('What can they do about it?', { fen, prefix: [], uci }) }, icon('swords', 14), 'Their best replies'),
        takers.slice(1, 3).map((c) => h('button.btn.small', { type: 'button', onclick: () => answerReply(`What if ${c.san}?`, { kind: 'reply', fen, prefix: [], uci, reply: c.uci, replySan: c.san }) }, `What if ${c.san}?`))),
      h('div.ac-actions', mine ? lineBtn('See the line', fen, mine.pv) : null,
        best && !isTop ? lineBtn(`Engine prefers ${sanOf(fen, best.pv[0])}`, fen, best.pv) : null));
    if (takeBox) {
      try {
        const res = await analyzeReply(await engine(), { fen, prefix: [], uci, reply: takers[0].uci });
        if (!alive) return;
        if (res) takeBox.replaceChildren(h('b', `Can they just take it with ${res.replySan}?`), ...replyText(res, { learner: learner() }).paragraphs.map((x) => h('p', x)), stepper(res.fen, res.fullPv));
        else takeBox.remove();
      } catch (e) { takeBox.remove(); }
    }
    // what the move stops and prepares: two null-move searches (see js/moveidea.js), shown when they finish
    try {
      const e = await engine();
      const idea = await moveIdea(e, fen, uci, { movetime: 900, depth: 14 });
      if (!alive) return;
      const said2 = ideaSentences(fen, uci, idea);
      if (said2.length) ideaBox.replaceChildren(h('b', 'What it stops and prepares'), ul(said2), h('div.ac-actions',
        idea.prevents ? h('button.btn.small', { type: 'button', onclick: () => preview(passFenOf(fen), [idea.prevents.uci], 0) }, icon('eye', 14), `Show ${idea.prevents.san}`) : null,
        idea.reply ? h('button.btn.small', { type: 'button', onclick: () => preview(afterFen(fen, uci), [idea.reply.uci], 0) }, icon('eye', 14), `Their answer ${idea.reply.san}`) : null));
      else ideaBox.remove();
    } catch (e) { ideaBox.remove(); }
  }
  const passFenOf = (fen) => { const p = fen.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; return p.join(' '); };

  /** "Why didn't they take on b2?": the capture and the move that was played, searched side by side, with the line that punishes the capture. */
  async function whyNot(q, fen, capUci, playedUci) {
    const color = fen.split(' ')[1];
    const capSan = sanOf(fen, capUci);
    const node = waiting(q, `Checking what happens after ${capSan}…`);
    let r = null;
    try { const e = await engine(); r = await whyNotTake(e, fen, capUci, playedUci); } catch (e) { r = null; }
    if (!alive) return;
    if (!r) { replace(node, h('p', 'The engine is not available right now, so I cannot check that capture.')); return; }
    replace(node,
      h('h4', `Why not ${capSan}?`),
      h('span.ac-verdict', { class: r.better === 'played' ? 'bad' : r.better === 'capture' ? 'warn' : 'good' }, r.better === 'played' ? 'Taking is worse' : r.better === 'capture' ? 'Taking was better' : 'Both fine'),
      h('p', whyNotTakeText(r, sideName(color))),
      r.steps && r.steps.length ? h('div', h('b', `The line after ${capSan}`), h('ol', r.steps.map((s1) => h('li', h('b', s1.san), s1.text ? ` — ${s1.text}` : '')))) : null,
      h('div.ac-actions', lineBtn(`${capSan} line`, fen, r.capture.pv), r.played ? lineBtn(`${r.played.san} line`, fen, r.played.pv) : null));
  }

  /** Move chips for a line: tap any move to see that position on the board. */
  function stepper(fen, pv, max = 9) {
    const chess = new Chess(fen);
    const sans = [];
    for (const u of (pv || []).slice(0, max)) { try { sans.push(chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch (e) { break; } }
    if (!sans.length) return null;
    return h('div.ac-actions.ac-steps', h('span.xs.muted', 'Step through: '), sans.map((s, i) => h('button.chip', { type: 'button', onclick: () => preview(fen, pv, i) }, s)));
  }

  /** "Why can't Black play Nxe4?": their reply, checked by the engine, with the line that answers it. */
  async function answerReply(q, ask1) {
    if (ask1.kind === 'illegal') { push(q, h('h4', `${ask1.token}?`), h('span.ac-verdict.good', 'Not possible'), h('p', ask1.why), h('div.ac-actions', h('button.btn.small', { type: 'button', onclick: () => theirReplies('So what can they do?', ask1) }, 'What can they do instead?'))); return; }
    if (ask1.kind === 'options') return theirReplies(q, ask1);
    if (ask1.kind === 'nocapture') {
      const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
      const why = ask1.attacker ? `No ${NAMES[ask1.attacker]} of theirs has a legal capture here${ask1.attacker === 'p' ? ': a pawn only takes one square diagonally forward, and it cannot move off a pin if that would expose the king' : ''}. ` : '';
      push(q, h('h4', 'Can they take it?'), h('span.ac-verdict.good', 'No'),
        why ? h('p', why) : null,
        h('p', ask1.piece ? `Nothing of theirs can legally take the ${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' })[ask1.piece]} on ${ask1.square} after this move.` : 'There is nothing there for them to take.'),
        h('div.ac-actions', h('button.btn.small', { type: 'button', onclick: () => theirReplies('So what can they do?', ask1) }, 'What can they do instead?')));
      return;
    }
    const node = waiting(q, `Playing out ${ask1.replySan}…`);
    let res = null;
    try { res = await analyzeReply(await engine(), ask1); } catch (e) { res = null; }
    if (!alive) return;
    const t = replyText(res, { learner: learner() });
    if (!res) { replace(node, h('p', t.paragraphs[0])); return; }
    setFocus({ fen: res.fen, uci: res.myUci, pv: res.fullPv });
    replace(node,
      h('h4', `After ${res.mySan}, what about ${res.replySan}?`),
      h('span.ac-verdict', { class: t.tone }, t.title),
      ...t.paragraphs.map((x) => h('p', x)),
      res.steps.length ? h('ol', res.steps.map((s1) => h('li', h('b', s1.san), s1.text ? ` — ${s1.text}` : ''))) : null,
      stepper(res.fen, res.fullPv),
      h('div.ac-actions', h('button.btn.small', { type: 'button', onclick: () => theirReplies('What else can they try?', { fen: res.fen, prefix: [], uci: res.myUci }) }, 'What else can they try?')));
  }

  /** Their strongest answers to a move, side by side. */
  async function theirReplies(q, at) {
    const end = play(at.fen, [...(at.prefix || []), at.uci]);
    if (end && end.chess.isGameOver()) { push(q, h('h4', 'There is no reply'), h('p', end.chess.isCheckmate() ? `${end.moves[end.moves.length - 1].san} is checkmate: they cannot take anything or move anywhere.` : 'The game is over after that move.')); return; }
    const node = waiting(q, 'Looking at their best answers…');
    let res = null;
    try { res = await replyOptionsFor(await engine(), at); } catch (e) { res = null; }
    if (!alive) return;
    if (!res || !res.options.length) { replace(node, h('p', 'There is no reply to check here (the game may be over, or the engine is busy).')); return; }
    const full = play(at.fen, at.prefix || []).fen;
    replace(node,
      h('h4', `Their best answers to ${res.mySan}`),
      h('ol', res.options.map((x) => h('li', h('b', x.san), ` — ${x.words}. `, h('div.xs.muted', x.line), stepper(full, [at.uci, ...x.pv], 7)))));
  }

  function plans(q, fen) {
    const color = fen.split(' ')[1];
    let items = [];
    try { items = planFor(fen, color, { max: 4 }) || []; } catch (e) { items = []; }
    push(q, h('h4', `Plans for ${sideName(color)}`), items.length ? h('ul', items.map((p) => h('li', h('b', p.title || p.name || ''), p.text ? ` — ${p.text}` : p.why ? ` — ${p.why}` : ''))) : h('p', 'Nothing specific stands out: develop, connect the rooks and keep every piece protected.'));
  }
  function threats(q, fen) {
    const color = fen.split(' ')[1];
    const mine = threatsAgainst(fen, color, { limit: 4 });
    const theirs = threatsAgainst(fen, color === 'w' ? 'b' : 'w', { limit: 3 });
    push(q, h('h4', 'What is going on'),
      mine.length ? h('div', h('b', `Against ${sideName(color)}`), ul(mine.map((t) => t.text))) : h('p', `${sideName(color)} faces no direct threat.`),
      theirs.length ? h('div', h('b', `Against ${sideName(color === 'w' ? 'b' : 'w')}`), ul(theirs.map((t) => t.text))) : null);
  }
  async function bestMove(q, fen) {
    const node = waiting(q, 'Finding the best move…');
    let r; try { r = await go(fen, { multipv: 1, ...QUICK }); } catch (e) { r = null; }
    if (!alive) return;
    if (!r || !r.lines[0]) { replace(node, h('p', 'The engine is not available right now.')); return; }
    replace(node, h('p', 'The engine\'s first choice is ', h('b', sanOf(fen, r.lines[0].pv[0])), '.'));
    whyMove(null, fen, r.lines[0].pv[0]);
  }

  /* ------------------------------------------------------------ routing a question */
  /** Which of the host's positions does this question talk about? The first one where the move(s) typed are legal. */
  function resolve(text) {
    const fens = (o.getFens() || []).filter(Boolean);
    let best = null;
    for (const fen of fens) { const mv = movesInText(text, fen); if (mv.length && (!best || mv.length > best.mv.length)) best = { fen, mv }; if (best && best.mv.length >= 2) break; }
    return best || { fen: fens[0] || null, mv: [] };
  }
  /** The moves a question about "their reply" can refer to, most likely first. */
  async function replyContexts() {
    const fens = (o.getFens() || []).filter(Boolean);
    const list = [];
    if (focus && focusAt === (fens[0] || null)) list.push(focus);
    // the move that led here, so "why didn't they just take it?" works after it has been played
    if (fens.length > 1) { const u = moveBetween(fens[1], fens[0]); if (u) list.push({ fen: fens[1], uci: u }); }
    for (const b of (o.getBook ? o.getBook() : [])) list.push({ fen: b.fen, uci: b.uci });
    if (!list.length && fens[0] && engineSafe(fens[0])) {
      try { const r = await go(fens[0], { multipv: 1, ...QUICK }); if (r.lines[0]) list.push({ fen: fens[0], uci: r.lines[0].pv[0], pv: r.lines[0].pv }); } catch (e) { /* no engine */ }
    }
    return list;
  }
  async function replyQuestion(text) {
    try { return parseReply(text, await replyContexts(), { learner: learner() }); } catch (e) { return null; }
  }
  async function ask(text) {
    if (busy) return; busy = true;
    try {
      const reply = await replyQuestion(text);
      if (reply) return await answerReply(text, reply);
      const { fen, mv } = resolve(text);
      if (!fen) { push(text, h('p', 'Pick a position on the board first.')); return; }
      const book = (o.getBook ? o.getBook() : []).filter((b) => b.fen === fen);
      if (mv.length >= 2) return await compare(text, fen, mv[0].uci, mv[1].uci);
      if (mv.length === 1) {
        const u = mv[0].uci;
        const bk = book.find((b) => b.uci === u);
        if (bk) return await whyMove(text, fen, u);
        const other = book[0] && book[0].uci !== u ? book[0] : null;
        if (other) return await compare(text, fen, u, other.uci);
        return await whyMove(text, fen, u);
      }
      // "why didn't they take the pawn?" / "isn't b2 free?": every capture that wins material here, against the move played
      if (/\b(why (not|didn'?t|did ?n'?t|don'?t|wouldn'?t)\b.*\b(take|capture|grab|win)|free (pawn|piece|material)|hanging|for free|poisoned|isn'?t .* free)\b/i.test(text)) {
        const played = book[0] ? book[0].uci : null;
        const caps = freeCaptures(fen, { exclude: played ? [played] : [] });
        if (caps.length) return await whyNot(text, fen, caps[0].uci, played);
        push(text, h('p', `There is no capture here that wins material outright: every piece ${sideName(fen.split(' ')[1])} could take is defended well enough. Name a capture (for example "why not Bxb7?") and I will check it with the engine.`));
        return;
      }
      const t = parseTalk(text, fen);
      if (t.type === 'illegal') { push(text, h('p', `${t.token} is not a legal move in this position. Check the piece and the square, or tap one of the questions below.`)); return; }
      if (/\bwhy\b.*\b(this|that|the) move\b|\bwhy (did|do|are) (we|you|they|he|she|i)\b|\bwhat does (this|that) (move )?do\b|\bexplain\b/i.test(text) && book[0]) return await whyMove(text, fen, book[0].uci);
      if (t.type === 'threat' || t.type === 'safety') return threats(text, fen);
      if (t.type === 'plans' || t.type === 'plan') return plans(text, fen);
      if (t.type === 'best' || t.type === 'steps') return await bestMove(text, fen);
      if (t.type === 'eval') {
        const node = waiting(text, 'Evaluating…'); const r = await go(fen, { multipv: 1, ...QUICK }).catch(() => null);
        replace(node, r && r.lines[0] ? h('p', h('b', evalShort(r.lines[0].white, fen.split(' ')[1])), ` — ${evalWords(r.lines[0].white, fen.split(' ')[1])}`) : h('p', 'The engine is not available right now.'));
        return;
      }
      push(text, h('p', 'I can compare two moves ("why Nbd7 and not Nfd7?"), explain one ("why Bg5?"), or talk about the position ("what is the plan?", "what does he threaten?"). Include the move in standard notation, such as Rfc8 or exd5.'));
    } finally { busy = false; }
  }

  /* ------------------------------------------------------------ suggestion chips for the current position */
  function refresh() {
    const fens = (o.getFens() || []).filter(Boolean);
    const book = o.getBook ? o.getBook() : [];
    const items = [];
    const seen = new Set();
    for (const b of book.slice(0, 3)) {
      const san = b.san || sanOf(b.fen, b.uci);
      if (!seen.has('w' + san)) { seen.add('w' + san); items.push([`Why ${san}?`, `why ${san}?`]); }
      const rv = rivalsOf(b.fen, b.uci)[0];
      if (rv) items.push([`${san} or ${rv.san}?`, `why ${san} instead of ${rv.san}?`]);
    }
    const at = fens[0];
    if (at && book[0] && book[0].fen === at) { const fc = freeCaptures(at, { exclude: [book[0].uci] })[0]; if (fc) items.unshift([`Why not ${fc.san}?`, `why not take with ${fc.san}?`]); }
    items.push(['Their best reply?', 'what is their best reply?'], ['Can they take it?', 'can\'t they just take it?'], ['What is the plan?', 'what is the plan?'], ['What does he threaten?', 'what does he threaten?']);
    chips.replaceChildren(...items.slice(0, 6).map(([label, q]) => h('button.chip', { type: 'button', onclick: () => ask(q) }, label)));
    void fens;
  }
  refresh();

  return { el, refresh, ask, restore, setFocus, checkReply: (fen, uci, reply, replySan, q) => answerReply(q, { kind: 'reply', fen, prefix: [], uci, reply, replySan }), theirReplies: (at, q = null) => theirReplies(q, at), whyMove: (fen, uci, q = null) => whyMove(q, fen, uci), compare: (fen, a, b, q = null) => compare(q, fen, a, b), whyNot: (fen, cap, played, q = null) => whyNot(q, fen, cap, played), bestMove: (fen, q = null) => bestMove(q, fen), plans: (fen, q = null) => plans(q, fen), threats: (fen, q = null) => threats(q, fen), destroy: () => { alive = false; restore(); } };
}
