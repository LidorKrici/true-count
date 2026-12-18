import { ClubIcon, CrownCrossIcon, CrownSimpleIcon, DiamondIcon, HeartIcon, SpadeIcon, SwordIcon } from '@phosphor-icons/react';
import { memo } from 'react';
import { isRed, type Card, type Rank, type Suit } from '../engine/cards';

const SUIT_ICON = { S: SpadeIcon, H: HeartIcon, D: DiamondIcon, C: ClubIcon } as const;

export const SUIT_NAME: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };

/** Pip positions as percentages of the pip field; the flag turns the pip upside down. */
type Pip = [x: number, y: number, flip?: boolean];
const L = 22;
const C = 50;
const R = 78;
const PIPS: Partial<Record<Rank, Pip[]>> = {
  '2': [[C, 10], [C, 90, true]],
  '3': [[C, 10], [C, 50], [C, 90, true]],
  '4': [[L, 10], [R, 10], [L, 90, true], [R, 90, true]],
  '5': [[L, 10], [R, 10], [C, 50], [L, 90, true], [R, 90, true]],
  '6': [[L, 10], [R, 10], [L, 50], [R, 50], [L, 90, true], [R, 90, true]],
  '7': [[L, 10], [R, 10], [C, 30], [L, 50], [R, 50], [L, 90, true], [R, 90, true]],
  '8': [[L, 10], [R, 10], [C, 30], [L, 50], [R, 50], [C, 70, true], [L, 90, true], [R, 90, true]],
  '9': [[L, 10], [R, 10], [L, 36.5], [R, 36.5], [C, 50], [L, 63.5, true], [R, 63.5, true], [L, 90, true], [R, 90, true]],
  '10': [[L, 10], [R, 10], [C, 23], [L, 36.5], [R, 36.5], [L, 63.5, true], [R, 63.5, true], [C, 77, true], [L, 90, true], [R, 90, true]],
};

function Index({ card, corner }: { card: Card; corner: 'tl' | 'br' }) {
  const Icon = SUIT_ICON[card.suit];
  return (
    <span className={`cf-index cf-${corner}`} aria-hidden="true">
      <span className={card.rank === '10' ? 'cf-rank cf-ten' : 'cf-rank'}>{card.rank}</span>
      <Icon weight="fill" className="cf-index-suit" />
    </span>
  );
}

const EMBLEM = { K: CrownSimpleIcon, Q: CrownCrossIcon, J: SwordIcon } as const;

/**
 * A court card drawn the way printed decks are: two mirrored halves split on a
 * diagonal, each with the emblem of the rank, the letter, and a robe band in the
 * traditional court colours.
 */
function Court({ card }: { card: Card }) {
  const Icon = SUIT_ICON[card.suit];
  const Emblem = EMBLEM[card.rank as 'K' | 'Q' | 'J'];
  const half = (flip: boolean) => (
    <div className={flip ? 'cf-half cf-half-b' : 'cf-half'}>
      <span className="cf-robe" />
      <Emblem weight="duotone" className="cf-emblem" />
      <Icon weight="fill" className="cf-court-suit" />
    </div>
  );
  return (
    <div className="cf-court" data-rank={card.rank} aria-hidden="true">
      {half(false)}
      {half(true)}
      <span className="cf-court-split" />
    </div>
  );
}

/** The printed face of a card. Sized by the font-size of its container (10em wide). */
export const CardFace = memo(function CardFace({ card }: { card: Card }) {
  const Icon = SUIT_ICON[card.suit];
  const pips = PIPS[card.rank];
  const court = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  return (
    <div className={isRed(card.suit) ? 'cf cf-red' : 'cf cf-black'} role="img" aria-label={`${card.rank} of ${SUIT_NAME[card.suit]}`}>
      <Index card={card} corner="tl" />
      <Index card={card} corner="br" />
      {pips && (
        <div className="cf-pips" aria-hidden="true">
          {pips.map(([x, y, flip], i) => (
            <Icon
              key={i}
              weight="fill"
              className={flip ? 'cf-pip cf-flip' : 'cf-pip'}
              style={{ left: `${x}%`, top: `${y}%` }}
            />
          ))}
        </div>
      )}
      {card.rank === 'A' && (
        <>
          <span className="cf-ace-ring" aria-hidden="true" />
          <Icon weight="fill" className="cf-ace" aria-hidden="true" />
        </>
      )}
      {court && <Court card={card} />}
    </div>
  );
});

export function CardBack() {
  return (
    <div className="cb" aria-hidden="true">
      <span className="cb-medal">+1</span>
    </div>
  );
}
