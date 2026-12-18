import { useEffect, useRef } from 'react';
import { reducedMotion } from '../lib/motion';

/*
  Celebration animations from LottieFiles (free, Lottie Simple License; see
  src/assets/lottie/LICENSE.txt). The player and each animation are loaded
  only the first time they are needed, so they cost nothing on start-up.
*/

type Name = 'confetti' | 'coins' | 'trophy';

const files: Record<Name, () => Promise<{ default: object }>> = {
  confetti: () => import('../assets/lottie/confetti.json'),
  coins: () => import('../assets/lottie/coins.json'),
  trophy: () => import('../assets/lottie/trophy.json'),
};

type Player = typeof import('lottie-web').default;
let player: Promise<Player> | null = null;
const loadPlayer = () => (player ??= import('lottie-web/build/player/lottie_svg').then((m) => (m.default ?? m) as unknown as Player));

async function mount(container: HTMLElement, name: Name, loop = false) {
  const [lottie, data] = await Promise.all([loadPlayer(), files[name]()]);
  return lottie.loadAnimation({
    container,
    renderer: 'svg',
    loop,
    autoplay: true,
    // Each mount gets its own copy: the player writes into the data it is given.
    animationData: structuredClone(data.default),
    rendererSettings: { preserveAspectRatio: name === 'confetti' ? 'xMidYMid slice' : 'xMidYMid meet' },
  });
}

/**
 * Play an animation once over the page, then remove it.
 * With at, it is centred on that point at the given size; without, it covers the window.
 */
export function celebrate(name: Name, at?: { x: number; y: number; size: number }) {
  if (reducedMotion() || typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.className = 'lottie-overlay';
  el.setAttribute('aria-hidden', 'true');
  if (at) {
    Object.assign(el.style, { left: `${at.x - at.size / 2}px`, top: `${at.y - at.size / 2}px`, width: `${at.size}px`, height: `${at.size}px` });
  } else {
    el.dataset.full = 'true';
  }
  document.body.append(el);
  const done = () => el.remove();
  mount(el, name)
    .then((a) => {
      a.addEventListener('complete', () => {
        a.destroy();
        done();
      });
    })
    .catch(done);
  // Never leave an overlay behind, whatever happens to the animation.
  setTimeout(done, 6000);
}

/** An inline animation that plays once when it appears, for result screens. */
export function LottieOnce({ name, className }: { name: Name; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reducedMotion()) return;
    let anim: { destroy(): void } | undefined;
    let gone = false;
    mount(ref.current!, name).then((a) => {
      if (gone) a.destroy();
      else anim = a;
    });
    return () => {
      gone = true;
      anim?.destroy();
    };
  }, [name]);
  return <div ref={ref} className={`lottie-inline ${className ?? ''}`} aria-hidden="true" />;
}
