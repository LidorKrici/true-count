import type { CourseText } from './types';

export const course: CourseText = {
  units: {
    rules: { title: 'The game', blurb: 'How a round of blackjack works, from the first card to the payout.' },
    strategy: { title: 'Basic strategy', blurb: 'The one correct play for every hand. Counting is built on top of it.' },
    count: { title: 'The running count', blurb: 'Turn every card you see into one number you carry in your head.' },
    true: { title: 'The true count', blurb: 'Adjust the count for how many cards are left, so it means the same thing in any shoe.' },
    bet: { title: 'Betting', blurb: 'Bet little when the house has the edge and more when you do.' },
    index: { title: 'Index plays', blurb: 'The hands where the count changes the correct play.' },
    casino: { title: 'In the casino', blurb: 'Speed, composure, the law, and a plan for getting good.' },
  },
  lessons: {
    goal: {
      title: 'Beat the dealer',
      blurb: 'The goal of the game and what each card is worth.',
      steps: {
        s1: {
          title: 'You play against the dealer, not against 21',
          body: [
            'You and the dealer each get cards. Whoever is closer to 21 without going over wins the hand.',
            'Here you hold 19 and the dealer has 17. You win.',
            'Go over 21 and you **bust**: you lose on the spot, even if the dealer busts afterwards.',
          ],
        },
        s2: {
          title: 'What cards are worth',
          body: [
            'Cards from 2 to 10 are worth their number.',
            'Jack, queen and king are each worth **10**.',
            'An ace is worth **1 or 11**, whichever is better for the hand. Suits never matter.',
          ],
        },
        s3: {
          prompt: 'What is this hand worth?',
          options: ['16', '26', '6', '17'],
          explain: 'A queen counts as 10, so the hand is 10 + 6 = 16.',
        },
        s4: {
          prompt: 'And this one?',
          options: ['9', '19', '18', '21'],
          explain: 'The ace counts as 11 because that helps: 11 + 8 = 19.',
        },
        s5: {
          title: 'Blackjack',
          body: [
            'An ace with any ten-value card on your first two cards is a **blackjack**, also called a natural.',
            'It beats every other hand, including a 21 made with three cards, and it pays **3 to 2**: a $100 bet wins $150.',
          ],
        },
        s6: {
          prompt: 'You hold 10 and 6, take a card, and it is an 8. What happens?',
          options: ['You have 24. You bust and lose at once.', 'The dealer still has to play before you lose.', 'The 8 is ignored and you keep 16.', 'It is a tie.'],
          explain: 'Busting ends your hand immediately. That the player busts first is the whole source of the house edge.',
        },
      },
    },
    'soft-hard': {
      title: 'Soft and hard hands',
      blurb: 'Why an ace changes how a hand is played.',
      steps: {
        s1: {
          title: 'Soft hands',
          body: [
            'A hand where an ace is counted as 11 is called **soft**. Ace and 6 is a soft 17.',
            'A soft hand cannot bust with one more card. If the next card would take it over 21, the ace simply drops to 1.',
          ],
        },
        s2: {
          title: 'Hard hands',
          body: [
            'A hand with no ace, or with an ace that has to count as 1, is **hard**.',
            'Take that soft 17 and add a 9. Counting the ace as 11 would make 26, so it becomes 1 and the hand is a hard 16.',
          ],
        },
        s3: {
          prompt: 'What is this hand?',
          options: ['Hard 13', 'Soft 13', 'Soft 23', 'Hard 23'],
          explain: '11 + 4 + 8 would be 23, so the ace counts as 1. That makes a hard 13.',
        },
        s4: {
          prompt: 'Two aces. What do they total?',
          options: ['Soft 12', 'Hard 2', '22', 'Blackjack'],
          explain: 'One ace counts as 11 and the other as 1: soft 12.',
        },
        s5: {
          title: 'Why the difference matters',
          body: [
            'With a soft hand you can afford to take a card, so you play it more aggressively.',
            'You stand on a hard 17. On a soft 17 you never stand: you hit or double, because you can only improve or stay about where you were.',
          ],
        },
        s6: {
          prompt: 'Which of these hands can bust with one more card?',
          options: ['Soft 18 (ace, 7)', 'Hard 12 (10, 2)', 'Soft 13 (ace, 2)', 'Hard 11 (6, 5)'],
          explain: 'Hard 12 busts if a ten-value card comes. Soft hands and hard 11 are safe for one card.',
        },
      },
    },
    moves: {
      title: 'Your moves',
      blurb: 'Hit, stand, double, split and surrender.',
      steps: {
        s1: {
          title: 'Hit and stand',
          body: [
            '**Hit**: take another card. You can keep hitting until you stand or bust.',
            '**Stand**: keep the hand you have. Your turn is over.',
          ],
        },
        s2: {
          title: 'Double down',
          body: [
            'On your first two cards you may **double** your bet. In exchange you get exactly one more card, and then you must stand.',
            'You double when you are the favourite and want more money on the table. An 11 against a dealer 6 is the classic spot.',
          ],
        },
        s3: {
          title: 'Split',
          body: [
            'Two cards of the same value can be **split** into two separate hands. You put up a second bet equal to the first, and each hand gets a new card.',
            'Splitting turns one bad hand into two decent ones, or puts more money out when the dealer is weak.',
          ],
        },
        s4: {
          title: 'Surrender',
          body: [
            'Some tables let you **surrender**: give the hand up before playing it and lose only half your bet.',
            'It is only allowed as your very first decision, and it is for the worst spots, such as a 16 against a dealer 10.',
          ],
        },
        s5: {
          prompt: 'You double down on 11 and draw a 3. Can you take another card?',
          options: ['No. A double gets exactly one card.', 'Yes, as many as you like.', 'Only if the dealer shows a 6.'],
          explain: 'One card is the price of doubling. You finish with 14 and wait for the dealer.',
        },
        s6: {
          prompt: 'You bet $50 and surrender. How much do you lose?',
          options: ['$25', '$50', 'Nothing', '$75'],
          explain: 'Surrender gives back half of the bet.',
        },
        s7: {
          prompt: 'Which hand can be split?',
          options: ['9 and 9', '9 and 8', 'Ace and 5', '10 and 6'],
          explain: 'Only two cards of equal value can be split.',
        },
      },
    },
    dealer: {
      title: 'The dealer and the payouts',
      blurb: 'The dealer follows fixed rules. That is what makes the game solvable.',
      steps: {
        s1: {
          title: 'The dealer has no choices',
          body: [
            'The dealer takes one card face up and one face down, the **hole card**.',
            'After every player has finished, the dealer turns the hole card over and must hit until the hand reaches 17 or more.',
            'At this table the dealer also hits a soft 17. The rule is printed on the felt.',
          ],
        },
        s2: {
          title: 'Where the house edge comes from',
          body: [
            'You act first. If you bust, you lose, even if the dealer then busts too.',
            'That single rule is the whole advantage of the house. Everything in this course is about taking it back.',
          ],
        },
        s3: {
          title: 'Payouts',
          body: [
            'A normal win pays **1 to 1**. A blackjack pays **3 to 2**. A tie is a **push** and you keep your bet.',
            'Some tables pay only 6 to 5 on blackjack. That one change roughly triples the house edge. Walk past them.',
          ],
        },
        s4: {
          prompt: 'The dealer shows a 10 and turns over a 6. What must the dealer do?',
          options: ['Hit. 16 is below 17.', 'Stand on 16.', 'Whatever beats your hand.'],
          explain: 'The dealer draws until 17 or more, no matter what the players hold.',
        },
        s5: {
          title: 'Insurance',
          body: [
            'When the dealer shows an ace you are offered **insurance**: a side bet of half your stake that the hole card is a ten. It pays 2 to 1.',
            'Fewer than a third of the cards are tens, so at normal odds it is a losing bet. Decline it. Later you will learn the one situation where the count makes it a good bet.',
          ],
        },
        s6: {
          prompt: 'You have blackjack. The dealer has blackjack too.',
          options: ['Push. You keep your bet.', 'You win 3 to 2.', 'You lose.'],
          explain: 'Two blackjacks tie.',
        },
        s7: {
          prompt: 'A table pays 6 to 5 on blackjack. You bet $50 and get one. What do you win?',
          options: ['$60', '$75', '$50', '$100'],
          explain: 'At 3 to 2 you would win $75. At 6 to 5 the same hand pays $60.',
        },
      },
    },
    'bs-why': {
      title: 'One right play',
      blurb: 'Why every hand has a single best decision.',
      steps: {
        s1: {
          title: 'Every hand has been solved',
          body: [
            'For each total you can hold against each card the dealer can show, the play that wins the most or loses the least is known. That table of plays is **basic strategy**.',
            'Played without mistakes it cuts the house edge to about half a percent: roughly 50 cents for every $100 you bet.',
            'Counting only works on top of perfect basic strategy.',
          ],
        },
        s2: {
          title: "Read the dealer's card first",
          body: [
            'A dealer showing **2 to 6** is weak. The dealer has to keep drawing and busts around four times in ten.',
            'A dealer showing **7 to ace** is strong and will usually finish with 17 or better.',
          ],
        },
        s3: {
          prompt: 'Which upcard is worst for the dealer?',
          options: ['6', '9', 'Ace', '10'],
          explain: 'With a 6 showing the dealer busts more often than with any other card.',
        },
        s4: {
          title: 'The idea behind the chart',
          body: [
            'Against a weak card, do not risk busting. Let the dealer do it, and get more money out with doubles and splits.',
            'Against a strong card you need a real hand, so you hit your stiff totals from 12 to 16 even though it hurts.',
          ],
        },
        s5: {
          prompt: 'What is the right play?',
          explain: 'Against a 7 the dealer probably ends on 17. Standing on 16 loses too often, so you hit.',
        },
        s6: {
          prompt: 'And here?',
          explain: 'Against a 6 the dealer is likely to bust. Do not bust first: stand.',
        },
      },
    },
    'bs-hard': {
      title: 'Hard totals',
      blurb: 'The hands you will see most often.',
      steps: {
        s1: {
          title: 'The hard totals chart',
          body: [
            'Find your total on the left and the dealer\u2019s card along the top.',
            'There are three zones. **8 or less**: always hit. **17 or more**: always stand. Everything in between depends on the dealer.',
          ],
        },
        s2: {
          title: 'Stiff hands: 12 to 16',
          body: [
            'Stand against a dealer **2 to 6**. Hit against **7 to ace**.',
            'One exception: a 12 hits against a 2 or a 3.',
          ],
        },
        s3: {
          prompt: 'What is the right play?',
          explain: '12 against a 3 is the exception. Only a ten busts you, and the dealer is not weak enough yet.',
        },
        s4: {
          prompt: 'What is the right play?',
          explain: '14 against a 10: the dealer makes a hand too often for you to stand.',
        },
        s5: {
          title: 'Doubles: 9, 10 and 11',
          body: [
            '**11**: double against everything.',
            '**10**: double against 2 to 9.',
            '**9**: double against 3 to 6.',
            'If the hand already has three cards you cannot double, so you hit instead.',
          ],
        },
        s6: { prompt: 'What is the right play?', explain: '11 is the best doubling hand. Double against any card at this table.' },
        s7: { prompt: 'What is the right play?', explain: 'A 10 does not double into an ace or a ten. Just hit.' },
        s8: { prompt: 'What is the right play?', explain: '9 doubles against the weak cards 3 to 6.' },
        s9: { prompt: 'What is the right play?', explain: 'A hard 17 always stands. Hitting it busts far too often.' },
      },
    },
    'bs-soft': {
      title: 'Soft totals',
      blurb: 'Hands with an ace are a chance to press.',
      steps: {
        s1: {
          title: 'The soft totals chart',
          body: [
            'A soft hand cannot bust with one card, so you never stand on soft 17 or less.',
            'Against the dealer\u2019s weak cards, soft hands are doubles.',
          ],
        },
        s2: {
          title: 'Soft 18 is the tricky one',
          body: [
            'Ace and 7 feels like a finished hand. It is not.',
            '**Double** against 2 to 6. **Stand** against 7 and 8. **Hit** against 9, 10 and ace: 18 loses to those cards too often, so you try to improve.',
          ],
        },
        s3: { prompt: 'What is the right play?', explain: 'Against a 9, an 18 is an underdog. Hit: you cannot bust and you may improve.' },
        s4: { prompt: 'What is the right play?', explain: 'Soft 17 against a 5 is a double. The dealer is weak and you cannot bust.' },
        s5: { prompt: 'What is the right play?', explain: 'Against a 7 the dealer most likely makes 17. Your 18 is ahead: stand.' },
        s6: { prompt: 'What is the right play?', explain: 'Ace and 2 doubles only against a 5 or a 6. Against a 4, hit.' },
        s7: {
          prompt: 'What is the right play?',
          explain: 'Where the dealer hits soft 17, a soft 19 doubles against a 6. Against any other card it stands.',
        },
      },
    },
    'bs-pairs': {
      title: 'Pairs and surrender',
      blurb: 'When two hands are better than one, and when to fold.',
      steps: {
        s1: {
          title: 'The pairs chart',
          body: ['Two rules cover most of it.', '**Always split aces and eights. Never split tens or fives.**'],
        },
        s2: {
          title: 'Why those four',
          body: [
            '**Aces**: two hands that each start from 11.',
            '**Eights**: 16 is the worst total in the game. Two hands of 8 are better.',
            '**Tens**: 20 is already a winner. Leave it alone.',
            '**Fives**: together they are a 10, a strong double.',
          ],
        },
        s3: { prompt: 'What is the right play?', explain: 'Split eights even against a 10. Two eights lose less than one 16.' },
        s4: { prompt: 'What is the right play?', explain: 'Never break up a 20 on basic strategy.' },
        s5: { prompt: 'What is the right play?', explain: 'Two nines make 18, which already beats the 17 the dealer most likely has.' },
        s6: { prompt: 'What is the right play?', explain: 'Treat a pair of fives as a 10: double against 2 to 9.' },
        s7: {
          title: 'Surrender',
          body: [
            'When surrender is offered, use it on the worst hands.',
            '**16** against a 9, 10 or ace. **15** against a 10 or an ace.',
            'On every one of those you lose more than half your bet on average by playing the hand out.',
          ],
        },
        s8: { prompt: 'What is the right play?', explain: '16 against a 10 wins less than one time in four. Giving up half is the better deal.' },
        s9: { prompt: 'What is the right play?', explain: '15 surrenders against a 10 or an ace, not against a 9. Here you hit.' },
      },
    },
    'why-count': {
      title: 'Why counting works',
      blurb: 'The shoe changes with every card, and so do your odds.',
      steps: {
        s1: {
          title: 'The shoe has a memory',
          body: [
            'A card that has been dealt is gone until the next shuffle.',
            'So the cards that are left are not always an average mix, and the odds of the next hand move with them.',
          ],
        },
        s2: {
          title: 'High cards help you. Low cards help the dealer.',
          body: [
            'When many **tens and aces** remain, blackjacks come more often, and you are paid 3 to 2 for yours while the dealer collects only even money. Your doubles land better and the dealer busts more.',
            'When many **small cards** remain, the dealer turns stiff hands into winners.',
          ],
        },
        s3: {
          prompt: 'A lot of small cards have already been dealt. What is left in the shoe?',
          options: ['More high cards than usual. Good for you.', 'More small cards than usual.', 'The same mix as always.'],
          explain: 'What has left the shoe tells you what remains.',
        },
        s4: {
          title: 'You do not memorise cards',
          body: [
            'You keep **one number**. A low card appears: add one. A high card appears: subtract one.',
            'A high number means many low cards are gone, so the rest of the shoe is rich in tens and aces.',
          ],
        },
        s5: {
          prompt: 'Is counting cards illegal?',
          options: ['No. It is thinking. A casino may still ask you to leave.', 'Yes, everywhere.', 'Only in online casinos.'],
          explain: 'Using your head is legal. Devices are not. A casino is private property and can refuse your play. More on this in the last unit.',
        },
      },
    },
    tags: {
      title: 'The Hi-Lo values',
      blurb: 'Three groups of cards, three values.',
      steps: {
        s1: {
          title: 'Hi-Lo',
          body: [
            'This is the most widely used counting system, and the one this course teaches.',
            'Low cards **2 to 6** are **+1**. Middle cards **7, 8, 9** are **0**. Tens, faces and aces are **\u22121**.',
          ],
        },
        s2: {
          title: 'It balances',
          body: [
            'Five ranks count up, five count down, three do nothing.',
            'A deck has 20 low cards and 20 high cards, so counting a whole deck always ends on zero. That is how you check yourself.',
          ],
        },
        s3: { prompt: 'Sort each card into its value.' },
        s4: {
          prompt: 'You count one whole deck from the first card to the last. Where does the count end?',
          options: ['0', '+4', '\u22124', 'It depends on the order.'],
          explain: 'Twenty cards at +1 and twenty at \u22121 cancel exactly.',
        },
        s5: { prompt: 'Again, a little faster.' },
      },
    },
    running: {
      title: 'Keeping the running count',
      blurb: 'Add as you go, and cancel cards in pairs.',
      steps: {
        s1: {
          title: 'Start at zero and keep adding',
          body: [
            'After a shuffle the count is 0. Add the value of every card as it appears.',
            'Here: +1, then \u22121, then +1. The **running count** is +1.',
          ],
        },
        s2: { prompt: 'What is the running count?', explain: '+1, 0, \u22121. The count is 0.' },
        s3: { prompt: 'What is the running count?', explain: 'Three low cards and one queen: +3 \u2212 1 = +2.' },
        s4: {
          title: 'Count in pairs',
          body: [
            'A high card and a low card together are worth zero. See a king next to a 5 and skip both.',
            'Two low cards are +2, two high cards are \u22122. Reading two cards at a time is far quicker than adding one by one.',
          ],
        },
        s5: { prompt: 'What is the running count?', explain: 'The 10 cancels the 4, the 7 and 8 are zero, the jack cancels the 2. Count: 0.' },
        s6: { prompt: 'The count is +3 when these cards come out. What is it now?', explain: 'Three high cards take three off: +3 \u2212 3 = 0. The 9 changes nothing.' },
        s7: {
          title: 'Below zero',
          body: [
            'When more high cards than low cards have gone, the count is negative.',
            'Say "minus two" to yourself, not just "two". Losing the sign is the most common mistake there is.',
          ],
        },
      },
    },
    'table-count': {
      title: 'Counting a live table',
      blurb: 'What to count, and when.',
      steps: {
        s1: {
          title: 'Count what you can see',
          body: [
            'Count the cards as they land: the players\u2019 hands and the dealer\u2019s upcard, then every hit card.',
            'The hole card is face down. It is **not counted** until the dealer turns it over.',
          ],
        },
        s2: {
          prompt: 'When do you count the dealer\u2019s face-down card?',
          options: ['When it is turned face up.', 'Straight away, as a ten.', 'Never.'],
          explain: 'You count only cards you have actually seen.',
        },
        s3: {
          prompt: 'You get 9 and 5 against a 6 and stand. The dealer turns over a 10, then draws a 7. Running count?',
          explain: '9 is 0, 6 is +1, 5 is +1, 10 is \u22121, 7 is 0. The count is +1.',
        },
        s4: {
          title: 'The count carries over',
          body: [
            'Do not start again after each round. The count runs from the shuffle to the cut card.',
            'It goes back to zero only when the dealer shuffles.',
          ],
        },
        s5: { prompt: 'The count is \u22121. These cards appear. What is it now?', explain: '\u22121, then \u22121, \u22121, +1, \u22121, +1. The count is \u22122.' },
        s6: {
          title: 'Now make it automatic',
          body: [
            'Reading a card and knowing its value has to become instant, like reading a word.',
            'The drills in the Train tab are built for that. The classic benchmark: count down a full deck in under 30 seconds and land on the right number.',
          ],
        },
      },
    },
    'true-count': {
      title: 'From running to true',
      blurb: 'One division that makes the count honest.',
      steps: {
        s1: {
          title: 'The same count can mean different things',
          body: [
            'A count of +6 with one deck left means six extra high cards squeezed into 52. That is a very rich deck.',
            'The same +6 with five decks left is spread thin and barely matters.',
          ],
        },
        s2: {
          title: 'Divide by the decks that are left',
          body: [
            '**True count = running count \u00f7 decks remaining.**',
            'It tells you how many extra high cards there are per deck, and it is the number every decision is based on.',
          ],
        },
        s3: { prompt: 'What is the true count?', explain: '8 \u00f7 4 = 2.' },
        s4: { prompt: 'What is the true count?', explain: '9 \u00f7 2 = 4.5. Round down: 4.' },
        s5: { prompt: 'What is the true count?', explain: '\u22126 \u00f7 3 = \u22122.' },
        s6: {
          title: 'Round down',
          body: [
            'When the division is not exact, round **down**. +7 over 2 decks is 3.5, so you play it as +3.',
            'Down means toward the cautious side for negative numbers too: \u22125 over 2 decks is \u22122.5, which you treat as \u22123.',
          ],
        },
        s7: { prompt: 'What is the true count?', explain: '7 \u00f7 2 = 3.5. Round down: 3.' },
        s8: { prompt: 'What is the true count?', explain: '5 \u00f7 1.5 is a little over 3. Round down: 3.' },
        s9: {
          title: 'Two numbers, two jobs',
          body: [
            'The **running count** is bookkeeping. You carry it from card to card.',
            'The **true count** is what you act on. You work it out when a decision is coming: before you bet, and on close plays.',
          ],
        },
      },
    },
    tray: {
      title: 'Reading the discard tray',
      blurb: 'How to know how many decks are left without counting cards.',
      steps: {
        s1: {
          title: 'Look at what has been played',
          body: [
            'Used cards are stacked in the **discard tray** next to the dealer. The height of that stack tells you how many decks are gone.',
            'Decks left = decks in the shoe \u2212 decks in the tray. Here two of six decks are in the tray, so four are left.',
          ],
        },
        s2: {
          prompt: 'A six-deck shoe. About three decks are in the tray. How many are left?',
          options: ['3', '6', '2', '4'],
          explain: '6 \u2212 3 = 3 decks left.',
        },
        s3: {
          title: 'The nearest half deck is enough',
          body: [
            'Nobody measures to the card. Estimate to the nearest half deck and you are as accurate as you need to be.',
            'A deck is about as thick as a finger is wide. Stack real decks at home until you can tell two from three at a glance.',
          ],
        },
        s4: {
          prompt: 'The running count is +6. The tray holds about four and a half of six decks. True count?',
          options: ['+4', '+1', '+6', '+3'],
          explain: 'One and a half decks are left. 6 \u00f7 1.5 = 4.',
        },
        s5: {
          prompt: 'The running count is +5. One deck of six is in the tray. True count?',
          options: ['+1', '+5', '0', '+2'],
          explain: 'Five decks are left. 5 \u00f7 5 = 1. Early in the shoe a running count is worth little.',
        },
        s6: {
          title: 'Practise the conversion',
          body: [
            'The True count drill shows you a tray and a running count and times your answer.',
            'At the practice table the tray fills up for real, so you can read it while you play.',
          ],
        },
      },
    },
    edge: {
      title: 'Your edge and the bet ramp',
      blurb: 'How much to bet at each count.',
      steps: {
        s1: {
          title: 'Your edge follows the true count',
          body: [
            'Off the top of the shoe the house is ahead by about half a percent.',
            'Each point of true count moves the edge about **half a percent** toward you.',
          ],
        },
        s2: {
          prompt: 'At what true count does the game turn in your favour?',
          options: ['From about +2', 'At 0', 'Only at +5 or more', 'It never does'],
          explain: 'At +1 you are about even with the house. From +2 up, the edge is yours.',
        },
        s3: {
          title: 'The bet ramp',
          body: [
            'Bet the minimum while the house has the edge and raise it in steps as the count climbs. Your smallest bet is one **unit**.',
            'This course uses a 1 to 12 spread: 1 unit up to a true count of +1, then 2, 4, 8 and 12 units.',
          ],
        },
        s4: { prompt: 'The true count is +3. How many units do you bet?', explain: 'At +3 the ramp says 4 units.' },
        s5: { prompt: 'The true count is \u22122. How many units?', explain: 'The house has the edge. Bet the minimum: 1 unit.' },
        s6: { prompt: 'The true count is +5. How many units?', explain: 'At +5 and above you are at the top of the ramp: 12 units.' },
        s7: {
          title: 'Why not bet even more?',
          body: [
            'The spread between your small and large bets is what makes the money. But big bets swing your bankroll hard, and a jump from 1 unit to 12 is exactly what casino staff watch for.',
            'The ramp is a compromise between profit, risk and attention.',
          ],
        },
      },
    },
    bankroll: {
      title: 'Bankroll and swings',
      blurb: 'A small edge takes a long time to show.',
      steps: {
        s1: {
          title: 'A small edge, large swings',
          body: [
            'A skilled counter plays with an edge of roughly one percent. That is real, and it is tiny next to the luck in any single session.',
            'You will still lose more hands than you win. Losing days and losing weeks are normal.',
          ],
        },
        s2: {
          title: 'Think in units',
          body: [
            'Your **bankroll** is the money set aside only for play. Measure it in units of your minimum bet.',
            'With a 1 to 12 spread, a bankroll of 200 units can easily be wiped out by ordinary bad luck. Serious players keep closer to 1,000 units behind them.',
            'The practice table starts you with 200 units so that you feel the swings before they cost anything.',
          ],
        },
        s3: {
          prompt: 'You have a one percent edge. You play one evening and lose. What does that tell you?',
          options: ['Nothing. One evening is noise.', 'Counting does not work.', 'You should bet more to win it back.'],
          explain: 'The edge shows up over thousands of hands, not over one session.',
        },
        s4: {
          title: 'Never chase',
          body: [
            'Your bet is decided by the count. Never by how the last hands went.',
            'Play only with money you can afford to lose. If it stops being a game, stop playing.',
          ],
        },
        s5: {
          prompt: 'The true count is \u22121 and you have lost five hands in a row. What do you bet?',
          options: ['1 unit', '4 units, to win it back', '12 units'],
          explain: 'The count says the house has the edge, so the bet is the minimum. Your losses do not change the cards.',
        },
      },
    },
    'first-indexes': {
      title: 'When the count changes the play',
      blurb: 'Insurance, 16 against 10, and the twelves.',
      steps: {
        s1: {
          title: 'Basic strategy assumes an average shoe',
          body: [
            'When the shoe is far from average, a few close decisions flip.',
            'Each of them has an **index**: the true count at which you switch from the book play to the other one.',
          ],
        },
        s2: {
          title: 'Insurance at +3',
          body: [
            'Insurance pays 2 to 1, so it is a good bet whenever more than a third of the remaining cards are tens.',
            'That happens at a true count of **+3 or higher**. This is the most valuable index play of all.',
          ],
        },
        s3: {
          prompt: 'The dealer shows an ace. The true count is +4.',
          options: ['Take insurance.', 'Decline, as always.'],
          explain: 'At +3 and above, insurance is a winning bet whatever your own hand is.',
        },
        s4: {
          title: '16 against a 10',
          body: [
            'The book says hit, or surrender if you can.',
            'When you cannot surrender, **stand at a true count of 0 or higher**. The more tens are left, the more often hitting busts you.',
          ],
        },
        s5: { prompt: 'The true count is +1. What is the right play?', explain: 'At 0 or above you stand on 16 against a 10.' },
        s6: { prompt: 'The true count is \u22121. What is the right play?', explain: 'Below 0 you go back to the book play: hit.' },
        s7: {
          title: '12 against 2 and 3',
          body: ['The book says hit both.', 'Stand on 12 against a **3 at +2**, and against a **2 at +3**. A rich shoe busts your 12 too often.'],
        },
        s8: { prompt: 'The true count is +2. What is the right play?', explain: 'At +2 the 12 stands against a 3.' },
      },
    },
    i18: {
      title: 'The Illustrious 18',
      blurb: 'The short list of index plays worth knowing.',
      steps: {
        s1: {
          title: 'Eighteen plays do most of the work',
          body: [
            'There are hundreds of index numbers. Don Schlesinger showed that eighteen of them, the **Illustrious 18**, capture most of what play variation can earn.',
            'You have already met four. Learn the rest a few at a time.',
          ],
        },
        s2: {
          title: 'Rich shoe: stand more, double more',
          body: ['In a positive count the dealer busts more and your doubles catch more tens.'],
        },
        s3: { prompt: 'The true count is +4. What is the right play?', explain: 'At +4, a 10 doubles against a dealer 10.' },
        s4: { prompt: 'The true count is +1. What is the right play?', explain: 'At +1, a 9 doubles against a 2.' },
        s5: {
          title: 'Poor shoe: hit more',
          body: ['In a negative count there are fewer tens to bust you and fewer to bust the dealer, so some stands become hits.'],
        },
        s6: { prompt: 'The true count is \u22121. What is the right play?', explain: 'Below 0, a 12 hits against a 4.' },
        s7: { prompt: 'The true count is \u22122. What is the right play?', explain: 'Below \u22121, a 13 hits against a 2.' },
        s8: {
          title: 'The surrender indexes',
          body: ['Four more plays, known as the Fab 4, tell you when to surrender hands the book would play.'],
        },
        s9: { prompt: 'The true count is +3. What is the right play?', explain: 'At +3, a 14 surrenders against a 10.' },
      },
    },
    cover: {
      title: 'At a real table',
      blurb: 'Accuracy, composure and the law.',
      steps: {
        s1: {
          title: 'Accuracy first, then speed',
          body: [
            'A wrong count is worse than no count, because you will bet big at the wrong time.',
            'Get it right slowly, then get it right fast. A real table is noisy, quick and full of distractions.',
          ],
        },
        s2: {
          title: 'Look like any other player',
          body: [
            'Do not stare at the cards or move your lips. Talk, relax, take your time.',
            'The count should run quietly in the background while you behave like someone out for an evening.',
          ],
        },
        s3: {
          title: 'Legal, and still unwelcome',
          body: [
            'In most places, counting in your head is legal. Using a device or an app at the table is a crime in many of them.',
            'A casino is private property. It can ask you to stop playing blackjack, limit your bets, or ask you to leave.',
            'The law is different in every country. Check yours before you play.',
          ],
        },
        s4: {
          prompt: 'A supervisor tells you that you can no longer play blackjack here. What do you do?',
          options: ['Leave calmly.', 'Explain that counting is legal.', 'Keep playing until security arrives.'],
          explain: 'They are within their rights and arguing never helps. Collect your chips and go.',
        },
        s5: {
          prompt: 'Which of these may you use at the table?',
          options: ['Your memory.', 'A counting app on your phone.', 'A hidden clicker in your pocket.'],
          explain: 'Your mind is the only tool that is legal everywhere.',
        },
      },
    },
    plan: {
      title: 'Your practice plan',
      blurb: 'What to master, in what order.',
      steps: {
        s1: {
          title: 'One skill at a time',
          body: [
            'Basic strategy with no mistakes. Card values on sight. A full deck in under 30 seconds.',
            'Then the running count at a table, the true count, the bet ramp, and finally the index plays.',
            'Do not move on until the step before feels easy.',
          ],
        },
        s2: {
          title: 'Use the practice table',
          body: [
            'Hide the count, turn on count checks, and set the coach to include index plays.',
            'When you get 95 percent of plays and count checks right at fast speed, you are playing at casino pace.',
          ],
        },
        s3: {
          title: 'Keep it a game you can afford',
          body: [
            'The edge is about one percent and it takes many hours to show. Real money can and will go down along the way.',
            'Never play with money you need. If gambling stops being fun or under control, stop and ask for help.',
          ],
        },
        s4: {
          prompt: 'What has to come first?',
          options: ['Perfect basic strategy.', 'The index plays.', 'A large bankroll.'],
          explain: 'Everything else is built on playing every hand correctly.',
        },
      },
    },
  },
};
