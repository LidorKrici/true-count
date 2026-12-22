import { useRef, type CSSProperties } from 'react';
import type { Card } from '../engine/cards';
import { hiLoTag } from '../engine/counting';
import { signed } from '../lib/format';
import { sfx } from '../fx/sound';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { CardFace } from './CardFace';

/** Flat card for lessons and reference rows. `w` is the width in pixels. */
export function Card2D({ card, w = 72, className = '' }: { card: Card; w?: number; className?: string }) {
  return (
    <div className={`card2d ${className}`} style={{ fontSize: `${w / 10}px` }}>
      <CardFace card={card} />
    </div>
  );
}

export function Tag({ value }: { value: number }) {
  return (
    <span className="tag" data-sign={Math.sign(value)}>
      {signed(value)}
    </span>
  );
}

export function CardTag({ card }: { card: Card }) {
  return <Tag value={hiLoTag(card.rank)} />;
}

export function chipLabel(value: number): string {
  return value === 2.5 ? '2\u00bd' : String(value);
}

export function Chip({ value, size = 52 }: { value: number; size?: number }) {
  return (
    <span className="chip" data-v={value} style={{ '--cs': `${size}px` } as CSSProperties}>
      <span className="chip-value">{chipLabel(value)}</span>
    </span>
  );
}

export const CHIP_VALUES = [500, 100, 25, 5, 2.5] as const;

/** Break an amount into the fewest chips, largest first. */
export function toChips(amount: number, max = 16): number[] {
  const chips: number[] = [];
  let left = Math.round(amount * 2) / 2;
  for (const v of CHIP_VALUES) {
    while (left >= v - 1e-9 && chips.length < max) {
      chips.push(v);
      left -= v;
    }
  }
  return chips;
}

const EDGE: Record<number, string> = {
  2.5: 'oklch(0.58 0.13 350)',
  5: 'oklch(0.4 0.17 27)',
  25: 'oklch(0.37 0.11 152)',
  100: 'oklch(0.17 0.012 260)',
  500: 'oklch(0.33 0.14 305)',
};

const CHIP_THICKNESS = 5;

export type ChipOrigin = 'player' | 'dealer';

interface StackProps {
  chips: number[];
  x: number;
  y: number;
  size?: number;
  from?: ChipOrigin;
  delay?: number;
  /** Where the stack goes at the end of the round. */
  fate?: 'stay' | 'dealer' | 'player';
}

/**
 * A stack of chips standing on the 3D stage. Each chip is a short column of
 * discs so the stack has real height when the table is tilted.
 */
export function ChipStack3D({ chips, x, y, size = 46, from = 'player', delay = 0, fate = 'stay' }: StackProps) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(0);

  useGSAP(
    () => {
      gsap.set(root.current, { x, y, xPercent: -50, yPercent: -50 });
    },
    { dependencies: [x, y], scope: root },
  );

  // Only chips added since the last render fly in.
  useGSAP(
    () => {
      const els = Array.from(root.current!.querySelectorAll<HTMLElement>('.chip3'));
      const fresh = els.slice(seen.current);
      const start = seen.current;
      seen.current = els.length;
      els.forEach((el, i) => gsap.set(el, { z: i * CHIP_THICKNESS + 1 }));
      if (!fresh.length || reducedMotion()) return;
      const dir = from === 'player' ? 1 : -1;
      fresh.forEach((el, k) => {
        const i = start + k;
        sfx.chip(delay + k * 0.055 + 0.46);
        gsap.from(el, {
          y: dir * 330,
          x: (k % 2 ? 1 : -1) * 26,
          z: i * CHIP_THICKNESS + 150,
          rotationZ: dir * 240,
          rotationX: -dir * 38,
          duration: 0.56,
          delay: delay + k * 0.055,
          ease: 'land',
        });
        // The landing rattle: the chip rocks on the one below and settles flat.
        const s = k % 2 ? 1 : -1;
        gsap.fromTo(
          el,
          { rotationX: 9 * s, rotationY: -6 * s },
          { rotationX: 0, rotationY: 0, duration: 0.7, ease: 'elastic.out(1.1, 0.28)', delay: delay + k * 0.055 + 0.5, immediateRender: false },
        );
      });
    },
    { dependencies: [chips.length], scope: root },
  );

  useGSAP(
    () => {
      if (fate === 'stay') return;
      const dy = fate === 'dealer' ? -420 : 380;
      gsap
        .timeline({ delay: reducedMotion() ? 0 : 0.15 })
        .to(root.current, { y: y + dy, duration: reducedMotion() ? 0.1 : 0.55, ease: 'power2.in' })
        .to(root.current, { autoAlpha: 0, duration: 0.18 }, '-=0.18');
    },
    { dependencies: [fate], scope: root },
  );

  return (
    <div ref={root} className="chip3-stack" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, transformStyle: 'preserve-3d' }}>
      <div className="chip3-shadow" />
      {chips.map((v, i) => (
        <div key={i} className="chip3" data-v={v} style={{ '--cs': `${size}px`, '--edge': EDGE[v] } as CSSProperties}>
          <div className="chip3-edge" style={{ transform: 'translateZ(-4px)' }} />
          <div className="chip3-edge" style={{ transform: 'translateZ(-2.6px)' }} />
          <div className="chip3-edge" style={{ transform: 'translateZ(-1.3px)' }} />
          <Chip value={v} size={size} />
        </div>
      ))}
    </div>
  );
}

interface TallyProps {
  value: number;
  size?: 'sm' | 'md' | 'lg';
  /** Number of digit wheels. */
  digits?: number;
  label?: string;
}

/**
 * The count, shown the way a hand tally counter would show it. Each wheel
 * rolls forward or back in 3D when its digit changes.
 */
export function Tally({ value, size = 'md', digits = 1, label }: TallyProps) {
  const root = useRef<HTMLSpanElement>(null);
  const abs = Math.abs(value);
  const text = String(abs).padStart(digits, '0');
  const glyphs = [value > 0 ? '+' : value < 0 ? '\u2212' : '', ...text];
  const key = glyphs.join('|');
  const last = useRef({ value, glyphs });

  useGSAP(
    () => {
      const before = last.current;
      last.current = { value, glyphs };
      if (before.value === value || reducedMotion()) return;
      const up = value > before.value;
      const cells = Array.from(root.current!.querySelectorAll<HTMLElement>('.tally-glyph')).filter(
        (_, i) => before.glyphs[i] !== glyphs[i],
      );
      gsap.fromTo(
        cells,
        { rotationX: up ? -88 : 88, yPercent: up ? 55 : -55, opacity: 0.2 },
        { rotationX: 0, yPercent: 0, opacity: 1, duration: 0.34, ease: 'land', stagger: 0.03, overwrite: true },
      );
    },
    { dependencies: [key], scope: root },
  );

  return (
    <span
      ref={root}
      className={`tally tally-${size}`}
      data-sign={value > 0 ? 'pos' : value < 0 ? 'neg' : 'zero'}
      role="img"
      aria-label={label ? `${label}: ${signed(value)}` : signed(value)}
    >
      {glyphs.map((g, i) => (
        <span key={i} className="tally-cell" aria-hidden="true">
          <span className="tally-glyph">{g}</span>
        </span>
      ))}
    </span>
  );
}
