import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { createElement, useRef, type ElementType, type ReactNode } from 'react';
import { gsap, reducedMotion, useGSAP } from './motion';

gsap.registerPlugin(SplitText, ScrollTrigger, ScrambleTextPlugin);

export { ScrollTrigger };

const finePointer = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

interface SplitProps {
  as?: ElementType;
  className?: string;
  id?: string;
  children: ReactNode;
  delay?: number;
  /** Start when scrolled into view instead of on mount. */
  onScroll?: boolean;
}

/**
 * A heading whose words rise out of a mask, line by line. Words, not letters:
 * Hebrew and other joined scripts stay intact, and it reads faster.
 */
export function SplitHeading({ as = 'h1', className, id, children, delay = 0, onScroll }: SplitProps) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      if (reducedMotion() || !ref.current) return;
      const split = SplitText.create(ref.current, {
        type: 'words,lines',
        mask: 'lines',
        linesClass: 'split-line',
        autoSplit: true,
        onSplit: (self) =>
          gsap.from(self.words, {
            yPercent: 115,
            opacity: 0,
            duration: 0.72,
            ease: 'ui',
            stagger: 0.045,
            delay,
            scrollTrigger: onScroll ? { trigger: ref.current, start: 'top 85%', once: true } : undefined,
          }),
      });
      return () => split.revert();
    },
    { scope: ref },
  );
  return createElement(as, { ref, className, id }, children);
}

/**
 * Pulls an element a little toward the pointer. Only on devices with a mouse,
 * and only on the few calls to action that are not pressed repeatedly.
 */
export function useMagnetic<T extends HTMLElement>(strength = 0.32) {
  const ref = useRef<T>(null);
  useGSAP(
    () => {
      const el = ref.current;
      if (!el || reducedMotion() || !finePointer()) return;
      const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3.out' });
      const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3.out' });
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        x((e.clientX - (r.left + r.width / 2)) * strength);
        y((e.clientY - (r.top + r.height / 2)) * strength);
      };
      const leave = () => {
        x(0);
        y(0);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerleave', leave);
      return () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerleave', leave);
      };
    },
    { scope: ref },
  );
  return ref;
}

/** A number that resolves out of scrambled digits, the way a counter settles. */
export function Scramble({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      if (reducedMotion() || !ref.current) return;
      gsap.from(ref.current, {
        duration: 0.9,
        ease: 'none',
        scrambleText: { text, chars: '0123456789', revealDelay: 0.25, speed: 0.6 },
      });
    },
    { dependencies: [text], scope: ref },
  );
  return (
    <span ref={ref} className={className}>
      {text}
    </span>
  );
}
