import { freshDeck, parseCards, RANKS, shuffle, SUITS, type Card, type Rank, type Rng } from '../engine/cards';
import { betUnits, hiLoTag } from '../engine/counting';
import { bestPlay, DEVIATIONS, deviationIndex, type Deviation } from '../engine/deviations';
import { isNatural, isPair } from '../engine/hand';
import type { Rules } from '../engine/rules';
import { basicStrategy, type Action, type Options } from '../engine/strategy';

const pick = <T,>(items: readonly T[], rng: Rng): T => items[Math.floor(rng() * items.length)];

export function randomCard(rng: Rng = Math.random): Card {
  return { rank: pick(RANKS, rng), suit: pick(SUITS, rng) };
}

export function randomCards(n: number, rng: Rng = Math.random): Card[] {
  return Array.from({ length: n }, () => randomCard(rng));
}

/** Cards for the value-sorting drill: every rank turns up, in random order. */
export function tagDeck(n: number, rng: Rng = Math.random): Card[] {
  const out: Card[] = [];
  while (out.length < n) out.push(...shuffle(freshDeck(), rng).slice(0, Math.min(13, n - out.length)));
  return out;
}

/** A full deck with one card set aside. Counting the rest reveals the missing card's value. */
export function countdownDeck(rng: Rng = Math.random): { cards: Card[]; missing: Card; answer: number } {
  const deck = shuffle(freshDeck(), rng);
  const missing = deck.pop()!;
  return { cards: deck, missing, answer: -hiLoTag(missing.rank) || 0 };
}

export interface TrueQuestion {
  rc: number;
  decks: number;
  /** Cards already in the discard tray. */
  dealt: number;
  decksLeft: number;
  answer: number;
}

/** Running count and tray for the true count drill. Decks left are whole or half decks. */
export function trueQuestion(rng: Rng = Math.random, decks = 6): TrueQuestion {
  const halves = 1 + Math.floor(rng() * (decks * 2 - 2)); // 0.5 .. decks - 0.5 left
  const decksLeft = halves / 2;
  const target = Math.floor(rng() * 11) - 3; // true count from -3 to +7
  const rc = Math.round(target * decksLeft + (rng() - 0.5) * decksLeft);
  return { rc, decks, dealt: Math.round((decks - decksLeft) * 52), decksLeft, answer: Math.floor(rc / decksLeft) };
}

export interface PlayQuestion {
  player: Card[];
  up: Card;
  options: Options;
  tc?: number;
  answer: Action;
  /** What basic strategy says, for the explanation. */
  basic: Action;
  deviation?: Deviation;
}

/** Hands weighted toward the decisions people get wrong: stiffs, softs, pairs, doubles. */
export function strategyQuestion(rules: Rules, rng: Rng = Math.random): PlayQuestion {
  for (;;) {
    const kind = rng();
    let player: Card[];
    if (kind < 0.2) {
      const r = pick(RANKS, rng);
      player = [{ rank: r, suit: pick(SUITS, rng) }, { rank: r, suit: pick(SUITS, rng) }];
    } else if (kind < 0.42) {
      player = [{ rank: 'A', suit: pick(SUITS, rng) }, { rank: pick(['2', '3', '4', '5', '6', '7', '8', '9'] as Rank[], rng), suit: pick(SUITS, rng) }];
    } else {
      player = randomCards(2, rng);
    }
    if (isNatural(player)) continue;
    if (player.every((c) => c.rank === 'A')) {
      if (rng() < 0.5) continue; // aces are easy; keep them rare
    }
    const up = randomCard(rng);
    const options: Options = { canDouble: true, canSplit: isPair(player), canSurrender: rules.surrender };
    const answer = basicStrategy(player, up.rank, rules, options);
    return { player, up, options, answer, basic: answer };
  }
}

const HARD_HANDS: Record<number, string[][]> = {
  9: [['5', '4'], ['6', '3'], ['7', '2']],
  10: [['6', '4'], ['7', '3'], ['8', '2']],
  11: [['6', '5'], ['7', '4'], ['8', '3'], ['9', '2']],
  12: [['10', '2'], ['9', '3'], ['8', '4'], ['7', '5']],
  13: [['10', '3'], ['9', '4'], ['8', '5'], ['7', '6']],
  14: [['10', '4'], ['9', '5'], ['8', '6']],
  15: [['10', '5'], ['9', '6'], ['8', '7']],
  16: [['10', '6'], ['9', '7'], ['K', '6'], ['Q', '6']],
};

const UP_RANK: Record<number, Rank> = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'A' };

/** A hand where an index play may apply, at a true count close to the index. */
export function indexQuestion(rules: Rules, rng: Rng = Math.random): PlayQuestion & { insurance?: boolean } {
  const pool = DEVIATIONS.filter((d) => !(d.s17Only && rules.h17) && (d.group === 'i18' || rules.surrender));
  // One question in eight is the insurance index.
  if (rng() < 0.125) {
    const tc = Math.floor(rng() * 7) - 1;
    const player = parseCards([pick(['10S', '9H', 'KD', '8C'], rng), pick(['7S', '6H', '9D', 'QC'], rng)]);
    return {
      player,
      up: { rank: 'A', suit: pick(SUITS, rng) },
      options: { canDouble: false, canSplit: false, canSurrender: false },
      tc,
      answer: tc >= 3 ? 'S' : 'H',
      basic: 'H',
      insurance: true,
    };
  }
  const dev = pick(pool, rng);
  const idx = deviationIndex(dev, rules);
  const tc = idx + Math.floor(rng() * 5) - 2;
  const ranks: string[] = dev.kind === 'tens' ? [pick(['10', 'J', 'Q', 'K'], rng), pick(['10', 'J', 'Q', 'K'], rng)] : pick(HARD_HANDS[dev.total], rng);
  const player: Card[] = ranks.map((r) => ({ rank: r as Rank, suit: pick(SUITS, rng) }));
  const up: Card = { rank: UP_RANK[dev.up] === '10' ? pick(['10', 'J', 'Q', 'K'] as Rank[], rng) : UP_RANK[dev.up], suit: pick(SUITS, rng) };
  // Surrender is offered only for the surrender indexes, so the playing index is what decides.
  const options: Options = { canDouble: true, canSplit: dev.kind === 'tens', canSurrender: dev.group === 'fab4' };
  const play = bestPlay(player, up.rank, rules, options, tc);
  return { player, up, options, tc, answer: play.action, basic: play.basic, deviation: play.deviation ?? dev };
}

export interface BetQuestion {
  tc: number;
  answer: number;
}

export function betQuestion(rng: Rng = Math.random): BetQuestion {
  const tc = Math.floor(rng() * 10) - 3;
  return { tc, answer: betUnits(tc) };
}

/** Milliseconds each card stays up in the flash drill. */
export const FLASH_MS = { slow: 1000, normal: 650, fast: 400 } as const;
