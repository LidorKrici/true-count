import { describe, expect, it } from 'vitest';
import { buildShoe, mulberry32, parseCards, type Card } from './cards';
import { betUnits, hiLoTag, runningCount, trueCount, trueCountFromDecks } from './counting';
import { bestPlay, DEVIATIONS } from './deviations';
import { act, deal, dealerStep, insure, newGame, options, type GameState } from './game';
import { handValue, isNatural } from './hand';
import { DEFAULT_RULES, type Rules } from './rules';
import { ALL_OPTIONS, basicStrategy, chartRows } from './strategy';

const S17: Rules = { ...DEFAULT_RULES, h17: false };
const H17: Rules = { ...DEFAULT_RULES, h17: true };
const c = (...codes: string[]) => parseCards(codes);

describe('hands', () => {
  it('totals hard and soft hands', () => {
    expect(handValue(c('AS', '6H'))).toEqual({ total: 17, soft: true });
    expect(handValue(c('AS', '6H', '9D'))).toEqual({ total: 16, soft: false });
    expect(handValue(c('AS', 'AH'))).toEqual({ total: 12, soft: true });
    expect(handValue(c('KS', 'QH', '2D'))).toEqual({ total: 22, soft: false });
    expect(isNatural(c('AS', 'KH'))).toBe(true);
    expect(isNatural(c('7S', '7H', '7D'))).toBe(false);
  });
});

describe('hi-lo', () => {
  it('tags every rank', () => {
    expect(['2', '3', '4', '5', '6'].map((r) => hiLoTag(r as never))).toEqual([1, 1, 1, 1, 1]);
    expect(['7', '8', '9'].map((r) => hiLoTag(r as never))).toEqual([0, 0, 0]);
    expect(['10', 'J', 'Q', 'K', 'A'].map((r) => hiLoTag(r as never))).toEqual([-1, -1, -1, -1, -1]);
  });
  it('is balanced: a full shoe counts down to zero', () => {
    expect(runningCount(buildShoe(6, mulberry32(7)))).toBe(0);
  });
  it('converts to a true count by flooring', () => {
    expect(trueCountFromDecks(7, 2)).toBe(3);
    expect(trueCountFromDecks(-3, 2)).toBe(-2);
    expect(trueCount(8, 4 * 52)).toBe(2);
    expect(trueCount(5, 60)).toBe(5); // 60 cards reads as one deck
  });
  it('ramps bets with the count', () => {
    expect([-2, 0, 1, 2, 3, 4, 5, 9].map(betUnits)).toEqual([1, 1, 1, 2, 4, 8, 12, 12]);
  });
});

