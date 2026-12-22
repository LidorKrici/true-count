import { memo } from 'react';
import { RANKS, SUITS, type Card, type Suit } from '../engine/cards';

export const SUIT_NAME: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };

/*
  Card faces are the public-domain Vector Playing Cards by Byron Knoll
  (github.com/notpeter/Vector-Playing-Cards), drawn to the app's 10:14 shape by
  tools/rasterize-cards.mjs.
*/
const faceUrl = (card: Pick<Card, 'rank' | 'suit'>) => `${import.meta.env.BASE_URL}cards/${card.rank}${card.suit}.webp`;

// The first face on screen warms the cache with the rest of the deck, so a card
// turned over later never shows up blank.
let warmed = false;
function warmDeck() {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;
  const load = () => {
    for (const suit of SUITS) for (const rank of RANKS) new Image().src = faceUrl({ rank, suit });
  };
  if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 1500 });
  else setTimeout(load, 300);
}

/** The printed face of a card. Sized by the font-size of its container (10em wide). */
export const CardFace = memo(function CardFace({ card }: { card: Card }) {
  warmDeck();
  return (
    <div
      className="cf cf-img"
      role="img"
      aria-label={`${card.rank} of ${SUIT_NAME[card.suit]}`}
      style={{ backgroundImage: `url(${faceUrl(card)})` }}
    />
  );
});

export function CardBack() {
  return (
    <div className="cb" aria-hidden="true">
      <span className="cb-medal">+1</span>
    </div>
  );
}
