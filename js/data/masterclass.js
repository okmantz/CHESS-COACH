// Middlegame Masterclass II: how the great attackers actually think, and how to attack and defend.
// Positions come from real games (built by playing the moves, so every FEN is legal) and puzzles verified by the engine.
// Validated by tests/masterclass.test.mjs (legal positions, legal answers) and scripts/verify-masterclass.mjs (engine).
import { Chess } from '../../vendor/chess.js';
import { countAttack } from '../attackcount.js';

export const MASTER_PARTS = ['How the great players think', 'Attack school', 'Stuck after the opening?'];

const play = (sans, upto) => { const c = new Chess(); const list = sans.split(' '); (upto == null ? list : list.slice(0, upto)).forEach((s) => c.move(s)); return c.fen(); };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const q = (ask, options, correct, why, fen) => ({ t: 'quiz', fen, ask, options, correct, why });
const say = (title, text, fen = START, extra = {}) => ({ t: 'say', title, text, fen, ...extra });
const puz = (theme, n, title, ask, maxMoves) => ({ t: 'puzzles', theme, n, title, ask, maxMoves });

// ---- the games ----
const KT = 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5 Nge2 Nbd7 Bh6 Bxh6 Qxh6 Bb7 a3 e5 O-O-O Qe7 Kb1 a6 Nc1 O-O-O Nb3 exd4 Rxd4 c5 Rd1 Nb6 g3 Kb8 Na5 Ba8 Bh3 d5 Qf4+ Ka7 Rhe1 d4 Nd5 Nbxd5 exd5 Qd6';
const KT_FEN = play(KT);
const KT_AFTER = play(KT + ' Rxd4 cxd4');
const FB = 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1';
const FB_FEN = play(FB);
const MO = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8';
const MO_FEN = play(MO);
const MO2_FEN = play('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7');
const DR = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8 Bb3 Ne5 h4 h5 Bg5 Rc5 Kb1 Re8';
const DR_FEN = play(DR);
const ITAL = 'r1bq1rk1/1pp2ppp/p1np1n2/2b1p3/4P3/1BPP1N2/PP3PPP/RNBQ1RK1 w - - 0 8';
const CARLS = 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R4RK1 w - - 9 11';
const RIM = 'r1bqk2r/ppp1bppp/2n1pn2/3p4/3P4/N1P1PN2/PP3PPP/R1BQKB1R w KQkq - 0 8';

const countQ = (fen, kingColor, label) => {
  const r = countAttack(fen, kingColor);
  const att = r.attackers.length, def = r.defenders.length;
  const verdictIdx = r.verdict === 'attack' ? 0 : r.verdict === 'even' ? 1 : 2;
  return q(`Count the pieces bearing on the ${kingColor === 'w' ? 'White' : 'Black'} king (${label}). What does the meter say?`, [`Attackers outnumber defenders (${att} v ${def})`.replace(/\(.*\)/, ''), 'Level', 'Defenders outnumber attackers'], verdictIdx,
    `Count: ${att} attackers against ${def} defenders. ${r.text}`, fen);
};

