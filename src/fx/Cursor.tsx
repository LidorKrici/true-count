import { useEffect, useRef } from 'react';
import { gsap, reducedMotion } from '../lib/motion';

const INTERACTIVE = 'a, button, [role="radio"], label, summary, [data-cursor]';
const TEXT = 'input, textarea, [contenteditable="true"]';

/**
 * A dot that sits on the pointer and a ring that trails it. The ring grows over
 * anything clickable and can show a short label from data-cursor. Mouse only:
 * touch devices and reduced motion keep the system cursor.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const touch = navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches;
    if (touch || !matchMedia('(hover: hover) and (pointer: fine)').matches || reducedMotion()) return;
    document.documentElement.classList.add('has-cursor');
    const d = dot.current!;
    const r = ring.current!;
    gsap.set([d, r], { xPercent: -50, yPercent: -50, x: -100, y: -100 });
    const dx = gsap.quickTo(d, 'x', { duration: 0.08, ease: 'power3' });
    const dy = gsap.quickTo(d, 'y', { duration: 0.08, ease: 'power3' });
    const rx = gsap.quickTo(r, 'x', { duration: 0.45, ease: 'power3' });
    const ry = gsap.quickTo(r, 'y', { duration: 0.45, ease: 'power3' });
    let mode = '';

    const move = (e: PointerEvent) => {
      dx(e.clientX);
      dy(e.clientY);
      rx(e.clientX);
      ry(e.clientY);
      const el = e.target as Element | null;
      const text = el?.closest?.(TEXT);
      const hit = el?.closest?.(INTERACTIVE) as HTMLElement | null;
      const next = text ? 'text' : hit ? (hit.dataset.cursor ? 'label' : hit.matches(':disabled') ? 'off' : 'hover') : '';
      if (next === mode && next !== 'label') return;
      mode = next;
      r.dataset.mode = next;
      d.dataset.mode = next;
      label.current!.textContent = next === 'label' ? hit!.dataset.cursor! : '';
      gsap.to(r, { scale: next === 'hover' ? 1.7 : next === 'label' ? 2.6 : next === 'text' ? 0.4 : 1, duration: 0.35, ease: 'power3.out' });
    };
    const down = () => gsap.to(r, { scale: '-=0.25', duration: 0.12 });
    const up = () => gsap.to(r, { scale: mode === 'hover' ? 1.7 : mode === 'label' ? 2.6 : 1, duration: 0.3, ease: 'back.out(3)' });
    const leave = () => gsap.to([d, r], { autoAlpha: 0, duration: 0.2 });
    const enter = () => gsap.to([d, r], { autoAlpha: 1, duration: 0.2 });

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    document.addEventListener('pointerleave', leave);
    document.addEventListener('pointerenter', enter);
    return () => {
      document.documentElement.classList.remove('has-cursor');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      document.removeEventListener('pointerleave', leave);
      document.removeEventListener('pointerenter', enter);
    };
  }, []);

  return (
    <>
      <div ref={ring} className="cursor-ring" aria-hidden="true">
        <span ref={label} className="cursor-label" />
      </div>
      <div ref={dot} className="cursor-dot" aria-hidden="true" />
    </>
  );
}
