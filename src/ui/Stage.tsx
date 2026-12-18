import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';

interface Props {
  /** Size of the surface in stage units. Children are positioned in these units. */
  width: number;
  height: number;
  /** How far the surface leans back, in degrees. */
  tilt?: number;
  /** Visible height in stage units after the lean. */
  view: number;
  maxScale?: number;
  /** Pixels of the window height kept free for everything around the stage. */
  reserve?: number;
  /** Share of the scene width that may be cut off at the sides on narrow screens, 0 to 0.4. */
  cropX?: number;
  /** Let the pointer nudge the camera on devices that have one. */
  parallax?: boolean;
  className?: string;
  planeRef?: Ref<HTMLDivElement>;
  children: ReactNode;
  /** Flat content drawn over the 3D scene. */
  overlay?: ReactNode;
}

/**
 * A tilted surface seen through a window. The window scales the whole scene to
 * the available width, so positions inside stay in fixed stage units.
 */
export function Stage({ width, height, tilt = 30, view, maxScale = 1.5, reserve, cropX = 0, parallax, className = '', planeRef, children, overlay }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      let k = Math.min(maxScale, el.clientWidth / (width * (1 - cropX)));
      if (reserve !== undefined) k = Math.min(k, Math.max(0.45, (window.innerHeight - reserve) / view));
      setK(k);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (reserve !== undefined) window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [width, maxScale, reserve, view, cropX]);

  useGSAP(
    () => {
      gsap.set(plane.current, { rotationX: tilt });
      if (!parallax || reducedMotion() || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
      const el = box.current!;
      const rotY = gsap.quickTo(plane.current, 'rotationY', { duration: 0.9, ease: 'power3.out' });
      const rotX = gsap.quickTo(plane.current, 'rotationX', { duration: 0.9, ease: 'power3.out' });
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        rotY(nx * 5);
        rotX(tilt - ny * 3);
      };
      const leave = () => {
        rotY(0);
        rotX(tilt);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerleave', leave);
      return () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerleave', leave);
      };
    },
    { dependencies: [tilt, parallax], scope: box },
  );

  const setPlane = (node: HTMLDivElement | null) => {
    plane.current = node;
    if (typeof planeRef === 'function') planeRef(node);
    else if (planeRef) planeRef.current = node;
  };

  return (
    <div
      ref={box}
      className={`stage ${className}`}
      style={{ height: k ? view * k : undefined, perspective: `${1100 * (k || 1)}px`, '--k': k } as CSSProperties}
    >
      <div
        className="stage-rig"
        style={{ width, height, transform: `translateX(-50%) scale(${k || 1})`, visibility: k ? 'visible' : 'hidden' }}
      >
        <div ref={setPlane} className="stage-plane">
          {children}
        </div>
      </div>
      {overlay}
    </div>
  );
}
