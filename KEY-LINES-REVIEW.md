# Key 5 engine review

`scripts/verify-keylines.mjs` checked every move of the Key 5 lines of all 44 openings with the bundled Stockfish: 3,771 positions at ~0.8 s each.
Only 22 moves were flagged. Each was re-searched at depth 28 (4 s, 6 lines). Most of them turned out to be fine: the loss shrank to 0-30 cp, or it was a deliberate gambit or premise move.

Moves that are still worth a look (the learner's move is playable but not the engine's first choice, by roughly 0.4-0.7 pawns):

| Opening | Line | Move | Engine prefers |
|---|---|---|---|
| Scandinavian | 3.Nf3 Bg4 4.Be2 Nc6 | ply 12 ...Bf5 (-44 cp) | ...h5 |
| King's Indian | 3...Bg7 4.e4 d6 5.Nf3 | ply 24 ...Rb8 (-46 cp) | ...Ng4 |
| Alekhine (White) | 4.Nf3 d6 5.Be2 dxe5 | ply 21 Nc3 (-68 cp) | Rfd1 |
| French | 3...c5 4.Ngf3 Nc6 5.exd5 | ply 12 ...Be7 | ...Qxd5 / ...Qe7 |

Opponent moves flagged in the gambit lines (Vienna Gambit, Scotch, Scandinavian) are the *refutation attempts* the course teaches you to beat, not moves you play.
These were not changed: they are playable moves with a clear idea, and the existing courses were already corrected in OPENING-FIXES.md.
Re-run with `node scripts/verify-keylines.mjs 0 2 800` and `... 1 2 800`.
