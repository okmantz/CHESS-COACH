import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { parseReply, analyzeReply, replyText, whyIllegal, moveTokens, lineSwing } from '../js/replies.js';
import { nodeEngine } from '../scripts/node-engine.mjs';

const fenAfter = (sans) => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };
// 1.e4 e5 2.Nf3 Nc6, White to move
const F = fenAfter(['e4', 'e5', 'Nf3', 'Nc6']);
const bc4 = [{ fen: F, uci: 'f1c4' }];

test('replies: a question naming an opponent move is answered about their reply', () => {
  for (const q of ["why can't black respond with Na5?", 'what if they play Na5', "can't he reply Na5?", 'why not knight to a5 for black', 'after Bc4 what about Na5?']) {
    const r = parseReply(q, bc4);
    assert.ok(r && r.kind === 'reply' && r.replySan === 'Na5', `${q} -> ${JSON.stringify(r)}`);
  }
});

test('replies: questions about our own move are left alone', () => {
  for (const q of ['why not Bb5?', 'why Bc4?', 'is Bb5 better than Bc4?', 'what is the plan?', 'can I castle?', 'why this move?']) assert.equal(parseReply(q, bc4), null, q);
});

test('replies: "can\'t they take it?" finds the capture of the moved piece, or says there is none', () => {
  const hit = parseReply("can't they just take my knight?", [{ fen: F, uci: 'f3e5' }]);
  assert.equal(hit.kind, 'reply'); assert.equal(hit.replySan, 'Nxe5');
  const none = parseReply('why cant he just take it?', bc4);
  assert.equal(none.kind, 'nocapture'); assert.equal(none.square, 'c4');
  const opts = parseReply('what is their best reply?', bc4);
  assert.equal(opts.kind, 'options');
});

test('replies: an impossible reply is explained', () => {
  const r = parseReply("why can't black play Qxc4?", bc4);
  assert.equal(r.kind, 'illegal');
  assert.match(r.why, /in the way|cannot|No Black/);
  // a pinned knight
  const pin = fenAfter(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'd6', 'O-O', 'a6']);
  assert.match(whyIllegal(pin.replace(' w ', ' b ').replace(' - ', ' - '), moveTokens('Nd4')[0]), /pinned/);
});

test('replies: "after X" sets which of our moves is meant, and checkmate leaves no reply', () => {
  const r = parseReply('what if they play d5 after Bc4?', [{ fen: F, uci: 'd2d3' }]);
  assert.equal(r.uci, 'f1c4'); assert.equal(r.replySan, 'd5');
  const M = fenAfter(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6']);
  assert.match(parseReply("why can't black respond with Nxe4?", [{ fen: M, uci: 'h5f7' }]).why, /checkmate/);
});

test('replies: material is counted through the exchange', () => {
  assert.equal(lineSwing(F, ['f3e5', 'c6e5']).delta, -2);
});

test('replies: the engine shows why taking is bad, and why a good capture is good', async () => {
  const e = nodeEngine();
  try {
  await e.init();
  // Damiano-style trap: 1.e4 e5 2.Nf3 f6 3.Nxe5 fxe5?? 4.Qh5+
  const D = fenAfter(['e4', 'e5', 'Nf3', 'f6']);
  const q = parseReply("can't black just take the knight?", [{ fen: D, uci: 'f3e5' }]);
  assert.equal(q.replySan, 'fxe5');
  const r = await analyzeReply(e, q, { depth: 12, movetime: 1500 });
  assert.equal(r.status, 'bad');
  assert.equal(r.steps[1].san, 'Qh5+');
  assert.match(replyText(r).paragraphs.join(' '), /mistake/);
  const good = await analyzeReply(e, parseReply('what if they take?', [{ fen: F, uci: 'f3e5' }]) || { fen: F, uci: 'f3e5', reply: 'c6e5' }, { depth: 12, movetime: 1500 });
  assert.equal(good.status, 'best');
  assert.match(replyText(good).paragraphs.join(' '), /worry is right/);
  } finally { e.terminate(); }
});
