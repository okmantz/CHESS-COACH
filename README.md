# ♞ Chess Coach

A complete, installable chess coach that runs **100% in the browser** — no server, no build step, no accounts.
Stockfish does the analysis; a rule-based coach explains *why* a move matters and learns from your own games.

**Features**

- **Play** the computer at 10 levels (≈400 → full Stockfish), pick White/Black/Random, time controls from unlimited to bullet, takebacks, 3-step hints, draw/resign, resume unfinished games, every game saved with all its moves.
- **Two players** — *Play → Play a friend*: two people share one screen (names, time control, takebacks, draw, resign, resume). The board can turn after every move, and the coach can stay off, comment on every move, or comment and give hints. Games are saved under **My games → Played**.
- **Live analysis board** — *Analyze → Play / Set up*: set up any position (piece palette, side to move, castling, paste a FEN) or start from the opening and play on. Stockfish analyses every position as you go with best-move suggestions, an eval bar, and a verdict on each move you play (with *Take it back* / *Play X instead*). Review the whole game when you are done, or copy the FEN / PGN.
- **Visual coach** — suggested and best moves are drawn as arrows on the board (green = best, blue = 2nd, amber = 3rd, orange = attacks, dashed green = protects, red dashed = opponent's reply). Tap any suggestion to play it and get a **"why this move" card**: what the move does, what it threatens, how it compares with the alternatives, and what follows. Squares named in the coach's text are tappable and flash on the board. Opponent moves in games are explained on the board too (tap **Why?** while playing the computer), and Coach Play draws the refutation when it stops a blunder. Arrows can be switched off with the *Arrows* button; the suggestion list stays put while you tap through moves, so the page never jumps back to the top.
- **Rating** starts at 600 (Beginner) and moves quickly then settles (K=64→16, provisional for 10 games). Hinted/takeback games are unrated. **Adaptive:** wins over opponents far below you stop paying (full gain within 100 points, none at 250+), while losses always cost. The result screen says why, and puzzle ratings use the same idea (repeat solves earn nothing).
- **Analyze** any PGN, move list, FEN or saved game: move classification (Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Blunder). Every move is compared with the engine's best move **inside the same search**; serious verdicts are re-checked at a higher depth, and decided positions are judged by centipawn loss as well as win probability so blunders by the lost or the winning side are never labelled "best". Plus accuracy, eval graph, engine lines, free variation exploring, and a **coach note on every mistake**: what happened, what you should have considered, and a training recommendation.
- **Tap-to-play suggestions** — every suggested move is a button. In **Analyze**, the engine's top three lines for each position and the coach's "engine suggests" line can be played out on the board move by move (step through them, keep playing your own moves, and the engine evaluates each one). In lessons, openings and endgames, "Show me", hints and corrections come with a **Play Nf3** button that plays the move for you, and in Watch mode every move of an opening line is tappable.
- **Coach** — learns from your games: tags each mistake (hung piece, missed fork, king safety, …), tracks recurring ones with recency weighting, builds a daily personalised plan, and sends mistakes to a spaced-repetition trainer.
- **Learn** — an interactive **How to Play Chess** course (16 lessons: pieces, rules, the three golden rules — control the centre, develop your pieces, connect your rooks — and a blunder-check habit); a **Tactics** course (forks, pins, skewers, discovered attacks, removing the defender, back-rank and classic mating patterns, sacrifices) mixing coach-built positions with puzzles; **27 opening courses** (White and Black) with a study guide per opening and a **Drill that visits every variation**; guided middlegame and endgame lessons where you play against Stockfish and the coach scores each move.
- **Play a Game with Coach** — a Socratic game: a pre-move checklist (what did they threaten? what can I win? is my move safe?), a **blunder check** that stops a serious mistake before it is played and asks a question instead of giving the answer, a four-step hint ladder, and a report on your habits and what to practise next.
- **Play together** (Play with Coach → Coaching style) — the coach plays the game *with* you. After the opening it explains the key idea, and **Step by step** walks you through every move: 1) safety check, 2) pick a plan, 3) the move that starts it. Type to talk and argue: "why not Nf5?", "is Bd3 better than Re1?", "can I attack his king?", "what does he want?". Pick a plan and the coach finds the best way to carry it out and says honestly whether it agrees; **Argue back** makes it look much deeper and either concede or show the line that convinces it; every line can be stepped through on the board. **Ask first** discusses your board moves before they are played. (`js/talkcoach.js`, logic in `js/talklogic.js`.)
- **Play** — pick any of the ten opponents from a dropdown.
- **Train** — adaptive tactics (forks, pins, skewers, discovered attacks, mates, defence, sacrifices), Puzzle Rush, and your-own-mistakes review.
- **Progress** — rating, accuracy by phase, tactical strengths/weaknesses, trends, activity.
- **Profile** — name, avatar/photo, colour, board theme, light/dark, sound; export/import backup. Installable PWA that works offline.

