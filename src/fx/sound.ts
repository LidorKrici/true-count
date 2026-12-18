import { useSettings } from '../state/settings';

/*
  Cards and chips are real recordings (Kenney's Casino Audio, CC0), a few takes
  of each so repeats do not sound mechanical. Results are soft synthesised
  chords. Until the recordings have loaded, or if they fail to, the cloth and
  clay sounds are synthesised from filtered noise instead. Nothing plays
  until the user has touched the page.
*/

const SAMPLES = {
  slide: ['card-slide-1', 'card-slide-2', 'card-slide-3', 'card-slide-4'],
  place: ['card-place-1', 'card-place-2', 'card-place-3'],
  chip: ['chip-lay-1', 'chip-lay-2', 'chip-lay-3', 'chips-collide-1', 'chips-collide-2'],
  stack: ['chips-stack-1', 'chips-stack-2', 'chips-stack-3'],
  handle: ['chips-handle-1'],
  shuffle: ['card-shuffle'],
} as const;
type Kind = keyof typeof SAMPLES;
const buffers: Partial<Record<Kind, AudioBuffer[]>> = {};

function loadSamples(c: AudioContext) {
  for (const [kind, names] of Object.entries(SAMPLES) as [Kind, readonly string[]][]) {
    Promise.all(
      names.map((n) =>
        fetch(`${import.meta.env.BASE_URL}sfx/${n}.m4a`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(n))))
          .then((b) => c.decodeAudioData(b)),
      ),
    )
      .then((list) => (buffers[kind] = list))
      .catch(() => {
        /* keep the synthesised fallback */
      });
  }
}

/** Play one take of a recording; false when none is loaded yet. */
function sample(c: AudioContext, kind: Kind, at: number, gain = 1, rate = 1): boolean {
  const list = buffers[kind];
  if (!list?.length) return false;
  const src = c.createBufferSource();
  src.buffer = list[Math.floor(Math.random() * list.length)];
  src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(g).connect(master!);
  src.start(at);
  return true;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let lastDeal = 0;

function audio(): AudioContext | null {
  if (!useSettings.getState().sound) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    loadSamples(ctx);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Browsers only allow audio after a gesture: open the context on the first one. */
export function unlockAudio() {
  const once = () => {
    audio();
    window.removeEventListener('pointerdown', once);
    window.removeEventListener('keydown', once);
  };
  window.addEventListener('pointerdown', once);
  window.addEventListener('keydown', once);
}

function burst(c: AudioContext, at: number, dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, gain: number) {
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f0, at);
  filter.frequency.exponentialRampToValueAtTime(f1, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter).connect(g).connect(master!);
  src.start(at, Math.random() * 0.5, dur + 0.05);
}

function tone(c: AudioContext, at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(master!);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function buzz(ms: number) {
  if (useSettings.getState().sound) navigator.vibrate?.(ms);
}

export const sfx = {
  /** A card sliding out of the shoe across the cloth. */
  deal(delay = 0) {
    const c = audio();
    if (!c) return;
    const at = c.currentTime + delay;
    if (at - lastDeal < 0.04) return; // many cards at once read as one swish
    lastDeal = at;
    if (sample(c, 'slide', at, 0.9)) return;
    burst(c, at, 0.16, 'bandpass', 1800, 5200, 0.9, 0.5);
    burst(c, at + 0.13, 0.05, 'highpass', 3000, 2400, 0.7, 0.25);
  },
  /** A card snapping over. */
  flip(delay = 0) {
    const c = audio();
    if (!c) return;
    const at = c.currentTime + delay;
    if (sample(c, 'place', at, 0.8, 1.1)) return;
    burst(c, at, 0.07, 'highpass', 2600, 4200, 0.8, 0.35);
    tone(c, at + 0.05, 1900, 0.03, 0.05, 'triangle');
  },
  /** Clay chip landing on a stack. */
  chip(delay = 0) {
    const c = audio();
    if (!c) return;
    const at = c.currentTime + delay;
    buzz(6);
    if (sample(c, 'chip', at, 0.9)) return;
    const pitch = 0.9 + Math.random() * 0.2;
    burst(c, at, 0.035, 'bandpass', 3400 * pitch, 2600 * pitch, 6, 0.55);
    tone(c, at, 2350 * pitch, 0.06, 0.12, 'triangle');
    burst(c, at + 0.045, 0.025, 'bandpass', 4200 * pitch, 3600 * pitch, 8, 0.22);
  },
  /** A quiet tap for selection. */
  tick() {
    const c = audio();
    if (!c) return;
    tone(c, c.currentTime, 1300, 0.03, 0.06, 'triangle');
  },
  right() {
    const c = audio();
    if (!c) return;
    const at = c.currentTime;
    tone(c, at, 880, 0.18, 0.12);
    tone(c, at + 0.07, 1318.5, 0.28, 0.1);
    buzz(10);
  },
  wrong() {
    const c = audio();
    if (!c) return;
    const at = c.currentTime;
    tone(c, at, 220, 0.22, 0.12, 'triangle');
    tone(c, at + 0.09, 185, 0.3, 0.1, 'triangle');
    buzz(30);
  },
  win() {
    const c = audio();
    if (!c) return;
    const at = c.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => tone(c, at + i * 0.07, f, 0.5, 0.09));
    sample(c, 'handle', at + 0.15, 0.8);
  },
  blackjack() {
    const c = audio();
    if (!c) return;
    const at = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(c, at + i * 0.075, f, 0.7, 0.09, i % 2 ? 'triangle' : 'sine'));
    if (!sample(c, 'stack', at + 0.3, 1) || !sample(c, 'stack', at + 0.55, 0.9)) for (let i = 0; i < 9; i++) sfx.chip(0.35 + i * 0.05);
    buzz(40);
  },
  lose() {
    const c = audio();
    if (!c) return;
    const at = c.currentTime;
    tone(c, at, 196, 0.4, 0.08, 'triangle');
    tone(c, at + 0.12, 164.8, 0.5, 0.07, 'triangle');
  },
  /** The riffle of a shuffle: a fast run of tiny card ticks. */
  riffle(duration = 1) {
    const c = audio();
    if (!c) return;
    const at = c.currentTime;
    if (sample(c, 'shuffle', at, 0.9, Math.min(1.6, Math.max(0.8, 1.1 / duration)))) return;
    const n = Math.round(duration * 38);
    for (let i = 0; i < n; i++) {
      const t = at + (i / n) * duration + Math.random() * 0.01;
      burst(c, t, 0.025, 'highpass', 3500, 5000, 0.6, 0.12 + Math.sin((i / n) * Math.PI) * 0.18);
    }
  },
};
