import { buildShoe, cardValue, type Card, type Rng } from './cards';
import { hiLoTag } from './counting';
import { handValue, isNatural, isPair } from './hand';
import type { Rules } from './rules';
import type { Action, Options } from './strategy';

export interface TableCard extends Card {
  /** Unique within a session; doubles as the deal order. */
  id: number;
  faceUp: boolean;
}

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

export interface PlayerHand {
  id: number;
  cards: TableCard[];
  bet: number;
  doubled: boolean;
  fromSplit: boolean;
  splitAces: boolean;
  done: boolean;
  surrendered: boolean;
  outcome?: Outcome;
  /** Chips returned to the player at settlement, stake included. */
  returned?: number;
}

export type Phase = 'bet' | 'insurance' | 'player' | 'dealer' | 'settled';

export interface GameState {
  rules: Rules;
  shoe: readonly Card[];
  /** Index of the next card to come out of the shoe. */
  pos: number;
  /** Position of the cut card. */
  cutPos: number;
  needsShuffle: boolean;
  phase: Phase;
  dealer: TableCard[];
  hands: PlayerHand[];
  active: number;
  bankroll: number;
  /** Insurance stake for this round, 0 when not taken. */
  insurance: number;
  /** Hi-Lo running count of every card turned face up since the shuffle. */
  runningCount: number;
  nextId: number;
  /** Cards with an id at or above this were dealt by the latest action. */
  batchStart: number;
  round: number;
  shoeNumber: number;
  /** Net result of the last settled round. */
  lastNet: number;
  /** Total staked on the last settled round, insurance included. */
  lastStaked: number;
}

function clone(s: GameState): GameState {
  return {
    ...s,
    dealer: s.dealer.map((c) => ({ ...c })),
    hands: s.hands.map((h) => ({ ...h, cards: h.cards.map((c) => ({ ...c })) })),
  };
}

export function cutPosition(rules: Rules): number {
  return Math.round(rules.decks * 52 * rules.penetration);
}

export interface NewGameOptions {
  bankroll?: number;
  rng?: Rng;
  /** Stack the shoe for tests and scripted lessons. */
  shoe?: Card[];
}

export function newGame(rules: Rules, opts: NewGameOptions = {}): GameState {
  const shoe = opts.shoe ?? buildShoe(rules.decks, opts.rng);
  return {
    rules,
    shoe,
    pos: 0,
    cutPos: opts.shoe ? shoe.length : cutPosition(rules),
    needsShuffle: false,
    phase: 'bet',
    dealer: [],
    hands: [],
    active: 0,
    bankroll: opts.bankroll ?? 1000,
    insurance: 0,
    runningCount: 0,
    nextId: 1,
    batchStart: 1,
    round: 0,
    shoeNumber: 1,
    lastNet: 0,
    lastStaked: 0,
  };
}

export function cardsRemaining(s: GameState): number {
  return s.shoe.length - s.pos;
}

export function cardsDealt(s: GameState): number {
  return s.pos;
}

function draw(s: GameState, faceUp: boolean): TableCard {
  const card = s.shoe[s.pos];
  if (!card) throw new Error('Shoe is empty');
  s.pos++;
  if (faceUp) s.runningCount += hiLoTag(card.rank);
  return { ...card, id: s.nextId++, faceUp };
}

function reveal(s: GameState, card: TableCard): void {
  if (card.faceUp) return;
  card.faceUp = true;
  s.runningCount += hiLoTag(card.rank);
}

function makeHand(s: GameState, bet: number, fromSplit = false): PlayerHand {
  return {
    id: s.nextId++,
    cards: [],
    bet,
    doubled: false,
    fromSplit,
    splitAces: false,
    done: false,
    surrendered: false,
  };
}

export function shuffleShoe(state: GameState, rng?: Rng): GameState {
  const s = clone(state);
  s.shoe = buildShoe(s.rules.decks, rng);
  s.pos = 0;
  s.cutPos = cutPosition(s.rules);
  s.needsShuffle = false;
  s.runningCount = 0;
  s.shoeNumber++;
  return s;
}

