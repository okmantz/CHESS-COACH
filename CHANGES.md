# Chess Coach update 9: loading fix, offline recovery, lighter on the computer

## Freeze fix and speed
- Learn > Fundamentals no longer freezes the tab. It draws at once and reads your saved mistakes in small background slices, remembering each result.
- Smart practice shows progress instead of hanging.
- Listing legal moves is several times faster everywhere (notation is only worked out when it is needed).
- My games shows 24 at a time, with a "Show more" button.
- Lighter background: no more full-screen repaint while scrolling.

Unzip at the root of the repo and upload everything in ONE commit.

- Endless loading screen: a broken offline copy now replaces itself, and the loading screen offers "Repair and reload". Progress is never touched.
- The build stops if a file is missing, so a half-uploaded version cannot be cached.
- Startup files download together; the offline download and engine start after the first screen.
- Engine memory 256 MB -> 64 MB at most; live analysis stops after 8 seconds; background game review waits and does one game.
- Background blur removed. Settings > Data and app has a "Repair app" button. Clearer offline messages.
- Damaged saved data falls back to defaults instead of crashing.

# Chess Coach update 8: Chess Fundamentals course, both sides in Teacher

Unzip at the root of the repo and let it replace the files.

## Fundamentals (Learn, Train, and the sidebar on desktop)
- Five units after John Bartholomew's Chess Fundamentals videos: undefended pieces, coordination, typical mistakes, pawn play, trades. 27 skills.
- Each skill: lesson, worked example, practice with hints, a 10-position test (8 to pass), and a short game where every move is checked.
- Feedback on every move, right or wrong: the verdict, what the move changed, their best reply, the better move and the habit.
- Passing a test again on a later day masters the skill. Missed positions come back.
- Practice leans to your weak spots: drill results, mistakes from your reviewed games, a placement check and Smart practice.
- The lesson text and positions are written for this app around each video's theme. They are not transcripts.

## Teacher
- Move the pieces for both sides. Every move is kept in a variation tree and gets a verdict.
- "I think mine is better" searches your move and the engine's much deeper and says which is stronger.
- Best moves here, engine move for either side, an optional auto-reply, back and forward, flip.
- Lines the coach shows (Teacher and Play with Coach) can be left at any step: play your own move and it is checked.

## Files
New: js/fundcoach.js, js/fundplan.js, js/data/fundamentals.js, js/data/fundbank.js, js/learn/fundamentals.js, js/vartree.js, css/fundamentals.css, scripts/gen-fundbank.mjs, scripts/merge-fundbank.mjs, tests/fundamentals.test.mjs, tests/vartree.test.mjs.
Changed: js/pages/teacher.js, js/talkcoach.js, js/pages/learn.js, js/pages/train.js, js/app.js, js/store.js, index.html, README.md, CHANGES.md, sw.js.

# Chess Coach update 7: premoves, player portraits, visual polish

Unzip at the root of the repo and let it replace the files.

- Premoves in games against a bot: tap or drag while the bot thinks. Queue several. Right-click, Escape, tap an empty square or press the chip to cancel.
- Daniel Naroditsky added to the grandmasters, with three model games.
- Every grandmaster has a portrait card instead of initials. The artwork is original; add your own photos with "Add player photos" (stored on that device) or put them in assets/masters/ (shown everywhere).
- Visual polish, in the last section of css/redesign.css.

# Chess Coach update 6: new design and the Middlegame Lab

Unzip at the root of the repo and let it replace the files. This applies on top of update 5, which is already in your repo.

## Middlegame Lab (Train, Today, and the sidebar on desktop)
- Seven areas: pawn breaks, pawn structure, weak squares and outposts, overprotect and scan, piece movement, opening lines, tactics (forks, pins, skewers, discovered attacks).
- A mixed workout, spaced repetition for what you miss, hints, Show me, Play it on, and Ask coach.
- Structure reads: name your break, the key square and your side of the board.
- Scan and safety drills also use positions from your own games when you have them.

## Design
- New colours, cards and buttons in dark, light and pure black.
- Today: one plan card, the Lab, four shortcuts and one "What to fix next" list.
- Train: grouped by skill, with category tabs.
- Settings: split into Profile, Board and look, Gameplay, Data and app.

## Files
New: js/data/mglab.js, js/mglabplan.js, js/learn/mglab.js, scripts/verify-mglab.mjs, tests/mglab.test.mjs.
Changed: css/redesign.css, js/pages/home.js, js/pages/train.js, js/pages/profile.js, js/app.js, js/adapt.js, js/store.js, index.html, tests/prep.test.mjs (fixed a test that failed now and then), CHANGES.md, sw.js.
