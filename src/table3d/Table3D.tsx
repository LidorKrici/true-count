import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { TableWorld, type SceneSpec } from './world';

export interface Sign {
  key: string;
  x: number;
  y: number;
  tone: 'pos' | 'neg' | 'flat' | 'quiet';
  text: ReactNode;
}

/** Anything else held to a point on the cloth: count tags on cards, deck labels by the shoe. */
export interface Pin {
  key: string;
  x: number;
  y: number;
  /** Height above the cloth, in table units. */
  h?: number;
  node: ReactNode;
}

export interface TableApi {
  sweep(speed: number): Promise<void>;
}

interface Props {
  spec: SceneSpec;
  signs: Sign[];
  pins?: Pin[];
  /** Same sizing contract as the flat Stage, so the page keeps its layout. */
  view: number;
  width: number;
  maxScale: number;
  reserve: number;
  cropX: number;
  planeRef?: Ref<HTMLDivElement>;
  apiRef?: Ref<TableApi | null>;
  onFail: () => void;
}

function assign<T>(ref: Ref<T> | undefined, value: T) {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as { current: T }).current = value;
}

/** A small sign standing on the cloth, drawn in the page over the 3D scene so text stays crisp. */
function SignFace({ sign }: { sign: Sign }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from(ref.current!.firstElementChild, { scale: 0.86, opacity: 0, y: 8, duration: 0.24, ease: 'ui' });
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className="billboard3" data-sx={sign.x} data-sy={sign.y}>
      <span className="billboard-face" data-tone={sign.tone}>
        {sign.text}
      </span>
    </div>
  );
}

export default function Table3D({ spec, signs, pins = [], view, width, maxScale, reserve, cropX, planeRef, apiRef, onFail }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const world = useRef<TableWorld | null>(null);
  const [height, setHeight] = useState(0);

  const placeSigns = () => {
    const w = world.current;
    if (!w || !overlay.current) return;
    for (const el of overlay.current.querySelectorAll<HTMLElement>('[data-sx]')) {
      const p = w.project(Number(el.dataset.sx), Number(el.dataset.sy), Number(el.dataset.sh ?? 2) * 0.01);
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    }
  };

  // Build the world once.
  useLayoutEffect(() => {
    const el = canvas.current!;
    let w: TableWorld;
    try {
      w = new TableWorld(el, { mobile: !matchMedia('(hover: hover) and (pointer: fine)').matches });
    } catch {
      onFail();
      return;
    }
    world.current = w;
    w.onFrame = placeSigns;
    const lost = (e: Event) => {
      e.preventDefault();
      onFail();
    };
    el.addEventListener('webglcontextlost', lost);
    assign(apiRef, { sweep: (f: number) => w.sweep(f) });
    return () => {
      el.removeEventListener('webglcontextlost', lost);
      assign(apiRef, null);
      w.dispose();
      world.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Size: the same rule as the flat stage, then the camera frames the layout inside it.
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      let k = Math.min(maxScale, el.clientWidth / (width * (1 - cropX)));
      k = Math.min(k, Math.max(0.45, (window.innerHeight - reserve) / view));
      const h = Math.round(view * k);
      setHeight(h);
      world.current?.resize(el.clientWidth, h, cropX);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [width, view, maxScale, reserve, cropX]);

  useEffect(() => {
    world.current?.sync(spec);
  }, [spec]);

  useLayoutEffect(() => {
    placeSigns();
    world.current?.kick(0.1);
  });

  // The view leans a little towards the pointer, on devices that have one.
  useEffect(() => {
    if (reducedMotion() || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const el = box.current!;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      world.current?.lean((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    };
    const leave = () => world.current?.lean(0, 0);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, []);

  const setBox = (node: HTMLDivElement | null) => {
    box.current = node;
    assign(planeRef, node);
  };

  return (
    <div ref={setBox} className="stage3" style={{ height: height || undefined } as CSSProperties}>
      <canvas ref={canvas} className="stage3-canvas" />
      <div ref={overlay} className="stage3-overlay">
        {signs.map((s) => (
          <SignFace key={s.key} sign={s} />
        ))}
        {pins.map((p) => (
          <div key={p.key} className="billboard3 pin3" data-sx={p.x} data-sy={p.y} data-sh={p.h ?? 2}>
            {p.node}
          </div>
        ))}
      </div>
      <div className="table-vignette" />
    </div>
  );
}
