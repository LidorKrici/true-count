import * as THREE from 'three';
import type { Card } from '../engine/cards';

/*
  Everything painted for the 3D table: card faces come from the same printed
  deck the rest of the app uses, the back, chip faces, chip edges and the gold
  print on the cloth are drawn here on canvases so they stay sharp at any size.
*/

const BASE = import.meta.env.BASE_URL;
const loader = new THREE.TextureLoader();
let maxAniso = 4;

export function setAnisotropy(n: number) {
  maxAniso = Math.max(1, Math.min(8, n));
}

function finish<T extends THREE.Texture>(t: T, srgb = true): T {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  // Loader textures flag themselves once the image arrives; flagging them early only warns.
  if (t.image) t.needsUpdate = true;
  return t;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---------- Cards ----------

const faces = new Map<string, THREE.Texture>();

export function faceTexture(card: Card, onLoad?: () => void): THREE.Texture {
  const code = `${card.rank}${card.suit}`;
  let t = faces.get(code);
  if (!t) {
    t = loader.load(`${BASE}cards/${code}.webp`, () => onLoad?.());
    faces.set(code, finish(t));
  }
  return t;
}

let back: THREE.CanvasTexture | null = null;

/** The casino back: cream border, a fine diamond lattice on red, a gold-ringed medal. */
export function backTexture(): THREE.CanvasTexture {
  if (back) return back;
  const W = 400;
  const H = 560;
  const [c, g] = canvas(W, H);
  const em = W / 10;
  g.fillStyle = '#f3efe6';
  roundRect(g, 0, 0, W, H, 0.62 * em);
  g.fill();

  const inset = 0.48 * em;
  const iw = W - inset * 2;
  const ih = H - inset * 2;
  g.save();
  roundRect(g, inset, inset, iw, ih, 0.3 * em);
  g.clip();
  const field = g.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, H * 0.62);
  field.addColorStop(0, '#9a2a22');
  field.addColorStop(1, '#5c1a16');
  g.fillStyle = field;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(214, 120, 100, 0.5)';
  g.lineWidth = 0.06 * em;
  const step = 0.36 * em * Math.SQRT2;
  for (let d = -H; d < W + H; d += step) {
    g.beginPath();
    g.moveTo(d, 0);
    g.lineTo(d + H, H);
    g.moveTo(d, H);
    g.lineTo(d + H, 0);
    g.stroke();
  }
  g.restore();

  const ring = (off: number, width: number, color: string, r: number) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    roundRect(g, inset + off, inset + off, iw - off * 2, ih - off * 2, r);
    g.stroke();
  };
  ring(0.05 * em, 0.1 * em, 'rgba(226, 192, 118, 0.9)', 0.3 * em);
  ring(0.2 * em, 0.2 * em, '#4a1512', 0.26 * em);
  ring(0.33 * em, 0.06 * em, 'rgba(226, 192, 118, 0.5)', 0.22 * em);

  // The medal.
  const cx = W / 2;
  const cy = H / 2;
  const r = 1.5 * em;
  g.fillStyle = 'rgba(226, 192, 118, 0.5)';
  g.beginPath();
  g.arc(cx, cy, r + 0.36 * em, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4a1512';
  g.beginPath();
  g.arc(cx, cy, r + 0.3 * em, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(226, 192, 118, 0.92)';
  g.beginPath();
  g.arc(cx, cy, r + 0.1 * em, 0, Math.PI * 2);
  g.fill();
  const medal = g.createRadialGradient(cx - r * 0.2, cy - r * 0.36, 4, cx, cy, r);
  medal.addColorStop(0, '#7c241d');
  medal.addColorStop(1, '#3f1411');
  g.fillStyle = medal;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ecd29a';
  g.font = `600 ${0.95 * em}px 'IBM Plex Sans', system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('+1', cx, cy + 1);

  back = finish(new THREE.CanvasTexture(c));
  return back;
}

/** Page edges for the side of a stack of cards. */
let pages: THREE.CanvasTexture | null = null;
export function pagesTexture(): THREE.CanvasTexture {
  if (pages) return pages;
  const [c, g] = canvas(64, 256);
  g.fillStyle = '#e9e3d6';
  g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 3) {
    g.fillStyle = y % 6 ? 'rgba(120, 104, 84, 0.16)' : 'rgba(255, 255, 255, 0.4)';
    g.fillRect(0, y, 64, 1);
  }
  pages = finish(new THREE.CanvasTexture(c));
  pages.wrapS = pages.wrapT = THREE.RepeatWrapping;
  return pages;
}

// ---------- Chips ----------

export const CHIP_EDGE: Record<number, string> = {
  2.5: '#c8678f',
  5: '#9c2a22',
  25: '#1f6b45',
  100: '#25272c',
  500: '#5a2d82',
};
const CHIP_INSERT: Record<number, string> = { 500: '#e8c46a' };

const chipTops = new Map<number, THREE.CanvasTexture>();

/** The rendered chip face (tools/blender/chips.py) with its value printed in the centre. */
export function chipTopTexture(value: number, onLoad?: () => void): THREE.CanvasTexture {
  let t = chipTops.get(value);
  if (t) return t;
  const S = 256;
  const [c, g] = canvas(S, S);
  g.fillStyle = CHIP_EDGE[value] ?? '#444';
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
  g.fill();
  t = finish(new THREE.CanvasTexture(c));
  chipTops.set(value, t);
  const img = new Image();
  img.onload = () => {
    g.clearRect(0, 0, S, S);
    g.drawImage(img, 0, 0, S, S);
    const label = value === 2.5 ? '2½' : String(value);
    g.font = `700 ${label.length > 2 ? 58 : 70}px 'IBM Plex Sans', system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.fillText(label, S / 2, S / 2 + 3);
    g.fillStyle = value === 500 ? '#f3dc9c' : '#f6f2ea';
    g.fillText(label, S / 2, S / 2);
    t!.needsUpdate = true;
    onLoad?.();
  };
  img.src = `${BASE}tex/chips/chip-${value}.webp`;
  return t;
}

