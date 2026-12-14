# Chess Coach update 3 (Dec 14): SCOPE training

Unzip at the root of the repo and let it replace the files. This applies on top of update 2, which is already in your repo. This file replaces the earlier CHANGES.md.

## Where it is
Train > Tactics > "SCOPE: what to look for", right under "Checks, captures, threats".

## What it does
- The five questions, each graded on real positions: Safety, CCTA (with the tactic named and a link to puzzles of that theme), Objective (with the two endgame questions: king activity and passed pawns), Piece, Enemy reply.
- A course from 1200 to 2000 in four stages, plus Endgame SCOPE alongside. Each stage trains the letters that hold players back at that level and is passed on accuracy.
- Full SCOPE on one position, one-letter drills, and positions from your own games (about 40%), with the letter each game mistake points to.
- E is enforced the way it works in a game: if their reply refutes your move, you choose again.
- Eight short lessons: why SCOPE, the 1300 to 2000 plan, each letter, and endgame SCOPE.

## Files
New: js/scope.js, js/learn/scope.js, tests/scope.test.mjs.
Changed: js/ideas.js (exports pawn breaks), js/pages/train.js (route and Tactics row), css/redesign.css (SCOPE styles), README.md, sw.js (offline file list), CHANGES.md.

## Checks
All 190 Node tests pass, including 10 new SCOPE tests. I also ran the SCOPE logic with the engine on positions from every stage. I could not open the app in a browser here, so the screens were checked in code, not on a phone.