/** Remove the finished round from the felt. */
export function clearTable(state: GameState): GameState {
  const s = clone(state);
  s.dealer = [];
  s.hands = [];
  s.active = 0;
  s.insurance = 0;
  s.phase = 'bet';
  return s;
}

export function canBet(s: GameState, bet: number): boolean {
  return s.phase === 'bet' && bet >= s.rules.minBet && bet <= s.rules.maxBet && bet <= s.bankroll;
}

export function deal(state: GameState, bet: number, rng?: Rng): GameState {
  if (state.phase !== 'bet' && state.phase !== 'settled') return state;
  let s = state.needsShuffle ? shuffleShoe(state, rng) : clone(state);
  if (s.phase === 'settled') s = clearTable(s);
  if (!canBet(s, bet)) return state;

  s.batchStart = s.nextId;
  s.round++;
  s.bankroll -= bet;
  s.insurance = 0;
  const hand = makeHand(s, bet);
  s.hands = [hand];
  s.active = 0;
  s.dealer = [];

  hand.cards.push(draw(s, true));
  s.dealer.push(draw(s, true));
  hand.cards.push(draw(s, true));
  s.dealer.push(draw(s, false));

  const up = s.dealer[0];
  if (up.rank === 'A') {
    s.phase = 'insurance';
    return s;
  }
  return afterPeek(s);
}

/** Dealer checks for blackjack under a ten or ace, then play begins. */
function afterPeek(s: GameState): GameState {
  const upValue = cardValue(s.dealer[0].rank);
  const dealerNatural = upValue >= 10 && isNatural(s.dealer);
  const playerNatural = isNatural(s.hands[0].cards);
  if (dealerNatural || playerNatural) {
    reveal(s, s.dealer[1]);
    s.hands[0].done = true;
    return settle(s);
  }
  s.phase = 'player';
  return s;
}

export function insuranceCost(s: GameState): number {
  return s.hands[0] ? s.hands[0].bet / 2 : 0;
}

export function canInsure(s: GameState): boolean {
  return s.phase === 'insurance' && s.bankroll >= insuranceCost(s);
}

export function insure(state: GameState, take: boolean): GameState {
  if (state.phase !== 'insurance') return state;
  const s = clone(state);
  s.batchStart = s.nextId;
  if (take && canInsure(s)) {
    s.insurance = insuranceCost(s);
    s.bankroll -= s.insurance;
  }
  return afterPeek(s);
}

export function options(s: GameState): Options & { canHit: boolean; canStand: boolean } {
  const none = { canHit: false, canStand: false, canDouble: false, canSplit: false, canSurrender: false };
  if (s.phase !== 'player') return none;
  const hand = s.hands[s.active];
  if (!hand || hand.done) return none;
  const two = hand.cards.length === 2;
  const funds = s.bankroll >= hand.bet;
  return {
    canHit: true,
    canStand: true,
    canDouble: two && funds && !hand.splitAces && (!hand.fromSplit || s.rules.das),
    canSplit: two && funds && isPair(hand.cards) && s.hands.length < s.rules.maxHands && !hand.splitAces,
    canSurrender: two && s.rules.surrender && !hand.fromSplit && s.hands.length === 1,
  };
}