describe('basic strategy', () => {
  const play = (hand: string[], up: string, rules = S17, opts = ALL_OPTIONS) =>
    basicStrategy(c(...hand), c(up)[0].rank, rules, opts);

  it('plays hard totals', () => {
    expect(play(['10S', '6H'], '7D')).toBe('H');
    expect(play(['10S', '6H'], '6D')).toBe('S');
    expect(play(['10S', '2H'], '3D')).toBe('H');
    expect(play(['10S', '2H'], '4D')).toBe('S');
    expect(play(['6S', '5H'], '10D')).toBe('D');
    expect(play(['6S', '5H'], 'AD', S17)).toBe('H');
    expect(play(['6S', '5H'], 'AD', H17)).toBe('D');
    expect(play(['6S', '4H'], '10D')).toBe('H');
    expect(play(['5S', '4H'], '2D')).toBe('H');
    expect(play(['5S', '4H'], '3D')).toBe('D');
  });
  it('surrenders the right hands', () => {
    expect(play(['10S', '6H'], '10D')).toBe('R');
    expect(play(['10S', '6H'], '9D')).toBe('R');
    expect(play(['10S', '5H'], '10D')).toBe('R');
    expect(play(['10S', '5H'], '9D')).toBe('H');
    expect(play(['10S', '5H'], 'AD', S17)).toBe('H');
    expect(play(['10S', '5H'], 'AD', H17)).toBe('R');
    expect(play(['10S', '7H'], 'AD', H17)).toBe('R');
    expect(play(['10S', '6H'], '10D', S17, { ...ALL_OPTIONS, canSurrender: false })).toBe('H');
  });
  it('plays soft totals', () => {
    expect(play(['AS', '7H'], '9D')).toBe('H');
    expect(play(['AS', '7H'], '7D')).toBe('S');
    expect(play(['AS', '7H'], '3D')).toBe('D');
    expect(play(['AS', '7H'], '2D', S17)).toBe('S');
    expect(play(['AS', '7H'], '2D', H17)).toBe('D');
    expect(play(['AS', '8H'], '6D', H17)).toBe('D');
    expect(play(['AS', '8H'], '6D', S17)).toBe('S');
    expect(play(['AS', '2H'], '4D')).toBe('H');
    expect(play(['AS', '2H'], '5D')).toBe('D');
    expect(play(['AS', '6H'], '2D')).toBe('H');
    expect(play(['AS', '3H', '4D'], '5D', S17, { ...ALL_OPTIONS, canDouble: false })).toBe('S');
  });
  it('plays pairs', () => {
    expect(play(['AS', 'AH'], 'AD')).toBe('P');
    expect(play(['8S', '8H'], '10D')).toBe('P');
    expect(play(['8S', '8H'], 'AD', H17)).toBe('R');
    expect(play(['10S', 'KH'], '6D')).toBe('S');
    expect(play(['9S', '9H'], '7D')).toBe('S');
    expect(play(['9S', '9H'], '8D')).toBe('P');
    expect(play(['5S', '5H'], '9D')).toBe('D');
    expect(play(['4S', '4H'], '5D')).toBe('P');
    expect(play(['4S', '4H'], '5D', { ...S17, das: false })).toBe('H');
    expect(play(['2S', '2H'], '2D')).toBe('P');
    expect(play(['2S', '2H'], '2D', { ...S17, das: false })).toBe('H');
    expect(play(['6S', '6H'], '7D')).toBe('H');
    expect(play(['7S', '7H'], '8D')).toBe('H');
  });
  it('builds full charts', () => {
    expect(chartRows('hard', S17)).toHaveLength(10);
    expect(chartRows('soft', S17)).toHaveLength(8);
    expect(chartRows('pairs', S17)).toHaveLength(10);
    expect(chartRows('pairs', S17)[1].cells.every((x) => x === 'S')).toBe(true);
  });
});

describe('index plays', () => {
  const play = (hand: string[], up: string, tc: number, rules = S17, opts = ALL_OPTIONS) =>
    bestPlay(c(...hand), c(up)[0].rank, rules, opts, tc).action;
  const noSurrender = { ...ALL_OPTIONS, canSurrender: false };

  it('stands on 16 v 10 from zero up when surrender is gone', () => {
    expect(play(['10S', '6H'], '10D', 0, S17, noSurrender)).toBe('S');
    expect(play(['10S', '6H'], '10D', -1, S17, noSurrender)).toBe('H');
    expect(play(['10S', '6H'], '10D', 3)).toBe('R');
  });
  it('handles 15 v 10 with and without surrender', () => {
    expect(play(['10S', '5H'], '10D', 0)).toBe('R');
    expect(play(['10S', '5H'], '10D', -1)).toBe('H');
    expect(play(['10S', '5H'], '10D', 4, S17, noSurrender)).toBe('S');
    expect(play(['10S', '5H'], '10D', 3, S17, noSurrender)).toBe('H');
  });
  it('splits tens only in rich shoes', () => {
    expect(play(['10S', 'KH'], '5D', 5)).toBe('P');
    expect(play(['10S', 'KH'], '5D', 4)).toBe('S');
    expect(play(['10S', 'KH'], '6D', 4)).toBe('P');
  });
  it('adjusts stiff hands in negative counts', () => {
    expect(play(['10S', '2H'], '4D', -1)).toBe('H');
    expect(play(['10S', '2H'], '4D', 0)).toBe('S');
    expect(play(['10S', '3H'], '2D', -2)).toBe('H');
    expect(play(['10S', '2H'], '3D', 2)).toBe('S');
    expect(play(['10S', '2H'], '2D', 3)).toBe('S');
  });
  it('doubles more in positive counts', () => {
    expect(play(['6S', '4H'], '10D', 4)).toBe('D');
    expect(play(['6S', '5H'], 'AD', 1, S17)).toBe('D');
    expect(play(['5S', '4H'], '2D', 1)).toBe('D');
    expect(play(['5S', '4H'], '7D', 3)).toBe('D');
    expect(play(['6S', '4H'], 'AD', 3, H17)).toBe('D');
    expect(play(['6S', '4H'], 'AD', 3, S17)).toBe('H');
  });
  it('keeps book splits regardless of the count', () => {
    expect(play(['8S', '8H'], '10D', 6)).toBe('P');
  });
  it('has 18 playing indexes plus 4 surrenders, less insurance', () => {
    expect(DEVIATIONS.filter((d) => d.group === 'i18')).toHaveLength(17);
    expect(DEVIATIONS.filter((d) => d.group === 'fab4')).toHaveLength(4);
  });
});

