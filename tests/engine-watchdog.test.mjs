// The engine wrapper must never leave a caller waiting forever: a stuck or dead worker
// has to turn into an error the page can recover from (so "Next" and the board stay usable).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../js/engine.js';

/** A fake UCI worker. mode: 'ok' answers normally, 'stuckSearch' ignores go until stop, 'deaf' ignores go and stop. */
function fake(mode = 'ok') {
  const t = { onmessage: null, posts: [], terminated: false };
  const say = (l) => setTimeout(() => t.onmessage && t.onmessage(l), 1);
  t.post = (c) => {
    t.posts.push(c);
    if (c === 'uci') say('uciok');
    else if (c === 'isready') say('readyok');
    else if (c.startsWith('go')) {
      if (mode === 'ok') { say('info depth 5 multipv 1 score cp 30 pv e2e4 e7e5'); say('bestmove e2e4'); }
    } else if (c === 'stop') {
      if (mode === 'stuckSearch') { say('info depth 3 multipv 1 score cp 10 pv d2d4'); say('bestmove d2d4'); }
    }
  };
  t.terminate = () => { t.terminated = true; };
  return t;
}

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('a normal search resolves with the best move', async () => {
  const e = new Engine(fake('ok')); e.watchdog = true;
  const r = await e.go({ fen: FEN, depth: 5 });
  assert.equal(r.bestmove, 'e2e4');
  assert.equal(r.lines[0].white.cp, 30);
});

test('budget grows with depth and respects movetime', () => {
  assert.equal(Engine.budget({ movetime: 1000 }), 5000);
  assert.ok(Engine.budget({ depth: 20 }) > Engine.budget({ depth: 12 }));
});

test('a search that hangs is stopped at its budget and still returns a move', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tr = fake('stuckSearch');
  const e = new Engine(tr); e.watchdog = true;
  e.ready = true; // skip the handshake to keep the fake timeline simple
  const p = e.go({ fen: FEN, movetime: 500 });
  for (let i = 0; i < 20; i++) { t.mock.timers.tick(500); await Promise.resolve(); await new Promise((r) => setImmediate(r)); }
  const r = await p;
  assert.equal(r.bestmove, 'd2d4');
  assert.ok(tr.posts.includes('stop'));
  assert.ok(!e.failed);
});

test('a worker that never answers is declared dead, callers get an error, and later searches fail fast', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tr = fake('deaf');
  const e = new Engine(tr); e.watchdog = true; e.ready = true;
  const p1 = e.go({ fen: FEN, depth: 12 });
  const p2 = e.go({ fen: FEN, depth: 12 }); // queued behind the dead one
  const caught = Promise.allSettled([p1, p2]);
  for (let i = 0; i < 40; i++) { t.mock.timers.tick(1000); await new Promise((r) => setImmediate(r)); }
  const [a, b] = await caught;
  assert.equal(a.status, 'rejected');
  assert.equal(b.status, 'rejected');
  assert.ok(e.failed);
  assert.ok(tr.terminated);
});

test('abandonQueued drops searches that have not started yet', async () => {
  const e = new Engine(fake('ok')); e.watchdog = true;
  const first = e.go({ fen: FEN, depth: 5 });
  e.abandonQueued();
  const later = e.go({ fen: FEN, depth: 5 }); // queued after the abandon: still runs
  const r1 = await Promise.allSettled([first]);
  // the first search was queued before the abandon, so it is dropped
  assert.equal(r1[0].status, 'rejected');
  const r2 = await later;
  assert.equal(r2.bestmove, 'e2e4');
});
