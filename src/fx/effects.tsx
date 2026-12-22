import { ClubIcon, DiamondIcon, HeartIcon, SpadeIcon } from '@phosphor-icons/react';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin';
import { Physics2DPlugin } from 'gsap/Physics2DPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef, type ReactNode } from 'react';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';

gsap.registerPlugin(DrawSVGPlugin, MorphSVGPlugin, Physics2DPlugin, ScrollTrigger);

const finePointer = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

// ------------------------------------------------------------------ tilt

/**
 * 3D tilt toward the pointer with a moving glare, like holding a foil card.
 * Put a <span className="glare" /> inside the element for the light.
 */
export function useTilt<T extends HTMLElement>(max = 9) {
  const ref = useRef<T>(null);
  useGSAP(
    () => {
      const el = ref.current;
      if (!el || reducedMotion() || !finePointer()) return;
      gsap.set(el, { transformPerspective: 900 });
      const rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3.out' });
      const ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3.out' });
      const glare = el.querySelector<HTMLElement>('.glare');
      const move = (e: PointerEvent) => {
        const b = el.getBoundingClientRect();
        const nx = (e.clientX - b.left) / b.width;
        const ny = (e.clientY - b.top) / b.height;
        ry((nx - 0.5) * 2 * max);
        rx(-(ny - 0.5) * 2 * max);
        if (glare) gsap.set(glare, { '--gx': `${nx * 100}%`, '--gy': `${ny * 100}%`, opacity: 1 });
      };
      const leave = () => {
        rx(0);
        ry(0);
        if (glare) gsap.to(glare, { opacity: 0, duration: 0.4 });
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

export function Tilt({ as: Tag = 'div', className = '', children, max, ...rest }: { as?: 'div' | 'a' | 'article'; className?: string; children: ReactNode; max?: number; href?: string; 'data-cursor'?: string }) {
  const ref = useTilt<HTMLElement>(max);
  const Comp = Tag as 'div';
  return (
    <Comp ref={ref as React.Ref<HTMLDivElement>} className={`tilt ${className}`} {...rest}>
      {children}
      <span className="glare" aria-hidden="true" />
    </Comp>
  );
}

// ------------------------------------------------------------------ suit morph

const SUITS = [SpadeIcon, HeartIcon, DiamondIcon, ClubIcon];

/** One shape that flows through the four suits. MorphSVG between Phosphor's own glyphs. */
export function SuitMorph({ size = 64, className = '' }: { size?: number; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      const shapes = Array.from(root.current!.querySelectorAll<SVGPathElement>('.suit-src path'));
      const live = root.current!.querySelector<SVGPathElement>('.suit-live path');
      if (!live || shapes.length < 4) return;
      live.setAttribute('d', shapes[0].getAttribute('d')!);
      if (reducedMotion()) return;
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.2 });
      [1, 2, 3, 0].forEach((i) => {
        tl.to(live, { morphSVG: shapes[i], duration: 0.7, ease: 'expo.inOut' }, '+=1.1').to(
          root.current!,
          { '--suit': i === 1 || i === 2 ? 'var(--suit-red)' : 'var(--suit-black)', duration: 0.5 },
          '<',
        );
      });
    },
    { scope: root },
  );
  return (
    <span ref={root} className={`suit-morph ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <span className="suit-src">
        {SUITS.map((Icon, i) => (
          <Icon key={i} weight="fill" />
        ))}
      </span>
      <svg className="suit-live" viewBox="0 0 256 256">
        <path />
      </svg>
    </span>
  );
}

// ------------------------------------------------------------------ marquee

/**
 * Endless row that drifts, speeds up with the scroll and turns around when the
 * scroll does. Content is rendered twice so the loop has no seam.
 */
export function Marquee({ children, speed = 40, reverse = false, className = '' }: { children: ReactNode; speed?: number; reverse?: boolean; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (reducedMotion()) return;
      const track = root.current!.querySelector<HTMLElement>('.marquee-track')!;
      const dir = (reverse ? 1 : -1) * (document.documentElement.dir === 'rtl' ? -1 : 1);
      gsap.set(track, { xPercent: dir > 0 ? -50 : 0 });
      const loop = gsap.to(track, { xPercent: dir > 0 ? 0 : -50, duration: speed, ease: 'none', repeat: -1 });
      const st = ScrollTrigger.create({
        trigger: root.current,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          const v = self.getVelocity() / 300;
          gsap.to(loop, { timeScale: (self.direction > 0 ? 1 : -1) * Math.min(6, 1 + Math.abs(v)), duration: 0.3, overwrite: true });
          gsap.to(loop, { timeScale: self.direction > 0 ? 1 : -1, duration: 1.2, delay: 0.3, overwrite: false });
        },
      });
      return () => st.kill();
    },
    { scope: root },
  );
  return (
    <div ref={root} className={`marquee ${className}`}>
      <div className="marquee-track">
        <div className="marquee-set">{children}</div>
        <div className="marquee-set" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ suit trail

/** Suits shaken loose by the pointer. Canvas, so a thousand of them cost nothing. */
export function SuitTrail() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (reducedMotion() || !finePointer()) return;
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const host = canvas.parentElement!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    type P = { x: number; y: number; vx: number; vy: number; life: number; s: string; r: number; spin: number; size: number };
    const parts: P[] = [];
    const glyphs = ['\u2660', '\u2665', '\u2666', '\u2663'];
    let last = { x: 0, y: 0, t: 0 };
    let raf = 0;
    const size = () => {
      canvas.width = host.clientWidth * dpr;
      canvas.height = host.clientHeight * dpr;
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(host);
    const move = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      const x = e.clientX - b.left;
      const y = e.clientY - b.top;
      const now = performance.now();
      const dist = Math.hypot(x - last.x, y - last.y);
      if (now - last.t > 28 && dist > 8) {
        const n = Math.min(3, 1 + Math.floor(dist / 40));
        for (let i = 0; i < n; i++)
          parts.push({
            x,
            y,
            vx: (x - last.x) * 0.04 + (Math.random() - 0.5) * 1.6,
            vy: (y - last.y) * 0.04 - Math.random() * 1.4,
            life: 1,
            s: glyphs[(Math.random() * 4) | 0],
            r: Math.random() * 6.28,
            spin: (Math.random() - 0.5) * 0.12,
            size: 10 + Math.random() * 14,
          });
        last = { x, y, t: now };
      }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const tick = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 0.06;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.spin;
        p.life -= 0.016;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = p.life * 0.85;
        ctx.fillStyle = p.s === '\u2665' || p.s === '\u2666' ? '#ff6b5e' : '#f3efe4';
        ctx.font = `${p.size}px serif`;
        ctx.fillText(p.s, -p.size / 3, p.size / 3);
        ctx.restore();
      }
      raf = parts.length ? requestAnimationFrame(tick) : 0;
    };
    host.addEventListener('pointermove', move);
    return () => {
      host.removeEventListener('pointermove', move);
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);
  return <canvas ref={ref} className="suit-trail" aria-hidden="true" />;
}

// ------------------------------------------------------------------ burst

/**
 * Chips and suits thrown out of a point on screen, with real gravity.
 * Used for blackjacks, perfect drills and finished lessons.
 */
export function burst(x: number, y: number, { count = 26, power = 1 } = {}) {
  if (reducedMotion()) return;
  const layer = document.createElement('div');
  layer.className = 'burst';
  document.body.appendChild(layer);
  // The same Blender-rendered chips that sit in the rack.
  const chips = ['5', '25', '100', '500', '25', '2.5'];
  const glyphs = ['\u2660', '\u2665', '\u2666', '\u2663'];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    const chip = i % 3 !== 0;
    el.className = chip ? 'burst-chip' : 'burst-suit';
    if (chip) el.style.backgroundImage = `url(${import.meta.env.BASE_URL}tex/chips/chip-${chips[i % chips.length]}.webp)`;
    else el.textContent = glyphs[i % 4];
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    layer.appendChild(el);
    gsap.to(el, {
      duration: 1.6 + Math.random() * 0.6,
      physics2D: { velocity: (380 + Math.random() * 520) * power, angle: -90 + (Math.random() - 0.5) * 110, gravity: 1100 },
      rotation: (Math.random() - 0.5) * 900,
      rotationX: Math.random() * 720,
      ease: 'none',
    });
    gsap.to(el, { opacity: 0, duration: 0.4, delay: 1.3 });
  }
  setTimeout(() => layer.remove(), 2600);
}

// ------------------------------------------------------------------ draw-in

/** Strokes inside the scope draw themselves in, once, when they enter view. */
export function useDrawIn(selector = '[data-draw]', { scrub = false, delay = 0 } = {}) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const els = ref.current?.querySelectorAll(selector);
      if (!els?.length || reducedMotion()) return;
      gsap.fromTo(
        els,
        { drawSVG: '50% 50%' },
        {
          drawSVG: '0% 100%',
          duration: 1.6,
          ease: 'expo.inOut',
          stagger: 0.12,
          delay,
          scrollTrigger: scrub ? { trigger: ref.current, start: 'top 80%', end: 'bottom 60%', scrub: 1 } : undefined,
        },
      );
    },
    { scope: ref },
  );
  return ref;
}
