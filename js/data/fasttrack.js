// Middlegame Fast-Track: six short, hands-on lessons that give a player a repeatable way to think once the opening is over.
// Every position is validated by tests/fasttrack.test.mjs (legal FENs, legal answers).
const q = (ask, options, correct, why, fen) => ({ t: 'quiz', fen, ask, options, correct, why });
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ITAL = 'r1bq1rk1/1pp2ppp/p1np1n2/2b1p3/4P3/1BPP1N2/PP3PPP/RNBQ1RK1 w - - 0 8';
const RIM = 'r1bqk2r/ppp1bppp/2n1pn2/3p4/3P4/N1P1PN2/PP3PPP/R1BQKB1R w KQkq - 0 8';
const CARLS = 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R4RK1 w - - 9 11';
const OPP = 'r1r3k1/ppq1ppbp/3pbnp1/8/3BP2P/2N2P2/PPQ3P1/1K1R1B1R w - - 1 13';
const QGW = 'rnbqkb1r/ppp2ppp/4pn2/3p4/3P4/4PN2/PPP2PPP/RNBQKB1R w KQkq - 0 4';
const QGB = 'rnbqkb1r/ppp2ppp/4pn2/3p4/3P4/3BPN2/PPP2PPP/RNBQK2R b KQkq - 1 4';
const OUT = 'r1bq1rk1/5ppp/p1np1b2/1p1Np3/4P3/N1P5/PP3PPP/R2QKB1R w KQ - 1 12';

