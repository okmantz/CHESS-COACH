// Turn grown trees (work/trees/*.json) into js/data/repertoire.js: variations with chapter names, per-move coaching notes and plans.
//   node scripts/render-repertoire.mjs [ids...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from '../vendor/chess.js';
import { describeMove, fmtEvalPov, verdictWord } from '../js/openingnotes.js';
import { BASE_COURSES } from '../js/data/openings.js';
import { CONFIG } from './repertoire/config.mjs';
import { IDEAS, CHAPTER_PLANS } from './repertoire/ideas.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TREES = path.join(here, '..', 'work', 'trees');
const OUTFILE = path.join(here, '..', 'js', 'data', process.env.REP_FILE || 'repertoire.js');
const EXPORT = process.env.REP_EXPORT || 'REPERTOIRE';
const only = process.argv.slice(2);

/* ---- Lichess opening names (CC0): position -> name ---- */
const NAMES = new Map();
const lichessDir = path.join(here, '..', 'work', 'chess-openings');
const key4 = (fen) => fen.split(' ').slice(0, 4).join(' ');
if (fs.existsSync(lichessDir)) {
  for (const f of ['a', 'b', 'c', 'd', 'e']) {
    const rows = fs.readFileSync(path.join(lichessDir, `${f}.tsv`), 'utf8').trim().split('\n').slice(1);
    for (const r of rows) {
      const [, name, pgn] = r.split('\t');
      const ch = new Chess(); let ok = true;
      for (const tok of pgn.replace(/\d+\./g, '').trim().split(/\s+/)) { try { ch.move(tok); } catch (e) { ok = false; break; } }
      if (ok) NAMES.set(key4(ch.fen()), name);
    }
  }
}
const moveLabel = (ply, san) => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}${san}`;
const seqLabel = (sans, startPly) => sans.map((s, i) => { const ply = startPly + i; return ply % 2 ? `${Math.ceil(ply / 2)}.${s}` : (i === 0 ? `${ply / 2}…${s}` : s); }).join(' ');

function ideaFor(courseId, pathSans) {
  const table = [...(IDEAS[courseId] || [])];
  let best = null;
  for (const e of table) {
    const t = e.tail.split(' ');
    if (t.length > pathSans.length) continue;
    let ok = true; for (let i = 0; i < t.length; i++) if (pathSans[pathSans.length - t.length + i] !== t[i]) { ok = false; break; }
    if (ok && (!best || t.length > best.len)) best = { len: t.length, text: e.text };
  }
  return best ? best.text : null;
}
function chapterPlan(courseId, pathSans) {
  let best = null;
  for (const e of CHAPTER_PLANS[courseId] || []) {
    const t = e.tail.split(' ');
    if (t.length > pathSans.length) continue;
    // chapter plans match anywhere in the path (they describe a structure), longest wins
    for (let s = 0; s + t.length <= pathSans.length; s++) { let ok = true; for (let i = 0; i < t.length; i++) if (pathSans[s + i] !== t[i]) { ok = false; break; } if (ok && (!best || t.length > best.len)) best = { len: t.length, text: e.text }; }
  }
  return best ? best.text : null;
}

const q = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const results = {};
const base = Object.fromEntries(BASE_COURSES.map((c) => [c.id, c]));

for (const file of fs.readdirSync(TREES).filter((f) => f.endsWith('.json'))) {
  const id = file.replace('.json', '');
  if (only.length && !only.includes(id)) continue;
  const data = JSON.parse(fs.readFileSync(path.join(TREES, file)));
  const course = base[id]; const cfg = CONFIG[id];
  const P = cfg.premise ? cfg.premise.split(' ').length : 0; const side = data.side;
  const emitted = new Set();
  const lines = []; const chapters = []; const chapterIdx = new Map();
  let prevPath = [];
  const lrnName = side === 'w' ? 'White' : 'Black';

  const noteFor = (node, pathSans, parent) => {
    const before = new Chess(); pathSans.slice(0, -1).forEach((s) => before.move(s));
    const mv = before.move(node.san); const b2 = new Chess(); pathSans.slice(0, -1).forEach((s) => b2.move(s));
    const learnerMove = (node.ply % 2 === 1) === (side === 'w');
    const curated = ideaFor(id, pathSans) || node.note || null;
    let tactic = null;
    if (learnerMove && parent && parent.kids[0] === node && node.warn) {
      const w = node.warn; const reply = w.pvSan[1];
      const alt = moveLabel(node.ply, w.san);
      const repl = reply ? moveLabel(node.ply + 1, reply) : null;
      let why;
      if (w.mate) why = `${repl ? `after ${repl} ` : ''}you walk into mate`;
      else if (w.swing <= -3) why = `${repl ? `${repl} ` : 'it '}wins a piece`;
      else if (w.swing <= -2) why = `${repl ? `${repl} ` : 'it '}wins the exchange`;
      else if (w.swing <= -1) why = `${repl ? `${repl} ` : 'it '}wins a pawn`;
      else why = `${repl ? `after ${repl} ` : ''}your position is clearly worse`;
      tactic = `Tempting but wrong: ${alt}? — ${why}.`;
    }
    if (!learnerMove && node.mistake) {
      const verb = node.mistake >= 300 ? 'a blunder' : node.mistake >= 160 ? 'a mistake' : 'an inaccuracy';
      const ev = node.ev ?? (node.kids[0] && node.kids[0].ev);
      tactic = `This is ${verb}${node.bestAlt ? ` (${node.bestAlt} was better)` : ''}${ev != null ? `; the engine now rates the position ${verdictWord(ev)} for ${lrnName} (${fmtEvalPov(ev)})` : ''}. Punish it.`;
    }
    if (node.trap && !tactic) tactic = 'A natural-looking move that walks into a trap.';
    const full = describeMove(b2, mv, { curated, tactic });
    // store only what the runtime cannot rebuild by itself
    const auto = describeMove(b2, new Chess(b2.fen()).move(node.san), {});
    if (curated || tactic) return full;
    return full === auto ? '' : full;
  };

  (function walk(node, pathSans, parent) {
    const p = node.san ? [...pathSans, node.san] : pathSans;
    if (!node.kids.length && p.length) {
      // a leaf = one variation
      let div = 0; while (div < prevPath.length && div < p.length && prevPath[div] === p[div]) div++;
      const toks = [];
      // rebuild nodes along p to emit notes (first occurrence only)
      let cur = data.tree; let acc = []; const parents = [];
      for (let i = 0; i < p.length; i++) {
        const nx = cur.kids.find((k) => k.san === p[i]);
        acc = [...acc, p[i]]; parents.push(cur);
        const keyStr = acc.join(' ');
        let tok = p[i];
        if (!emitted.has(keyStr)) {
          emitted.add(keyStr);
          const n = noteFor(nx, acc, cur);
          if (n) tok += `{${n}}`;
        }
        toks.push(tok);
        cur = nx;
      }
      // chapter = opponent's first free move after the premise; sub = the opponent's next free move
      const ch1 = p[P]; const ch2 = p.length > P + 2 ? p[P + 2] : null;
      const chKey = ch1 || 'main';
      if (!chapterIdx.has(chKey)) {
        const ch = new Chess(); p.slice(0, P + 1).forEach((s) => ch.move(s));
        const eco = NAMES.get(key4(ch.fen())) || null;
        chapterIdx.set(chKey, chapters.length);
        chapters.push({ name: `${moveLabel(P + 1, ch1)}${eco ? ` · ${eco}` : ''}`, san: ch1, plan: chapterPlan(id, p.slice(0, P + 1)) || '' });
      }
      // the line's name: deepest named position + where it leaves the previous line
      const chess = new Chess(); let eco = null;
      p.forEach((s, i) => { chess.move(s); const nm = NAMES.get(key4(chess.fen())); if (nm && i >= P) eco = nm; });
      const tail = p.slice(Math.max(div, P + 1), Math.max(div, P + 1) + 4);
      const label = tail.length ? seqLabel(tail, Math.max(div, P + 1) + 1) : '';
      let name = eco ? `${eco}${label ? ' · ' + label : ''}` : (label || course.name);
      // end-of-line outcome
      const ev = (() => { let n = node; /* leaf */ return n.ev; })();
      let evLeaf = ev; if (evLeaf == null) { let c = data.tree; const stack = [c]; for (const s of p) { c = c.kids.find((k) => k.san === s); stack.push(c); } for (let i = stack.length - 1; i >= 0; i--) if (stack[i].ev != null) { evLeaf = stack[i].ev; break; } }
      const outcome = evLeaf == null ? '' : `Where it ends: ${verdictWord(evLeaf)} for ${lrnName} (${fmtEvalPov(evLeaf)}).`;
      const plan = [outcome, chapterPlan(id, p) || ''].filter(Boolean).join(' ');
      lines.push({ name, chapter: chapterIdx.get(chKey), sub: ch2 ? moveLabel(P + 3, ch2) : '', moves: toks.join(' '), plan, trap: node.trap || undefined });
      prevPath = p;
    }
    node.kids.forEach((k) => walk(k, p, node));
  })(data.tree, [], null);

  // make names unique inside the course
  const count = new Map(); lines.forEach((l) => count.set(l.name, (count.get(l.name) || 0) + 1));
  const seen = new Map(); lines.forEach((l) => { if (count.get(l.name) > 1) { const k = (seen.get(l.name) || 0) + 1; seen.set(l.name, k); l.name = `${l.name} (${k})`; } });
  // mark each chapter's lines contiguous: stable sort by chapter, keeping order
  const order = lines.map((l, i) => i).sort((a, b) => (lines[a].chapter - lines[b].chapter) || (a - b));
  const sorted = order.map((i) => lines[i]);
  results[id] = { chapters, lines: sorted.map((l) => ({ ...l })) };
  console.log(`${id}: ${sorted.length} variations in ${chapters.length} chapters`);
}

// keep any course that was not re-rendered this run
let prev = {};
try { prev = (await import(OUTFILE + '?t=' + Date.now()))[EXPORT] || {}; } catch (e) { prev = {}; }
const all = { ...prev, ...results };
const body = Object.entries(all).map(([id, r]) => `  ${JSON.stringify(id)}: ${JSON.stringify(r)}`).join(',\n');
fs.writeFileSync(OUTFILE, `// GENERATED by scripts/render-repertoire.mjs from Stockfish-verified variation trees — do not edit by hand.\n// Each course: chapters (named groups) and lines (variations). Notes appear on the first occurrence of a move; the app\n// writes a board-derived note for every move that has none (js/openingnotes.js).\nexport const ${EXPORT} = {\n${body}\n};\n`);
console.log('wrote', OUTFILE, Math.round(fs.statSync(OUTFILE).size / 1024) + ' KB');
