export type DeckCount = 4 | 6 | 8;

export interface Rules {
  decks: DeckCount;
  /** Dealer hits soft 17. */
  h17: boolean;
  /** Double after split allowed. */
  das: boolean;
  /** Late surrender allowed. */
  surrender: boolean;
  /** Blackjack payout multiplier: 1.5 is 3:2, 1.2 is 6:5. */
  bjPays: 1.5 | 1.2;
  /** Maximum number of hands after splitting. */
  maxHands: number;
  /** Fraction of the shoe dealt before the cut card comes out. */
  penetration: number;
  minBet: number;
  maxBet: number;
}

export const DEFAULT_RULES: Rules = {
  decks: 6,
  h17: true,
  das: true,
  surrender: true,
  bjPays: 1.5,
  maxHands: 4,
  penetration: 0.75,
  minBet: 25,
  maxBet: 1000,
};

/**
 * Approximate house edge in percent for a basic strategy player.
 * Built from standard rule-effect figures; good to about a tenth of a percent.
 */
export function houseEdge(rules: Rules): number {
  let edge = 0.4; // 6 decks, S17, DAS, no surrender, 3:2
  if (rules.decks === 4) edge -= 0.06;
  if (rules.decks === 8) edge += 0.02;
  if (rules.h17) edge += 0.22;
  if (!rules.das) edge += 0.14;
  if (rules.surrender) edge -= 0.08;
  if (rules.bjPays === 1.2) edge += 1.39;
  return Math.round(edge * 100) / 100;
}
