import { useEffect, useRef, useState } from 'react';
import type { Card } from '../engine/cards';
import { hiLoTag } from '../engine/counting';
import { signed } from '../lib/format';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { Card3D } from './Card3D';
import { Tag } from './pieces';
import { Stage } from './Stage';

interface Props {
  cards: Card[];
  /** Called when every card has been sorted. */
  onDone: (misses: number, ms: number) => void;
}

/**
 * One card at a time; the learner sends it to the -1, 0 or +1 pile. The card
 * always flies to its true pile, so even a miss teaches where it belongs.
 */
export function TagSorter({ cards, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [reveal, setReveal] = useState<number | null>(null);
  const misses = useRef(0);
  const busy = useRef(false);
  const started = useRef(0);
  const plane = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope: plane });
  const done = index >= cards.length;

  const answer = contextSafe((tag: number) => {
    if (index >= cards.length || busy.current) return;
    busy.current = true;
    if (!started.current) started.current = performance.now();
    const correct = hiLoTag(cards[index].rank);
    const ok = tag === correct;
    if (!ok) {
      misses.current++;
      setReveal(correct);
    }
    const finish = () => {
      busy.current = false;
      setReveal(null);
      const next = index + 1;
      setIndex(next);
      if (next >= cards.length) onDone(misses.current, performance.now() - started.current);
    };
    const el = plane.current?.querySelector<HTMLElement>('[data-card]');
    if (!el || reducedMotion()) {
      setTimeout(finish, ok ? 140 : 700);
      return;
    }
    gsap
      .timeline({ delay: ok ? 0 : 0.6, onComplete: finish })
      .to(el, { x: 300 + correct * 270, y: correct === 0 ? 350 : 150, duration: 0.26, ease: 'power2.in' }, 0)
      .to(el.querySelector('.c3-body'), { rotationZ: correct * 28, z: 46, duration: 0.26, ease: 'power2.in' }, 0);
  });

  const handler = useRef(answer);
  handler.current = answer;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, number> = { ArrowLeft: -1, ArrowDown: 0, ArrowRight: 1, '1': -1, '2': 0, '3': 1 };
      if (e.key in map) {
        e.preventDefault();
        handler.current(map[e.key]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="sorter">
      <Stage width={600} height={300} tilt={20} view={270} maxScale={1.15} className="visual-stage" planeRef={plane}>
        <div className="visual-felt" />
        {!done && (
          <Card3D
            key={index}
            card={cards[index]}
            faceUp
            x={300}
            y={146}
            w={118}
            from={{ x: 300, y: -90, z: 80, rot: index % 2 ? 14 : -14 }}
            speed={0.62}
            badge={reveal !== null ? <Tag value={reveal} /> : undefined}
          />
        )}
      </Stage>
      <div className="tag-buttons">
        {[-1, 0, 1].map((tag) => (
          <button key={tag} type="button" className="tag-btn" data-sign={tag} onClick={() => answer(tag)} disabled={done}>
            {signed(tag)}
          </button>
        ))}
      </div>
      <p className="lesson-count muted num">
        {Math.min(index + 1, cards.length)} / {cards.length}
      </p>
    </div>
  );
}
