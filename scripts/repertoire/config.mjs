// Per-course settings for the repertoire generator.
//   premise : the moves that DEFINE the course (not expanded: this is "the opening")
//   prefer  : SAN moves that fit the opening's identity; the generator picks them when Stockfish rates them within tolerance
//   seeds   : (focus courses) hand-written spine lines; everything else is grown by the engine around them
//   target  : number of variations to grow
export const DEFAULT_TARGET = 58;
export const FOCUS_TARGET = 64;

export const CONFIG = {
  principles: { premise: 'e4 e5 Nf3', prefer: ['Nc6', 'Bc4', 'O-O', 'd3', 'c3', 'Re1', 'Nbd2', 'd4'] },
  italian: { premise: 'e4 e5 Nf3 Nc6 Bc4', prefer: ['c3', 'd3', 'O-O', 'Re1', 'Bb3', 'h3', 'Nbd2', 'a4', 'd4'] },
  'ruy-lopez': { premise: 'e4 e5 Nf3 Nc6 Bb5', prefer: ['Ba4', 'O-O', 'Re1', 'Bb3', 'c3', 'h3', 'd4', 'Nbd2', 'Nf1'] },
  london: { premise: 'd4', prefer: ['Bf4', 'e3', 'Nf3', 'Nbd2', 'Bd3', 'c3', 'h3', 'Ne5', 'Qb3', 'Qc2', 'O-O'] },
  'queens-gambit': { premise: 'd4 d5 c4', prefer: ['Nc3', 'Nf3', 'Bg5', 'e3', 'Bd3', 'cxd5', 'Qc2', 'Rc1', 'O-O', 'Bxc4'] },
  sicilian: { premise: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', prefer: ['e5', 'e6', 'Be7', 'Nbd7', 'b5', 'Bb7', 'Qc7', 'O-O', 'Nc6', 'Be6', 'h6'] },
  french: { premise: 'e4 e6 d4 d5', prefer: ['c5', 'Nc6', 'Qb6', 'Nge7', 'Bd7', 'Nf6', 'Be7', 'O-O', 'f6', 'Bb4', 'dxe4'] },
  'caro-kann': { premise: 'e4 c6 d4 d5', prefer: ['dxe4', 'Bf5', 'Nd7', 'Ngf6', 'e6', 'Be7', 'h6', 'Bg6', 'O-O', 'Qc7', 'c5'] },
  scandinavian: { premise: 'e4 d5', keep: ['Qa5'], prefer: ['Qxd5', 'Qa5', 'Nf6', 'c6', 'Bf5', 'e6', 'Bg4', 'Nc6', 'O-O-O', 'Bb4'] },
  qgd: { premise: 'd4 d5 c4 e6', prefer: ['Nf6', 'Be7', 'O-O', 'Nbd7', 'c6', 'h6', 'dxc4', 'b6', 'Bb7', 'Ne4', 'c5'] },
  'kings-indian': { premise: 'd4 Nf6 c4 g6', focus: true, prefer: ['Bg7', 'd6', 'O-O', 'e5', 'Nc6', 'Nbd7', 'c5', 'f5', 'exd4', 'Ne8', 'Nh5', 'a6', 'Re8', 'Qe8', 'c6', 'Na6', 'Qe7', 'Ne7', 'Rb8', 'b5', 'a5'] },
  scotch: { premise: 'e4 e5 Nf3 Nc6 d4', prefer: ['Nxd4', 'Bc4', 'Nxc6', 'Nb3', 'O-O', 'Nc3', 'Be3', 'Qd2', 'Qe2', 'h3'] },
  vienna: { premise: 'e4 e5 Nc3', focus: true, prefer: ['Bc4', 'Nf3', 'd3', 'O-O', 'Nxe5', 'Qh5', 'Bb3', 'd4', 'g3', 'Bg2', 'Nd5', 'h3', 'Qf3'] },
  'vienna-gambit': { premise: 'e4 e5 Nc3 Nf6 f4', focus: true, prefer: ['fxe5', 'Nf3', 'd4', 'e5', 'Qe2', 'Bc4', 'Bd3', 'O-O', 'Nxe5', 'Nxe4', 'd3', 'Bxf4', 'Qf3', 'Ne2', 'Be3'] },
  'kings-gambit': { premise: 'e4 e5 f4', prefer: ['Nf3', 'Bc4', 'h4', 'd4', 'Nc3', 'O-O', 'Bxf4', 'Qe2', 'd3', 'Ne5'] },
  english: { premise: 'c4', prefer: ['Nc3', 'g3', 'Bg2', 'Nf3', 'O-O', 'd3', 'e3', 'a3', 'b4', 'Rb1', 'd4'] },
  catalan: { premise: 'd4 Nf6 c4 e6 g3', prefer: ['Bg2', 'Nf3', 'O-O', 'Qc2', 'Nbd2', 'Bxc4', 'Qxc4', 'Nc3', 'cxd5'] },
  colle: { premise: 'd4 d5 Nf3 Nf6 e3', prefer: ['Bd3', 'O-O', 'c3', 'Nbd2', 'dxc5', 'e4', 'Qe2', 'b3', 'Bb2', 'Re1'] },
  evans: { premise: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', prefer: ['c3', 'd4', 'O-O', 'Ba3', 'Qb3', 'Nxe5', 'Bb2', 'exd4', 'Bxb4'] },
  petroff: { premise: 'e4 e5 Nf3 Nf6', prefer: ['Nxe4', 'd5', 'Nc6', 'Be7', 'O-O', 'd6', 'Nf3', 'Bd6', 'Re8', 'Bf5', 'c6', 'h6'] },
  'two-knights': { premise: 'e4 e5 Nf3 Nc6 Bc4 Nf6', prefer: ['d5', 'Na5', 'Nxe4', 'Be7', 'O-O', 'd6', 'b5', 'Bc5', 'h6', 'c6', 'Qd5', 'Nxd5', 'Bxd5'] },
  'nimzo-indian': { premise: 'd4 Nf6 c4 e6 Nc3 Bb4', prefer: ['O-O', 'd5', 'c5', 'Nc6', 'b6', 'Bb7', 'Bxc3+', 'Qe7', 'd6', 'Re8', 'Ne4', 'cxd4', 'dxc4'] },
  slav: { premise: 'd4 d5 c4 c6', prefer: ['Nf6', 'dxc4', 'Bf5', 'e6', 'a6', 'Nbd7', 'Bb4', 'b5', 'Qb6', 'Bg4', 'Be7', 'O-O', 'Bd6'] },
  pirc: { premise: 'e4 d6 d4 Nf6 Nc3 g6', prefer: ['Bg7', 'O-O', 'c6', 'Nbd7', 'e5', 'a6', 'Qc7', 'b5', 'Bg4', 'Nc6', 'c5', 'Bb7', 'Qa5', 'dxe5'] },
  dragon: { premise: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', focus: true, prefer: ['Bg7', 'O-O', 'Nc6', 'Bd7', 'Rc8', 'Ne5', 'Qa5', 'h5', 'Rc5', 'Nxd4', 'a5', 'Re8', 'Qc7', 'b5', 'Bxh6', 'Nxe4', 'Qb6', 'Na5', 'Be6', 'Bxd4', 'Kh8', 'Rfc8'] },
  dutch: { premise: 'd4 f5', prefer: ['Nf6', 'e6', 'Be7', 'O-O', 'd6', 'Qe8', 'c6', 'Ne4', 'Nc6', 'Bb4', 'd5', 'a5'] },
  grunfeld: { premise: 'd4 Nf6 c4 g6 Nc3 d5', prefer: ['Nxd5', 'Nxc3', 'Bg7', 'c5', 'O-O', 'Nc6', 'Qa5', 'Bg4', 'cxd4', 'Qxd4', 'Bxc3+', 'Be6', 'Rd8', 'b6', 'Bb7', 'Ne4', 'dxc4', 'Qb6'] },
  qga: { premise: 'd4 d5 c4 dxc4', prefer: ['Nf6', 'e6', 'c5', 'a6', 'Nc6', 'b5', 'Bb7', 'Be7', 'O-O', 'cxd4', 'Nbd7', 'Qxd4', 'Bb4+', 'Bd7', 'Nc6'] },
};

/** Hand-written spine lines for the focus openings: premise + the key theoretical branches, SAN only. */
export const SEEDS = {
  vienna: [
    // 2...Nf6 3.Bc4: the main Vienna Game
    'e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Be7 Nf3 Nc6 Nxe5 O-O Nxc6 dxc6 d4 Bf6 Qf3',
    'e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6 Nb5 g6 Qf3 f5 Qd5 Qe7 Nxc7+ Kd8 Nxa8 b6',
    'e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Be7 Nf3 Nc6 Nxe5 Nxe5 Qxe5 O-O Qf4',
    'e4 e5 Nc3 Nf6 Bc4 Nxe4 Nxe4 d5 Bd3 dxe4 Bxe4 Bd6 Qh5 O-O',
    'e4 e5 Nc3 Nf6 Bc4 Bb4 Nf3 d6 d3 Nc6 Bd2 Bxc3 Bxc3 Be6 Bb5 Qd7 O-O',
    'e4 e5 Nc3 Nf6 Bc4 Nc6 d3 Na5 Nf3 Nxc4 dxc4 Bc5 Qe2 d6 h3 O-O Bg5',
    'e4 e5 Nc3 Nf6 Bc4 c6 Nf3 d5 exd5 cxd5 Bb5+ Nc6 Ne5 Bd6 d4 exd4 Qe2+ Be6',
    // 2...Nc6
    'e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bb4 Nf3 d6 Bd2 O-O O-O Bxc3 Bxc3 Bg4 h3 Bh5 Nh4',
    'e4 e5 Nc3 Nc6 Bc4 Bc5 Qg4 Qf6 Nd5 Qxf2+ Kd1 Kf8 Nxc7 Nf6 Qf3 Qxf3+ Nxf3 Nd4 Nxa8 Nxf3 gxf3 Bxa8',
    'e4 e5 Nc3 Nc6 Bc4 Bc5 Qg4 Qf6 Nd5 Qxf2+ Kd1 Qxc2+ Kxc2 Bxd4+',
    'e4 e5 Nc3 Nc6 Bc4 Bc5 d3 Nf6 Nf3 d6 Bg5 h6 Bh4 g5 Bg3 Nh5 Nd5 Nxg3 hxg3 Bg4 c3',
    'e4 e5 Nc3 Nc6 Bc4 Nf6 Nf3 Nxe4 Nxe4 d5 Bd3 dxe4 Bxe4 f5 Bxc6+ bxc6 Nxe5',
    // other 2nd moves
    'e4 e5 Nc3 Bc5 Nf3 d6 Na4 Bb6 Nxb6 axb6 d4 exd4 Nxd4 Nf6 Bd3 O-O O-O Re8',
    'e4 e5 Nc3 d6 Bc4 Be6 Bb3 Nc6 Nf3 Nf6 d3 Be7 O-O O-O Ng5',
    'e4 e5 Nc3 Nf6 g3 d5 exd5 Nxd5 Bg2 Nxc3 bxc3 Bd6 Nf3 O-O O-O',
    'e4 e5 Nc3 f5 d3 Nf6 f4 Nc6 Nf3 d6 fxe5 dxe5 exf5 Bxf5 Bg5',
    'e4 e5 Nc3 Bb4 Qg4 Qf6 Nd5 Qxf2+ Kd1 Kf8 Nxb4 Nc6 Qd7',
  ],
  'vienna-gambit': [
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3 f5 exf6 Bxf6 O-O Nxc3 bxc3 Nc6 Qe2 Bg4 Bf4 Bxf3 Qxf3 Qd7',
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3 f5 exf6 Bxf6 O-O Nxc3 bxc3 Nc6 Qe2 Bg4 Bf4 Bxf3 Qxf3 Qd7',
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Qf3 Nxc3 bxc3 Qh4+ Qf2 Qxf2+ Kxf2 Bc5+ d4 Be7 Nf3',
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Bg4 Qe2 Nxc3 dxc3 Be7 Qf2 Nc6 Bf4',
    'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 Nc6 d4 d6 Nd5 Qd7 Nxf4 dxe5 dxe5',
    'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3 d6 d4 dxe5 Nxe5 Nf6 Bc4 Be7 O-O O-O',
    'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 g5 d4 Bg7 h4 h6 hxg5 hxg5 Rxh8 Bxh8',
    'e4 e5 Nc3 Nf6 f4 Nc6 fxe5 Nxe5 d4 Ng6 e5 Ng8 Nf3 Be7 Bd3',
    'e4 e5 Nc3 Nf6 f4 Nc6 Nf3 d5 fxe5 Nxe4 Nxe4 dxe4 Qe2 Qd5',
    'e4 e5 Nc3 Nf6 f4 Bc5 fxe5 Nxe4 Nf3 d6 d4 Bb4 Bd3 Nxc3 bxc3 Bxc3+ Bd2 Bxa1 Qxa1',
    'e4 e5 Nc3 Nf6 f4 d6 Nf3 Nc6 Bb5 Bd7 d4 exd4 Nxd4 Be7 O-O O-O',
    'e4 e5 Nc3 Nf6 f4 Nc6 Nf3 d6 Bb5 Bd7 d3 Be7 Qe2 O-O O-O',
    'e4 e5 Nc3 Nf6 f4 d5 exd5 Nxd5 Nf3 Bd6 Nxd5 Qxd5 d4 O-O Be3',
    'e4 e5 Nc3 Nf6 f4 d5 d3 Nc6 Nf3 dxe4 dxe4 Bb4 Bd2',
    'e4 e5 Nc3 Nf6 f4 Nxe4 Nxe4 d5 Ng3 dxe4 Qe2 exf3 Qxe5+ Be7 Qxe5',
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Nxc3 dxc3 Be7 Bd3 Nc6 Be3 Bg4 Qd2',
  ],
  dragon: [
    // Yugoslav Attack: 6.Be3 Bg7 7.f3 O-O 8.Qd2 Nc6
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8 Bb3 Ne5 h4 h5 Bg5 Rc5 Kb1 Re8',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 O-O-O Nxd4 Bxd4 Be6 Kb1 Qc7 g4 Rfc8 h4 Ne8',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bh6 Bxh6 Qxh6 Qa5 O-O-O Rfc8 h4 Nxd4 Bxd4 Qxa2',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 O-O-O d5 exd5 Nxd5 Nxc6 bxc6 Bd4 e5 Bc5 Be6',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 Nc6 Qd2 O-O O-O-O Nxd4 Bxd4 Be6 Kb1 Qc7 g4 Rfc8 h4 b5',
    // Classical 6.Be2
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 O-O O-O Nb3 Be6 f4 Qc8 Kh1 Nc6 Bf3 Rb8',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 O-O O-O Nb3 a5 a4 Be6 f4 Nc6 Bf3',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 Be3 Nc6 O-O O-O Nb3 Be6 f4 Qc8 Kh1 Rb8',
    // Fianchetto / Maroczy-type
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 g3 Bg7 Bg2 Nc6 Nde2 O-O O-O Be6 Nd5',
    // 6.Bc4, 6.f4, 6.Bg5, 6.h3
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Bc4 Bg7 h3 O-O Bb3 Nc6 Be3 Bd7 f4 Na5',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bc4 Nc6 O-O Bg4',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Bg5 Bg7 Qd2 Nc6 O-O-O O-O Nb3 a5 a4',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 h3 Bg7 g4 Nc6 Be3 O-O Qd2 Nxd4 Bxd4 Be6',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Nxc6',
  ],
  'kings-indian': [
    // Classical main line
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Be3 f5 f3 f4 Bf2 g5 a4 Ng6 Nd3 Nf6',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nbd7 Be3 Ng4 Bg5 Qe8 dxe5 dxe5 Nd5 Nh6',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O exd4 Nxd4 Re8 f3 c6 Kh1 d5',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe4 Qxd8 Rxd8 Nxe5 Nbd7 Nxd7 Bxd7',
    // Sämisch
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5 Qd2 Qh4+ g3 Nxg3 Qf2 Nh5 O-O-O f5',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 Nge2 Nc6 Qd2 Rb8 d5 Na5 Ng3 a6',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 Nc6 Nge2 a6 Qd2 Rb8 Bh6 b5',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 Nge2 c6 Qd2 Nbd7 O-O-O b5',
    // Four Pawns
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 cxd5 Bg4 O-O Nbd7',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 Na6 Be2 c5 d5 e6 O-O exd5 cxd5 Bg4',
    // Averbakh
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5 h6 Bf4 g5 Bg3 Nh5 Qd2 Nxg3 hxg3 e6',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5 h6 Be3 e6 Qd2 exd5 cxd5 Kh7 Nf3 a6',
    // Fianchetto and 3.Nf3 systems
    'd4 Nf6 c4 g6 g3 Bg7 Bg2 O-O Nc3 d6 Nf3 Nbd7 O-O e5 e4 c6 h3 Qb6',
    'd4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 c6 h3 Qb6',
    'd4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O e4 d6 h3 e5 Be3 Nc6 d5 Ne7 Nd2 Nd7',
    // Bd3 / h3 lines and exchange
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O h3 e5 d5 a5 Bg5 h6 Be3 Na6 Bd3 Nc5',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Bd3 Nbd7 O-O e5 Be3 Ng4 Bg5 Qe8',
  ],
};

/* ------------------------------------------------------------------------------------------------------------------
 * Coverage courses (js/data/openings5.js): the answers to every first reply. They use a TIGHT learner tolerance and a deeper
 * verification search; `ban` lists paths the opponent never enters because another course already owns them.
 * ------------------------------------------------------------------------------------------------------------------ */
const FIRST_E4 = ['e4 e5', 'e4 c5', 'e4 e6', 'e4 c6', 'e4 d5', 'e4 Nf6'];
Object.assign(CONFIG, {
  alapin: { premise: 'e4 c5 c3', tight: true, target: 30, prefer: ['d4', 'Nf3', 'exd5', 'e5', 'Be2', 'O-O', 'Be3', 'Na3', 'Nbd2', 'Bd3', 'h3', 'Bc4'] },
  'french-advance': { premise: 'e4 e6 d4 d5 e5', tight: true, target: 34, prefer: ['c3', 'Nf3', 'Be2', 'O-O', 'Na3', 'Bd3', 'a3', 'Be3', 'Qd2', 'h4', 'Nbd2', 'Bb5+', 'dxc5'] },
  'caro-advance': { premise: 'e4 c6 d4 d5 e5', tight: true, target: 32, prefer: ['Nf3', 'Be2', 'O-O', 'c3', 'Na3', 'Be3', 'Nbd2', 'h4', 'Nh3', 'Bd3', 'Bxf5'] },
  'scandi-white': { premise: 'e4 d5 exd5', tight: true, target: 30, prefer: ['Nc3', 'd4', 'Nf3', 'Bc4', 'c4', 'Be2', 'Bd2', 'Ne5', 'Bf4', 'Bd3'] },
  'pirc-white': { premise: 'e4 d6 d4 Nf6 Nc3', tight: true, target: 34, prefer: ['Be3', 'Qd2', 'Bd3', 'f3', 'O-O-O', 'h4', 'Nf3', 'Be2', 'Bc4', 'Bg5', 'Nge2'] },
  'alekhine-white': { premise: 'e4 Nf6 e5 Nd5 d4', tight: true, target: 32, prefer: ['Nf3', 'c4', 'Bc4', 'Nc3', 'Be2', 'h3', 'O-O', 'Nbd2', 'Bg5', 'Qe2', 'a4'] },
  'e4-rare-white': { premise: 'e4', tight: true, target: 40, ban: [...FIRST_E4, 'e4 d6 d4 Nf6'], prefer: ['d4', 'Nc3', 'Nf3', 'Be3', 'Qd2', 'Be2', 'Bd3', 'O-O', 'f4', 'Bc4', 'h3', 'e5'] },
  'london-rare': { premise: 'd4', tight: true, target: 36, ban: ['d4 d5', 'd4 Nf6', 'd4 e6', 'd4 c6'], prefer: ['Nf3', 'Bf4', 'e3', 'c3', 'Nbd2', 'Bd3', 'h3', 'Qb3', 'Qc2', 'Ne5', 'O-O', 'c4'] },
  'english-rare': { premise: 'c4', tight: true, target: 36, ban: ['c4 e5', 'c4 c5', 'c4 Nf6', 'c4 e6'], prefer: ['Nc3', 'g3', 'Bg2', 'Nf3', 'O-O', 'd3', 'e3', 'a3', 'Rb1', 'b4', 'd4', 'cxd5'] },
  'anti-sicilian': { premise: 'e4 c5', tight: true, target: 34, ban: ['e4 c5 Nf3 d6 d4', 'e4 c5 Nf3 e6 d4', 'e4 c5 Nf3 Nc6 d4', 'e4 c5 d4 cxd4 Nf3', 'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Nxd7 d4'], prefer: ['d6', 'Nf6', 'Nc6', 'g6', 'e6', 'd5', 'Bd7', 'Bg7', 'O-O', 'dxc3', 'Qb6', 'cxd4'] },
  'french-sidelines': { premise: 'e4 e6', tight: true, target: 30, ban: ['e4 e6 d4 d5 Nc3', 'e4 e6 d4 d5 e5', 'e4 e6 d4 d5 exd5', 'e4 e6 d4 d5 Nd2', 'e4 e6 Nc3 d5 d4'], prefer: ['d5', 'c5', 'Nc6', 'Nf6', 'Be7', 'O-O', 'dxe4', 'Bd6', 'Qd7', 'b6', 'Bb7'] },
  'caro-sidelines': { premise: 'e4 c6', tight: true, target: 30, ban: ['e4 c6 d4 d5 Nc3', 'e4 c6 d4 d5 e5', 'e4 c6 d4 d5 exd5', 'e4 c6 d4 d5 Nd2', 'e4 c6 Nc3 d5 d4'], prefer: ['d5', 'Bf5', 'Nf6', 'e6', 'Be7', 'dxe4', 'Nd7', 'Bg4', 'O-O', 'Qb6', 'c5'] },
  'open-game-black': { premise: 'e4 e5', tight: true, target: 40, ban: ['e4 e5 Nf3 Nc6 Bc4', 'e4 e5 Nf3 Nf6'], prefer: ['Nc6', 'a6', 'Nf6', 'Be7', 'b5', 'd6', 'O-O', 'Bc5', 'exd4', 'Nxd4', 'Bb7', 'd5'] },
  'd4-d5-sidelines': { premise: 'd4 d5', tight: true, target: 36, ban: ['d4 d5 c4'], prefer: ['Nf6', 'c5', 'e6', 'Bf5', 'Bg4', 'Nc6', 'c6', 'Bd6', 'Qb6', 'Nbd7', 'Be7', 'O-O', 'h6'] },
  'd4-nf6-sidelines': { premise: 'd4 Nf6', tight: true, target: 36, ban: ['d4 Nf6 c4'], prefer: ['d5', 'e6', 'c5', 'Ne4', 'g6', 'Bg7', 'Bd6', 'O-O', 'Bb4+', 'Nc6', 'b6', 'Bb7', 'Be7', 'd6', 'c6'] },
  'flank-black': { premise: '', tight: true, target: 36, ban: ['e4', 'd4'], prefer: ['d5', 'e5', 'Nf6', 'c5', 'g6', 'Bg7', 'Nc6', 'Be7', 'O-O', 'e6', 'c6'] },
});

Object.assign(SEEDS, {
  alapin: ['e4 c5 c3 d5', 'e4 c5 c3 Nf6', 'e4 c5 c3 e6', 'e4 c5 c3 d6', 'e4 c5 c3 Nc6', 'e4 c5 c3 g6', 'e4 c5 c3 Qa5', 'e4 c5 c3 e5', 'e4 c5 c3 b6', 'e4 c5 c3 d5 exd5 Qxd5', 'e4 c5 c3 d5 exd5 Nf6'],
  'french-advance': ['e4 e6 d4 d5 e5 c5', 'e4 e6 d4 d5 e5 b6', 'e4 e6 d4 d5 e5 Nc6', 'e4 e6 d4 d5 e5 Qd7'],
  'caro-advance': ['e4 c6 d4 d5 e5 Bf5', 'e4 c6 d4 d5 e5 e6', 'e4 c6 d4 d5 e5 c5', 'e4 c6 d4 d5 e5 Qb6', 'e4 c6 d4 d5 e5 Bg4', 'e4 c6 d4 d5 e5 Nd7'],
  'scandi-white': ['e4 d5 exd5 Qxd5', 'e4 d5 exd5 Nf6', 'e4 d5 exd5 c6', 'e4 d5 exd5 Qxd5 Nc3 Qa5', 'e4 d5 exd5 Qxd5 Nc3 Qd6', 'e4 d5 exd5 Qxd5 Nc3 Qd8', 'e4 d5 exd5 Qxd5 Nc3 Qe5+'],
  'pirc-white': ['e4 d6 d4 Nf6 Nc3 g6', 'e4 d6 d4 Nf6 Nc3 e5', 'e4 d6 d4 Nf6 Nc3 c6', 'e4 d6 d4 Nf6 Nc3 Nbd7', 'e4 d6 d4 Nf6 Nc3 Bg4', 'e4 d6 d4 Nf6 Nc3 c5', 'e4 d6 d4 Nf6 Nc3 e6'],
  'alekhine-white': ['e4 Nf6 e5 Nd5 d4 d6', 'e4 Nf6 e5 Nd5 d4 g6', 'e4 Nf6 e5 Nd5 d4 c6', 'e4 Nf6 e5 Nd5 d4 e6', 'e4 Nf6 e5 Nd5 d4 Nb6', 'e4 Nf6 e5 Nd5 d4 Nc6'],
  'e4-rare-white': ['e4 g6', 'e4 Nc6', 'e4 b6', 'e4 a6', 'e4 b5', 'e4 f5', 'e4 Nh6', 'e4 h6', 'e4 d6', 'e4 a5', 'e4 g5', 'e4 Na6', 'e4 f6', 'e4 g6 d4 Bg7', 'e4 g6 d4 d6', 'e4 Nc6 Nf3 d6', 'e4 Nc6 d4 d5', 'e4 d6 d4 g6', 'e4 d6 d4 e5', 'e4 d6 d4 Nd7', 'e4 d6 d4 c6'],
  'london-rare': ['d4 c5', 'd4 f5', 'd4 g6', 'd4 d6', 'd4 Nc6', 'd4 e5', 'd4 b6', 'd4 Na6', 'd4 a6', 'd4 h6', 'd4 b5', 'd4 c5 Nf3', 'd4 f5 Bg5', 'd4 g6 Nf3', 'd4 d6 Nf3'],
  'english-rare': ['c4 c6', 'c4 d5', 'c4 g6', 'c4 f5', 'c4 b6', 'c4 Nc6', 'c4 d6', 'c4 b5', 'c4 a6', 'c4 h6', 'c4 g5', 'c4 d5 cxd5 Nf6', 'c4 d5 cxd5 Qxd5', 'c4 c6 Nf3 d5'],
  'anti-sicilian': ['e4 c5 c3', 'e4 c5 Nc3', 'e4 c5 f4', 'e4 c5 d3', 'e4 c5 g3', 'e4 c5 b3', 'e4 c5 Ne2', 'e4 c5 Bc4', 'e4 c5 d4 cxd4 c3', 'e4 c5 Nf3 d6 Bb5+', 'e4 c5 Nf3 d6 c3', 'e4 c5 Nf3 d6 Nc3', 'e4 c5 Nf3 d6 g3', 'e4 c5 Nf3 d6 d3', 'e4 c5 Nf3 d6 Bc4', 'e4 c5 Nf3 d6 b3'],
  'french-sidelines': ['e4 e6 d3', 'e4 e6 Nf3', 'e4 e6 Qe2', 'e4 e6 c4', 'e4 e6 b3', 'e4 e6 Nc3', 'e4 e6 f4', 'e4 e6 g3', 'e4 e6 Bc4', 'e4 e6 d4 d5 Bd3', 'e4 e6 d4 d5 Nf3', 'e4 e6 d4 d5 f3', 'e4 e6 d4 d5 c4'],
  'caro-sidelines': ['e4 c6 Nc3', 'e4 c6 d3', 'e4 c6 c4', 'e4 c6 Nf3', 'e4 c6 Bc4', 'e4 c6 g3', 'e4 c6 b3', 'e4 c6 Qf3', 'e4 c6 d4 d5 f3', 'e4 c6 d4 d5 Bd3', 'e4 c6 d4 d5 Nf3', 'e4 c6 d4 d5 c4'],
  'open-game-black': ['e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 Nc6 d4', 'e4 e5 Nf3 Nc6 Nc3', 'e4 e5 Nf3 Nc6 d3', 'e4 e5 Nf3 Nc6 c3', 'e4 e5 Nc3', 'e4 e5 Bc4', 'e4 e5 f4', 'e4 e5 d4', 'e4 e5 Qh5', 'e4 e5 d3', 'e4 e5 Ne2', 'e4 e5 Nf3 Nc6 Bb5 a6'],
  'd4-d5-sidelines': ['d4 d5 Nf3', 'd4 d5 Bf4', 'd4 d5 Bg5', 'd4 d5 e3', 'd4 d5 Nc3', 'd4 d5 c3', 'd4 d5 f4', 'd4 d5 g3', 'd4 d5 Nd2', 'd4 d5 h3', 'd4 d5 Nf3 Nf6 Bf4', 'd4 d5 Nf3 Nf6 e3', 'd4 d5 Nf3 Nf6 Bg5'],
  'd4-nf6-sidelines': ['d4 Nf6 Bg5', 'd4 Nf6 Nf3', 'd4 Nf6 Bf4', 'd4 Nf6 Nc3', 'd4 Nf6 g3', 'd4 Nf6 e3', 'd4 Nf6 f3', 'd4 Nf6 Nd2', 'd4 Nf6 h3', 'd4 Nf6 Nf3 e6', 'd4 Nf6 Nf3 g6'],
  'flank-black': ['Nf3', 'c4', 'g3', 'b3', 'f4', 'Nc3', 'b4', 'e3', 'd3', 'c3', 'a3', 'Nh3', 'g4', 'h4', 'a4', 'Na3', 'Nf3 d5 g3', 'Nf3 d5 c4', 'Nf3 d5 d4', 'Nf3 d5 b3', 'c4 e5 Nc3', 'c4 Nf6 Nc3', 'c4 e5 g3'],
});
