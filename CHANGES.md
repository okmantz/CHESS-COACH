# Chess Coach update 5: openings into middlegame positional training

Unzip at the root of the repo and let it replace the files. This applies on top of update 4, which is already in your repo. This file replaces the earlier CHANGES.md.

## Train > Opening → Middlegame (also on Today)
- Pick your openings and variations: main line and key variations, or every variation.
- Opening part: from memory (slips are counted), with the moves shown, or skipped.
- Then 6, 12 or 20 middlegame decisions per position. List two to four candidate moves, step through each line and see how the board changes, judge each ending, then choose.
- The verdict says which move is best and why. Play the best move or your own; their reply comes and the game goes on.
- Hints before you choose: their threat, strengths and weaknesses, plan.
- Optional: find their best reply before the line is shown.
- Next position, Back a move and Ask the coach. Missed positions come back later.

## Verdicts now explain themselves
- SCOPE and calculation verdicts list the reasons under each move, not just a number.
- The side to move comes first in their status lines, so phones no longer cut it off.

## Files
New: js/learn/lines.js, js/linesplan.js, js/positional.js, tests/positional.test.mjs.
Changed: js/pages/train.js, js/pages/home.js, js/learn/calcflow.js, js/learn/calc.js, js/learn/scope.js, css/training.css, README.md, CHANGES.md, sw.js.

## Cleanup you have to do by hand
A file called `.git-index` (a stray copy of a git index) is committed at the repo root. Delete it on GitHub; a zip cannot remove files.

## Accuracy, coach, adaptive puzzles and more grandmaster games

- **Move verdicts** (position trainer, calculation drills, Ask the coach): every move is now played out and searched on
  its own, to the same depth, and close calls are searched again deeper (`js/deepjudge.js`). "Just as good" now needs a
  gap of 0.3 pawns or less. The verdict shows the pawn gap and their best reply.
- **Opening → Middlegame:** you find their best reply before the line is shown; new buttons to ask about any move with
  it already on the board, with one-tap "captures" questions.
- **Smoother moves:** a dragged piece is no longer replayed from its old square; explanations are written after the
  piece has landed; piece pictures are preloaded.
- **Puzzles:** the difficulty moves up and down with your answers and uses the stronger puzzle pack. The flat
  630/730/770 ratings are replaced by estimates. A missed puzzle is no longer counted twice.
- **Grandmasters:** six more games (Fischer, Morphy, Anderssen, Lasker, Capablanca, Kasparov).
