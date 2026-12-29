// A small variation tree for exploring lines from one position (used by the Teacher). DOM-free and tested.
import { Chess } from '../vendor/chess.js';

export function createTree(fen) {
  let next = 1;
  const root = { id: 0, fen, uci: null, san: null, parent: null, children: [] };
  return {
    root,
    /** Play `uci` from `node`. Returns the existing child for that move, or a new one, or null if illegal. */
    add(node, uci) {
      const hit = node.children.find((c) => c.uci === uci || c.uci === `${uci}q`);
      if (hit) return hit;
      const c = new Chess(node.fen);
      let m; try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); } catch (e) { return null; }
      const child = { id: next++, fen: c.fen(), uci: m.from + m.to + (m.promotion || ''), san: m.san, color: m.color, parent: node, children: [] };
      node.children.push(child);
      return child;
    },
    /** Add a whole line of moves under `node`; returns the nodes added or found. */
    addLine(node, ucis) {
      const out = [];
      let at = node;
      for (const u of ucis) { at = this.add(at, u); if (!at) break; out.push(at); }
      return out;
    },
    /** Delete a node and everything after it; returns the parent. */
    remove(node) {
      if (!node.parent) { node.children = []; return node; }
      node.parent.children = node.parent.children.filter((c) => c !== node);
      return node.parent;
    },
    /** Make the line leading to `node` the main line. */
    promote(node) {
      for (let n = node; n.parent; n = n.parent) n.parent.children = [n, ...n.parent.children.filter((c) => c !== n)];
    },
  };
}

/** Nodes from the first move to `node`. */
export function pathTo(node) { const out = []; for (let n = node; n && n.parent; n = n.parent) out.unshift(n); return out; }
export const lineEnd = (node) => { let n = node; while (n.children.length) n = n.children[0]; return n; };

/** A chess.js game that has played the whole path, so repetition and the fifty-move rule are seen. */
export function gameAt(node) {
  const path = pathTo(node);
  let root = node; while (root.parent) root = root.parent;
  const c = new Chess(root.fen);
  for (const n of path) c.move({ from: n.uci.slice(0, 2), to: n.uci.slice(2, 4), promotion: n.uci[4] });
  return c;
}

export function moveNumber(node, { always = false } = {}) {
  const [, turn, , , , no] = node.parent.fen.split(' ');
  if (turn === 'w') return `${no}.`;
  return always ? `${no}…` : '';
}

/** The tree as a flat PGN-like list: {type:'move', node, num} | {type:'open'} | {type:'close'}. Main line first. */
export function tokens(tree) {
  const out = [];
  const walk = (node, needNum) => {
    if (!node.children.length) return;
    const [main, ...alts] = node.children;
    out.push({ type: 'move', node: main, num: moveNumber(main, { always: needNum }) });
    for (const a of alts) {
      out.push({ type: 'open' });
      out.push({ type: 'move', node: a, num: moveNumber(a, { always: true }) });
      walk(a, false);
      out.push({ type: 'close' });
    }
    walk(main, alts.length > 0);
  };
  walk(tree.root, true);
  return out;
}
