# Chess Coach update: what changed

Unzip at the top of your repo (the paths inside match it) and commit. 26 files: 17 changed, 9 new, plus this note. All 177 tests pass (`node --test tests/*.test.mjs`).

## 1. Next and moves never get stuck
- Why it happened: if the Stockfish engine hung or crashed once, every later search waited behind it forever, so the board stayed locked and Next never appeared. In guided practice the opponent could also retry endlessly, and Next only showed after a step was finished.
- Now: every search has a time limit and a stuck engine is restarted. Every wait has a timeout and a simple fallback move. Skip or Next is visible during every wait in Tournament prep (middlegame and endgame practice), the gym, puzzles, the mistake trainer, lessons and the opening drill.

## 2. Argue with the coach
"Ask the coach" is now in the opening repertoire drill, guided practice, the gym, puzzles and Guess-the-move games. You can step through the moves and:
- ask why a move was played: what it stops (the opponent's idea if it were skipped) and what it prepares, plus what a pawn move like ...a5 is for;
- ask why a free pawn or piece was not taken, and see the line that punishes the capture;
- play your own move, or a different move for the opponent, and compare it with the engine.
In the opening drill, each opponent move has a "Why X?" chip and, when something is left hanging, a "Why not take?" chip.

## 3. Think it through (new middlegame trainer)
On Today, in Tournament prep's middlegame stage and in Middlegames. It trains the routine you use when there is no tactic:
1. Threat check: what would they play if it were their move?
2. Read the position, then choose the plan that fits.
3. Name two or three candidate moves on the board.
4. Choose one, then see every candidate checked, with why the best move works.
Each step is scored separately. After a few positions the coach names the step that costs you the most, and picks positions to train it. Positions come from your own middlegame mistakes first, so it gets much more useful once your games are imported (Progress > Import my games).

## Note on the game you sent
The PGN (Réti vs Alekhine, 1.g3 e5 ... 11...Nbxd5) is from the app's "Guess Alekhine's moves" exercise, not one of your games. I tested the new explanations on it (for example, the coach now explains that 10...Nb4 prepares ...Nxd3+ winning the queen, and that 11.Qc4 stops it). To tailor training to you, import your Chess.com or Lichess games, or send one of your own games.

## Files
New: js/coachpanel.js, js/moveidea.js, js/safeengine.js, js/thinking.js, js/learn/thinker.js, tests/engine-watchdog.test.mjs, tests/moveidea.test.mjs, tests/safeengine.test.mjs, tests/thinking.test.mjs.
Changed: js/engine.js, js/engine-host.js, js/app.js, js/askcoach.js, js/learn/guided.js, js/learn/gym.js, js/learn/continueplay.js, js/learn/lesson.js, js/learn/repdrill.js, js/learn/masters.js, js/pages/train.js, js/pages/learn.js, js/pages/prep.js, js/pages/home.js, css/polish.css, sw.js, README.md.