## Training program

`#/program` runs an adaptive assessment across nine skills, builds a daily session around the weakest ones, explains every miss
and maps a road from beginner to 2800+. The ratings are in-app estimates, not FIDE or online ratings.

- Positions: `js/data/trainbank.js`, built by `node scripts/gen-trainbank.mjs`, then `node scripts/gen-trainbank-hard.mjs`.
- Stronger puzzles (optional): run the **Build puzzle pack** action once; it downloads the CC0 Lichess puzzle database.

## The road from 600 to 2600

Ten opponents, each with a face, a personality and speech bubbles (`js/bot.js`, `js/personas.js`): 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2600. In **Play with Coach** you climb them one rung at a time (`js/ladder.js`). Each rung has a mission, study steps (lessons and puzzle themes with live progress ticks) and a gate: win with the target accuracy, or win three games. The coach hand-holds more on the low rungs and fades out as you climb. Elo labels are approximate (the lower levels are shallow-search + deliberate slips, the upper levels use Stockfish's `UCI_Elo`).

## Customisation

Profile has 17 portrait avatars (`assets/avatars/*.webp`, replace with higher-resolution files of the same name any time), 12 emblems, photo upload, 16 board themes, 7 piece sets (`assets/pieces/<set>`, regenerate with `node scripts/gen-piece-sets.mjs`), highlight colours, move-hint style, board frame, theme (dark / black / light), text size, reduce motion and a bot chat toggle. All of it lives in `js/skins.js`.

## Guided path (new)

- **My path** (`#/path`, also a card on Home and Coach) reads your reviewed games, finds your weakest phase and gives one next step: play, review, learn a specific opening, middlegame Fast-Track, endgame or tactics.
- **Post-game debrief**: after each game the coach quietly reviews it (quick depth) and shows accuracy per phase, your first opening slip, your biggest mistake with the reason, and the next step.
- **Openings**: filter by White/Black/both, level and sort; every course has a board picture of its setup; the **Explorer** lets you wander any variation (course, book and engine moves, each explained) and **Quiz me** steers into random lines.
- **Middlegame Fast-Track**: six short lessons built on a 3-question method (what changed, worst piece, pawn-structure plan), plus the **Middlegame Gym** (tap the worst piece, pick the plan, play the engine-judged move).
- **Explanations**: `js/ideas.js` is a geometric positional engine (outposts, pawn structure, worst piece, breaks, king safety) behind every "why" and "next idea". Engine lines are shown only from depth 11 and moves are judged inside one search with a deeper verify pass.

## Learn

On phones the Learn section has a section switcher, search across every lesson/opening/term, a "pick up where you left off" card, tiles with progress, filters on the openings list, a pinned board with a thumb-reach Back / Continue bar in every lesson, and Analyze keeps the board pinned with a one-line move banner (swipe the coach panel to step through the game). Lessons resume at the step you stopped on.

Basics, Tactics, **Strategy** (the "why" behind moves, `js/data/strategy.js`), Openings, Middlegames, Endgames and a **Glossary** (`js/data/glossary.js`). `tests/ladder.test.mjs` fails if the road points to a lesson that does not exist.

## Chess Fundamentals course
Learn > Fundamentals follows the five videos of John Bartholomew's Chess Fundamentals series. 27 skills, each with a lesson, worked example, practice, test and a short game, plus spaced review and practice aimed at your weak spots. Course text is in `js/data/fundamentals.js`, the grading rules in `js/fundcoach.js`. Practice positions are generated and engine-checked with `node scripts/gen-fundbank.mjs`.

## Coaching and practice

- **Why that move?** After a puzzle, one of your own mistakes or a lesson answer, the coach explains the idea, walks the line, shows the tempting moves that are worse (with the reply that punishes them) and how to meet other defences. Tap any move to see it on the board.
- **Keep playing** the position out after solving it, with every move checked.
- **Eye trainer (CCTA)** — Checks, Captures, Threats, Activate: as a position drill or during a game (`Train > Eye trainer`).
- **Play like a grandmaster** — 31 players with setups, rules, a "guess the move" game and rule-checked play (`Learn > Grandmasters`). Guess the move coaches every turn (`js/learn/masterguide.js`): a briefing of the position, a three-step hint ladder, a reason for every wrong guess, a full explanation of the master's move with an engine check, and a note on each reply. The rules are teaching summaries, not quotations.
- **Every game is saved** — `js/gamelog.js` records games from every mode (vs computer, with Coach, two players, grandmaster play and guess, eye trainer, lesson games, keep playing, analysis board). Unfinished games are kept too. Find them in **My games** (`#/games`): replay move by move with the coach's notes, resume, or send to review.
- **Openings in study order** — main line, key variations, then sub-lines. The ranking is curated in `js/data/openingorder.js`; edit it to change what is taught first.

## My repertoire
Add any opening course to **My repertoire** (from the Openings hub, an opening page, or `#/repertoire`) and drill it with spaced repetition: Due, New, Weak, All, On repeat or Surprise mode. Use **Choose lines** on `#/repertoire` (or the + on any variation of an opening page) to add or drop individual variations. **On repeat** plays a line several times in a row (`&line=<key>&reps=3`); a new line is walked through with arrows and then played once from memory straight away. Lines you play cleanly come back later; slips come back sooner. Game reports and reviews tell you where you left your repertoire. `scripts/audit-coach.mjs` brute-force checks the coach's comments against the board.

## Grandmaster sparring
Every opponent can be played at full strength, Eased (-150) or Gentle (-300). Eased games do not count toward passing a rung.

## Today, Teacher and the player model
- Five tabs: **Today** (one plan, one button), **Play**, **Teacher**, **Train** (the full library), **Progress**.
- `js/brain.js` turns drills, puzzles, lessons and reviewed games into nine skill estimates, a style profile and today's plan.
- **Import** recent games from Chess.com or Lichess (public data, username only) on the Progress tab.
- **AI teacher (optional):** add your own Anthropic API key on the Teacher tab. It is stored in its own browser entry, left out of backups and sent only to api.anthropic.com. Anthropic bills usage. Stockfish lines are passed with every message.
- Fonts: Figtree and Bricolage Grotesque, SIL Open Font License (`assets/fonts/`).

## Deploy on GitHub Pages (2 minutes)

1. Create a new GitHub repo and push these files to `main`.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.** The included workflow (`.github/workflows/pages.yml`) deploys on every push.
   *(Alternative: Source "Deploy from a branch" → `main` / root. Works too; `.nojekyll` is included.)*
3. Open `https://<you>.github.io/<repo>/`, then use the browser's **Install app / Add to Home Screen**.

All paths are relative, so it works under a sub-path. No COOP/COEP headers are needed (single-threaded engine).

## Run locally

```
python3 -m http.server 8000      # then open http://localhost:8000
node --test tests/*.test.mjs               # data + analysis tests (uses the bundled engine)
node scripts/gen-sw.mjs          # refresh the offline cache list after editing files
node scripts/verify-openings.mjs all 1500 40   # engine-check every repertoire move (course premise moves excluded)
```
(Service workers need `localhost` or HTTPS; use a server, not `file://`.)

## Project layout

```
index.html  manifest.webmanifest  sw.js        app shell + PWA (sw.js is generated)
css/styles.css                                  design system
js/app.js                                       router, chrome, onboarding
js/pages/    play twoplayer analyze learn train coach games profile home
js/live.js  live analysis board (+ fenutil.js pure helpers)   js/visual.js  arrows/rings/"why" text (pure)
js/suggest.js  stable suggestion panel   js/whyui.js  why-card, legend, tappable squares   css/visual.css
js/learn/    opening.js (opening trainer)  guided.js (endgames/middlegames)
js/engine.js UCI wrapper (Worker in browser, child process in Node)
js/analysis.js  review pipeline     js/judge.js  same-search move judging (analysis, coach play, lessons)
js/coach.js  explanations, weakness profile, plan     js/insight.js  position/move facts and threats
js/learn/lesson.js  interactive lesson player     js/data/basics.js, tactics.js  lesson content
js/pages/coachplay.js  Play a Game with Coach
js/bot.js    10 levels              js/rating.js  Elo
js/pvutil.js (pure) + js/playout.js  tap-to-play suggested lines used by Analyze, lessons, openings, endgames
css/mobile.css  phone layout, tap-to-play chips, Learn hub, sticky lesson/trainer layout
js/data/     openings, endgames, middlegames, puzzles, eco
engine/      Stockfish 19 lite WASM   vendor/ chess.js   assets/ pieces + icons
scripts/gen-puzzles.mjs                         engine-verified puzzle generator
```

## Honest notes

- By default the coach is **rules + Stockfish**, not an LLM (the optional AI teacher below is the exception): its explanations are templates driven by engine evaluations and tactic detectors, and are built from what each move actually does (threats, hanging pieces, development, king safety).
- Bot "Elo" per level is approximate (levels 1–6 are weakened shallow searches, 7–9 use Stockfish's limiter). Your rating is relative to these levels, not FIDE/Chess.com.
- Data lives in your browser's `localStorage` (no cloud sync). Use Profile → Export to back up or move devices.
- Puzzles are generated from engine self-play and verified for a unique best move; the pool is modest and grows if you run `scripts/gen-puzzles.mjs`.

Licensed GPL-3.0 — see `NOTICE.md`.


## Verifying content

- `node --test tests/*.test.mjs` — structure and legality of every lesson, opening line and puzzle.
- `node scripts/verify-content.mjs` — checks lesson answers with Stockfish.
- `node scripts/verify-openings.mjs [courseId]` — checks that repertoire moves are sound.

## Openings: 50+ engine-verified variations per course

Every opening course now has 58+ variations grouped into chapters (the opponent's first free choice, named from the Lichess ECO tables). Vienna, Vienna Gambit, Sicilian Dragon and King's Indian get 64+.

- **Learn / Practice / Watch / Drill** work per variation, per chapter, or across the whole course ("Drill all").
- Coaching notes say what each move is *for*: pins, threats, development, castling, pawn breaks, plus curated plans for the key lines.
- **Accuracy by construction:** `scripts/build-repertoire.mjs` analyses every position with Stockfish. The learner's move must be within a small tolerance of the engine's best and a mate in one is always played. Lines that end clearly worse for the learner are trimmed. If you play a different move that mates, the trainer accepts it.
- "Play it out vs Stockfish" at the end of any variation continues the game from that exact position.

Regenerate: `node scripts/build-repertoire.mjs <course ids…>` then `node scripts/render-repertoire.mjs` (writes `js/data/repertoire.js`). Curated ideas live in `scripts/repertoire/ideas.mjs`, premises and seeds in `scripts/repertoire/config.mjs`.

### Repertoire map and stage plans
- **Be ready for anything:** 16 coverage courses (Alapin, French/Caro Advance, Scandinavian, Pirc, Alekhine, rare-reply courses for 1.e4/1.d4/1.c4, anti-Sicilian, French/Caro sidelines, Open Game for Black, 1.d4 sidelines, flank openings) are engine-built at 30-40 variations each. Learn > Openings > *Repertoire map* shows which course answers every first reply, with progress.
- **Commentary follows the board:** the plan/watch-out panel (`js/learn/stageplan.js`) is computed from the current position (castled or not, queens on or off, pieces still at home, hanging pieces, pins), so it never recommends a move already played.
- Regenerate coverage courses: `node scripts/build-repertoire.mjs --deep 14 <ids>` then `REP_FILE=repertoire2.js REP_EXPORT=REPERTOIRE_2 node scripts/render-repertoire.mjs <ids>`.

## Middlegame Masterclass

Learn → Middlegames now has a Masterclass: Kasparov (attackers must outnumber defenders — with a live attack meter), Fischer, Morphy, Tal, Carlsen, Nakamura, opposite-side castling, and a "stuck after the opening" six-step plan. Data: `js/data/masterclass.js`, meter: `js/attackcount.js`.


## Added in this update
- **Key 5**: every opening shows its five most important lines (gold star badge); learn them, drill them, or repeat them x3 (`js/keylines.js`, checked by `scripts/verify-keylines.mjs`, see KEY-LINES-REVIEW.md).
- **Tournament prep** (`#/prep`, `js/prep.js`, `js/pages/prep.js`): pick 1 White + 2 Black openings, then drill their Key 5, the middlegame plans and tactics that go with them, and the key endgames. Includes a tournament date countdown and a schedule.
- **Academy** (`js/data/academy.js`): Learn / See / Apply / Repeat / Check lessons for opposition, Lucena, Philidor, the minority attack, central breaks and opposite castling.
- **Ask the coach** (`js/askcoach.js`, `js/explaindiff.js`): in the opening player, ask "why Rfc8 instead of Rac8?", "why not Nd7?", "what is the plan?".
- **CCTA trainer** now lets you move after the scan and checks your move against the engine.
- **Icons**: emoji are replaced by SVG icons at render time (`js/icons.js`, `css/polish.css`).

## Tournament prep runs, middlegame practice and endgame shuffle

- **Runs** (`#/prep`): Warm-up (10 min), Quick (25) and Full (45) each have a Start button and walk through Openings, Middlegame and Endgames in order. Each stage can also be practised on its own (`#/prep/openings`, `#/prep/middlegame`, `#/prep/endgames`).
- **Checklists**: every item ticks itself when you do it (Key line drilled, practice position played, puzzles solved, lesson finished, endgame won) and can be ticked by hand; a stage can also be marked done.
- **Middlegame** is tied to your tournament openings: per-opening plans (`js/prep.js`), practice positions taken from that opening's Key lines on your side of the board (`js/learn/gym.js`, `#/learn/middlegames/gym?c=<ids>`), tactics on the themes those openings produce, and lessons for each.
- **Endgame shuffle** (`#/learn/endgames/shuffle`, also on the Endgames list and Train): every endgame in random order, opening straight in Practice.

## Think it through, Ask the coach, and Next that always works

- **Think it through** (`#/learn/middlegames/think`, linked from Today, Tournament prep's middlegame stage and the Middlegames hub): trains the thinking routine itself, one graded step at a time: threat check (what would they play if it were their move?), reading the position and choosing a plan, naming two or three candidates on the board, then choosing. Positions come from your own middlegame mistakes in imported games first, then engine-checked bank positions near your rating. Each step is scored separately and saved (`state.thinking`), the coach names the step that costs you the most, and the next positions are themed to train it. Logic in `js/thinking.js` (tested in `tests/thinking.test.mjs`), screen in `js/learn/thinker.js`.
- **Think it through in Tournament prep**: the middlegame stage now starts with a required "Think it through" item (1 position in a warm-up, 2 in a quick session, 3 in a full one); each finished position ticks it, and the guided flow moves on to the drills once the goal is met. When a position comes from your own game, the summary grades the move you actually played there and offers "Argue for" that move with the coach. "Play it out" lets you play the position on against the engine from the summary. Without imported games the screen says so and links to the import.
- **Bottom bar on phones**: the practice action bar (`.learn-actions`) used to stay on one row and scroll sideways with a hidden scrollbar, so on a solved puzzle Next sat off the right edge. It now wraps onto a second row (`css/redesign.css`), and finished puzzles and mistakes hide Hint and Solution. Guarded by `tests/actionbar.test.mjs`.
- **Ask the coach** (`js/coachpanel.js`): in the opening repertoire drill, guided practice, the gym, puzzles and Guess-the-move games you can step through the moves, ask why a move was played (what it stops and what it prepares, from short null-move searches in `js/moveidea.js`), ask why a free capture was not taken (the refuting line), or play your own move for either side and compare it with the engine.
- **Next is never stuck**: every engine search has a watchdog (`js/engine.js`), a dead engine is replaced, every wait has a timeout (`js/safeengine.js`) and a simple fallback move, and Skip/Next is visible during every wait in prep, practice, puzzles and lessons.

## Calculation, opponent replies and what the app learns (update 4)
- **Find the best move** (`#/train/calc`, `js/learn/calc.js` + `js/learn/calcflow.js`): list candidate moves, choose one, play their best reply and your follow-up on the board (1, 3 or 5 moves deep), then every candidate is compared and the reason you missed the best one is named. SCOPE uses the same flow for your move.
- **Ask about their replies** (`js/replies.js`): "why can't Black play Nxe4?", "can't he just take my knight?", "what is their best reply?", "why can't they play Qxc4?" (with the reason when the move is illegal), in every coach box.
- **Learning** (`js/weakness.js`): misses in puzzles, drills, SCOPE, calculation and games are saved, come back by spaced repetition, and build the "What is costing you most" list on Today. One puzzle in three (no theme chosen) comes from your weakest tactic.
- **Tournament prep openings**: 2 / 3 / 5 Key variations of each opening for Warm-up / Quick / Full, drawn from a shuffled bag so all five come round before any repeats.

## Opening to middlegame (update 5)
- **Opening → Middlegame** (`#/train/lines`, also on Today; `js/learn/lines.js`): drill a repertoire line or key variation, then keep playing 6, 12 or 20 middlegame decisions. Each one: list two to four candidates, step through where each leads, judge the ending, choose, and read why one is better. The engine plays their reply and the game goes on from your position. "Next position" is always available.
- **Why a move is worse** (`js/positional.js`, tested in `tests/positional.test.mjs`): plain-language reasons from comparing the two resulting positions. SCOPE and calculation verdicts use it too.

## SCOPE: what to look for (Train > Tactics, under Checks, captures, threats)
CCTA tells you which moves to look at; SCOPE tells you what to look for, on every move that is not forced:
**S**afety (is everything of yours safe, what do they threaten), **C**CTA (every check, capture and threat, with the
tactic named: fork, pin, skewer, discovery, removing the defender, trapped piece), **O**bjective (no tactic: pick a
weak pawn, square, file or king; in endgames first ask whether your king can get more active and whether you can make a
passed pawn), **P**iece (improve your worst piece or prepare a pawn break), **E**nemy reply (name their best answer
before you let go of the piece).
- A course in four stages, 1200 → 1400 Blunder-proof, 1400 → 1600 Tactical vision, 1600 → 1800 Targets and plans,
  1800 → 2000 Calculation and prophylaxis, plus Endgame SCOPE alongside. Each stage uses positions a little above your
  rating and is passed on the accuracy of its focus letters, not on time.
- Full SCOPE on one position grades every letter in order. You play your move, play their best reply on the board before you see
  it, and if the reply refutes your move you choose again, as you would in a game.
- One-letter drills (5 positions) on your weakest letter, and a "leak" card that maps your game mistakes to letters.
  About 40% of positions come from your own games.
- Lessons for each letter, the endgame questions, and the 1300 → 2000 plan.
- Logic in js/scope.js (no DOM, tested in tests/scope.test.mjs); the screens in js/learn/scope.js.
