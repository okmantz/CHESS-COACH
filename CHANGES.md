# Chess Coach update 4: reply questions, best-move training, rotating openings

Unzip at the root of the repo and let it replace the files. This applies on top of update 3, which is already in your repo. This file replaces the earlier CHANGES.md.

## Tournament prep openings
- Warm-up: 2 Key variations of EACH opening. Quick: 3 of each. Full: all 5 of each.
- Shuffled every time. An opening's five variations all come round before any repeats.
- Practising the openings again after finishing them deals the next ones. There is also a "Deal different variations now" button.

## Ask the coach about THEIR moves
Try: "why can't black respond with Nxe4?", "can't he just take my knight?", "what if they play d5 after Nf3?", "what is their best reply?", "what else can they try?".
- The coach checks the reply with Stockfish, says who comes out ahead in material, and lets you step through the line.
- If the reply is illegal it says why (pinned, in check, blocked, checkmate).
- When your move can be captured, "Why this move?" now explains unprompted why they should or should not take it.
- Works in drills, puzzles, lessons, "Play together", guided games and the Teacher.

## Best move training
- New: Train > "Calculation: find the best move" (also on Today). Candidates, then you play their best reply and your follow-up on the board, 1, 3 or 5 moves deep.
- The verdict compares every candidate and says whether you never saw the best move or saw it and chose another.
- SCOPE now ends the same way, and E means playing their reply on the board instead of picking from four options.
- SCOPE and calculation positions you get wrong come back until you solve them repeatedly.

## The app learns from you
- Wrong puzzle moves go into "Your own mistakes".
- Today shows "What is costing you most", built from puzzles, SCOPE, calculation and game mistakes.
- With no theme chosen, about one puzzle in three comes from your weakest tactic.

## Files
New: js/replies.js, js/calclogic.js, js/weakness.js, js/learn/calc.js, js/learn/calcflow.js, tests/replies.test.mjs, tests/weakness.test.mjs.
Changed: everything else in this zip.
