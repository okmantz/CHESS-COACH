# Opening fixes (Dec 2026)

Every learner move in all 44 courses (12,428 positions) was checked with Stockfish. Pass 1 ran at 0.6 s/position. Moves outside the top 2 were then scored on their own, and anything 0.30+ pawns worse got a deep re-check (2.5 s, MultiPV 3). A move was replaced only when the deep search confirmed a loss of 0.35+ pawns (0.60+ for the course's own thematic moves, e.g. the London's Bf4), unless the position stayed clearly winning. The moves that define each opening (its premise, e.g. 3.f4 in the King's Gambit) were not judged. Each replaced line continues with the engine's main line, and those new moves were checked too.

80 positions corrected:

| Course | Line | Was | Now | Cost of old move |
|---|---|---|---|---|
| alekhine-white | 4…Nb4 5.Nf3 Bg7 6.h4 | 5.Nf3 | 5.h4 | 0.62 |
| alekhine-white | 4.c4 Nb6 5.Qe2 d6 | 5.Qe2 | 5.Nc3 | 0.70 |
| caro-kann | 5.Bf4 e6 6.f3 Nf6 | 5…e6 | 5…Nf6 | 0.78 |
| caro-kann | 5.g4 Bg6 6.h4 h5 | 7…Nd7 | 7…hxg4 | 0.82 |
| caro-kann | 5.c3 Nd7 6.Be2 Be7 | 10…Qc7 | 10…b5 | 0.61 |
| catalan | 5…Bb7 6.Bg2 bxc4 7.bxc4 | 9.O-O | 9.Nh4 | 0.67 |
| dragon | 9.O-O-O Nxd4 10.Bxd4 Be6 | 9…Nxd4 | 9…d5 | 0.66 |
| dragon | 6…Bg7 7.Nf3 O-O 8.Bc4 | 9…Bg4 | 9…b5 | 0.49 |
| dutch | 4.h4 Bb4 5.Qd3 d6 | 8…a5 | 8…Bxc3 | 0.60 |
| e4-rare-white | Duras Gambit · 2…e5 3.d4 Qe7 4.Nf3 | 3.d4 | 3.Qh5+ | 0.91 |
| e4-rare-white | Barnes Defense · 2.Nc3 e6 3.d4 Bb4 | 9.Bxh7+ | 9.Nxe5 | 0.57 |
| e4-rare-white | Nimzowitsch Defense: Williams Variation · 2.Nf3 d6 3.d4 Nf6 | 10.Bg5 | 10.Bc4 | 0.74 |
| e4-rare-white | Borg Defense · 2.Nc3 e6 3.d4 d5 | 10.g3 | 10.Bxc6+ | 0.47 |
| evans | 5.d4 d6 6.dxe5 Bg4 | 7.Bg5 | 7.exd6 | 0.36 |
| evans | 7…g5 8.Qb3 Na5 9.Qa4+ | 8.Qb3 | 8.Bb5 | 0.69 |
| french | 6.Be2 Nge7 7.Na3 Bd7 | 7…Bd7 | 7…cxd4 | 2.24 |
| french-advance | 4…Bd7 5.Bd3 a6 6.Nf3 | 7.O-O | 7.Ng5 | 0.70 |
| grunfeld | 6.Qd1 dxc4 7.e4 c5 | 9…O-O | 9…Nxd5 | 0.76 |
| grunfeld | 5.Qb3 c5 6.Nxd5 Nxd5 | 9…e5 | 9…Qa5+ | 1.09 |
| kings-gambit | 4…Nd7 5.Be2 Ne7 6.O-O | 5.Be2 | 5.dxe5 | 0.66 |
| kings-gambit | 3.d4 Nf6 4.Nc3 Nbd7 | 6.Ng5 | 6.O-O | 0.71 |
| kings-gambit | 4…a6 5.Be3 Nf6 6.Be2 | 6.Be2 | 6.h3 | 0.38 |
| kings-gambit | 3…Bd6 4.d4 e4 5.Ne5 | 7.Bc4 | 7.Nxe4 | 0.90 |
| kings-gambit | 5…a5 6.Bg5 h6 7.Bxf6 | 9.Qd2 | 9.Nxc7+ | 1.08 |
| kings-gambit | 4…d5 5.Bb5 Bb4 6.Nxe5 | 10.Nc3 | 10.Ne3 | 0.61 |
| kings-gambit | 4…e4 5.Ne5 Bd6 6.Bb5+ | 10.Ne3 | 10.Qe2 | 0.59 |
| kings-indian | 3…c6 4.Nc3 Bg7 5.e4 | 7…a6 | 7…h5 | 0.61 |
| kings-indian | 5.Bg2 cxd4 6.Qxd4 Nc6 | 9…Rb8 | 9…Ne4 | 0.65 |
| kings-indian | 5.e3 c5 6.dxc5 Nc6 | 11…Nxe4 | 11…Bg4 | 0.57 |
| nimzo-indian | 5.Ne2 d5 6.a3 Be7 | 8…b6 | 8…c6 | 1.75 |
| open-game-black | King's Gambit Declined: Falkbeer Countergambit, Milner-Barry Variation · 3.Nc3 exf4 4.Nf3 d4 | 3…exf4 | 3…d4 | 0.41 |
| petroff | 5.Nc3 d5 6.Nxe4 Nc6 | 6…Nc6 | 6…dxe4 | 0.62 |
| petroff | 5.Nc3 c6 6.Nxe5 d5 | 9…Ne6 | 9…f6 | 0.76 |
| petroff | 5.Bd3 d5 6.O-O Nc6 | 10…exd3 | 10…Qh4 | 1.03 |
| pirc | 6.Bg2 c6 7.dxe5 Nxe4 | 6…c6 | 6…exd4 | 0.61 |
| pirc | 7.Bd3 b5 8.O-O a6 | 9…exd4 | 9…Bb7 | 0.61 |
| pirc | 6.Bd2 a6 7.O-O-O Nbd7 | 11…b4 | 11…Bd6 | 1.40 |
| pirc | 4…Nbd7 5.Be3 c6 6.a3 | 11…O-O-O | 11…d5 | 0.39 |
| pirc-white | 4…a6 5.Be3 Ng4 6.Bg5 | 7.h3 | 7.Qxd8+ | 1.32 |
| pirc-white | 4…dxc5 5.Qxd8+ Kxd8 6.Nf3 | 7.Be3 | 7.Ng5 | 0.61 |
| principles | 3.exd5 e4 4.Qe2 Nf6 | 8.g3 | 8.h3 | 0.56 |
| principles | 4…Qa5 5.Bc4 Nc6 6.O-O | 10.Re1 | 10.Bb5+ | 0.69 |
| principles | 5…Qf6 6.O-O d6 7.Bb5 | 11.Nxb6 | 11.Bxc6 | 0.86 |
| qga | 4.Nc3 Bd7 5.Qxc4 e5 | 6…Nb4 | 6…exd4 | 0.37 |
| qga | 5.g3 b5 6.Bg2 Bb7 | 10…cxd4 | 10…c3 | 0.70 |
| qga | 5.Bd2 Bg4 6.Ne5 Qxd4 | 10…Qg5 | 10…Qxd1+ | 0.54 |
| qga | 5.Bd2 Bg4 6.Ne5 Qxd4 | 11…O-O-O+ | 11…Ne4 | 0.50 |
| qgd | 4.Nf3 c5 5.cxd5 cxd4 | 8…Nf6 | 8…Nxc3 | 0.65 |
| queens-gambit | 4…Qxd5 5.Nc3 Qd8 6.Bf4 | 6.Bf4 | 6.e4 | 0.48 |
| ruy-lopez | 5…fxe4 6.Bxc6 dxc6 7.Nxe4 | 6.Bxc6 | 6.Nxe4 | 0.64 |
| ruy-lopez | 6…h5 7.d4 b5 8.Bb3 | 8.Bb3 | 8.dxe5 | 0.72 |
| ruy-lopez | 5…f5 6.d4 fxe4 7.Nxe5 | 9.h3 | 9.Nc3 | 0.84 |
| ruy-lopez | 5…c6 6.Ba4 Nh6 7.O-O | 9.f4 | 9.Nf3 | 1.10 |
| ruy-lopez | 5…a6 6.Bxc6 dxc6 7.O-O | 9.d4 | 9.d3 | 0.80 |
| scandi-white | Scandinavian Defense: Valencian Variation · 4…Nf6 5.d4 e6 6.Bd3 | 8.Be3 | 8.dxc5 | 0.36 |
| scandi-white | Scandinavian Defense: Modern Variation · 4…e6 5.cxb7 Bxb7 6.Nf3 | 9.O-O | 9.dxe5 | 1.14 |
| scandi-white | 3…Ne7 4.Nf3 Nxd5 5.Nxe5 | 9.Bb5 | 9.Ng4 | 0.65 |
| scandinavian | 5.a3 Nc6 6.Nf3 Qa5 | 8…Nf6 | 8…Bxc5 | 0.77 |
| scotch | 5…h6 6.h3 Nf6 7.Qd2 | 6.h3 | 6.dxe5 | 0.73 |
| scotch | 6…b6 7.Be3 Nc6 8.Qc4 | 7.Be3 | 7.Bf4 | 0.72 |
| scotch | 5…g6 6.Nd5 Bd7 7.Be3 | 7.Be3 | 7.Nb5 | 1.07 |
| sicilian | 8.Be2 Be7 9.Nd5 Nbd7 | 12…h6 | 12…Nc5 | 0.64 |
| slav | 5.Bf4 e6 6.a4 b5 | 7…Be7 | 7…Bb7 | 1.13 |
| slav | 5.Nbd2 Nbd7 6.cxd5 cxd5 | 8…Bh5 | 8…Be6 | 0.38 |
| slav | 5.Nc3 e6 6.Bf4 Bd6 | 9…O-O | 9…Nc6 | 0.94 |
| two-knights | 7.Bb5 Na5 8.exd5 a6 | 7…Na5 | 7…dxe4 | 0.87 |
| two-knights | 7.Qe2 Na5 8.a4 h6 | 8…h6 | 8…Nxc4 | 0.64 |
| two-knights | 4…Be7 5.d3 O-O 6.h3 | 8…Bf5 | 8…Bf6 | 0.64 |
| two-knights | 5.Nbd2 O-O 6.a3 d5 | 9…h6 | 9…Bg4 | 0.74 |
| two-knights | 6.O-O d5 7.Bb3 Bc5 | 11…O-O | 11…O-O-O | 0.70 |
| vienna | 3…c6 4.Nf3 d5 5.exd5 | 5.exd5 | 5.Bb3 | 0.47 |
| vienna | 3…Nd4 4.Nf3 Nxf3+ 5.Qxf3 | 6.O-O | 6.g4 | 0.85 |
| vienna | 4…Qa5 5.O-O Be7 6.d4 | 11.Bxf6 | 11.d5 | 0.69 |
| vienna-gambit | 4…d5 5.exf6 Qxf6 6.Nf3 | 6.Nf3 | 6.Qe2+ | 0.67 |
| vienna-gambit | 4…Bg4 5.d3 Nc6 6.Be3 | 6.Be3 | 6.Be2 | 0.68 |
| vienna-gambit | 4.fxe5 Nxe5 5.d4 Ng6 | 8.Bd3 | 8.Bc4 | 0.94 |
| vienna-gambit | 6…Nd7 7.Nf3 Nxf6 8.e5 | 9.Bc4 | 9.c4 | 0.80 |
| vienna-gambit | 4.fxe5 Nxe4 5.Nf3 Be7 | 11.Ba3 | 11.Qe1 | 0.66 |
| vienna-gambit | 6…f5 7.exf6 Bxf6 8.Bd3 | 12.Bxc7 | 12.Nxc7 | 1.20 |
| vienna-gambit | 5…g5 6.d4 d5 7.h4 | 12.Nh5 | 12.gxf3 | 0.48 |

Re-run the check any time: node scripts/verify-openings.mjs all 1500 40

## King's Indian, Classical main line (checked again)

The first King's Indian line ran `9.Be3 Re8 10.f3 Nh5 11.f4 Nf6`. Stockfish (depth 34-36): after 11.f4 the retreat ...Nf6 is clearly best (+0.41 against +0.90 or worse for every other move),
but 10...Nh5 is only second best (+0.73 against +0.60 for 10...Nxd4) and 11.f4 is one of White's weaker replies, so the line taught a detour for nothing.
It now runs `10...Nxd4 11.Bxd4 a5 12.Qd2 Bd7 13.Rf2 a4 14.Be3 Qe7`: every learner move is the engine's first or equal-first choice (the worst is 1 cp off), and each one has a written reason.
Every other "knight goes out and straight back" sequence in the 44 courses was checked too: all are within 26 cp of the engine's choice.
