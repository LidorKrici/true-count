import { cardValue, type Card, type Rank } from './cards';
import { handValue, isPair } from './hand';
import type { Rules } from './rules';

/** H hit, S stand, D double, P split, R surrender. */
export type Action = 'H' | 'S' | 'D' | 'P' | 'R';

/**
 * Chart codes. Lower-case suffix is the fallback when the first choice is not
 * available: Dh = double, else hit. Rp = surrender, else split.
 */
export type Code = 'H' | 'S' | 'Dh' | 'Ds' | 'P' | 'Rh' | 'Rs' | 'Rp';

export interface Options {
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
}

export const ALL_OPTIONS: Options = { canDouble: true, canSplit: true, canSurrender: true };

/** Dealer upcards in chart order. 11 is the ace. */
export const UPCARDS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export function upValue(rank: Rank): number {
  return cardValue(rank);
}

export function hardCode(total: number, up: number, rules: Rules): Code {
  if (total >= 18) return 'S';
  if (total === 17) return rules.h17 && up === 11 ? 'Rs' : 'S';
  if (total === 16) {
    if (up >= 9) return 'Rh';
    return up <= 6 ? 'S' : 'H';
  }
  if (total === 15) {
    if (up === 10) return 'Rh';
    if (up === 11 && rules.h17) return 'Rh';
    return up <= 6 ? 'S' : 'H';
  }
  if (total >= 13) return up <= 6 ? 'S' : 'H';
  if (total === 12) return up >= 4 && up <= 6 ? 'S' : 'H';
  if (total === 11) return up === 11 && !rules.h17 ? 'H' : 'Dh';
  if (total === 10) return up <= 9 ? 'Dh' : 'H';
  if (total === 9) return up >= 3 && up <= 6 ? 'Dh' : 'H';
  return 'H';
}

export function softCode(total: number, up: number, rules: Rules): Code {
  if (total >= 20) return 'S';
  if (total === 19) return rules.h17 && up === 6 ? 'Ds' : 'S';
  if (total === 18) {
    if (up === 2) return rules.h17 ? 'Ds' : 'S';
    if (up <= 6) return 'Ds';
    if (up <= 8) return 'S';
    return 'H';
  }
  if (total === 17) return up >= 3 && up <= 6 ? 'Dh' : 'H';
  if (total >= 15) return up >= 4 && up <= 6 ? 'Dh' : 'H';
  if (total >= 13) return up >= 5 && up <= 6 ? 'Dh' : 'H';
  return 'H';
}

/**
 * Pair decision by the value of one card (11 for aces).
 * Returns null when the pair should simply be played as its total.
 */
export function pairCode(value: number, up: number, rules: Rules): Code | null {
  switch (value) {
    case 11:
      return 'P';
    case 9:
      return up === 7 || up >= 10 ? 'S' : 'P';
    case 8:
      return rules.h17 && up === 11 ? 'Rp' : 'P';
    case 7:
      return up <= 7 ? 'P' : null;
    case 6:
      if (up > 6) return null;
      return up === 2 && !rules.das ? null : 'P';
    case 4:
      return rules.das && (up === 5 || up === 6) ? 'P' : null;
    case 3:
    case 2:
      if (up > 7) return null;
      return up <= 3 && !rules.das ? null : 'P';
    default:
      return null; // tens and fives play as 20 and 10
  }
}

export function resolveCode(code: Code, opts: Options): Action {
  switch (code) {
    case 'Dh':
      return opts.canDouble ? 'D' : 'H';
    case 'Ds':
      return opts.canDouble ? 'D' : 'S';
    case 'Rh':
      return opts.canSurrender ? 'R' : 'H';
    case 'Rs':
      return opts.canSurrender ? 'R' : 'S';
    case 'Rp':
      return opts.canSurrender ? 'R' : 'P';
    default:
      return code;
  }
}

/** The chart code for a hand, before availability is taken into account. */
export function codeFor(cards: readonly Card[], up: number, rules: Rules, canSplit: boolean): Code {
  if (canSplit && isPair(cards)) {
    const pair = pairCode(cardValue(cards[0].rank), up, rules);
    if (pair) return pair;
  }
  const { total, soft } = handValue(cards);
  return soft ? softCode(total, up, rules) : hardCode(total, up, rules);
}

/** Mathematically correct play ignoring the count. */
export function basicStrategy(
  cards: readonly Card[],
  upRank: Rank,
  rules: Rules,
  opts: Options = ALL_OPTIONS,
): Action {
  const up = upValue(upRank);
  const code = codeFor(cards, up, rules, opts.canSplit);
  const action = resolveCode(code, opts);
  // "Rp" with surrender unavailable resolves to a split, which canSplit already allowed.
  return action;
}

export type ChartKind = 'hard' | 'soft' | 'pairs';

export interface ChartRow {
  /** Row key: hard total, soft total, or the value of one pair card. */
  key: number;
  label: string;
  cells: Code[];
}

const PAIR_LABEL: Record<number, string> = {
  11: 'A,A',
  10: '10,10',
  9: '9,9',
  8: '8,8',
  7: '7,7',
  6: '6,6',
  5: '5,5',
  4: '4,4',
  3: '3,3',
  2: '2,2',
};

/** Chart data generated from the same functions the trainer grades with. */
export function chartRows(kind: ChartKind, rules: Rules): ChartRow[] {
  if (kind === 'hard') {
    const rows: ChartRow[] = [];
    for (let t = 17; t >= 8; t--) {
      rows.push({
        key: t,
        label: t === 17 ? '17+' : t === 8 ? '5-8' : String(t),
        cells: UPCARDS.map((up) => hardCode(t, up, rules)),
      });
    }
    return rows;
  }
  if (kind === 'soft') {
    const rows: ChartRow[] = [];
    for (let t = 20; t >= 13; t--) {
      rows.push({
        key: t,
        label: `A,${t - 11}`,
        cells: UPCARDS.map((up) => softCode(t, up, rules)),
      });
    }
    return rows;
  }
  return [11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map((v) => ({
    key: v,
    label: PAIR_LABEL[v],
    cells: UPCARDS.map((up) => {
      const pair = pairCode(v, up, rules);
      if (pair) return pair;
      return v === 11 ? softCode(12, up, rules) : hardCode(v * 2, up, rules);
    }),
  }));
}