const chipSides = new Map<number, THREE.CanvasTexture>();

/** The chip's edge: six inserts of 20 degrees each, like the rendered faces. */
export function chipSideTexture(value: number): THREE.CanvasTexture {
  let t = chipSides.get(value);
  if (t) return t;
  const [c, g] = canvas(360, 16);
  g.fillStyle = CHIP_EDGE[value] ?? '#444';
  g.fillRect(0, 0, 360, 16);
  g.fillStyle = CHIP_INSERT[value] ?? '#efe9dd';
  for (let a = 10; a < 360; a += 60) g.fillRect(a, 0, 20, 16);
  g.fillStyle = 'rgba(0, 0, 0, 0.18)';
  g.fillRect(0, 0, 360, 2);
  g.fillRect(0, 14, 360, 2);
  t = finish(new THREE.CanvasTexture(c));
  chipSides.set(value, t);
  return t;
}

// ---------- Cloth ----------

export function feltTexture(onLoad: () => void): THREE.Texture {
  const t = loader.load(`${BASE}tex/felt-tile.webp`, onLoad);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return finish(t);
}

/** Fine grain for the leather rail, used as a bump map. */
export function grainTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const img = g.createImageData(S, S);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < S * S; i++) {
    const v = 110 + rnd() * 70 + (rnd() < 0.04 ? -60 : 0);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = finish(new THREE.CanvasTexture(c), false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/*
  The gold print on the cloth, drawn in stage units (640 x 660) so it lines up
  with the positions the game uses. Text follows its arc letter by letter.
*/
export interface PrintSpec {
  hands: number;
  rings: number[];
  ringR: number;
  ringY: number;
  h17: boolean;
  bjPays: number;
}

type Pt = { x: number; y: number };
const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
});

function textOnQuad(g: CanvasRenderingContext2D, text: string, a: Pt, c: Pt, b: Pt, at: number, size: number, spacing: number) {
  // Sample the curve by length.
  const N = 400;
  const pts: Pt[] = [];
  const len: number[] = [0];
  for (let i = 0; i <= N; i++) pts.push(quad(a, c, b, i / N));
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = len[N];
  const pointAt = (s: number) => {
    let i = 1;
    while (i < N && len[i] < s) i++;
    const k = (s - len[i - 1]) / (len[i] - len[i - 1] || 1);
    const p = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k };
    const ang = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
    return { p, ang };
  };
  g.font = `600 ${size}px 'IBM Plex Sans', system-ui, sans-serif`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const gap = size * spacing;
  const widths = [...text].map((ch) => g.measureText(ch).width + gap);
  const width = widths.reduce((s, w) => s + w, 0) - gap;
  let s = total * at - width / 2;
  [...text].forEach((ch, i) => {
    const mid = s + (widths[i] - gap) / 2;
    const { p, ang } = pointAt(Math.max(0, Math.min(total, mid)));
    g.save();
    g.translate(p.x, p.y);
    g.rotate(ang);
    g.fillText(ch, -(widths[i] - gap) / 2, 0);
    g.restore();
    s += widths[i];
  });
}

export function printTexture(spec: PrintSpec, scale = 3): THREE.CanvasTexture {
  const [c, g] = canvas(640 * scale, 660 * scale);
  g.scale(scale, scale);
  const foil = g.createLinearGradient(0, 260, 640, 620);
  [
    [0, '#8c6b2c'],
    [0.28, '#e9d08c'],
    [0.46, '#a8833a'],
    [0.62, '#f4e3a8'],
    [0.82, '#9a7733'],
    [1, '#d8bb72'],
  ].forEach(([o, col]) => foil.addColorStop(o as number, col as string));
  g.fillStyle = foil;
  g.strokeStyle = foil;
  g.lineWidth = 2;

  textOnQuad(g, spec.bjPays === 1.5 ? 'BLACKJACK PAYS 3 TO 2' : 'BLACKJACK PAYS 6 TO 5', { x: 92, y: 368 }, { x: 320, y: 280 }, { x: 548, y: 368 }, 0.5, 23, 0.12);
  textOnQuad(g, spec.h17 ? 'DEALER MUST HIT SOFT 17' : 'DEALER MUST STAND ON ALL 17s', { x: 124, y: 398 }, { x: 320, y: 316 }, { x: 516, y: 398 }, 0.5, 15, 0.16);
  const band = (dy: number) => [{ x: 40, y: 380 + dy }, { x: 320, y: 560 + dy }, { x: 600, y: 380 + dy }] as const;
  for (const dy of [-13, 13]) {
    const [a, k, b] = band(dy);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo(k.x, k.y, b.x, b.y);
    g.stroke();
  }
  const [a, k, b] = band(4);
  for (const at of [0.21, 0.79]) textOnQuad(g, 'INSURANCE PAYS 2 TO 1', a, k, b, at, 12.5, 0.2);
  for (const cx of spec.rings) {
    g.beginPath();
    g.arc(cx, spec.ringY, spec.ringR, 0, Math.PI * 2);
    g.stroke();
  }

  // Worn print: fine noise eats a little of the ink, the way felt wears under hands and chips.
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  let seed = 4;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = `rgba(0,0,0,${0.25 + rnd() * 0.5})`;
    g.fillRect(rnd() * c.width, rnd() * c.height, scale * 0.9, scale * 0.9);
  }
  g.globalCompositeOperation = 'source-over';
  return finish(new THREE.CanvasTexture(c));
}
