// Coverage courses: the answers to every first reply, so a player is never left without a plan.
// Each course is built by scripts/build-repertoire.mjs (Stockfish-verified, learner moves held to a tight tolerance) and rendered
// into js/data/repertoire2.js. The one line written here is only the course's setup picture until the variations are merged in.
// Which course answers which first move is mapped in js/data/coverage.js.

export const COVERAGE_OPENINGS = [
  /* ---------------------------------------------------------------- WHITE: answers to 1.e4 ... */
  {
    id: 'alapin', name: 'Alapin Sicilian (vs 1…c5)', side: 'w', level: 'Intermediate', icon: '🧩', setupPly: 8,
    tagline: '1.e4 c5 2.c3: build the big pawn centre and skip the heaviest Sicilian theory.',
    ideas: ['Play c3 so that d4 comes next with a pawn behind it: Black cannot simply take on d4 and leave you worse.', 'Meet 2…d5 by taking on d5 and playing d4; meet 2…Nf6 with e5 and d4.', 'Develop quickly (Nf3, Be2, O-O) and trade your c-pawn for Black\'s c-pawn to get a strong, mobile centre.', 'Watch for the d4 tension: with the c-pawn on c3 you can recapture with a pawn and keep a central majority.'],
    deep: {
      overview: 'The Alapin answers the Sicilian with a calm, principled idea: prepare d4 with 2.c3 so that you really have a centre. It avoids the endless Najdorf and Dragon theory and leads to sound positions where White has the bigger share of the centre.',
      plans: ['White: get d4 in, recapture with the c-pawn so that you keep a pawn on d4, and develop with Nf3, Be2 and O-O.', 'Black: hit the centre at once with ...d5 or ...Nf6, or aim for a flexible set-up with ...e6 and ...Nc6.'],
      mistakes: ['Pushing e5 when it only loosens your own pawns.', 'Taking on d4 with the wrong piece and giving Black a free development.', 'Forgetting that the queen is exposed after exd5 Qxd5: develop with tempo.'],
    },
    lines: [{ name: 'Main line: 2…d5', moves: 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3' }],
  },
  {
    id: 'french-advance', name: 'French: Advance (vs 1…e6)', side: 'w', level: 'Intermediate', icon: '🥐', setupPly: 8,
    tagline: '1.e4 e6 2.d4 d5 3.e5: gain space, then undermine Black\'s c5 break.',
    ideas: ['Push e5 to take space and cramp the f8 bishop and the g8 knight.', 'Support d4 with c3 and Nf3: the whole game revolves around the d4 pawn.', 'Meet ...c5 with c3 and Nf3, keeping d4 solid; consider dxc5 only when it wins time.', 'Use your space for a kingside attack and keep an eye on Black\'s ...f6 break.'],
    deep: {
      overview: 'After 3.e5 White gets a space advantage and a clear plan. Black will attack the base of the pawn chain with ...c5, so d4 has to be well supported. If you keep d4 and e5 safe you can attack on the kingside; if you lose track of the pawn chain Black\'s counterplay arrives fast.',
      plans: ['White: c3, Nf3, Be2 and O-O, with a possible h4 or Ng5 attack on the kingside.', 'Black: ...c5, ...Nc6, ...Qb6 and ...cxd4; later ...f6 to break the chain.'],
      mistakes: ['Letting Black win the d4 pawn after ...c5 and ...Qb6 without a plan.', 'Capturing on c5 too early and giving up the centre.', 'Forgetting the light-squared bishop: it is White\'s good piece, so do not lock it in.'],
    },
    lines: [{ name: 'Main line: 3…c5', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6' }],
  },
  {
    id: 'caro-advance', name: 'Caro-Kann: Advance (vs 1…c6)', side: 'w', level: 'Intermediate', icon: '🧱', setupPly: 8,
    tagline: '1.e4 c6 2.d4 d5 3.e5: take space and fight for the light squares.',
    ideas: ['Push e5 and take space: Black\'s bishop has to come out before ...e6 or it will be locked in.', 'Play Nf3, Be2 and O-O and answer ...c5 by supporting the centre with c3 or Be3.', 'After ...Bf5 you can chase the bishop with h4 or fight it with Nh4 and Bd3 ideas.', 'Keep the structure healthy: trade pieces only when it helps you keep the extra space.'],
    deep: {
      overview: 'The Advance Caro-Kann gives White a space advantage and simple, thematic plans, while Black keeps a very solid position. The fight is about the light-squared bishop on f5 and the ...c5 break.',
      plans: ['White: develop with Nf3, Be2 and O-O, support d4 with c3 or Be3, and use the extra space.', 'Black: put the bishop outside the pawn chain, then play ...e6 and ...c5 to challenge d4.'],
      mistakes: ['Allowing ...Bf5 and ...e6 with no pressure on Black\'s structure.', 'Overextending with g4 or h4 before the centre is stable.', 'Forgetting that ...c5 is Black\'s main lever and meeting it with a loose pawn on d4.'],
    },
    lines: [{ name: 'Main line: 3…Bf5', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5' }],
  },
  {
    id: 'scandi-white', name: 'Beat the Scandinavian (vs 1…d5)', side: 'w', level: 'Beginner', icon: '❄️', setupPly: 8,
    tagline: '1.e4 d5 2.exd5: win a tempo on the queen and build a big centre.',
    ideas: ['Take on d5 and develop with Nc3 and d4 while the queen has to keep moving.', 'Use Black\'s early queen as a target: every move that attacks it is a free developing move.', 'Build the centre with d4 and Nf3 and then bring the bishops out.', 'If Black recaptures with the knight, take space with d4 and c4.'],
    deep: {
      overview: 'The Scandinavian gives up the centre for quick queen activity. White simply takes the pawn, develops with tempo on the queen and ends up with the better centre and the easier game.',
      plans: ['White: Nc3, d4, Nf3 and Bc4 or Be2; castle and keep the pawn centre healthy.', 'Black: ...Qa5 or ...Qd6 and ...Nf6, ...c6, ...Bf5 to get a safe, if slightly passive, structure.'],
      mistakes: ['Grabbing a second pawn with the queen and falling behind in development.', 'Allowing ...Qxd2+ ideas or an early ...Bg4 pin without a plan.', 'Missing that 2…Nf6 can be met with d4 and a quick c4.'],
    },
    lines: [{ name: 'Main line: 2…Qxd5 3.Nc3 Qa5', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3' }],
  },
  {
    id: 'pirc-white', name: 'vs Pirc & 1…d6 (150 Attack)', side: 'w', level: 'Intermediate', icon: '🦎', setupPly: 10,
    tagline: '1.e4 d6 2.d4 Nf6 3.Nc3: take the centre and develop with an attacking set-up.',
    ideas: ['Take the full centre with e4 and d4 and develop Nc3, Be3 and Qd2 while Black waits.', 'Against ...g6 the 150 Attack (Be3, Qd2, f3, O-O-O, g4) is the plan: attack with the pawns on the kingside.', 'Be ready to switch to a calm Nf3 and Be2 set-up if Black plays ...c5 or ...e5 early.', 'Meet ...e5 with dxe5 and a queen trade, or d5 if it gains space.'],
    deep: {
      overview: 'The Pirc and Modern let White build the biggest centre. The danger is overextension, so the plans follow development: first the pieces, then an attack with Be3, Qd2 and long castling, or a calm Classical set-up.',
      plans: ['White: develop with Nc3, Be3, Qd2 (or Nf3, Be2) and choose a side to attack; keep the centre pawns solid.', 'Black: hit the centre with ...c5 or ...e5, develop the bishop on g7 and castle.'],
      mistakes: ['Pushing e5 too early: the pawn can become a target.', 'Starting a pawn storm before your pieces are developed.', 'Overlooking ...Nxe4 tactics when the e4 pawn is no longer protected.'],
    },
    lines: [{ name: 'Main line: 3…g6 4.Be3', moves: 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 O-O' }],
  },
  {
    id: 'alekhine-white', name: 'vs Alekhine (1…Nf6)', side: 'w', level: 'Intermediate', icon: '🐎', setupPly: 8,
    tagline: '1.e4 Nf6 2.e5 Nd5 3.d4: chase the knight, take space and develop calmly.',
    ideas: ['Push e5 to kick the knight and follow with d4: you are gaining space with every move.', 'Develop with Nf3 and quiet moves like Be2, c4 only when the pieces are ready.', 'Do not rush more pawn moves: the pawns can become targets for ...d6 and ...Bg4.', 'Know the simple recapture plans so that you win the structure battle.'],
    deep: {
      overview: 'The Alekhine invites White to overextend. A sensible plan is to take space with e5 and d4 and then develop calmly with Nf3 and Be2, answering ...d6 by recapturing the pawn structure in the way you prefer.',
      plans: ['White: develop with Nf3, Be2 and O-O, and use the space to restrict Black\'s pieces.', 'Black: attack the pawn chain with ...d6, ...Bg4 and ...c5, and use the pressure on e5 and d4.'],
      mistakes: ['Chasing the knight with too many pawn moves.', 'Letting the pawn on e5 hang to a combination of ...d6 and ...Bg4.', 'Forgetting to develop the kingside pieces before expanding.'],
    },
    lines: [{ name: 'Modern: 4…d6 5.Nf3', moves: 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6' }],
  },
  {
    id: 'e4-rare-white', name: '1.e4 vs Modern, Nimzowitsch & odd replies', side: 'w', level: 'Beginner', icon: '🎲', setupPly: 6,
    tagline: 'The safety net for 1.e4: answers to 1…g6, 1…Nc6, 1…b6, 1…a6 and every other unusual reply.',
    ideas: ['Take the centre with d4 and develop with Nc3 and Nf3: the basic principles beat unusual openings.', 'Do not copy Black: develop your pieces and use the space you gained for free.', 'Against ...g6 and ...d6, develop with Be3 and Qd2 or the calm Nf3 and Be2.', 'If Black plays a weird first move, punish it by simple development and a quick castle.'],
    deep: {
      overview: 'Rare first replies are rarely an advantage for Black. This course gives you a plan against each: occupy the centre, develop sensibly and castle. It is the safety net that stops an unusual first move from throwing you off balance.',
      plans: ['White: take the centre with e4 and d4, develop the knights and bishops, castle, then pick a plan.', 'Black: tries to reach an unusual structure; you stay flexible and avoid committing too early.'],
      mistakes: ['Pushing the pawns without developing the pieces.', 'Chasing a fianchettoed bishop with pawn moves that leave holes.', 'Trying to refute a rare move at once instead of just playing good chess.'],
    },
    lines: [{ name: 'Modern: 1…g6', moves: 'e4 g6 d4 Bg7 Nc3 d6 Be3 Nf6 Qd2' }],
  },
  /* ---------------------------------------------------------------- WHITE: answers to 1.d4 and 1.c4 ... */
  {
    id: 'london-rare', name: 'London vs the rest (1…c5, …f5, …g6…)', side: 'w', level: 'Beginner', icon: '🏙️', setupPly: 8,
    tagline: 'Keep the London set-up against Black\'s other first replies: 1…c5, 1…f5, 1…g6, 1…d6, 1…Nc6 and more.',
    ideas: ['Develop the bishop to f4 early, then play e3, Nf3, Nbd2 and c3: the same set-up works against almost anything.', 'Against ...c5 keep d4 protected and be ready to recapture on d4 with the pieces.', 'Against ...f5, the bishop on g5 or f4 and a quick e3 is a good set-up, with a quick attack on e6.', 'If Black fianchettoes, castle and go for a central break with c4 or e4.'],
    deep: {
      overview: 'The main London course covers 1…d5, 1…Nf6, 1…e6 and 1…c6. This course closes the gaps so that the London is a complete weapon: whatever Black plays on move one, you have a plan.',
      plans: ['White: Bf4, e3, Nf3 and Nbd2, with c3 for a solid pawn chain, then choose between an e4 break and a kingside attack.', 'Black: the standard answers are ...c5 to hit d4, ...f5 for the Dutch, or a fianchetto set-up with ...g6.'],
      mistakes: ['Putting the bishop on f4 without checking that d4 and b2 are safe.', 'Letting ...Qb6 hit b2 and d4 without a plan.', 'Being passive against ...c5: open the position when you are ahead in development.'],
    },
    lines: [{ name: 'vs 1…c5', moves: 'd4 c5 Nf3 cxd4 Nxd4 Nf6 c4' }],
  },
  {
    id: 'english-rare', name: 'English vs the rest (1…c6, …d5, …g6…)', side: 'w', level: 'Intermediate', icon: '🇬🇧', setupPly: 6,
    tagline: 'Keep the English flexible against 1…c6, 1…d5, 1…g6, 1…f5, 1…b6 and every other reply.',
    ideas: ['Develop with Nc3, g3, Bg2 and Nf3: the English works best when you keep your pieces flexible.', 'Against ...d5, take the pawn and develop; keep c4 as a lever for the future.', 'Do not hurry d4: prepare it with the pieces so that it works when you play it.', 'Use the long diagonal b1–h7 and the pressure on d5 to claim an edge.'],
    deep: {
      overview: 'The English course covers the main replies 1…e5, 1…c5, 1…Nf6 and 1…e6. This course adds all the others so the English is a complete system.',
      plans: ['White: Nc3, g3, Bg2, Nf3 and O-O, with d3 or d4 depending on how Black sets up.', 'Black: tries ...c6 and ...d5 for a Slav-like set-up or a fianchetto set-up with ...g6.'],
      mistakes: ['Leaving a pawn en prise on d5 because you want to keep the structure.', 'Playing d4 before developing.', 'Forgetting that Black\'s ...d5 break can open the centre against a king that has not castled.'],
    },
    lines: [{ name: 'vs 1…c6', moves: 'c4 c6 Nf3 d5 e3 Nf6 Nc3' }],
  },
  /* ---------------------------------------------------------------- BLACK: sidelines against your main defences ---------------------------------------------------------------- */
  {
    id: 'anti-sicilian', name: 'Sicilian: White\'s sidelines', side: 'b', level: 'Intermediate', icon: '🛡️', setupPly: 8,
    tagline: 'After 1.e4 c5: Alapin, Closed, Grand Prix, Bb5+ and the Morra, with one sound answer to each.',
    ideas: ['Meet 2.c3 with ...d5 or ...Nf6 and fight for the centre at once.', 'Against 2.Nc3 and the Closed Sicilian, develop with ...Nc6, ...g6 and ...Bg7 and wait for the right moment to strike.', 'Meet 3.Bb5+ with ...Bd7 and trade the bishop; keep your structure healthy.', 'Against the Morra Gambit, take the pawn and develop quickly: ...dxc3 and ...Nc6.'],
    deep: {
      overview: 'The Najdorf and Dragon courses cover 2.Nf3 followed by 3.d4. This course covers the rest: White\'s sidelines on moves two and three. You learn one solid, easy-to-remember answer to each.',
      plans: ['Black: fight for the centre with ...d5 or ...d6, develop the knights, fianchetto when it suits and look for ...Qb6 or ...b5 expansion.', 'White: develop with c3, Nc3, f4 or Bb5+ and avoid the main lines.'],
      mistakes: ['Taking the pawn greedily and falling behind in development.', 'Ignoring the threat of e5 after White gains space.', 'Letting White trade your good bishop without getting something in return.'],
    },
    lines: [{ name: 'Alapin: 2.c3 d5', moves: 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3' }],
  },
  {
    id: 'french-sidelines', name: 'French: White\'s sidelines', side: 'b', level: 'Intermediate', icon: '🥖', setupPly: 6,
    tagline: 'After 1.e4 e6: 2.d3, 2.Qe2, 2.Nf3 and the rare 3rd moves, handled by a solid ...d5.',
    ideas: ['Answer 2.d3 and similar quiet moves with ...d5 and develop with ...Nf6 and ...Be7.', 'Challenge the centre early with ...d5 and ...c5: White has not claimed any space, so you can.', 'Meet unusual third moves with simple development and keep the French structure flexible.', 'Do not copy the main-line plans blindly: look for the best square for the light-squared bishop.'],
    deep: {
      overview: 'The French course covers 2.d4 d5 with the main third moves. This course covers White\'s attempts to avoid it — quiet second moves and rare third moves — and teaches a plan against each.',
      plans: ['Black: take the centre with ...d5, develop with ...Nf6, ...Be7 and O-O, and use the c5 break.', 'White: tries to keep a flexible structure and avoid the main-line theory.'],
      mistakes: ['Trading the centre without a plan.', 'Letting White gain space for free after a quiet second move.', 'Forgetting to develop the c8 bishop outside the chain when you can.'],
    },
    lines: [{ name: '2.d3 d5', moves: 'e4 e6 d3 d5 Nd2 Nf6 Ngf3 c5' }],
  },
  {
    id: 'caro-sidelines', name: 'Caro-Kann: White\'s sidelines', side: 'b', level: 'Intermediate', icon: '🛡️', setupPly: 6,
    tagline: 'After 1.e4 c6: 2.Nc3, 2.d3, 2.c4, 2.Nf3 and the Fantasy Variation, each with a clear answer.',
    ideas: ['Meet 2.Nc3 and 2.d3 with ...d5 and keep the standard Caro-Kann structure.', 'Against the Two Knights and Fantasy lines, develop calmly and keep the bishop on c8 flexible.', 'Do not lock the c8 bishop with ...e6 before you have developed it.', 'Take the centre with ...d5 whenever it is safe, and trade pieces to relieve pressure.'],
    deep: {
      overview: 'The Caro-Kann course covers 2.d4 d5 and the main third moves. This course covers the sidelines: quiet second moves, early flank pawn moves and the Fantasy Variation with 3.f3.',
      plans: ['Black: play ...d5 at once, develop the bishop outside the chain and finish with ...e6 and ...Nf6.', 'White: avoids main-line theory with a quieter set-up or a gambit.'],
      mistakes: ['Pushing ...c5 too early.', 'Locking in the bishop with ...e6 before ...Bf5.', 'Ignoring the e4 pawn: after ...d5 it often becomes a target.'],
    },
    lines: [{ name: '2.Nc3 d5', moves: 'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6' }],
  },
  {
    id: 'open-game-black', name: '1…e5 vs Ruy Lopez, Scotch & sidelines', side: 'b', level: 'Intermediate', icon: '♞', setupPly: 8,
    tagline: 'After 1.e4 e5: the Ruy Lopez, Scotch, Vienna, Bishop\'s Opening, King\'s Gambit and more.',
    ideas: ['Defend e5 with ...Nc6 and develop with ...Nf6, ...Be7 and O-O.', 'Against the Ruy Lopez, play ...a6 and keep the bishop pair or trade it for the knight to keep a healthy position.', 'Against the Scotch, take on d4 and develop with ...Nf6 or ...Bc5 and strike back at once.', 'Against the Vienna, Bishop\'s Opening and King\'s Gambit, take the centre with ...Nf6 and ...d5 when you can.'],
    deep: {
      overview: 'The Petroff and Two Knights courses answer 2.Nf3 with a specific choice. This course is for the other main White tries: the Ruy Lopez, Scotch, Vienna, Bishop\'s Opening, King\'s Gambit and rarer second moves. You learn one answer to each.',
      plans: ['Black: develop with ...Nc6 and ...Nf6, castle early and break with ...d5 when the pieces are ready.', 'White: develops with Bb5, d4, Nc3 or f4 and tries to claim the centre.'],
      mistakes: ['Grabbing the e4 pawn when White gets a big lead in development.', 'Playing ...d6 passively instead of breaking with ...d5.', 'Forgetting about Qh5 and Bxf7+ tricks while the king is in the centre.'],
    },
    lines: [{ name: 'Ruy Lopez: 3…a6', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7' }],
  },
  {
    id: 'd4-d5-sidelines', name: '1.d4 d5 vs London, Colle & friends', side: 'b', level: 'Beginner', icon: '🏙️', setupPly: 8,
    tagline: 'After 1.d4 d5: 2.Nf3, 2.Bf4, 2.Bg5, 2.e3 and 2.Nc3 — everything except 2.c4.',
    ideas: ['Develop with ...Nf6, ...e6 or ...c5 and keep a solid centre.', 'Against the London bishop, play ...c5 and ...Nc6 to attack the d4 pawn.', 'Against the Colle and Stonewall set-ups, strike with ...c5 and ...Nc6 before White gets e4.', 'If White plays the Trompowsky-style Bg5, develop and break the pin with ...h6 or ...Ne4 where it works.'],
    deep: {
      overview: 'The Queen\'s Gambit Declined, Slav and QGA courses cover 2.c4. This course covers the quieter second moves: the London, Colle, Torre and similar set-ups.',
      plans: ['Black: develop with ...Nf6, ...e6 or ...Bf5, then strike with ...c5 and ...Nc6.', 'White: builds a solid set-up and aims for an e4 break or a kingside attack.'],
      mistakes: ['Allowing e4 without a fight.', 'Leaving the light-squared bishop locked in behind the pawn chain.', 'Not challenging d4: the c5 break is Black\'s main plan.'],
    },
    lines: [{ name: 'London: 2.Bf4', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6' }],
  },
  {
    id: 'd4-nf6-sidelines', name: '1.d4 Nf6 vs Trompowsky & quiet systems', side: 'b', level: 'Intermediate', icon: '🔧', setupPly: 6,
    tagline: 'After 1.d4 Nf6: 2.Bg5, 2.Nf3, 2.Bf4, 2.Nc3 and others — everything except 2.c4.',
    ideas: ['Meet 2.Bg5 with ...Ne4 or ...d5 and make sure the bishop does not win a tempo.', 'Against 2.Nf3 develop with ...e6 and ...d5 or ...b6; there is no hurry.', 'Challenge the centre with ...d5 or ...c5 as soon as it is safe.', 'Develop the bishops actively; the fianchetto works well against the quiet systems.'],
    deep: {
      overview: 'The King\'s Indian, Nimzo-Indian and Grünfeld courses cover 2.c4. This course covers White\'s other second moves: the Trompowsky, the London and the quieter set-ups.',
      plans: ['Black: take space in the centre with ...d5 or ...c5, develop the pieces and castle.', 'White: develops and aims for a pawn break or a quick attack on the kingside.'],
      mistakes: ['Falling for early tricks on the h4–d8 diagonal.', 'Allowing a big White centre without a plan to challenge it.', 'Moving the knight twice in the opening for no reason.'],
    },
    lines: [{ name: 'Trompowsky: 2.Bg5', moves: 'd4 Nf6 Bg5 Ne4 Bf4 c5 f3 Qa5+ c3 Nf6' }],
  },
  {
    id: 'flank-black', name: 'Black vs 1.Nf3, 1.c4 & flank openings', side: 'b', level: 'Intermediate', icon: '🧭', setupPly: 4,
    tagline: 'Everything that is not 1.e4 or 1.d4: the Réti, English, Bird, Larsen, King\'s Fianchetto and more.',
    ideas: ['Take the centre with ...d5 or ...e5, depending on White\'s first move.', 'Develop quickly and castle: flank openings are slow, so you can claim space.', 'Answer the English with ...e5 (a reversed Sicilian) and the Réti with ...d5.', 'Do not copy White\'s moves: fight for the centre and keep your pieces active.'],
    deep: {
      overview: 'The first move is not always 1.e4 or 1.d4. This course gives you a plan against the other common first moves, so that you are never surprised by a flank opening.',
      plans: ['Black: occupy the centre with pawns, develop with ...Nf6 and ...Nc6 and use the extra tempo.', 'White: prepares a central pawn break or a fianchetto set-up.'],
      mistakes: ['Allowing White to take the whole centre for free.', 'Ignoring the long diagonal after a fianchetto.', 'Playing too passively: a flank opening is only dangerous if you let it be.'],
    },
    lines: [{ name: '1.Nf3 d5', moves: 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7' }],
  },
];
