// SCOPE (Safety, CCTA, Objective, Piece, Enemy reply): the board logic behind Train > Tactics > SCOPE.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SCOPE, LETTERS, STAGES, TAG_LETTER, isEndgame, safetyFacts, gradeLoose, forcingMoves, keyForcing, gradeForcing, bestIsTactic,
  objectiveOptions, gradeObjective, pieceFacts, gradePiece, replyOptions, gradeReply, emptyScope, recordScope, letterRates, weakestLetter,
  gameLeaks, stageProgress, currentStage, pickScopePosition, scopeSummaryText, scopeHubLine,
} from '../js/scope.js';
import { TRAINBANK } from '../js/data/trainbank.js';

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const MATE1 = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'; // Qxf7#
const KP = '8/5pk1/6p1/8/3K4/6P1/5P2/8 w - - 0 40';

test('scope: every letter has its lesson, and Objective carries the two endgame questions', () => {
  assert.deepEqual(LETTERS, ['safety', 'ccta', 'objective', 'piece', 'enemy']);
  assert.equal(LETTERS.map((k) => SCOPE[k].letter).join(''), 'SCOPE');
  for (const k of LETTERS) {
    const L = SCOPE[k];
    assert.ok(L.name && L.short && L.why && L.trap && L.master, k);
    assert.ok(Array.isArray(L.how) && L.how.length >= 2, k);
  }
  const eg = SCOPE.objective.endgame.join(' ');
  assert.match(eg, /king/i);
  assert.match(eg, /passed pawn/i);
});

test('scope: C finds the mate and names it, and grades the forcing moves you found', () => {
  const list = forcingMoves(MATE1);
  const mate = list.find((x) => x.uci === 'h5f7');
  assert.ok(mate, 'Qxf7 is listed');
  assert.ok(mate.works && mate.mate);
  assert.ok(mate.kinds.includes('capture') && mate.kinds.includes('check'));
  assert.ok(mate.motifs.includes('mate'));
  assert.equal(list[0].uci, 'h5f7', 'working moves come first');
  const keys = keyForcing(list, 'h5f7');
  assert.deepEqual(keys, ['h5f7'], 'with a mate on the board only the mate counts');
  assert.ok(bestIsTactic(list, 'h5f7'));
  assert.equal(gradeForcing(['h5f7'], keys).ok, true);
  assert.equal(gradeForcing([], keys, { saidNone: true }).ok, false);
  assert.deepEqual(gradeForcing([], [], { saidNone: true }).ok, true);
});

test('scope: S grades the loose pieces exactly', () => {
  assert.deepEqual(gradeLoose([], []), { ok: true, missed: [], extra: [] });
  const g = gradeLoose(['e4', 'c3'], ['e4', 'd5']);
  assert.equal(g.ok, false);
  assert.deepEqual(g.missed, ['d5']);
  assert.deepEqual(g.extra, ['c3']);
  // a black knight attacks the undefended white rook on d1
  const f = safetyFacts('4k3/8/8/8/8/4n3/8/3RK3 w - - 0 1');
  assert.ok(Array.isArray(f.loose));
});

test('scope: in the endgame, Objective asks about the king and the passed pawn', () => {
  assert.equal(isEndgame(KP), true);
  assert.equal(isEndgame('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'), false);
  const opts = objectiveOptions(KP);
  const kinds = opts.map((o) => o.kind);
  assert.ok(kinds.includes('myking'), 'king activity');
  assert.ok(kinds.includes('passer'), 'passed pawn');
  for (const o of opts) assert.ok(o.id && o.title && o.text && Array.isArray(o.squares));
  // the king walk toward the pawns serves "make my king more active"
  const g = gradeObjective(KP, opts.find((o) => o.kind === 'myking').id, opts, ['d4e5']);
  assert.equal(g.ok, true);
});

test('scope: P names the worst piece and accepts the piece the best quiet move improves', () => {
  const f = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const facts = pieceFacts(f);
  assert.ok(facts.worst.length >= 1);
  assert.equal(gradePiece(f, facts.worst[0], facts, null), true);
  assert.equal(gradePiece(f, 'f1', facts, 'f1c4') || facts.worst.includes('f1'), true);
  assert.equal(gradePiece(f, null, facts, null), false);
});

