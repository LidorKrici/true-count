import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';

gsap.registerPlugin(useGSAP, CustomEase);

/** Shared curves so every moving object in the app has the same hand. */
CustomEase.create('deal', '0.22, 0.9, 0.24, 1');
CustomEase.create('land', '0.34, 1.3, 0.5, 1');
CustomEase.create('ui', '0.23, 1, 0.32, 1');

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Read live so a change in the OS setting applies without a reload. */
export function reducedMotion(): boolean {
  return query?.matches ?? false;
}

/** Collapse travel to a short fade when the user asked for less motion. */
export function dur(seconds: number): number {
  return reducedMotion() ? Math.min(seconds, 0.12) : seconds;
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, reducedMotion() ? Math.min(ms, 60) : ms));
}

export { gsap, useGSAP };
