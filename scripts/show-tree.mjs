// Print a generated tree as numbered variations (debug helper): node scripts/show-tree.mjs vienna-gambit
import fs from 'node:fs';
const id = process.argv[2];
const t = JSON.parse(fs.readFileSync(new URL(`../work/trees/${id}.json`, import.meta.url)));
let n = 0;
(function walk(node, path) {
  const p = node.san ? [...path, node.san] : path;
  if (!node.kids.length) {
    n++;
    const fmt = p.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}.${s}` : s)).join(' ');
    console.log(String(n).padStart(2), fmt, ` [ev ${node.ev ?? '?'}${node.trap ? ' TRAP' : ''}]`);
  }
  node.kids.forEach((k) => walk(k, p));
})(t.tree, []);