/** Stack a shoe in deal order: player, dealer up, player, dealer hole, then draws. */
function stacked(codes: string[], rules: Rules = S17, bankroll = 1000): GameState {
  const filler: Card[] = parseCards(Array(40).fill('7C'));
  return newGame(rules, { bankroll, shoe: [...parseCards(codes), ...filler] });
}

function finish(s: GameState): GameState {
  let guard = 0;
  while (s.phase === 'dealer' && guard++ < 30) s = dealerStep(s);
  return s;
}

describe('game flow', () => {
  it('pays a natural 3:2 and turns the hole card', () => {
    const s = deal(stacked(['AS', '9D', 'KH', '7C']), 100);
    expect(s.phase).toBe('settled');
    expect(s.hands[0].outcome).toBe('blackjack');
    expect(s.bankroll).toBe(1150);
    expect(s.dealer[1].faceUp).toBe(true);
    expect(s.runningCount).toBe(-2); // A, 9, K, 7
  });
  it('pays 6:5 when the table says so', () => {
    const s = deal(stacked(['AS', '9D', 'KH', '7C'], { ...S17, bjPays: 1.2 }), 100);
    expect(s.bankroll).toBe(1120);
  });
  it('ends at once on a dealer natural under a ten', () => {
    const s = deal(stacked(['10S', 'KD', '9H', 'AC']), 100);
    expect(s.phase).toBe('settled');
    expect(s.hands[0].outcome).toBe('lose');
    expect(s.bankroll).toBe(900);
  });
  it('offers insurance and pays it 2:1', () => {
    let s = deal(stacked(['10S', 'AD', '9H', 'KC']), 100);
    expect(s.phase).toBe('insurance');
    s = insure(s, true);
    expect(s.phase).toBe('settled');
    expect(s.bankroll).toBe(1000); // lose 100, insurance wins 100
    expect(s.lastNet).toBe(0);
  });
  it('loses insurance when the dealer has no natural', () => {
    let s = deal(stacked(['10S', 'AD', '9H', '6C']), 100);
    s = insure(s, true);
    expect(s.phase).toBe('player');
    expect(s.bankroll).toBe(850);
    s = finish(act(s, 'S'));
    // dealer A,6 = soft 17 stands on S17; player 19 wins
    expect(s.hands[0].outcome).toBe('win');
    expect(s.bankroll).toBe(1050);
  });
  it('hits soft 17 when the rule is on', () => {
    let s = deal(stacked(['10S', '6D', '8H', 'AC', '5D'], H17), 100);
    s = finish(act(s, 'S'));
    // soft 17 draws the 5 for a hard 12, then a 7 for 19
    expect(s.dealer).toHaveLength(4);
    expect(handValue(s.dealer).total).toBe(19);
    const stand = finish(act(deal(stacked(['10S', '6D', '8H', 'AC', '5D'], S17), 100), 'S'));
    expect(stand.dealer).toHaveLength(2);
  });
  it('doubles for one card', () => {
    let s = deal(stacked(['6S', '6D', '5H', '10C', '10D', '9S']), 100);
    expect(options(s).canDouble).toBe(true);
    s = act(s, 'D');
    expect(s.hands[0].bet).toBe(200);
    expect(s.phase).toBe('dealer');
    s = finish(s);
    // player 21, dealer 16 draws 9 and busts
    expect(s.hands[0].outcome).toBe('win');
    expect(s.bankroll).toBe(1200);
  });
  it('busts end the round without a dealer draw', () => {
    let s = deal(stacked(['10S', '6D', '6H', '10C', '10D']), 100);
    s = act(s, 'H');
    expect(s.phase).toBe('settled');
    expect(s.hands[0].outcome).toBe('bust');
    expect(s.dealer).toHaveLength(2);
    expect(s.dealer[1].faceUp).toBe(true);
    expect(s.bankroll).toBe(900);
  });
  it('splits, and gives split aces one card each', () => {
    let s = deal(stacked(['AS', '6D', 'AH', '10C', 'KD', '9S', '5H']), 100);
    expect(options(s).canSplit).toBe(true);
    s = act(s, 'P');
    expect(s.hands).toHaveLength(2);
    expect(s.hands.every((h) => h.done)).toBe(true);
    expect(s.phase).toBe('dealer');
    s = finish(s);
    // A+K is 21, not a natural; A+9 is 20; dealer 16 draws 5 for 21
    expect(s.hands[0].outcome).toBe('push');
    expect(s.hands[1].outcome).toBe('lose');
    expect(s.bankroll).toBe(900);
  });
  it('allows double after split only with DAS', () => {
    const codes = ['8S', '6D', '8H', '10C', '3D', '2S'];
    expect(options(act(deal(stacked(codes, S17), 100), 'P')).canDouble).toBe(true);
    expect(options(act(deal(stacked(codes, { ...S17, das: false }), 100), 'P')).canDouble).toBe(false);
  });
  it('returns half on surrender', () => {
    let s = deal(stacked(['10S', '10D', '6H', '9C']), 100);
    s = act(s, 'R');
    expect(s.hands[0].outcome).toBe('surrender');
    expect(s.bankroll).toBe(950);
  });
  it('counts only cards that are face up', () => {
    const s = deal(stacked(['2S', '3D', '4H', 'KC']), 100);
    expect(s.runningCount).toBe(3);
    const done = finish(act(s, 'S'));
    // hole king is -1, the dealer then draws a neutral 7
    expect(done.runningCount).toBe(2);
  });
});

