import { useEffect, useRef, type CSSProperties } from 'react';
import { signed } from '../lib/format';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { Tally } from './pieces';

/*
  The visual count. One idea used everywhere a card is counted:
  a card lands, its Hi-Lo tag pops up on it, and (when the meter is on screen)
  a copy of the tag flies into the running count, which rolls to the new value
  the moment it arrives. The learner sees where every point of the count came from.
*/

/** Where flying tags land: the element marked with data-count-target inside `scope`, else anywhere. */
function findTarget(scope?: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(scope ? `${scope} [data-count-target]` : '[data-count-target]');
}

/** A copy of `from` that flies to `to` on a short arc, then disappears. */
export function flyTag(from: HTMLElement, to: HTMLElement, onArrive: () => void): () => void {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ghost = from.cloneNode(true) as HTMLElement;
  ghost.classList.add('count-ghost');
  ghost.removeAttribute('data-count-mark');
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${a.left}px`,
    top: `${a.top}px`,
    width: `${a.width}px`,
    height: `${a.height}px`,
    margin: '0',
    transform: 'none',
  });
  document.body.appendChild(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const d = Math.min(0.75, 0.42 + Math.hypot(dx, dy) / 2400);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    ghost.remove();
    onArrive();
  };
  const tl = gsap
    .timeline({ onComplete: finish })
    .to(ghost, { x: dx, duration: d, ease: 'power1.inOut' }, 0)
    // A small wind-up away from the target, then the dive: the arc reads as a throw.
    .to(ghost, { y: dy, duration: d, ease: 'back.in(1.6)' }, 0)
    .to(ghost, { scale: 0.72, duration: d, ease: 'power2.in' }, 0)
    .to(ghost, { opacity: 0, duration: 0.1 }, d - 0.08);
  return () => {
    tl.kill();
    if (!done) {
      done = true;
      ghost.remove();
    }
  };
}

/** The meter answers each arriving tag with a small kick in the tag's colour. */
export function pulseTarget(el: HTMLElement, value: number) {
  if (reducedMotion()) return;
  el.dataset.hit = String(Math.sign(value));
  gsap.fromTo(el, { scale: value === 0 ? 1.06 : 1.16 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.45)', overwrite: true });
  window.setTimeout(() => {
    if (el.dataset.hit === String(Math.sign(value))) delete el.dataset.hit;
  }, 420);
}

interface MarkProps {
  value: number;
  /** Seconds from mount until the card has landed and the tag should show. */
  at: number;
  /** Fly a copy into the meter after popping up. */
  fly: boolean;
  /** CSS selector of the area holding the meter, when there can be more than one on the page. */
  scope?: string;
  onCounted?: () => void;
  size?: number;
}

/** The Hi-Lo tag that sits on a card once it has landed. */
export function CountMark({ value, at, fly, scope, onCounted, size }: MarkProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const counted = useRef(onCounted);
  counted.current = onCounted;

  useGSAP(
    () => {
      const el = ref.current!;
      if (reducedMotion()) {
        gsap.set(el, { autoAlpha: 1 });
        counted.current?.();
        return;
      }
      let stop: (() => void) | undefined;
      gsap
        .timeline({ delay: Math.max(0, at) })
        .fromTo(el, { autoAlpha: 0, scale: 0.4, y: 10 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.34, ease: 'back.out(2.4)' })
        .call(() => {
          const target = fly ? findTarget(scope) : null;
          if (!target) {
            counted.current?.();
            return;
          }
          stop = flyTag(el, target, () => {
            pulseTarget(target, value);
            counted.current?.();
          });
        }, undefined, '+=0.08');
      return () => stop?.();
    },
    { scope: ref },
  );

  return (
    <span
      ref={ref}
      className="tag count-mark"
      data-count-mark=""
      data-sign={Math.sign(value)}
      style={{ visibility: 'hidden', ...(size ? ({ '--mark': `${size}px` } as CSSProperties) : null) }}
      aria-hidden="true"
    >
      {signed(value)}
    </span>
  );
}

/** Half decks the way a player says them: 4½, not 4.5. */
export function decksText(n: number): string {
  const whole = Math.floor(n);
  const half = n - whole >= 0.5;
  if (!half) return String(whole);
  return whole === 0 ? '\u00bd' : `${whole}\u00bd`;
}

/** Decks still in the shoe, as a number and a row of little decks, one per deck in a full shoe. */
export function DeckGauge({ left, total, label }: { left: number; total: number; label?: string }) {
  return (
    <span className="deck-gauge" role="img" aria-label={label ? `${label}: ${decksText(left)}` : decksText(left)}>
      <span className="deck-gauge-num num">{decksText(left)}</span>
      <span className="deck-gauge-pips" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => {
          const fill = Math.max(0, Math.min(1, left - i));
          return <span key={i} className="deck-pip" data-fill={fill >= 1 ? 'full' : fill > 0 ? 'half' : 'empty'} />;
        })}
      </span>
    </span>
  );
}

interface PanelProps {
  rc: number;
  tc: number;
  decksLeft: number;
  decks: number;
  labels: { rc: string; tc: string; decks: string };
  /** Blur the numbers while the learner is being asked for them. */
  masked?: boolean;
  /** Shown for a moment over the table instead of in the header. */
  floating?: boolean;
}

/**
 * The count as a sum the learner can read: running count, divided by decks left,
 * equals the true count. The running count is the target the tags fly into.
 */
export function CountPanel({ rc, tc, decksLeft, decks, labels, masked, floating }: PanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!floating || reducedMotion() || !ref.current) return;
    gsap.fromTo(ref.current, { autoAlpha: 0, y: -8, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.24, ease: 'ui' });
  }, [floating]);
  return (
    <div ref={ref} className="count-panel" data-floating={floating ? '' : undefined} data-masked={masked ? '' : undefined}>
      <div className="cp-cell">
        <span className="cp-label">{labels.rc}</span>
        <span className="cp-target" data-count-target="">
          <Tally value={rc} size="sm" label={labels.rc} />
        </span>
      </div>
      <span className="cp-op" aria-hidden="true">
        ÷
      </span>
      <div className="cp-cell">
        <span className="cp-label">{labels.decks}</span>
        <DeckGauge left={decksLeft} total={decks} label={labels.decks} />
      </div>
      <span className="cp-op" aria-hidden="true">
        =
      </span>
      <div className="cp-cell">
        <span className="cp-label">{labels.tc}</span>
        <Tally value={tc} size="sm" label={labels.tc} />
      </div>
    </div>
  );
}
