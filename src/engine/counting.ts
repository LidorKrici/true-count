import type { Card, Rank } from './cards';
import { houseEdge, type Rules } from './rules';

export type Tag = -1 | 0 | 1;

/** Hi-Lo: 2-6 are +1, 7-9 are 0, tens and aces are -1. */
export function hiLoTag(rank: Rank): Tag {
  switch (rank) {
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
      return 1;
    case '7':
    case '8':
    case '9':
      return 0;
    default:
      return -1;
  }
}

export function runningCount(cards: readonly Card[]): number {
  let rc = 0;
  for (const c of cards) rc += hiLoTag(c.rank);
  return rc;
}

export function decksRemaining(cardsLeft: number): number {
  return cardsLeft / 52;
}

/** Exact true count from the exact number of unseen cards. */
export function trueCountExact(rc: number, cardsLeft: number): number {
  if (cardsLeft <= 0) return 0;
  return rc / decksRemaining(cardsLeft);
}

/**
 * What a player at the table can actually do: eyeball the discard tray to the
 * nearest half deck, then divide and round down.
 */
export function estimateDecksLeft(cardsLeft: number): number {
  return Math.max(0.5, Math.round((cardsLeft / 52) * 2) / 2);
}

export function trueCount(rc: number, cardsLeft: number): number {
  return Math.floor(rc / estimateDecksLeft(cardsLeft));
}

export function trueCountFromDecks(rc: number, decksLeft: number): number {
  return Math.floor(rc / decksLeft);
}

/** Player edge in percent at a given true count. Each point is worth about half a percent. */
export function playerEdge(tc: number, rules: Rules): number {
  return Math.round((-houseEdge(rules) + 0.5 * tc) * 100) / 100;
}

export const BET_RAMP: ReadonlyArray<{ tc: number; units: number }> = [
  { tc: 1, units: 1 },
  { tc: 2, units: 2 },
  { tc: 3, units: 4 },
  { tc: 4, units: 8 },
  { tc: 5, units: 12 },
];

/** A 1 to 12 spread: flat at the minimum until the count turns, then press. */
export function betUnits(tc: number): number {
  if (tc <= 1) return 1;
  if (tc === 2) return 2;
  if (tc === 3) return 4;
  if (tc === 4) return 8;
  return 12;
}