/** Play many shoes by the book and measure the result against the money staked. */
function simulate(rules: Rules, rounds: number, seed: number, countAware: boolean) {
  const rng = mulberry32(seed);
  let s = newGame(rules, { bankroll: 1e9, rng });
  let net = 0;
  let initial = 0;
  for (let i = 0; i < rounds; i++) {
    const tc = trueCount(s.needsShuffle ? 0 : s.runningCount, s.shoe.length - s.pos);
    const bet = rules.minBet * (countAware ? betUnits(tc) : 1);
    const start = s.bankroll;
    s = deal(s, bet, rng);
    if (s.phase === 'insurance') {
      const now = trueCount(s.runningCount, s.shoe.length - s.pos);
      s = insure(s, countAware && now >= 3);
    }
    let guard = 0;
    while (s.phase === 'player' && guard++ < 40) {
      const hand = s.hands[s.active];
      const opts = options(s);
      const up = s.dealer[0].rank;
      const now = trueCount(s.runningCount, s.shoe.length - s.pos);
      const action = countAware
        ? bestPlay(hand.cards, up, rules, opts, now).action
        : basicStrategy(hand.cards, up, rules, opts);
      s = act(s, action);
    }
    s = finish(s);
    net += s.bankroll - start;
    initial += bet;
  }
  return (net / initial) * 100;
}

describe('simulation', () => {
  it('basic strategy lands near the published house edge', () => {
    const edge = simulate(H17, 600_000, 20261218, false);
    // Published figure for 6 decks, H17, DAS, late surrender is about -0.55%.
    expect(edge).toBeGreaterThan(-1.15);
    expect(edge).toBeLessThan(0.05);
  }, 120_000);

  it('counting with a bet spread turns the edge positive', () => {
    const flat = simulate(H17, 600_000, 99, false);
    const counted = simulate(H17, 600_000, 99, true);
    expect(counted).toBeGreaterThan(flat);
    expect(counted).toBeGreaterThan(0);
  }, 120_000);
});
