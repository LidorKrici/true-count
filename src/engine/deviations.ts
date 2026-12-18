import { cardValue, type Card, type Rank } from './cards';
import { handValue, isPair } from './hand';
import type { Rules } from './rules';
import { basicStrategy, pairCode, upValue, type Action, type Options } from './strategy';

/**
 * Index plays for Hi-Lo in shoe games: the Illustrious 18 plus the Fab 4
 * surrenders. At or above `index` play `high`, below it play `low`.
 */
export interface Deviation {
  id: string;
  group: 'i18' | 'fab4';
  /** "hard" totals, or the pair of tens. */
  kind: 'hard' | 'tens';
  total: number;
  /** Dealer upcard value, 11 for an ace. */
  up: number;
  index: number;
  /** Index when the dealer hits soft 17, where it differs. */
  indexH17?: number;
  high: Action;
  low: Action;
  /** Skip this entry under H17 because basic strategy already makes the play. */
  s17Only?: boolean;
}

export const INSURANCE_INDEX = 3;

export const DEVIATIONS: readonly Deviation[] = [
  // Fab 4 surrenders
  { id: 'r-14-10', group: 'fab4', kind: 'hard', total: 14, up: 10, index: 3, high: 'R', low: 'H' },
  { id: 'r-15-10', group: 'fab4', kind: 'hard', total: 15, up: 10, index: 0, high: 'R', low: 'H' },
  { id: 'r-15-9', group: 'fab4', kind: 'hard', total: 15, up: 9, index: 2, high: 'R', low: 'H' },
  { id: 'r-15-A', group: 'fab4', kind: 'hard', total: 15, up: 11, index: 1, indexH17: -1, high: 'R', low: 'H' },
  // Illustrious 18 (insurance is handled separately)
  { id: '16-10', group: 'i18', kind: 'hard', total: 16, up: 10, index: 0, high: 'S', low: 'H' },
  { id: '15-10', group: 'i18', kind: 'hard', total: 15, up: 10, index: 4, high: 'S', low: 'H' },
  { id: 'TT-5', group: 'i18', kind: 'tens', total: 20, up: 5, index: 5, high: 'P', low: 'S' },
  { id: 'TT-6', group: 'i18', kind: 'tens', total: 20, up: 6, index: 4, high: 'P', low: 'S' },
  { id: '10-10', group: 'i18', kind: 'hard', total: 10, up: 10, index: 4, high: 'D', low: 'H' },
  { id: '12-3', group: 'i18', kind: 'hard', total: 12, up: 3, index: 2, high: 'S', low: 'H' },
  { id: '12-2', group: 'i18', kind: 'hard', total: 12, up: 2, index: 3, high: 'S', low: 'H' },
  { id: '11-A', group: 'i18', kind: 'hard', total: 11, up: 11, index: 1, high: 'D', low: 'H', s17Only: true },
  { id: '9-2', group: 'i18', kind: 'hard', total: 9, up: 2, index: 1, high: 'D', low: 'H' },
  { id: '10-A', group: 'i18', kind: 'hard', total: 10, up: 11, index: 4, indexH17: 3, high: 'D', low: 'H' },
  { id: '9-7', group: 'i18', kind: 'hard', total: 9, up: 7, index: 3, high: 'D', low: 'H' },
  { id: '16-9', group: 'i18', kind: 'hard', total: 16, up: 9, index: 5, high: 'S', low: 'H' },
  { id: '13-2', group: 'i18', kind: 'hard', total: 13, up: 2, index: -1, high: 'S', low: 'H' },
  { id: '12-4', group: 'i18', kind: 'hard', total: 12, up: 4, index: 0, high: 'S', low: 'H' },
  { id: '12-5', group: 'i18', kind: 'hard', total: 12, up: 5, index: -2, high: 'S', low: 'H' },
  { id: '12-6', group: 'i18', kind: 'hard', total: 12, up: 6, index: -1, indexH17: -3, high: 'S', low: 'H' },
  { id: '13-3', group: 'i18', kind: 'hard', total: 13, up: 3, index: -2, high: 'S', low: 'H' },
];

export function deviationIndex(dev: Deviation, rules: Rules): number {
  return rules.h17 && dev.indexH17 !== undefined ? dev.indexH17 : dev.index;
}

function available(action: Action, opts: Options): boolean {
  if (action === 'D') return opts.canDouble;
  if (action === 'P') return opts.canSplit;
  if (action === 'R') return opts.canSurrender;
  return true;
}

export interface Play {
  action: Action;
  /** What basic strategy alone would do. */
  basic: Action;
  /** The index play that decided the action, when one applied. */
  deviation?: Deviation;
}

/**
 * Best play at a given true count: basic strategy adjusted by the index plays.
 * `tc` is the floored true count the player is working with.
 */
export function bestPlay(
  cards: readonly Card[],
  upRank: Rank,
  rules: Rules,
  opts: Options,
  tc: number,
): Play {
  const basic = basicStrategy(cards, upRank, rules, opts);
  const up = upValue(upRank);
  const pair = opts.canSplit && isPair(cards);
  const pairValue = pair ? cardValue(cards[0].rank) : 0;
  const { total, soft } = handValue(cards);

  let candidates: Deviation[] = [];
  if (pair && pairValue === 10) {
    candidates = DEVIATIONS.filter((d) => d.kind === 'tens' && d.up === up);
  } else if (pair && pairCode(pairValue, up, rules)) {
    candidates = []; // a pair that splits by the book keeps splitting
  } else if (!soft) {
    candidates = DEVIATIONS.filter((d) => d.kind === 'hard' && d.total === total && d.up === up);
  }

  // Surrender entries come first in the table, so they win when surrender is on offer.
  for (const dev of candidates) {
    if (dev.s17Only && rules.h17) continue;
    if (!available(dev.high, opts)) continue;
    const idx = deviationIndex(dev, rules);
    const action = tc >= idx ? dev.high : dev.low;
    // Never trade away a basic surrender (16 v 9/10/A) for a hit below the index.
    if (basic === 'R' && dev.high !== 'R') return { action: basic, basic };
    return action === basic ? { action, basic } : { action, basic, deviation: dev };
  }
  return { action: basic, basic };
}

export function shouldInsure(tc: number): boolean {
  return tc >= INSURANCE_INDEX;
}