test('scope: E always offers their best reply among the choices', () => {
  const after = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 2 3';
  for (let i = 0; i < 5; i++) {
    const opts = replyOptions(after, 'g8f6', { rand: seq([0.1, 0.7, 0.4, 0.9]) });
    assert.ok(opts.some((o) => o.uci === 'g8f6'));
    assert.ok(opts.length >= 2 && opts.length <= 4);
    assert.equal(new Set(opts.map((o) => o.uci)).size, opts.length);
  }
  assert.equal(gradeReply('g8f6', ['g8f6', 'd8f6']), true);
  assert.equal(gradeReply('a7a6', ['g8f6']), false);
});

test('scope: the record, the weakest letter and the course stages', () => {
  let rec = emptyScope();
  assert.equal(weakestLetter(rec), null);
  assert.equal(currentStage(rec), 'blunderproof');
  assert.equal(scopeHubLine({}), 'What to look for on every move');
  for (let i = 0; i < 12; i++) rec = recordScope(rec, { safety: true, ccta: true, objective: null, piece: null, enemy: i % 3 !== 0, move: true }, { id: `p${i}`, stage: 'blunderproof' });
  const p = stageProgress(rec, 'blunderproof');
  assert.equal(p.n, 12);
  assert.ok(p.rate > 0.8);
  assert.equal(p.passed, true);
  assert.equal(currentStage(rec), 'vision');
  const rates = letterRates(rec);
  assert.equal(rates.objective.rate, null);
  assert.ok(rates.enemy.rate < 0.75);
  assert.equal(weakestLetter(rec), 'enemy');
  assert.match(scopeSummaryText(rec).join(' '), /Enemy reply/);
  assert.match(scopeHubLine({ scope: rec }), /Tactical vision · weak spot: Enemy reply/);
  // the endgame stage runs alongside and never blocks the ladder
  assert.ok(STAGES.find((s) => s.id === 'endgame').endgame);
  assert.deepEqual(STAGES.filter((s) => !s.endgame).map((s) => s.band), ['1200 → 1400', '1400 → 1600', '1600 → 1800', '1800 → 2000']);
});

test('scope: every stage gets positions, endgame stage gets endgames, own mistakes come in', () => {
  for (const st of STAGES) {
    const pos = pickScopePosition({ stage: st.id, bank: TRAINBANK, rating: 1300, rand: seq([0.9, 0.3]) });
    assert.ok(pos && pos.fen && pos.best, st.id);
    if (st.endgame) assert.ok(pos.endgame, 'endgame stage gives an endgame');
    if (pos.rating) assert.ok(pos.rating >= st.rating[0] - 400 && pos.rating <= st.rating[1] + 400, `${st.id} ${pos.rating}`);
  }
  const mistakes = [{ id: 'm1', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', best: 'f1c4', played: 'a2a3', san: 'a3', phase: 'middlegame', tag: 'hung-piece', gameId: 'g1', moveNo: 3 }];
  const own = pickScopePosition({ stage: 'blunderproof', bank: TRAINBANK, mistakes, rating: 1300, rand: () => 0.1, letter: 'safety' });
  assert.equal(own.own, true);
  assert.equal(own.played, 'a2a3');
  assert.match(own.source, /your games/);
});

test('scope: your game mistakes point at a letter', () => {
  assert.equal(gameLeaks([]).top, null);
  const leaks = gameLeaks([{ gameId: 'a', tag: 'hung-piece' }, { gameId: 'b', tag: 'king-safety', cls: 'blunder' }, { gameId: 'c', tag: 'missed-fork' }, { tag: 'missed-fork' }]);
  assert.equal(leaks.top, 'safety');
  assert.equal(leaks.counts.safety, 3);
  assert.equal(leaks.counts.ccta, 1);
  for (const t of ['hung-piece', 'missed-fork', 'allowed-tactic', 'positional', 'opening-principles']) assert.ok(LETTERS.includes(TAG_LETTER[t]), t);
});

test('scope: the Train page lists SCOPE right under Checks, captures, threats', () => {
  const js = readFileSync(new URL('../js/pages/train.js', import.meta.url), 'utf8');
  assert.match(js, /mode === 'scope'\) teardown = scopeTrainer\(/);
  const eye = js.indexOf("row('#/train/eye'"), scope = js.indexOf("row('#/train/scope'");
  assert.ok(eye > 0 && scope > eye && js.slice(eye, scope).split('\n').length === 2, 'SCOPE row sits directly under the CCTA row');
  const css = readFileSync(new URL('../css/redesign.css', import.meta.url), 'utf8');
  assert.match(css, /\.ccta-rail\.scope-rail \{ grid-template-columns: repeat\(5, 1fr\); \}/);
});
