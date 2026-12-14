// Guards for the practice screens' bottom bar. On phones the bar used to be one row that scrolled sideways with a
// hidden scrollbar, so after a solved puzzle the Next button sat off the right edge of the screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the learn action bar wraps instead of scrolling sideways (CSS loaded last wins)', () => {
  const css = read('css/redesign.css');
  assert.match(css, /body:not\(\.in-shuffle\) \.learn-actions > \.row \{ flex-wrap: wrap; overflow: visible; \}/);
  const html = read('index.html');
  const links = [...html.matchAll(/href="css\/([a-z]+)\.css/g)].map((m) => m[1]);
  assert.equal(links[links.length - 1], 'redesign', 'redesign.css must load after mobile.css');
});

test('puzzle and mistake runners hide Hint and Solution once the position is over', () => {
  const js = read('js/pages/train.js');
  assert.equal((js.match(/const showTry = \(on\) =>/g) || []).length, 2);
  assert.ok(!/btnHint\.disabled = btnSol\.disabled = (true|false)/.test(js), 'use showTry so finished bars have room for Next');
});

test('every finished thinker and gym screen offers a way on', () => {
  const th = read('js/learn/thinker.js');
  assert.match(th, /cont \? btn\('Next position', \(\) => newPosition\(\), '', 'right'\) : nextBtn\(\)/);
  const gym = read('js/learn/gym.js');
  for (const line of gym.split('\n').filter((l) => /^\s*bar\(/.test(l))) {
    assert.ok(/newRound|onContinue/.test(line), `gym bar without a way on: ${line.trim().slice(0, 80)}`);
  }
});
