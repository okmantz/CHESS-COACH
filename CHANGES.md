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
