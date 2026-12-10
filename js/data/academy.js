// The Academy: short lessons built around one idea each. Every lesson follows the same loop:
//   1 Learn the idea  ->  2 See it in action  ->  3 Apply it to a position  ->  4 Repeat on new positions  ->  5 Check what stuck.
// Positions are engine-checked by scripts/verify-academy.mjs; tests/academy.test.mjs checks that every FEN and answer is legal.
import { Chess } from '../../vendor/chess.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const say = (title, text, fen = START, extra = {}) => ({ t: 'say', title, text, fen, ...extra });
const mv = (title, fen, side, ask, answer, right, hint, why, wrong = {}) => ({ t: 'move', title, fen, side, ask, answer, right, hint, why, wrong });
const q = (ask, options, correct, why, fen) => ({ t: 'quiz', fen, ask, options, correct, why });
const puz = (theme, n, title, ask, maxMoves) => ({ t: 'puzzles', theme, n, title, ask, maxMoves });
export const ACADEMY_PARTS = ['Endgame Academy', 'Middlegame Academy'];

const PH = ['1 · Learn', '2 · See it', '3 · Apply', '4 · Repeat', '5 · Check'];

export const ACADEMY = [
  /* ----------------------------------------------------------- endgames */
  {
    id: 'opposition', part: 0, name: 'Opposition: win the key squares', icon: '⚖', level: 'Beginner', time: '10 min',
    summary: 'The one idea behind every king-and-pawn ending: put your king in front of the pawn and take the opposition.',
    steps: [
      say(`${PH[0]} The opposition`, 'Two kings face each other with **one square between them**: whoever must move has to give way. The player who does **not** have to move has the **opposition**.\nWith a pawn, the attacking king wants to stand **in front of** its pawn with the opposition. Then the defending king is pushed back and the pawn walks home.\nRule of thumb: **king first, pawn second.** Never push the pawn when the king can take the opposition.', '8/8/8/3k4/5K2/4P3/8/8 w - - 0 1', { arrows: ['f4f5:g'], side: 'w' }),
      say(`${PH[1]} Why it works`, 'Look at the position: White king f4, pawn e3, Black king d5. White plays **Kf5!** and stands level with the black king, one square between them. Black is to move and must step back: the white king then walks past and the pawn is free to run.\nThe alternative, pushing the pawn at once, lets Black take the opposition and draw.', '8/8/8/3k4/5K2/4P3/8/8 w - - 0 1', { arrows: ['f4f5:g'], side: 'w' }),
      mv(`${PH[2]} Take the opposition`, '8/8/8/3k4/5K2/4P3/8/8 w - - 0 1', 'w', 'White to move and win. Place your king so Black has to give way.', ['f4f5'], 'Kf5! White takes the opposition and wins.', 'Look for the square level with the black king, with one square in between.', 'Every other move lets the black king take the opposition. Only Kf5 keeps the win.', { e3e4: 'Pushing the pawn too early lets Black take the opposition.' }),
      mv(`${PH[3]} Repeat: a new position`, '8/8/3k4/8/8/2PK4/8/8 w - - 0 1', 'w', 'Same idea, different squares. White to move: take the opposition.', ['d3d4'], 'Kd4! The kings face each other on the d-file and Black must give way.', 'Move the king so it stands directly in front of the black king, one square between.', 'Opposition again: king first, pawn second.'),
      mv(`${PH[3]} Repeat: sideways`, '8/8/8/8/4kP2/6K1/8/8 w - - 0 1', 'w', 'The kings can also face each other along a rank. White to move.', ['g3g4'], 'Kg4! The opposition along the rank.', 'The opposition can be on a rank, a file or even a diagonal.', 'Kg4 faces Black\'s king on the same rank.'),
      mv(`${PH[3]} Repeat: the edge`, '8/8/1k6/8/8/K1P5/8/8 w - - 0 1', 'w', 'One more. White to move: win the opposition.', ['a3b4'], 'Kb4! Same idea on the queenside.', 'Put your king on the b-file, facing the black king.', 'The pattern repeats on every file.'),
      mv(`${PH[3]} Repeat: use the other king`, '8/8/2K5/5k2/8/4P3/8/8 w - - 0 1', 'w', 'Last scenario. The kings are far apart: find the opposition.', ['c6d5'], 'Kd5! You step in front of your pawn and keep the opposition.', 'Walk the king towards the pawn\'s file, level with the black king.', 'The king steps to d5, level with the black king.'),
      q(`${PH[4]} Quick check`, ['Push the pawn: it needs to promote', 'Take the opposition with the king first', 'Trade the pawn for the black king'], 1, 'King first, pawn second. The player who does not have to move holds the opposition.', '8/8/8/3k4/5K2/4P3/8/8 w - - 0 1'),
      q('If it is **your** turn and the kings face each other, you...', ['have the opposition', 'do not have the opposition, so you must give way', 'win at once'], 1, 'The opposition belongs to the side who just moved, because the other side must now step aside.', '8/8/8/3k4/3K4/8/8/8 w - - 0 1'),
    ],
    takeaways: ['King first, pawn second.', 'Stand in front of the pawn, with one square between the kings.', 'The side who does not have to move holds the opposition.'],
  },
  {
    id: 'lucena-bridge', part: 0, name: 'Lucena: build the bridge', icon: '🌉', level: 'Intermediate', time: '10 min',
    summary: 'The most important winning rook ending: get the pawn queened by building a bridge for your king.',
    steps: [
      say(`${PH[0]} The position`, 'White has a rook and a pawn on the seventh rank; the king stands in front of it on the eighth. Black\'s king is cut off from the pawn, but the white king cannot leave because every check chases it back.\nThe solution is the **bridge**: put your rook on the 4th rank, then use it as a shield against the checks.\n**Step 1** cut the black king off. **Step 2** the rook goes to the 4th rank. **Step 3** the king steps out and the rook blocks the checks.', '1K6/1P2k3/8/8/8/8/r7/3R4 w - - 0 1', { side: 'w' }),
      say(`${PH[1]} The bridge in action`, 'White plays **Rd4**, the bridge. Black\'s rook goes behind the pawn, ...Ra1. Now the king steps out: Kc7. If ...Rc1+ then Kb6 Rb1+ Kc6, and the rook on the fourth rank (Rd6+ or Rb4) shields the king from the last checks. The pawn queens.', '1K6/1P2k3/8/8/3R4/8/8/r7 w - - 0 1', { side: 'w', arrows: ['d4b4:g'] }),
      mv(`${PH[2]} Step 1: Rd4`, '1K6/1P2k3/8/8/8/8/r7/3R4 w - - 0 1', 'w', 'White to move: build the bridge (rook to the 4th rank).', ['d1d4'], 'Rd4! The bridge is built.', 'The rook goes to the fourth rank, on the file the black king has been cut off from.', 'Rd4 is the textbook bridge: it will shield the king from the side checks.', { d1d7: 'Rd7+ gives up your winning rook ending: Black simply takes the rook.' }),
      mv(`${PH[3]} Step 2: the king steps out`, '1K6/1P2k3/8/8/3R4/8/8/r7 w - - 0 1', 'w', 'Black\'s rook has gone behind the pawn. Now the king must leave the corner. White to move.', ['b8c7'], 'Kc7! The king steps out; the pawn will queen.', 'The king steps off the 8th rank, towards the c-file.', 'Kc7 is the move that lets the pawn queen.', { d4d7: 'Rd7+ gives the rook away.' }),
      q(`${PH[4]} Why the 4th rank?`, ['It is the safest rank for the rook', 'The rook can block a check on the side at the fourth rank', 'It attacks the king'], 1, 'From the 4th rank the rook can interpose when the black rook checks along the file, shielding the king and freeing the pawn.', '1K6/1P2k3/8/8/3R4/8/8/r7 w - - 0 1'),
      q('What does Black\'s only hope look like in this position?', ['Checking from behind and from the side to chase the king', 'Giving up the rook for the pawn at once', 'Pushing a pawn'], 0, 'Checks from the side and from behind are what the bridge answers. If you can stop them, the pawn promotes.', '1K6/1P2k3/8/8/3R4/8/8/r7 w - - 0 1'),
    ],
    takeaways: ['Cut the enemy king off, then build the bridge on the 4th rank.', 'Use the rook as a shield, not as an attacker.', 'The king steps out only when the checks have run out.'],
  },
  {
    id: 'philidor-hold', part: 0, name: 'Philidor: hold the draw', icon: '🛡', level: 'Intermediate', time: '10 min',
    summary: 'The defensive twin of Lucena: how to hold a rook ending a pawn down by keeping the rook on the third rank.',
    steps: [
      say(`${PH[0]} The setup`, 'You are the defender, a pawn down. The plan is simple:\n**1.** Keep your rook on the **third rank** (the sixth rank from White\'s side) so the white king cannot step forward.\n**2.** Keep your king in front of the pawn.\n**3.** When the pawn advances to the third rank for you, **switch to checking from behind**, from the far side.', '3k4/8/3r4/3PK3/8/8/8/R7 b - - 0 1', { side: 'b' }),
      say(`${PH[1]} See it`, 'Position: White king e5, pawn d5, rook a1. Black king d8, rook d6.\nThe black rook already guards the sixth rank. White cannot make progress: the king cannot step to the sixth, and the pawn push d6 is met by a rook check from behind.', '3k4/8/3r4/3PK3/8/8/8/R7 b - - 0 1', { side: 'b' }),
      mv(`${PH[2]} Hold the rank`, '3k4/8/3r4/3PK3/8/8/8/R7 b - - 0 1', 'b', 'Black to move. Which move holds the draw?', ['d6b6', 'd6g6'], 'Right: the rook stays on the sixth rank and the draw is safe.', 'Keep the rook on the same rank. It can slide along it.', 'The rook slides along the sixth rank and keeps the white king out. Moves like Kc7 or Ke7 lose.', { d8c7: 'Kc7 lets the king in and the pawn runs: lost.', d6f6: 'Rf6 puts the rook en prise.', d6e6: 'Re6+ drops the rook.' }),
      q(`${PH[4]} Check`, ['Keep the rook on the rank in front of the pawn until it advances', 'Attack the pawn with the king', 'Trade rooks'], 0, 'The rook on the third rank stops the king; only when the pawn advances do you swing the rook behind it for checks.', '3k4/8/3r4/3PK3/8/8/8/R7 b - - 0 1'),
      q('When does the defender switch to checking from behind?', ['As soon as possible', 'After the pawn has advanced to the third rank (from the defender\'s side)', 'Never'], 1, 'Once the pawn has passed your rook\'s rank, the rook is no longer needed as a barrier; the checks from behind keep the king from sheltering.', '3k4/8/3r4/3PK3/8/8/8/R7 b - - 0 1'),
    ],
    takeaways: ['Rook on the 3rd rank blocks the king.', 'Keep your king in front of the pawn.', 'When the pawn advances, check from behind.'],
  },
  /* ----------------------------------------------------------- middlegames */
  {
    id: 'minority-attack', part: 1, name: 'The minority attack', icon: '⚔', level: 'Intermediate', time: '10 min',
    summary: 'In the Queen\'s Gambit Carlsbad structure, White attacks with two pawns against three and leaves Black with a lasting weakness.',
    steps: [
      say(`${PH[0]} The idea`, 'In the Carlsbad structure White has two pawns (a and b) against Black\'s three (a, b and c) on the queenside, and attacks on the queenside with b2–b4–b5.\nThe target is Black\'s pawn on c6: after b5 and bxc6 Black is left with a **weak pawn** (backward on c6, or isolated) that no other pawn can defend. Pieces must defend it for the rest of the game.', 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R4RK1 w - - 9 11', { side: 'w', arrows: ['b2b4:g', 'b4b5:g'] }),
      say(`${PH[1]} What you need first`, 'Pieces before pawns. White places the rooks on the b- and c-files, keeps the knights ready for c3, and the queen on c2 or b3. Then b4 and b5.\nBlack\'s counter: ...a5 to stop b4, or ...Ne4 and ...f5 to attack on the kingside. Know that if the attack is slow, Black gets there first.', 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R4RK1 w - - 9 11', { side: 'w' }),
      q(`${PH[2]} Which pawn?`, ['b-pawn (b4–b5)', 'a-pawn', 'g-pawn'], 0, 'The b-pawn leads, attacking c6, the pawn Black cannot support with another pawn.', 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R4RK1 w - - 9 11'),
      q(`${PH[3]} Black\'s defence`, ['...a5: stop b4 and keep the pawn structure', 'Give up the d5 pawn', 'Castle again'], 0, '...a5 stops b4, or Black can prepare ...Ne4 and a kingside counter. In the Carlsbad both sides have a plan; the one who is faster wins.', 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R4RK1 w - - 9 11'),
      puz('pin', 3, `${PH[3]} Practice: tactics in the same structures`, 'Open positions reward tactics: find the best move.', 6),
      q(`${PH[4]} Check`, ['A queenside pawn lever against c6, creating a lasting weakness', 'Mate in the centre', 'An immediate kingside attack'], 0, 'Two pawns against three: the attack aims to leave Black with a pawn he must defend with pieces forever.', 'r1bqrnk1/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R4RK1 w - - 9 11'),
    ],
    takeaways: ['b4–b5 aims at the c6 pawn.', 'Rooks on the b- and c-files first, pawns second.', 'Black counters with ...a5 or a kingside break; speed decides.'],
  },
  {
    id: 'central-break', part: 1, name: 'Break the centre at the right moment', icon: '💥', level: 'Intermediate', time: '10 min',
    summary: 'The pawn break (d4 in the Italian, e4 in the London, ...d5 in the Sicilian) is the plan of most openings. Learn when it works.',
    steps: [
      say(`${PH[0]} The idea`, 'Every opening has a freeing pawn break: **d4** in the Italian, **e4** in the London, **...d5** in the Sicilian, **...c5** in the French.\nA break works when it **opens lines for your pieces** and your pieces are ready. Before you play it, ask three questions:\n**1.** Are my pieces developed and my king safe?\n**2.** Does it open lines for me, not for the opponent?\n**3.** Can the opponent punish it with a tactic?', 'r1bq1rk1/1pp2ppp/p1np1n2/2b1p3/4P3/1BPP1N2/PP3PPP/RNBQ1RK1 w - - 0 8', { side: 'w', arrows: ['d3d4:g'] }),
      say(`${PH[1]} See it`, 'In this Italian position White has played c3 and d3 and keeps the pieces behind the pawns. The break **d4** is the point: it opens the centre for the bishops on b3 and c1, and challenges the pawn on e5.\nPlay it too early and Black takes: after ...exd4 cxd4 the bishop on c5 is hit and Black gets time.', 'r1bq1rk1/1pp2ppp/p1np1n2/2b1p3/4P3/1BPP1N2/PP3PPP/RNBQ1RK1 w - - 0 8', { side: 'w' }),
      q(`${PH[2]} When is the break right?`, ['When your pieces are ready and it opens lines for you', 'Always as early as possible', 'Never'], 0, 'A break is only right when your pieces are ready to use the open lines.', 'r1bq1rk1/1pp2ppp/p1np1n2/2b1p3/4P3/1BPP1N2/PP3PPP/RNBQ1RK1 w - - 0 8'),
      q(`${PH[3]} Another opening`, ['London: e4 after Nbd2 and Re1', 'London: g4', 'London: a4'], 0, 'In the London System the freeing break is e4, once the knight and the rook support it.', 'rnbq1rk1/pp2bppp/4pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 8'),
      puz('fork', 3, `${PH[3]} Practice: tactics after the break`, 'Open lines mean tactics: find the best move.', 6),
      q(`${PH[4]} Check`, ['A break that opens lines before you are ready gives the opponent the initiative', 'Breaks are always good', 'The centre is irrelevant'], 0, 'Develop first, break second. Open lines help the better-developed side.', START),
    ],
    takeaways: ['Know your opening\'s break: d4, e4, ...d5 or ...c5.', 'Develop and castle first; break second.', 'Check for tactics before the break.'],
  },
  {
    id: 'opposite-castling-race', part: 1, name: 'Opposite castling: win the race', icon: '🏁', level: 'Advanced', time: '10 min',
    summary: 'When the kings castle on opposite sides, both players storm. Learn to count tempi and attack with pawns, not pieces.',
    steps: [
      say(`${PH[0]} The race`, 'With opposite-side castling, **pawns are the weapons**: you push the pawns next to the enemy king to open files; every tempo counts.\nWhite pushes h4–h5 and g4, Black pushes ...b5 and ...a5. The player whose files open first **and** who has more pieces near the king wins.\nPrinciple: **don\'t defend, attack.** A slow defence loses to a fast attack.', '2rq1rk1/pp1bppb1/3p1np1/4n2p/3NP2P/1BN1BP2/PPPQ2P1/2KR3R w - - 0 13', { side: 'w' }),
      say(`${PH[1]} See it`, 'In this Yugoslav Attack position White has h4 in already. White\'s plan: g4, h5, Bh6 and open the h-file. Black\'s plan: ...Rc8, ...Rxc3, ...a5 and play on the c-file.', '2rq1rk1/pp1bppb1/3p1np1/4n2p/3NP2P/1BN1BP2/PPPQ2P1/2KR3R w - - 0 13', { side: 'w' }),
      mv(`${PH[2]} Apply: a safe king first`, '2rq1rk1/pp1bppb1/3p1np1/4n2p/3NP2P/1BN1BP2/PPPQ2P1/2KR3R w - - 0 13', 'w', 'White to move. The engine\'s favourite is a quiet, useful move that keeps the king safe. Which?', ['c1b1'], 'Kb1! A king move that removes the checks on the c-file before the storm.', 'Look at the king: it sits on the c-file, facing Black\'s rook.', 'Kb1 takes the king off the c-file, away from pins and ...Rxc3 tricks.'),
      q(`${PH[4]} Check`, ['Pawns, because they open lines for the pieces', 'The queen alone', 'Defending first'], 0, 'In opposite-side castling positions the pawn storm is the plan: it opens files for the rooks.', '2rq1rk1/pp1bppb1/3p1np1/4n2p/3NP2P/1BN1BP2/PPPQ2P1/2KR3R w - - 0 13'),
      q('You are behind in the race. What do you do?', ['Trade the attackers: queens and the most dangerous pieces', 'Push even faster', 'Resign'], 0, 'If the opponent is faster, trade the pieces that threaten you, especially the queens.', '2rq1rk1/pp1bppb1/3p1np1/4n2p/3NP2P/1BN1BP2/PPPQ2P1/2KR3R w - - 0 13'),
      puz('sacrifice', 3, `${PH[3]} Practice: attacking tactics`, 'Attacks end in tactics: find the best move.', 6),
    ],
    takeaways: ['Pawns are the weapons in a race.', 'Make your own king safe first (Kb1).', 'If you are slower, trade the attackers.'],
  },
];
export const academyById = (id) => ACADEMY.find((l) => l.id === id);
export const ACADEMY_ENDGAME = ACADEMY.filter((l) => l.part === 0);