export const MASTERCLASS = [
  {
    id: 'kasparov-count', part: 0, name: 'Kasparov: attackers must outnumber defenders', icon: '♟️', level: 'Advanced', time: '10 min',
    summary: 'Count the pieces on both sides of the king before you sacrifice anything. Learn the rule behind Kasparov\'s famous Rxd4!!',
    steps: [
      say('The rule', 'Garry Kasparov\'s attacks look like magic, but they follow a rule you can use today: **sacrifice only when your attackers outnumber the defenders**. Before every sacrifice he counted the pieces that can reach the enemy king and the pieces that can defend it. If he had more, the attack would work even at the cost of material.\nBelow is the app\'s *attack meter*: red squares are attackers, blue squares are defenders.', KT_FEN, { side: 'w', meter: 'b' }),
      say('Kasparov–Topalov, Wijk aan Zee 1999', 'White to move, Black to be crushed. Black\'s king sits on a7, behind a8, b7 and a6 pawns. Count what White has: the knight on a5, the queen on f4, the bishop on h3 and the rook on e1. Black\'s defenders: the bishop on a8, the rook on d8, the queen on d6 and the knight on f6.\nIt is level — so a quiet move will not do. White needs a **sacrifice that opens a line and adds attackers with tempo**.', KT_FEN, { side: 'w', meter: 'b' }),
      { t: 'move', title: 'The sacrifice', fen: KT_FEN, side: 'w', ask: 'Find Kasparov\'s idea: sacrifice a whole rook to rip open the d-file.', answer: ['d1d4'], right: 'Rxd4!! The rook is offered to open the d-file and drag the black pawn forward — and White\'s other pieces now get open lines.', hint: 'The pawn on d4 is the key: take it with the rook on d1.', why: 'The count was level, but Rxd4 opens the d-file and the diagonal toward b6: every white piece suddenly bears on the king.' },
      say('Count again after the sacrifice', 'After 24.Rxd4 cxd4 the d-file and the long diagonal are open: the remaining rook jumps in with 25.Re7+ and the queen takes on d4 with check. The sacrifice added attackers **with tempo** — every move was a check or a threat, so Black never had time to bring defenders.', KT_AFTER, { side: 'w', meter: 'b', arrows: ['e1e7:g', 'f4d4:g'] }),
      say('The finish', '24...cxd4 25.Re7+ Kb6 26.Qxd4+ Kxa5 27.b4+ Ka4 28.Qc3 — the black king is hunted across the board. Notice the pattern: **checks and forcing threats, one after another**. A sacrifice that gives the defender a free move is not an attack, it is a gift.', KT_AFTER, { side: 'w', play: ['Re7+', 'Kb6', 'Qxd4+', 'Kxa5', 'b4+', 'Ka4', 'Qc3'], meter: null }),
      countQ(ITAL, 'b', 'a quiet Italian middlegame'),
      q('You count 3 attackers and 5 defenders. What does Kasparov do?', ['Sacrifice anyway — fortune favours the brave', 'Bring more pieces, trade defenders, or switch plan — no sacrifice yet', 'Resign'], 1, 'Outnumbered attackers fail. Add attackers (rook lifts, a knight to the kingside, a pawn lever) or trade off the defenders first.', KT_FEN),
      q('After you sacrifice, what must be true for the attack to keep going?', ['Your next moves must be checks or threats so the defender gets no free move', 'You must have more pawns', 'It is the endgame'], 0, 'Initiative is the currency: the sacrifice pays only while you keep making threats.', KT_FEN),
      say('Your attack checklist', '**1. Count** attackers vs defenders (use the meter).\n**2. Open lines** — a sacrifice that opens a file or diagonal adds attackers.\n**3. Keep the initiative** — every follow-up must be a check or a threat.\n**4. Calculate the forced line to the end** before you play it.\nIf all four say yes, play it. If not, improve your position first.', START),
    ],
    takeaways: ['Count attackers vs defenders around the king before any sacrifice.', 'A sacrifice should open lines and add attackers with tempo.', 'No free moves for the defender: checks and threats only.'],
  },
  {
    id: 'fischer-be6', part: 0, name: 'Fischer: the quiet bomb in the Game of the Century', icon: '♛', level: 'Advanced', time: '9 min',
    summary: 'At 13, Bobby Fischer sacrificed his queen because his pieces were ahead in the race. Learn how to see it.',
    steps: [
      say('Position of a lifetime', 'Donald Byrne vs Bobby Fischer, New York 1956. Fischer (Black, 13 years old) has had his queen attacked, and Byrne\'s king has just stepped to f1. Black\'s pieces are all awake: the knight on c3, the rook on e8, the bishop on g4. White\'s are tangled: the king in the centre, the rook on a1 asleep.\nFischer\'s lesson: **when your pieces are active and theirs are not, the queen is worth less than the tempo.**', FB_FEN, { side: 'b', arrows: ['c3d1:r', 'e8e1:g'] }),
      { t: 'move', title: 'The quiet move', fen: FB_FEN, side: 'b', ask: 'Black to move. Fischer ignores the attack on his queen and plays a quiet bishop move. Which?', answer: ['g4e6'], right: 'Be6!! The bishop attacks the bishop on c4 and lets White take the queen — because after Bxb6 Bxc4+ Black wins it all back and more.', hint: 'The bishop on g4 can go to the e6 square, defending against everything and attacking c4.', why: 'The point is Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ — a double check chain that wins everything back with interest.' },
      say('The idea', 'After 18.Bxb6 Bxc4+ 19.Kg1 Ne2+ 20.Kf1 Nxd4+ 21.Kg1 Ne2+ 22.Kf1 Nc3+ 23.Kg1 axb6, Black has won a rook, two bishops and a pawn for the queen — and the white king is still exposed. Fischer calculated this line to the end before playing it.', FB_FEN, { side: 'b', play: ['Be6', 'Bxb6', 'Bxc4+', 'Kg1', 'Ne2+', 'Kf1', 'Nxd4+', 'Kg1', 'Ne2+', 'Kf1', 'Nc3+', 'Kg1', 'axb6'] }),
      q('Why was the queen sacrifice justified?', ['Fischer got a bigger pawn majority', 'Black had much more active pieces and the white king was stuck in the centre', 'There was no other move'], 1, 'Activity and king safety, not material, decided the game. The sacrifice worked because the white king had no safe home.', FB_FEN),
      q('What do you check before sacrificing the queen?', ['That every follow-up move is forced, and you calculated to the end', 'That your opponent is a weaker player', 'That the move looks pretty'], 0, 'Fischer\'s famous honesty: "Tactics flow from a superior position." Calculate the forced line to the very end first.', FB_FEN),
      say('Fischer\'s method', '**Get ahead in development, then open lines.**\n**Keep the opponent\'s king in the centre.**\n**Calculate forced lines fully — a queen sacrifice is only brilliant if every move is forced.**\n**Play simply: no fancy moves when a clear one exists.**', START),
    ],
    takeaways: ['Development and king safety beat material.', 'Quiet moves can be the strongest.', 'Always calculate forced lines to the end.'],
  },
  {
    id: 'morphy-lead', part: 0, name: 'Morphy: development wins, open the lines', icon: '🎭', level: 'Intermediate', time: '9 min',
    summary: 'The Opera Game: how a lead in development, open files and forcing moves beat a bigger army.',
    steps: [
      say('The Opera Game, Paris 1858', 'Paul Morphy (White) played this game in a box at the Paris Opera against the Duke of Brunswick and Count Isouard. Black has made queenside moves, but Morphy has more pieces in play, an open d-file and Black\'s king still in the centre.\nMorphy\'s lesson: **count developed pieces, not pawns. Open lines against the uncastled king.**', MO_FEN, { side: 'w' }),
      { t: 'move', title: 'Trade into a decisive attack', fen: MO_FEN, side: 'w', ask: 'White to move. Open the d-file with a sacrifice that Black cannot refuse.', answer: ['d1d7'], right: 'Rxd7! The rook takes the knight and forces Black to recapture, opening the file toward the king.', hint: 'The knight on d7 is defended only by the rook on d8 — take it with the rook on d1.', why: 'After Rxd7 Rxd7 Rd1 the pin on the d-file wins material by force.' },
      say('The finish', '13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+!! Nxb8 17.Rd8# — a famous mate by Morphy. Every move was a threat, and Black never had time to castle.', MO_FEN, { side: 'w', play: ['Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7'] }),
      { t: 'move', title: 'The queen sacrifice', fen: MO2_FEN, side: 'w', ask: 'The final blow. Sacrifice the queen to force mate.', line: ['Qb8+', 'Nxb8', 'Rd8#'], right: 'Qb8+! Nxb8 and Rd8# is mate: the d-file is open and Black\'s own pieces block the king.', hint: 'Check on b8 — the knight must take.', why: 'The rook delivers mate on d8 because the king is boxed in by its own pieces.' },
      q('Which of these did Morphy have that Black did not?', ['A bigger pawn centre', 'A lead in development and open lines toward the king', 'More queens'], 1, 'Development plus open lines: that is the whole game plan. Open lines make the lead in development count.', MO_FEN),
      say('Morphy\'s rules', '**Develop all your pieces before attacking.**\n**Open the centre when your opponent\'s king is not castled.**\n**Use every move for a threat: no wasted tempi.**\nIf the opponent is behind in development, open the position — if you are behind, keep it closed.', START),
    ],
    takeaways: ['Development lead + open lines = attack.', 'Do not open the position when you are behind in development.', 'Every move should carry a threat.'],
  },
  {
    id: 'tal-sacrifice', part: 0, name: 'Tal: when a sacrifice works', icon: '🌀', level: 'Advanced', time: '10 min',
    summary: 'Mikhail Tal sacrificed for the initiative. Learn the three tests, then pass them on real puzzles.',
    steps: [
      say('Tal\'s three tests', 'Mikhail Tal, World Champion 1960, won by making his opponents solve problems. He is often quoted about taking the opponent into a deep dark forest where 2+2=5. His sacrifices were not wild: they passed three tests.\n**Test 1 — the king is exposed** (or its defenders are few: use the attack meter).\n**Test 2 — the follow-up is forcing** (checks and threats, so the defender gets no free move).\n**Test 3 — you can see the line to the end**, or at least the opponent cannot calmly consolidate.', START),
      q('A sacrifice leaves the defender a free move to bring a defender. What does that mean?', ['The sacrifice fails Test 2 — the follow-up is not forcing', 'Perfect — keep going', 'Nothing'], 0, 'A free move for the defender is the sign of an unsound sacrifice.', START),
      puz('sacrifice', 3, 'Tal test', 'Find the sacrifice that wins.'),
      q('Which statement is most like Tal?', ['Material is the only thing that matters', 'Initiative and a safe-for-me, unsafe-for-them king can be worth a piece', 'Never sacrifice'], 1, 'Tal valued the initiative above material when the king was exposed and the follow-up forcing.', START),
      say('Tal\'s sacrifice checklist', '**1. Their king is exposed or short of defenders.**\n**2. My next three moves are checks or threats.**\n**3. If the sacrifice is declined, I still stand well.**\nIf you cannot answer all three, play a quiet improving move instead.', START),
    ],
    takeaways: ['Sacrifice when the king is exposed and the follow-up is forcing.', 'A free move for the defender kills a sacrifice.'],
  },
  {
    id: 'carlsen-squeeze', part: 0, name: 'Carlsen: squeeze small advantages', icon: '🧊', level: 'Intermediate', time: '9 min',
    summary: 'Magnus Carlsen wins "equal" positions by improving everything and giving no weaknesses. Learn the squeeze.',
    steps: [
      say('How Carlsen wins', 'Magnus Carlsen, World Champion 2013–2023, is famous for squeezing: he keeps a position healthy, improves his pieces one by one, trades only when it favours him and waits for the opponent to make one concession. He rarely needs a big sacrifice.\nThe method has four parts: **no weaknesses in your camp, improve the worst piece, restrict their counterplay, and trade toward a better ending.**', RIM, { side: 'w' }),
      { t: 'tap', title: 'The worst piece', fen: RIM, ask: 'Tap White\'s worst-placed piece.', answer: ['a3'], right: 'The knight on a3: it does nothing from the rim and needs a route to c2 or c4.', hint: 'Look at the edge of the board.', why: 'Carlsen\'s first question is always about the worst piece: moving it is the cheapest improvement.' },
      q('Which is more Carlsen: a risky pawn grab, or a quiet move improving the worst piece?', ['The risky pawn grab', 'The quiet improving move', 'A queen trade for no reason'], 1, 'He improves until the opponent cracks. Risk is for when the position demands it.', RIM),
      q('What do you do when the opponent has no clear weakness?', ['Create one: restrict their pieces, or open a second front, and wait', 'Attack the king with everything', 'Offer a draw'], 0, 'One weakness can be defended; two cannot. Carlsen\'s squeezes create a second front or restrict counterplay until a weakness appears.', START),
      say('The squeeze checklist', '**1. Fix the worst piece.**\n**2. Take away their best break or square (prophylaxis).**\n**3. Trade their best piece, not yours.**\n**4. Keep making small improvements — do not rush.**\nThe opponent\'s mistakes arrive on their own when they have nothing to do.', START),
    ],
    takeaways: ['Improve the worst piece first.', 'Take away their break before making yours.', 'Patience: the opponent errs when there is nothing to do.'],
  },
  {
    id: 'nakamura-initiative', part: 0, name: 'Nakamura: pressure, forcing moves and time', icon: '⚡', level: 'Advanced', time: '8 min',
    summary: 'Hikaru Nakamura\'s practical game: make threats that demand accurate answers, and keep control of the clock.',
    steps: [
      say('The practical player', 'Hikaru Nakamura is among the strongest speed players in history. His style is practical: he plays moves that **pose problems**, keeps the initiative, and takes advantage of the opponent\'s clock. In a fast game a position with one only-move for the opponent is a winning position in practice.\nHis daily routine in the middlegame: **checks, captures, threats — in that order — and always look at what the opponent threatens.**', START),
      q('You can make a quiet move or a move that creates a threat. Nakamura picks…', ['The threat — it forces the opponent to find an answer', 'The quiet move — keep everything safe', 'Whichever is faster to play'], 0, 'A threat forces an answer; a quiet move lets the opponent choose their plan.', START),
      puz('mate', 3, 'Forcing moves', 'Checks first: find the mate.'),
      q('A move is risky but creates three threats and your opponent has little time. What is the practical choice?', ['Play it: the opponent must find three only-moves', 'Avoid it — the engine would not like it', 'Offer a trade'], 0, 'Practical chances matter. Complicate when the opponent is low on time or the position is balanced, as long as you are not worse.', START),
      say('Initiative rules', '**1. List checks, captures, threats — every move.**\n**2. Prefer moves that create a threat over quiet moves.**\n**3. Do not hang anything: threats only work when your own position is safe.**\n**4. Manage the clock: play quick when the move is obvious, think when the position is critical.**', START),
    ],
    takeaways: ['Checks, captures, threats — in that order.', 'Pose problems: create threats that demand accurate replies.', 'Safety first: threats only work if your own position is sound.'],
  },
  {
    id: 'opposite-castling', part: 1, name: 'Opposite-side castling: win the race (Dragon)', icon: '🏁', level: 'Advanced', time: '10 min',
    summary: 'When the kings castle on opposite wings, speed wins. Learn the plan with the Yugoslav Dragon as the model.',
    steps: [
      say('A race, not a manoeuvre', 'In the Yugoslav Attack against the Dragon, White castles long and Black short. Both sides now **storm the other king with pawns and pieces**. The rule: **the side that attacks first and faster wins; defensive moves lose the race.**\nWhite\'s plan: h4–h5 and Bh6 to rip open the h-file. Black\'s plan: ...Rc8, ...Ne5 and ...Rxc3 sacrifices on the c-file.', DR_FEN, { side: 'w', meter: 'b' }),
      say('Count both kings', 'Count the attackers around the black king (White\'s h-pawn storm, Bg5, Qd2) and around the white king on b1 (Black\'s rooks on c5 and e8, knight on e5, queen). The meter says who is nearer to a breakthrough.', DR_FEN, { side: 'b', meter: 'w' }),
      q('In an opposite-side castling race, you should…', ['Defend first, attack later', 'Attack with everything — tempo is everything', 'Trade queens'], 1, 'The defender in a race is a slave to the attacker\'s tempo. Attack with pawns and pieces; do not waste a move.', DR_FEN),
      q('Black plays ...h5 against h4. What is the idea?', ['It stops h5 and keeps the h-file closed', 'It attacks the bishop', 'It prepares castling'], 0, 'The ...h5 move keeps the h-file closed and White\'s pawn storm stuck: it is a key defensive idea in the Dragon.', DR_FEN),
      say('Rules for opposite castling', '**1. Attack at once — do not play slow moves.**\n**2. Open the file toward their king with a pawn lever (h4–h5, ...b5/...a5).**\n**3. Use rooks on open files — the c-file for Black, the h-file for White.**\n**4. Keep your own king safe by trading their attacking pieces.**', START),
    ],
    takeaways: ['Opposite castling = a race; tempo decides.', 'Open the file toward their king with a pawn lever.', 'Count both kings before committing.'],
  },
  {
    id: 'after-opening', part: 2, name: 'Stuck after the opening? The 6-step plan', icon: '🧭', level: 'Beginner', time: '8 min',
    summary: 'A step-by-step checklist for the moment your memory runs out: what to do on move 10.',
    steps: [
      say('Why you get stuck', 'In the opening you repeat memorised moves. At about move ten the book ends and **nobody tells you the next move**. That is when most games are lost. The fix is a fixed checklist you run on every move until the game ends.', ITAL),
      say('The 6-step plan', '**1. Safety:** what does the opponent\'s last move threaten?\n**2. Development:** are all my pieces in play, is the king safe, are my rooks connected?\n**3. Worst piece:** which piece does the least, and where should it go?\n**4. Pawn structure:** where is the play — which break, which open file, which weak square?\n**5. Targets:** which enemy pawn or piece can I attack twice?\n**6. Candidates:** list checks, captures, threats, then pick the move that survives their best reply.', ITAL),
      { t: 'tap', title: 'Step 3: worst piece', fen: RIM, ask: 'Tap White\'s worst piece.', answer: ['a3'], right: 'The a3 knight, on the edge, with a long road to a good square.', hint: 'Edge of the board.', why: 'Improving this piece is the cheapest, safest plan available.' },
      q('Your opening ended, the position is quiet and nothing is hanging. What should you do?', ['Make a random developing move', 'Run the checklist: worst piece, pawn break, targets', 'Offer a draw'], 1, 'The checklist always produces a move with a purpose.', ITAL),
      q('Which is the best use of the quiet moment after the opening?', ['Move a rook back and forth', 'Improve the worst piece or prepare a pawn break', 'Push all the pawns'], 1, 'Quiet moves have a job: improve pieces or prepare the break.', ITAL),
      say('Where to go next', 'Use the **Middlegame Gym** to practise the checklist on real positions, and press **Play it out vs Stockfish** at the end of any opening variation to practise in the exact position you learned.', START),
    ],
    takeaways: ['Run the same checklist on every move.', 'Quiet moves have a job: worst piece or pawn break.', 'Practise from the end of your opening lines.'],
  },
];
export const masterById = (id) => MASTERCLASS.find((x) => x.id === id);
