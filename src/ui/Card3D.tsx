import { useRef, type ReactNode } from 'react';
import type { Card } from '../engine/cards';
import { sfx } from '../fx/sound';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { CardBack, CardFace } from './CardFace';

export interface Origin {
  x: number;
  y: number;
  z?: number;
  rot?: number;
}

interface Props {
  card: Card;
  faceUp: boolean;
  /** Resting position of the card centre, in stage units. */
  x: number;
  y: number;
  /** Stacking height so overlapping cards never fight for depth. */
  z?: number;
  rot?: number;
  /** Card width in stage units. */
  w?: number;
  /** Where the card flies in from. Without it the card simply appears. */
  from?: Origin;
  delay?: number;
  /** Multiplier on travel time: below 1 is faster. */
  speed?: number;
  dim?: boolean;
  /** Content pinned above the card, such as a count tag. */
  badge?: ReactNode;
}

const REST = 1.5;

/**
 * A playing card that lives on a tilted 3D stage. GSAP owns every transform:
 * the wrapper slides across the surface while the body lifts, turns and lands,
 * and a separate shadow stays on the felt so height reads as height.
 */
export function Card3D({ card, faceUp, x, y, z = 0, rot = 0, w = 100, from, delay = 0, speed = 1, dim, badge }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const prev = useRef({ x, y, z, rot, faceUp });

  useGSAP(
    () => {
      const W = wrap.current!;
      const B = body.current!;
      const S = shadow.current!;
      const turned = faceUp ? 0 : 180;

      if (!from || reducedMotion()) {
        gsap.set(W, { x, y, xPercent: -50, yPercent: -50 });
        gsap.set(B, { z: z + REST, rotationY: turned, rotationZ: rot });
        if (from) gsap.from(B, { z: z + 26, duration: 0.14, delay: Math.min(delay, 0.4) });
        return;
      }

      const d = 0.62 * speed;
      gsap.set(W, { x: from.x, y: from.y, xPercent: -50, yPercent: -50, autoAlpha: 0 });
      gsap.set(B, { z: from.z ?? 36, rotationY: 180, rotationZ: from.rot ?? -16, rotationX: -10 });
      gsap.set(S, { opacity: 0, scale: 1.35 });

      const tl = gsap.timeline({ delay });
      tl.call(() => sfx.deal(), undefined, 0)
        .set(W, { autoAlpha: 1 })
        // Across and down travel on different curves, so the card sails in on an arc rather than a ruler line.
        .to(W, { x, duration: d, ease: 'deal' }, 0)
        .to(W, { y, duration: d, ease: 'power1.out' }, 0)
        .to(B, { rotationZ: rot, rotationX: 0, duration: d * 1.15, ease: 'land' }, 0)
        .to(B, { z: z + 78, duration: d * 0.38, ease: 'power2.out' }, 0)
        .to(B, { z: z + REST, duration: d * 0.62, ease: 'power2.in' }, d * 0.38)
        .to(S, { opacity: 1, scale: 1, duration: d * 0.62, ease: 'power2.in' }, d * 0.38)
        // It skips once on the cloth before it lies still.
        .to(B, { z: z + 7, duration: 0.07, ease: 'power1.out' }, d)
        .to(B, { z: z + REST, duration: 0.11, ease: 'power2.in' }, d + 0.07)
        .to(S, { scale: 1.06, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.out' }, d);
      if (faceUp) tl.to(B, { rotationY: 0, duration: d * 0.7, ease: 'power2.inOut' }, d * 0.1);
    },
    { scope: wrap },
  );

  // Slide to a new resting place: a split, a recentred row, a restack.
  useGSAP(
    () => {
      const p = prev.current;
      if (p.x === x && p.y === y && p.z === z && p.rot === rot) return;
      prev.current = { ...p, x, y, z, rot };
      const d = reducedMotion() ? 0.1 : 0.42 * speed;
      gsap.to(wrap.current, { x, y, duration: d, ease: 'deal', overwrite: 'auto' });
      gsap.to(body.current, { rotationZ: rot, duration: d, ease: 'deal', overwrite: 'auto' });
      gsap.set(body.current, { z: z + REST });
    },
    { dependencies: [x, y, z, rot], scope: wrap },
  );

  // Turn over in place: the hole card, a lesson reveal.
  useGSAP(
    () => {
      if (prev.current.faceUp === faceUp) return;
      prev.current.faceUp = faceUp;
      const B = body.current!;
      const turned = faceUp ? 0 : 180;
      if (reducedMotion()) {
        gsap.set(B, { rotationY: turned });
        return;
      }
      const d = 0.5 * speed;
      sfx.flip(d * 0.4);
      gsap
        .timeline()
        .to(B, { z: z + 62, duration: d * 0.42, ease: 'power2.out' }, 0)
        .to(B, { rotationY: turned, duration: d * 0.86, ease: 'power2.inOut' }, d * 0.06)
        .to(B, { z: z + REST, duration: d * 0.5, ease: 'power2.in' }, d * 0.5)
        .fromTo(shadow.current, { scale: 1 }, { scale: 1.22, duration: d * 0.42, yoyo: true, repeat: 1, ease: 'power1.inOut' }, 0);
    },
    { dependencies: [faceUp], scope: wrap },
  );

  return (
    <div ref={wrap} className={dim ? 'c3 c3-dim' : 'c3'} style={{ fontSize: `${w / 10}px` }} data-card>
      <div ref={shadow} className="c3-shadow" />
      <div ref={body} className="c3-body">
        <div className="c3-face c3-front">
          <CardFace card={card} />
        </div>
        <div className="c3-face c3-back">
          <CardBack />
        </div>
      </div>
      {badge && <div className="c3-badge">{badge}</div>}
    </div>
  );
}