export function act(state: GameState, action: Action): GameState {
  const opts = options(state);
  if (!opts.canHit) return state;
  if (action === 'D' && !opts.canDouble) return state;
  if (action === 'P' && !opts.canSplit) return state;
  if (action === 'R' && !opts.canSurrender) return state;

  const s = clone(state);
  s.batchStart = s.nextId;
  const hand = s.hands[s.active];

  switch (action) {
    case 'H': {
      hand.cards.push(draw(s, true));
      if (handValue(hand.cards).total >= 21) hand.done = true;
      break;
    }
    case 'S':
      hand.done = true;
      break;
    case 'D': {
      s.bankroll -= hand.bet;
      hand.bet *= 2;
      hand.doubled = true;
      hand.cards.push(draw(s, true));
      hand.done = true;
      break;
    }
    case 'R':
      hand.surrendered = true;
      hand.done = true;
      break;
    case 'P': {
      const aces = hand.cards[0].rank === 'A';
      s.bankroll -= hand.bet;
      const second = makeHand(s, hand.bet, true);
      second.cards.push(hand.cards.pop()!);
      hand.fromSplit = true;
      hand.cards.push(draw(s, true));
      second.cards.push(draw(s, true));
      s.hands.splice(s.active + 1, 0, second);
      for (const h of [hand, second]) {
        if (aces) {
          h.splitAces = true;
          h.done = true; // split aces receive one card each
        } else if (handValue(h.cards).total === 21) {
          h.done = true;
        }
      }
      break;
    }
  }
  return advance(s);
}

function advance(s: GameState): GameState {
  while (s.active < s.hands.length && s.hands[s.active].done) s.active++;
  if (s.active < s.hands.length) return s;

  s.active = s.hands.length - 1;
  const live = s.hands.some((h) => !h.surrendered && handValue(h.cards).total <= 21);
  s.phase = 'dealer';
  if (!live) {
    // Nothing left to beat: the dealer only turns the hole card over.
    reveal(s, s.dealer[1]);
    return settle(s);
  }
  return s;
}

export function dealerMustDraw(dealer: readonly Card[], rules: Rules): boolean {
  const { total, soft } = handValue(dealer);
  if (total < 17) return true;
  return total === 17 && soft && rules.h17;
}

/** One visible dealer move: flip the hole card, draw one card, or settle. */
export function dealerStep(state: GameState): GameState {
  if (state.phase !== 'dealer') return state;
  const s = clone(state);
  s.batchStart = s.nextId;
  const hole = s.dealer[1];
  if (!hole.faceUp) {
    reveal(s, hole);
    return s;
  }
  if (dealerMustDraw(s.dealer, s.rules)) {
    s.dealer.push(draw(s, true));
    return s;
  }
  return settle(s);
}

function settle(s: GameState): GameState {
  const dealerTotal = handValue(s.dealer).total;
  const dealerNatural = isNatural(s.dealer);
  let returned = 0;
  let staked = s.insurance;

  if (s.insurance > 0 && dealerNatural) returned += s.insurance * 3;

  for (const h of s.hands) {
    staked += h.bet;
    const total = handValue(h.cards).total;
    const natural = !h.fromSplit && isNatural(h.cards);
    let outcome: Outcome;
    let back = 0;
    if (h.surrendered) {
      outcome = 'surrender';
      back = h.bet / 2;
    } else if (total > 21) {
      outcome = 'bust';
    } else if (natural && !dealerNatural) {
      outcome = 'blackjack';
      back = h.bet + h.bet * s.rules.bjPays;
    } else if (dealerNatural) {
      outcome = natural ? 'push' : 'lose';
      back = natural ? h.bet : 0;
    } else if (dealerTotal > 21 || total > dealerTotal) {
      outcome = 'win';
      back = h.bet * 2;
    } else if (total === dealerTotal) {
      outcome = 'push';
      back = h.bet;
    } else {
      outcome = 'lose';
    }
    h.outcome = outcome;
    h.returned = back;
    h.done = true;
    returned += back;
  }

  s.bankroll += returned;
  s.lastNet = returned - staked;
  s.lastStaked = staked;
  s.phase = 'settled';
  if (s.pos >= s.cutPos) s.needsShuffle = true;
  return s;
}

/** Every card currently face up on the felt. */
export function visibleCards(s: GameState): TableCard[] {
  return [...s.dealer, ...s.hands.flatMap((h) => h.cards)].filter((c) => c.faceUp);
}

export function activeHand(s: GameState): PlayerHand | undefined {
  return s.phase === 'player' ? s.hands[s.active] : undefined;
}