export const FASTTRACK = [
  {
    id: 'method', part: 0, name: 'The 3-question method', icon: '🧭', level: 'Beginner', time: '6 min',
    summary: 'Three questions to ask on every move once the opening is over, so you always know what to do.',
    steps: [
      { t: 'say', title: 'Why the middlegame feels hard', fen: START, text: 'In the opening you follow ideas you learned. In the middlegame nobody tells you the next move, so most players just react or shuffle.\n**The fix is a routine.** Ask the same three questions every move and a plan appears.' },
      { t: 'say', title: 'Question 1: what changed?', fen: START, text: 'Look at your opponent\'s **last move**. What does it attack? What does it threaten next? What did it leave unprotected?\nThis one question stops most blunders and often shows you a free tactic.' },
      { t: 'say', title: 'Question 2: which is my worst piece?', fen: START, text: 'Find your piece that does the least (usually a knight on the edge, a bishop stuck behind its own pawns, or a rook on a closed file) and **improve it**. A well-placed worst piece is the cheapest way to get an edge.' },
      { t: 'say', title: 'Question 3: what does the pawn structure say?', fen: START, text: 'Pawns decide where the play is. Look for **targets** (isolated, backward or doubled pawns), **open files** to use, a **pawn break** to prepare, and which **side of the board** has more space. That is your plan.' },
      q('You are not sure what to do. What do you do first?', ['Make any safe developing move', 'Ask what the opponent\'s last move threatens', 'Trade queens'], 1, 'Question 1 always comes first. Threats and loose pieces matter more than plans.', START),
      q('Which piece should you improve first?', ['The queen, it is the strongest', 'The piece that does the least', 'The piece closest to the enemy king'], 1, 'Improving your worst piece adds the most activity per move.', START),
      { t: 'say', title: 'The routine', fen: START, text: '**1. What changed?  2. Worst piece?  3. Pawn structure plan?**\nThen pick the move that does the job, and run a quick blunder check (checks, captures, threats) before you play it. The Coach now shows you this "plan check" on every move in Analyze.' },
    ],
  },
  {
    id: 'worst-piece', part: 0, name: 'Find and fix your worst piece', icon: '🐴', level: 'Beginner', time: '7 min',
    summary: 'Spot the piece doing nothing and bring it into the game.',
    steps: [
      { t: 'say', title: 'The lazy piece', fen: ITAL, text: 'White has played a normal opening, but one piece has not joined in. Great players ask "which piece is worst?" almost every move.' },
      { t: 'tap', title: 'Find it', fen: ITAL, ask: 'Tap White\'s worst-placed piece.', answer: 'b1', right: 'The knight on b1 has not moved: it does nothing there.', hint: 'Which piece is still on its starting square?', why: 'Pieces on their start squares control few squares. Developing them is free activity.' },
      { t: 'move', title: 'Fix it', fen: ITAL, ask: 'Bring that knight into the game.', answer: ['b1d2'], right: 'Nbd2 heads for f1 and g3, or b3. It joins the fight next to the other pieces.', hint: 'Which square lets the knight see the centre without blocking a pawn?', why: 'The d2 square keeps the c1 bishop\'s file open for later and supports e4.' },
      { t: 'tap', title: 'A different problem', fen: RIM, ask: 'Tap White\'s worst-placed piece.', answer: 'a3', right: 'A knight on the rim attacks only a few squares.', hint: 'Look at the edge of the board.', why: '"A knight on the rim is dim": from a3 it controls 4 squares; from e5 or d4 it controls 8.' },
      { t: 'move', title: 'Reroute it', fen: RIM, ask: 'Reroute the knight toward the centre.', answer: ['a3c2'], right: 'Nc2 goes on to b4, d4 or e1. It is a two-move journey but worth it.', hint: 'Which square lets it see b4 and d4?', why: 'If the best square takes two moves, go anyway. A good piece is worth a tempo.' },
      q('Your bishop is blocked by its own pawns. Which is usually right?', ['Leave it, bishops are fine', 'Move the pawns off its colour or reroute it', 'Trade it for any knight'], 1, 'A "bad bishop" improves when you free its diagonals or find it a new one.', START),
      { t: 'say', title: 'Remember', fen: START, text: '**Every move, find the worst piece.** If nothing is urgent, improve it. You will see the Coach say "your worst piece is the …" in your game reviews.' },
    ],
  },
  {
    id: 'read-structure', part: 1, name: 'Read the pawn structure', icon: '🧱', level: 'Intermediate', time: '8 min',
    summary: 'Know which plan fits which pawn structure: minority attack, pawn storm, targets and files.',
    steps: [
      { t: 'say', title: 'Pawns tell you the plan', fen: CARLS, text: 'Pieces move, pawns mostly stay. The pawns decide **where** your pieces belong. Learn five common structures and you will always have a plan.' },
      q('White vs a Carlsbad structure (pawn on c6 and d5, White d4 and e3): what is the classic plan?', ['Push the h-pawn to attack the king', 'The minority attack: b4-b5 to create a weakness on c6', 'Trade all the rooks'], 1, 'With fewer pawns on the queenside, White pushes them forward to create a target. That is the minority attack.', CARLS),
      q('Kings are castled on opposite sides. What does the attacker usually do?', ['Push the pawns in front of the enemy king and open files', 'Trade queens', 'Wait for the opponent to attack'], 0, 'Opposite castling is a race. Pawn storms open lines at the enemy king, so speed counts more than neat structure.', OPP),
      { t: 'tap', title: 'Find the target', fen: '4k3/pp3ppp/8/3p4/8/8/PP3PPP/4K3 w - - 0 1', ask: 'Tap Black\'s isolated pawn: the structure\'s target.', answer: 'd5', right: 'The d5 pawn has no neighbours: it needs a piece to defend it all game.', hint: 'Which pawn has no friends on the files beside it?', why: 'Block it, then attack it with pieces. A defender that has to guard it cannot do anything else.' },
      { t: 'tap', title: 'Use the open file', fen: '6k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1', ask: 'Tap a square on the open file where the rook should go.', answer: ['c1', 'd1', 'e1'], right: 'Rooks belong on open files. From there they pressure the 7th rank.', hint: 'Which files have no pawns at all?', why: 'A rook behind its own pawns is a rook doing nothing. Put it where the lines are.' },
      q('The centre is completely closed (locked pawns). Where is the play?', ['In the centre', 'On the wings, with pawn breaks', 'There is none'], 1, 'Closed centre means wing play: push pawns on the side where you have more space.', START),
      { t: 'say', title: 'Cheat sheet', fen: START, text: '**Isolated pawn:** blockade it, attack it.\n**Pawn majority:** make a passed pawn.\n**Carlsbad:** minority attack.\n**Opposite castling:** storm the king.\n**Closed centre:** play on the wings.\n**Open file:** double rooks and invade the 7th.' },
    ],
  },
  {
    id: 'pawn-breaks', part: 1, name: 'Pawn breaks: how to open the position', icon: '💥', level: 'Intermediate', time: '7 min',
    summary: 'A break challenges the enemy pawns on your terms. Find the right one at the right time.',
    steps: [
      { t: 'say', title: 'What is a break?', fen: QGW, text: 'A **pawn break** is a pawn move that attacks an enemy pawn to open the position. When your pieces are ready, a break turns your better setup into real advantage.' },
      { t: 'move', title: 'White\'s break', fen: QGW, ask: 'White is developed. Strike at the centre with the standard queenside break.', answer: ['c2c4'], right: 'c4 challenges d5. It is the main idea in the Queen\'s Gambit structure.', hint: 'Which pawn can attack the d5 pawn?', why: 'A break works when your pieces are ready to use the open lines. White has developed first, so c4 is well prepared.' },
      { t: 'move', title: 'Black\'s break', fen: QGB, ask: 'Black wants freedom. Play the equalising pawn break.', answer: ['c7c5'], right: 'c5 attacks the d4 pawn and frees Black\'s game.', hint: 'The same idea from the other side: a c-pawn move.', why: 'Cramped side: break in the centre. Breaks are how you fight for space and stop being passive.' },
      q('When should you play a break?', ['As early as possible', 'When your pieces are ready to use the open lines', 'Never, keep the pawns'], 1, 'A break opens the position. If your pieces are not ready, you help your opponent.', QGW),
      q('A break that loses a pawn for nothing is useful when…', ['Never', 'It opens lines for strong pieces and gives a clear attack', 'The opponent is rated lower'], 1, 'Gambits and sacrifices are compensated by activity. If no activity follows, it is just a lost pawn.', QGB),
      { t: 'say', title: 'Common breaks', fen: START, text: '**…c5 / c4** against a d-pawn centre. **…e5 / e4** to open the centre. **f4-f5** and **g4** to attack a castled king. **b4-b5** minority attack. Learn which break belongs to your openings: the new Opening Explorer notes them.' },
    ],
  },
  {
    id: 'trades', part: 2, name: 'Outposts and smart trades', icon: '🏰', level: 'Intermediate', time: '7 min',
    summary: 'Which pieces to keep, which to trade, and how to plant a knight on a square the opponent cannot attack.',
    steps: [
      { t: 'tap', title: 'The outpost', fen: OUT, ask: 'Tap White\'s knight on an outpost (a square no enemy pawn can attack).', answer: 'd5', right: 'The knight on d5 cannot be driven away by pawns: Black has no c- or e-pawn to challenge it.', hint: 'The knight is in the centre of the board.', why: 'An outpost knight is stronger than a rook. Plant one and it dominates the whole board.' },
      { t: 'move', title: 'Bring in the reserve', fen: OUT, ask: 'White\'s other knight is on the rim. Reroute it.', answer: ['a3c2'], right: 'Nc2 heads for e3 or b4 and joins the fight.', hint: 'Which square gives the knight a path toward the centre?', why: 'Always improve your worst piece. The d5 knight is already great, now give it a friend.' },
      q('You are ahead in material. What should you do?', ['Keep all the pieces on', 'Trade pieces (not pawns)', 'Attack at all costs'], 1, 'Trading pieces when ahead reduces counterplay. Keep your pawns, remove their pieces.', START),
      q('You are cramped (less space). What should you do?', ['Trade pieces to free your game', 'Avoid all trades', 'Push every pawn'], 0, 'Fewer pieces means less crowding. Each trade frees the position for the side with less room.', START),
      q('Which trade helps you most?', ['Your active bishop for their passive knight', 'Their strong knight for your bad bishop', 'Both are equal'], 1, 'Trade your bad piece for their good one. Never trade your good piece for their bad one.', START),
      { t: 'say', title: 'Trade checklist', fen: START, text: '**Ahead?** trade pieces. **Behind or cramped?** trade your passive piece or avoid it. **Attacking?** keep your attackers. **Their best piece?** trade it.' },
    ],
  },
  {
    id: 'attack-defend', part: 2, name: 'Attack or defend? Decide in 10 seconds', icon: '⚔️', level: 'Intermediate', time: '7 min',
    summary: 'Know when an attack is real and how to defend when you are the one under fire.',
    steps: [
      { t: 'say', title: 'An attack needs three things', fen: OPP, text: 'A king attack works when you have (1) **more pieces near the enemy king**, (2) **open lines** to it, and (3) **no urgent danger** to your own king. Missing one means develop first.' },
      q('Opposite-side castling: who attacks faster?', ['The side whose pawns push first and open files', 'The side with more space', 'Nobody'], 0, 'It is a race. Every tempo wasted on a slow move gives your opponent the winning pace.', OPP),
      q('You are being attacked. Which is the best defence?', ['Counterattack with a check', 'Trade the attacker\'s best pieces, close lines near your king', 'Resign'], 1, 'Trade attackers, close the files, and only then counterattack. Pieces near the king are the attacking force.', OPP),
      q('Before sacrificing, what should you check?', ['If the sacrifice is forced and has a concrete follow-up', 'If it looks cool', 'If the opponent is lower rated'], 0, 'Sacrifices must lead to mate or major material. If you cannot calculate it, do not play it.', OPP),
      { t: 'say', title: 'The 10-second decision', fen: OPP, text: '**Can I attack?** count pieces near the king and open lines.\n**Am I attacked?** check their pawn storm and open files.\n**If neither,** go back to Questions 2 and 3: improve and plan.' },
    ],
  },
  {
 "id": "tactics-radar",
 "part": 2,
 "name": "Tactics radar: spot it before they do",
 "icon": "📡",
 "level": "Beginner",
 "time": "9 min",
 "summary": "Loose pieces, forks, pins, skewers and discovered attacks in real positions.",
 "steps": [
  {
   "t": "say",
   "title": "Why middlegames are lost",
   "fen": "r1bq1rk1/pp3ppp/2n1pn2/2bp4/8/2NP1NP1/PPP1PPBP/R1BQ1RK1 w - - 0 8",
   "text": "Most club games are decided by one tactic, not by long plans. **Before every move ask: what is loose? what are all checks, captures and threats — mine and theirs?** The puzzles below are all real positions where one move wins material."
  },
  {
   "t": "move",
   "title": "Loose piece",
   "fen": "r1b1kb1r/pp2qpp1/7p/8/3np3/2P1B3/PPQ2PPP/R3KB1R w KQkq - 0 12",
   "ask": "Something is undefended. Take it, or attack it.",
   "answer": [
    "e3d4"
   ],
   "right": "Bxd4 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A piece with no defender is free material: always check what is loose."
  },
  {
   "t": "move",
   "title": "Loose piece",
   "fen": "1k1r3r/ppp1q3/2nbpn2/3p1B1p/3P1P2/2P5/PP1NQ1PP/R1B2RK1 b - - 1 16",
   "ask": "Something is undefended. Take it, or attack it.",
   "answer": [
    "e6f5"
   ],
   "right": "exf5 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A piece with no defender is free material: always check what is loose."
  },
  {
   "t": "move",
   "title": "Fork",
   "fen": "r1bqkbnr/1p3ppp/p1n1p3/3p4/4P3/2N1B3/PPP2PPP/RN1QKB1R b KQkq - 1 7",
   "ask": "Find the fork.",
   "answer": [
    "d5d4"
   ],
   "right": "d4 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A fork attacks two things at once; the opponent can only save one."
  },
  {
   "t": "move",
   "title": "Fork",
   "fen": "r1bqk2r/2p2pp1/p2b1n1p/np1Pp1N1/3P4/1B6/PPP2PPP/RNB1QRK1 w kq - 0 11",
   "ask": "Find the fork.",
   "answer": [
    "d4e5"
   ],
   "right": "dxe5 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A fork attacks two things at once; the opponent can only save one."
  },
  {
   "t": "move",
   "title": "Pin",
   "fen": "rnb1kb1r/1p3pp1/2p1pn1p/p1P5/1P1qN3/2B5/P1Q1BPPP/R3K1NR b KQkq - 1 11",
   "ask": "Win material using the pin.",
   "answer": [
    "d4e4"
   ],
   "right": "Qxe4 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A pinned piece cannot move without exposing something more valuable, so it is easy to attack."
  },
  {
   "t": "move",
   "title": "Pin",
   "fen": "r1Bq2k1/r4pp1/1pQ1pb1p/8/P2P4/5P2/3B1P1P/R1R3K1 b - - 0 25",
   "ask": "Win material using the pin.",
   "answer": [
    "f6d4"
   ],
   "right": "Bxd4 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A pinned piece cannot move without exposing something more valuable, so it is easy to attack."
  },
  {
   "t": "move",
   "title": "Skewer",
   "fen": "6k1/p2r4/2b1N2B/2p5/6pK/P6P/6q1/4RR2 b - - 0 34",
   "ask": "Find the skewer.",
   "answer": [
    "g2h3"
   ],
   "right": "Qxh3+ wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A skewer hits the big piece first; when it moves, you win what stands behind it."
  },
  {
   "t": "move",
   "title": "Skewer",
   "fen": "1rb5/2q1Q2p/2k2P2/p4R2/2p1P3/8/1pPN2PP/qR1K4 w - - 1 37",
   "ask": "Find the skewer.",
   "answer": [
    "f5c5"
   ],
   "right": "Rc5+ wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "A skewer hits the big piece first; when it moves, you win what stands behind it."
  },
  {
   "t": "move",
   "title": "Discovered attack",
   "fen": "r1bq3r/1pp3pp/2n1kn2/p1PpN3/3Q4/N1P1B3/PP3PPP/R3KR2 w Q - 3 13",
   "ask": "Find the discovered attack.",
   "answer": [
    "e5c6"
   ],
   "right": "Nxc6 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "Moving one piece uncovers an attack from another: two threats in one move."
  },
  {
   "t": "move",
   "title": "Discovered attack",
   "fen": "2k4r/prpn1pb1/1P1P2pp/3p4/3P4/4B2P/P4PPN/1R2R1K1 w - - 0 29",
   "ask": "Find the discovered attack.",
   "answer": [
    "b6c7"
   ],
   "right": "bxc7 wins material.",
   "hint": "Look for a piece with no defender, or a move that makes two threats.",
   "why": "Moving one piece uncovers an attack from another: two threats in one move."
  },
  {
   "t": "say",
   "title": "Your blunder check",
   "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
   "text": "**1. Loose pieces** (mine, theirs). **2. Their last move: what does it threaten?** **3. Checks, captures, threats — in that order.** Do this every move for a week and your middlegame results change. Then train it in the Gym.",
   "cta": {
    "label": "Open the Gym",
    "href": "#/learn/middlegames"
   }
  }
 ]
},
  {
    id: 'method-2', part: 3, name: 'Masterclass: the 3 questions, level 2', icon: '🧭', level: 'Intermediate', time: '8 min',
    summary: 'The same routine, harder positions: threats first, worst piece second, structure third — with Morphy\'s tiebreaker.',
    steps: [
      { t: 'say', title: 'The routine under pressure', fen: ITAL, text: 'You know the three questions: **what changed, worst piece, pawn-structure plan**. At masterclass level the skill is speed and order: threats are checked first because a missed threat ends the game before any plan matters.' },
      { t: 'say', title: 'Morphy\'s tiebreaker', fen: ITAL, text: 'Paul Morphy\'s games teach the oldest tiebreaker in chess: **when two moves look equal, choose the one that develops a piece or opens a line.** Morphy beat stronger-on-paper opponents simply by having every piece out while theirs were still at home.' },
      { t: 'tap', title: 'Question 2 in action', fen: ITAL, ask: 'Tap White\'s worst piece in this Italian position.', answer: 'b1', right: 'The b1 knight again — it is the only piece still at home.', hint: 'Which piece has not moved yet?', why: 'Question 2 is a habit, not a one-off. In almost every quiet position some piece is still asleep.' },
      { t: 'move', title: 'Question 3 in action', fen: ITAL, ask: 'The structure says the centre should open. Play White\'s break.', answer: ['d3d4'], right: 'd4! The Italian break: it opens the centre while Black\'s pieces are still coordinating.', hint: 'Which pawn move challenges e5 and frees both bishops?', why: 'Question 3 names the break; your development (Question 2 already done) is what makes it strong.' },
      q('Your opponent just played a move that attacks nothing but improves their worst piece. What does that tell you?', ['Nothing, it is a waiting move', 'They are using the same routine — expect their position to get harder to crack, and look for your own worst piece', 'They are lost'], 1, 'Strong opponents improve quietly. The correct response is usually to improve your own worst piece before they consolidate.', ITAL),
      { t: 'say', title: 'The masterclass routine', fen: START, text: '**1. What changed?** (threats, loose pieces)\n**2. Worst piece?** (improve it)\n**3. Structure plan?** (break, file, target)\n**Tiebreak like Morphy:** develop and open lines.\nRun it on every move of your next ten games.' },
    ],
  },
  {
    id: 'breaks-advanced', part: 3, name: 'Masterclass: pawn breaks — timing and tactics', icon: '💥', level: 'Intermediate', time: '8 min',
    summary: 'A break is a tactic as much as a plan: prepare it, time it, and know what it opens.',
    steps: [
      { t: 'say', title: 'Breaks decide games', fen: CARLS, text: 'In the Fast-Track you learned what a break is. The masterclass question is **when**: a break played one move too early opens lines for the opponent; one move too late and the chance is gone. The test is always the same — whose pieces use the opened lines first?' },
      { t: 'move', title: 'The minority attack break', fen: CARLS, ask: 'White\'s Carlsbad plan starts with this pawn push.', answer: ['b2b4'], right: 'b4! The minority attack begins: b5 will challenge c6 and create a weak pawn to attack.', hint: 'Two pawns against three on the queenside: push the front one.', why: 'A break does not need the centre. On the wing where you have fewer pawns, advancing them creates the target.' },
      { t: 'tap', title: 'Attack the base', fen: 'r1bq1rk1/pp3ppp/2n1p3/2ppP3/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 1', ask: 'In this French structure, tap the pawn at the base of Black\'s chain — the long-term target.', answer: 'e6', right: 'The e6 pawn is the base of the chain c5-d5-e6. Everything else rests on it.', hint: 'The chain runs diagonally; the base is the pawn furthest back.', why: 'Pawn chains are attacked at the base. Pressure on e6 (or a break against it) undermines the whole chain.' },
      q('Your break would open a file — but the opponent\'s rook is already on it and yours is not. What do you do?', ['Play it anyway, breaks are always good', 'Prepare it: put your rook on the file first, then break', 'Never break again'], 1, 'A break hands the open line to whoever is ready for it. Preparation first, break second.', CARLS),
      q('Kasparov\'s dynamic pawn play often involved…', ['Keeping every pawn at home', 'Pawn breaks and pawn sacrifices that opened lines for his pieces and seized the initiative', 'Trading all pawns immediately'], 1, 'Kasparov treated pawns as battering rams: a pawn could be spent if the lines it opened made his pieces dominant.', START),
      { t: 'say', title: 'Break checklist', fen: START, text: '**Whose pieces use the new lines first?**\n**What pawn does it attack, and what is behind it?**\n**Can the break be prepared in one move?**\nIf all three answers favour you, break.' },
    ],
  },
  {
    id: 'weak-squares', part: 3, name: 'Masterclass: weak squares and outposts', icon: '🏰', level: 'Intermediate', time: '8 min',
    summary: 'A square no pawn can defend is a permanent home for a piece. Find them, occupy them, build around them.',
    steps: [
      { t: 'say', title: 'What makes a square weak?', fen: OUT, text: 'A square is weak when **no enemy pawn can ever attack it** — usually because the pawns that guarded it have advanced or been traded. Weak squares do not heal. A piece planted on one can dominate for the rest of the game.' },
      { t: 'tap', title: 'The perfect outpost', fen: OUT, ask: 'Tap White\'s outpost knight.', answer: 'd5', right: 'The d5 knight: Black\'s c-pawn and e-pawn are gone, so no pawn can ever chase it.', hint: 'Look in the centre, deep in Black\'s half.', why: 'This is the model outpost: supported by the e4 pawn, immune to pawns, radiating in every direction.' },
      q('How do you create an outpost for your knight?', ['Push the knight forward and hope', 'Trade or lure away the pawns that guard the square, then occupy it', 'Only knights can have outposts'], 1, 'Outposts are manufactured: exchange the guarding pawns (or provoke them forward), then plant the piece.', OUT),
      q('Fischer\'s favourite way to use a strong knight was…', ['To trade it immediately', 'To pair it against a bad bishop and slowly increase the pressure', 'To sacrifice it at the first chance'], 1, 'Fischer repeatedly reached good-knight-versus-bad-bishop positions and squeezed. The outpost knight is the star of that structure.', OUT),
      { t: 'say', title: 'Your outpost routine', fen: START, text: '**Find the squares their pawns cannot guard.**\n**Ask which of your pieces belongs there.**\n**Trade the pieces that could challenge it.**\nThen improve everything else — the outpost is not going anywhere.' },
    ],
  },
  {
    id: 'worst-piece-2', part: 3, name: 'Masterclass: worst piece — long journeys', icon: '🐴', level: 'Intermediate', time: '8 min',
    summary: 'Advanced reroutes: two- and three-move journeys, bad bishops, and pieces that defend too much.',
    steps: [
      { t: 'say', title: 'Beyond one-move fixes', fen: RIM, text: 'Sometimes the worst piece is three moves from its best square. Beginners reject the journey; masters start it immediately. **A piece travelling with a plan gains value every move; a piece standing still loses it.**' },
      { t: 'tap', title: 'Spot it again', fen: RIM, ask: 'Tap White\'s worst piece.', answer: 'a3', right: 'The rim knight: four squares from a3, eight from a central post.', hint: 'Edges of the board are where knights go to sleep.', why: 'From a3 the route is Nc2-b4/d4 or Nc4. Either way, the journey starts now, not after the position is already lost.' },
      q('Your bishop is "bad" — same colour as most of your pawns. The two standard cures are…', ['Trade it, or move the pawns off its colour', 'Push it to the edge of the board', 'Give it up for a pawn'], 0, 'A bad bishop is a structure problem: change the structure (move the pawns) or change the piece (trade it).', START),
      q('A piece that defends two weak pawns is…', ['Your best piece', 'Overloaded — a tactical target, and a sign your position has too many weaknesses', 'Perfectly placed'], 1, 'Overloaded defenders are a middlegame warning sign: the side with too many weaknesses defends passively and cracks. Carlsen\'s whole method is creating one weakness too many.', START),
      { t: 'say', title: 'Journey rules', fen: START, text: '**Start the reroute now** — waiting makes it longer.\n**Route through useful squares** — attack or defend something on the way.\n**Recheck after every opponent move** — journeys are abandoned only for tactics, never for comfort.' },
    ],
  },
  {
    id: 'activity-exchanges', part: 3, name: 'Masterclass: activity and Fischer exchanges', icon: '♞', level: 'Intermediate', time: '9 min',
    summary: 'Fischer\'s exchange logic: trade toward the ending your remaining pieces win — good knight vs bad bishop is the model.',
    steps: [
      { t: 'say', title: 'Exchanges are plans', fen: OUT, text: 'Every trade answers a question: **which pieces remain, and who do they favour?** Fischer was the master of this accounting. His signature position — a strong knight against a bishop locked behind its own pawns — was not luck; he traded toward it on purpose.' },
      { t: 'tap', title: 'The bad bishop', fen: OUT, ask: 'Tap Black\'s bad bishop — the one Fischer would be happy to play against.', answer: 'f6', right: 'The f6 bishop bites on its own pawn chain (d4 is defended, the centre is fixed on its colour).', hint: 'It points at the centre but hits a pawn wall.', why: 'Compare it with the d5 knight: one radiates, the other spectates. That gap is a real, lasting advantage.' },
      q('You have a good knight and they have a bad bishop. Which trade should you avoid?', ['Trading rooks', 'Trading your knight for their bishop', 'Trading queens'], 1, 'Never trade the piece that makes your position better. Knight for bad bishop throws away the whole advantage.', OUT),
      q('Activity means…', ['Having more pieces', 'Your pieces attack, defend and control more than theirs — a tempo can be worth a pawn', 'Moving the queen a lot'], 1, 'Activity is measured in what pieces do, not what they are. That is why strong players happily invest a pawn for lasting activity.', START),
      { t: 'say', title: 'Fischer\'s exchange rules', fen: START, text: '**Trade toward your best piece\'s favourite ending.**\n**Their best piece is a trade target; your worst piece is trade bait.**\n**Before any exchange, name the position you are steering into.**\nIf you cannot name it, do not trade yet.' },
    ],
  },
  {
    id: 'prophylaxis', part: 3, name: 'Masterclass: prophylaxis — stop their plan first', icon: '🛡️', level: 'Advanced', time: '8 min',
    summary: 'Ask what the opponent wants before you execute your own plan. One quiet move can kill a whole idea.',
    steps: [
      { t: 'say', title: 'Thinking about their move', fen: CARLS, text: 'Prophylaxis means **preventing the opponent\'s plan before starting your own**. It is the hardest habit in this course and the one that separates strong players: on every move, spend ten seconds as your opponent. What would you play against you?' },
      { t: 'tap', title: 'Find their break', fen: CARLS, ask: 'In this Carlsbad position, tap the square of Black\'s freeing pawn break — the move Black wants most.', answer: 'c5', right: '…c5 is Black\'s liberation break against the d4 pawn. Knowing it lets White time the minority attack and keep pieces watching c5.', hint: 'Black\'s c-pawn wants to advance two squares to challenge d4.', why: 'You cannot stop a break you have not seen. Naming the opponent\'s break is the first prophylactic skill.' },
      q('Carlsen\'s squeezing style is prophylaxis in action because he…', ['Attacks the king every move', 'Gives the opponent no weaknesses to attack and no active plan, then improves slowly until something cracks', 'Memorised the most openings'], 1, 'No weaknesses plus no counterplay equals slow torture. The opponent eventually runs out of useful moves.', CARLS),
      q('When is prophylaxis the WRONG choice?', ['When you are being mated next move', 'When your own threat is stronger and faster — then execute yours first', 'Never'], 1, 'Prophylaxis is for quiet positions. If your threat lands first, threats beat prevention.', START),
      { t: 'say', title: 'The prophylactic question', fen: START, text: 'Before your move, ask: **"If it were their turn again, what would they play?"**\nIf that move annoys you and you can stop it cheaply, stop it. If stopping it costs your whole plan, race them instead.' },
    ],
  },
  {
    id: 'iqp', part: 3, name: 'Masterclass: the isolated queen\'s pawn', icon: '🎯', level: 'Intermediate', time: '9 min',
    summary: 'One pawn, two opposite plans: with it, attack; against it, blockade and trade.',
    steps: [
      { t: 'say', title: 'The IQP bargain', fen: 'r1bq1rk1/pp3ppp/2n2n2/3P4/8/2N2N2/PP3PPP/R1BQ1RK1 w - - 0 1', text: 'An isolated queen\'s pawn (here White\'s d5 pawn) is a bargain: **space, open files and active pieces now — a weak pawn to defend later.** Both sides\' plans flow from that single fact.' },
      { t: 'say', title: 'With the IQP: attack', fen: 'r1bq1rk1/pp3ppp/2n2n2/3P4/8/2N2N2/PP3PPP/R1BQ1RK1 w - - 0 1', text: 'With the pawn: keep pieces on, aim at the king, and prepare the **d6 break** — advancing the pawn opens files and creates a passed pawn. The IQP side must play actively; passivity turns the pawn into a pure weakness.' },
      { t: 'tap', title: 'The blockade square', fen: 'r1bq1rk1/pp3ppp/2n2n2/3P4/8/2N2N2/PP3PPP/R1BQ1RK1 w - - 0 1', ask: 'Tap the blockade square — the square directly in front of the isolated pawn, where the defender wants a piece.', answer: 'd6', right: 'd6. A piece there freezes the pawn, cannot be chased by it, and watches the whole board.', hint: 'One step in front of the d5 pawn.', why: 'Blockade first, then trade pieces, then attack the pawn: that is the anti-IQP recipe, in that order.' },
      { t: 'move', title: 'Plant the blockader', fen: 'r1bqnrk1/pp3ppp/2n2n2/3P4/8/2N2N2/PP3PPP/R1BQ1RK1 b - - 0 1', ask: 'Black to move: plant the knight on the blockade square.', answer: ['e8d6'], right: 'Nd6! The knight blockades, eyes f7 and b7, and can never be chased by the pawn it blocks.', hint: 'The e8 knight has one perfect square.', why: 'A knight is the ideal blockader: it keeps working from the blockade square instead of just standing there.' },
      q('Against the IQP, trades are…', ['Bad — keep pieces to defend', 'Good — every trade brings the ending where the pawn is weak', 'Irrelevant'], 1, 'The IQP is an asset in the middlegame and a liability in the endgame. Trade pieces and the clock turns against its owner.', START),
      { t: 'say', title: 'IQP cheat sheet', fen: START, text: '**With it:** attack, keep pieces, prepare d6.\n**Against it:** blockade d6, trade pieces, then besiege the pawn.\nWhichever side you are on, the plan is written by one pawn.' },
    ],
  },
  {
    id: 'kingside-attack', part: 3, name: 'Masterclass: kingside attack — the Greek Gift', icon: '🎁', level: 'Intermediate', time: '9 min',
    summary: 'The Bxh7+ sacrifice pattern, pawn storms, and how to know an attack is real before you invest.',
    steps: [
      { t: 'say', title: 'The pattern', fen: 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/3P4/3BPN2/PP3PPP/RNBQ1RK1 w - - 0 1', text: 'The **Greek Gift** is Bxh7+: the bishop takes the pawn in front of the castled king, the king must take, and a knight check plus the queen finish the job. Tal built a career on patterns like this — sacrifices that work because the follow-up is forced.' },
      { t: 'move', title: 'Play the Gift', fen: 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/3P4/3BPN2/PP3PPP/RNBQ1RK1 w - - 0 1', ask: 'The conditions are right: bishop on d3, knight ready for g5, queen able to reach h5. Play the sacrifice.', answer: ['d3h7'], right: 'Bxh7+! After Kxh7, Ng5+ drives the king back (Kg8), and Qh5 threatens Qxf7 and mate ideas on h7.', hint: 'The bishop takes the pawn shielding the king.', why: 'The checklist: bishop on the b1-h7 diagonal, knight can reach g5 with check, queen can reach h5, and no defender can reach h7 or g5 in time.' },
      q('The Greek Gift usually FAILS when…', ['The king is castled', 'Your queen cannot reach h5 (or h4), or a defender covers g5/h7', 'You have a bishop pair'], 1, 'The sacrifice is a system, not a hope. If the queen cannot join or g5 is covered, it is just a lost bishop.', START),
      q('No bishop sacrifice available? The other classic kingside weapon is…', ['Trading queens', 'The pawn storm: g4-g5 and h4-h5 to pry the king open, especially when your king is safe or castled opposite', 'Castling queenside'], 1, 'Pawn storms open the files your pieces need. They work when your own king is not exposed by the same pushes.', START),
      { t: 'say', title: 'Attack checklist', fen: START, text: '**Count attackers vs defenders near the king.**\n**Name the pattern** (Greek Gift, h6 sacrifice, pawn storm).\n**Calculate the forced lines first** — sacrifices are decided by calculation, not vibes.\nTal\'s rule: if the follow-up is forced and you have seen it to the end, play it.' },
    ],
  },
  {
    id: 'initiative', part: 3, name: 'Masterclass: initiative and dynamic play', icon: '🔥', level: 'Advanced', time: '8 min',
    summary: 'Kasparov\'s currency: the initiative is worth material because the defender never gets a free move.',
    steps: [
      { t: 'say', title: 'What the initiative is', fen: ITAL, text: 'The initiative means **your threats decide the game**: the opponent must answer you, move after move. Kasparov\'s great skill was valuing it correctly — he would invest a pawn, sometimes more, because a defender who can only react eventually reacts wrong.' },
      { t: 'move', title: 'Seize it', fen: ITAL, ask: 'White grabs the initiative with the central break.', answer: ['d3d4'], right: 'd4! Lines open while Black is still untangling — every reply must now reckon with White\'s centre.', hint: 'The same break as Question 3 — here the point is tempo, not just space.', why: 'Breaks played with a development lead create the initiative: the opponent spends moves answering instead of improving.' },
      q('You have the initiative but no breakthrough yet. Kasparov\'s rule was…', ['Trade everything and hope', 'Keep the tension and improve your worst piece — do not cash in too early', 'Sacrifice something at random'], 1, 'The initiative dies when you release the tension for nothing. Improve quietly and the threats compound.', ITAL),
      q('Dynamic play differs from a plan because…', ['It ignores pawns', 'It is move-by-move: concrete threats and piece activity can outweigh structure and even material, but only while the activity lasts', 'It only works with White'], 1, 'Dynamic advantages are temporary. If you play slowly with them, they evaporate — that is the risk and the skill.', START),
      { t: 'say', title: 'Initiative rules', fen: START, text: '**Threats are currency** — spend moves making them, not admiring them.\n**Do not cash in early.**\n**If you are the defender, one accurate move can steal it** — look for the move that makes a threat back.' },
    ],
  },
  {
    id: 'converting', part: 3, name: 'Masterclass: converting an advantage', icon: '🏁', level: 'Intermediate', time: '8 min',
    summary: 'Carlsen technique: trade pieces not pawns, create a second weakness, and give nothing back.',
    steps: [
      { t: 'say', title: 'Winning the won game', fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', text: 'More games are thrown away after reaching a winning position than anywhere else. Carlsen\'s conversion method is almost boring: **no counterplay, no risks, steady improvement.** The advantage converts itself when the opponent has no threats at all.' },
      { t: 'move', title: 'Invade', fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', ask: 'White is up the exchange in spirit: rook against pawns. Invade the seventh rank.', answer: ['e1e7'], right: 'Re7! The rook on the 7th attacks f7 and h7, cuts the king off, and makes every pawn a target.', hint: 'Rooks belong on the seventh rank in endings.', why: 'Conversion is about targets: the 7th rank creates them while denying the king any activity.' },
      q('Ahead in material, the standard technique is…', ['Trade pawns to reach a bare ending', 'Trade pieces (not pawns), keep your passed pawn\'s escort, and deny counterplay', 'Attack the king immediately'], 1, 'Pieces create counterplay; pawns create passed pawns. Trade their pieces, keep your pawns.', START),
      q('The "two weaknesses" principle says a defender can hold one weakness, so you should…', ['Attack it harder', 'Create a second weakness on the other side of the board, then stretch the defence between them', 'Offer a draw'], 1, 'One weakness can be defended; two cannot. Carlsen wins "equal" endings this way for forty moves at a time.', START),
      { t: 'say', title: 'Conversion checklist', fen: START, text: '**Kill all counterplay first.**\n**Trade pieces, not pawns.**\n**Improve your king and worst piece before the final push.**\n**Create the second weakness.**\nBoring is not a flaw — boring is the technique.' },
    ],
  },
  {
    id: 'defense', part: 3, name: 'Masterclass: practical defense and counterplay', icon: '🥷', level: 'Advanced', time: '8 min',
    summary: 'Nakamura\'s lesson: worse positions are saved by making problems, not by playing perfectly.',
    steps: [
      { t: 'say', title: 'Defense is a skill, not a mood', fen: OPP, text: 'Everyone studies attacking. Games are saved by defending well: trading the opponent\'s best attacker, closing lines, and — Nakamura\'s specialty — **creating problems even in worse positions**, so the opponent has to solve something on every move.' },
      { t: 'tap', title: 'Name the danger', fen: OPP, ask: 'White to move in this opposite-castling position: tap Black\'s most dangerous attacking piece.', answer: 'c7', right: 'The queen on c7: it eyes the kingside diagonals and supports every pawn push.', hint: 'It is the piece coordinating Black\'s storm from a distance.', why: 'Prophylaxis starts with naming the danger. Plans to trade or deflect this queen come before your own storm.' },
      q('You are worse. The practical choice is usually…', ['Play the objectively best move even if the defence is a long, joyless grind you will probably crack in', 'Complicate: create threats and imbalance, even at some objective cost — humans defend worse when they must calculate', 'Resign and save energy'], 1, 'Nakamura\'s practical chances: a slightly worse move that creates problems beats a perfect move that lets the opponent play on autopilot.', OPP),
      q('The defender\'s best friends are…', ['Open lines toward their own king', 'Trades of the attacker\'s pieces, closed files near the king, and one active counter-threat', 'Moving the king back and forth'], 1, 'Reduce the attacking force, close the roads in, and keep one threat of your own so they cannot play freely.', START),
      { t: 'say', title: 'Survival rules', fen: START, text: '**Name their best attacker — trade it or deflect it.**\n**Close lines near your king; open them near theirs.**\n**Always keep a problem for them to solve.**\nA worse position with counterplay is a fight; a worse position without it is just a loss on schedule.' },
    ],
  },
];
export const fastTrackById = (id) => FASTTRACK.find((x) => x.id === id);
