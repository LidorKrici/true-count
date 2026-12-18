import { ArrowRightIcon, BarbellIcon, CheckIcon, FireIcon, PokerChipIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { ALL_LESSONS, UNITS, type Lesson } from '../content/curriculum';
import { parseCards } from '../engine/cards';
import { hiLoTag } from '../engine/counting';
import { Tilt } from '../fx/effects';
import { useCourse, useT } from '../i18n';
import { Scramble, SplitHeading } from '../lib/fx';
import { fill, money } from '../lib/format';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { href } from '../lib/router';
import { useProgress } from '../state/progress';
import { useSettings, type Placement } from '../state/settings';
import { Card3D } from '../ui/Card3D';
import { Tag, Tally } from '../ui/pieces';
import { Stage } from '../ui/Stage';

const PLACEMENT_START: Record<Placement, string> = { new: 'goal', rules: 'bs-why', strategy: 'why-count' };
const HERO = ['4H', '10S', '6D', '9C', '3S'];

/**
 * The product in one picture: five cards land, each shows its value, and the
 * tally keeps the running count as they arrive.
 */
export function HeroCount({ compact }: { compact?: boolean }) {
  const t = useT();
  const cards = parseCards(HERO);
  const [seen, setSeen] = useState(reducedMotion() ? cards.length : 0);

  useEffect(() => {
    if (reducedMotion()) return;
    const timers = cards.map((_, i) => setTimeout(() => setSeen(i + 1), 520 + i * 300));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const count = cards.slice(0, seen).reduce((sum, c) => sum + hiLoTag(c.rank), 0);
  return (
    <div className={compact ? 'hero-count hero-count-compact' : 'hero-count'}>
      <Stage width={620} height={330} tilt={26} view={300} maxScale={1.2} parallax className="visual-stage hero-stage">
        <div className="visual-felt" />
        {cards.map((c, i) => (
          <Card3D
            key={i}
            card={c}
            faceUp
            x={310 + (i - 2) * 96}
            y={176 + Math.abs(i - 2) * 9}
            z={i}
            rot={(i - 2) * 5}
            w={102}
            from={{ x: 700, y: -60, z: 70, rot: 30 }}
            delay={0.15 + i * 0.3}
            badge={i < seen ? <Tag value={hiLoTag(c.rank)} /> : undefined}
          />
        ))}
      </Stage>
      <div className="hero-tally">
        <span className="muted">{t.common.runningCount}</span>
        <Tally value={count} size="lg" label={t.common.runningCount} />
      </div>
    </div>
  );
}

/** Course completion as a ring that draws itself to the right length. */
function ProgressRing({ done, total }: { done: number; total: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const frac = total ? done / total : 0;
  useGSAP(
    () => {
      const arc = ref.current!.querySelector('.ring-value')!;
      const end = `${Math.max(0.001, frac) * 100}%`;
      if (reducedMotion()) gsap.set(arc, { drawSVG: `0% ${end}` });
      else gsap.fromTo(arc, { drawSVG: '0% 0%' }, { drawSVG: `0% ${end}`, duration: 1.6, ease: 'expo.out', delay: 0.3 });
    },
    { dependencies: [frac], scope: ref },
  );
  return (
    <svg ref={ref} className="ring" viewBox="0 0 120 120" aria-hidden="true">
      <circle className="ring-track" cx="60" cy="60" r="50" />
      <circle className="ring-value" cx="60" cy="60" r="50" transform="rotate(-90 60 60)" />
    </svg>
  );
}

function LessonRow({ lesson, state }: { lesson: Lesson; state: 'done' | 'next' | 'open' }) {
  const t = useT();
  const course = useCourse();
  const text = course.lessons[lesson.id];
  return (
    <li className="path-item" data-state={state}>
      <a className="path-link" href={href(`/lesson/${lesson.id}`)} aria-current={state === 'next' ? 'step' : undefined} data-cursor={state === 'next' ? t.learn.cursorGo : undefined}>
        <span className="path-node" aria-hidden="true">
          {state === 'done' && <CheckIcon weight="bold" />}
        </span>
        <span className="path-text">
          <span className="path-title">{text.title}</span>
          <span className="path-blurb">{text.blurb}</span>
        </span>
        <span className="path-meta">{state === 'done' ? <span className="sr-only">{t.learn.completed}</span> : fill(t.common.minutes, { n: lesson.minutes })}</span>
      </a>
    </li>
  );
}

export function Learn() {
  const t = useT();
  const course = useCourse();
  const lessons = useProgress((s) => s.lessons);
  const streak = useProgress((s) => s.streak);
  const xp = useProgress((s) => s.xp);
  const bankroll = useProgress((s) => s.bankroll);
  const hands = useProgress((s) => s.table.hands);
  const placement = useSettings((s) => s.placement);
  const root = useRef<HTMLDivElement>(null);

  const startIndex = ALL_LESSONS.findIndex((l) => l.id === PLACEMENT_START[placement]);
  const next = ALL_LESSONS.find((l, i) => i >= startIndex && !lessons[l.id]) ?? ALL_LESSONS.find((l) => !lessons[l.id]);
  const doneCount = ALL_LESSONS.filter((l) => lessons[l.id]).length;
  const started = doneCount > 0;

  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from('.bento > *', { opacity: 0, y: 40, scale: 0.96, duration: 0.9, ease: 'expo.out', stagger: 0.07 });
    },
    { scope: root },
  );

  return (
    <div className="page learn" ref={root}>
      <section className="bento learn-bento">
        <Tilt as="a" href={href(next ? `/lesson/${next.id}` : '/table')} className="tile tile-hero glass" max={5} data-cursor={t.learn.cursorGo}>
          <div className="tile-hero-copy">
            <p className="tile-kicker">{next ? (started ? t.learn.upNext : t.learn.startHere) : t.learn.courseDone}</p>
            <SplitHeading key={next?.id ?? 'done'} className="tile-hero-title">
              {next ? course.lessons[next.id].title : t.learn.courseDone}
            </SplitHeading>
            <p className="tile-hero-blurb">{next ? course.lessons[next.id].blurb : t.learn.courseDoneBody}</p>
            <span className="btn btn-primary btn-glow learn-cta">
              {next ? (started ? t.learn.resume : t.learn.begin) : t.learn.practiceTable}
              <ArrowRightIcon weight="bold" className="flip-rtl" />
            </span>
          </div>
          <HeroCount compact />
        </Tilt>

        <div className="tile tile-ring glass">
          <ProgressRing done={doneCount} total={ALL_LESSONS.length} />
          <div className="tile-ring-text">
            <span className="tile-big display">
              <Scramble text={String(doneCount)} />
              <small>/{ALL_LESSONS.length}</small>
            </span>
            <span className="tile-label">{t.learn.lessonsLabel}</span>
          </div>
        </div>

        <div className="tile tile-streak glass" data-hot={streak.days > 0}>
          <FireIcon weight="fill" className="tile-icon" />
          <span className="tile-big display">
            <Scramble text={String(streak.days)} />
          </span>
          <span className="tile-label">{t.learn.streakLabel}</span>
        </div>

        <div className="tile tile-xp glass">
          <span className="tile-big display">
            <Scramble text={String(xp)} />
          </span>
          <span className="tile-label">{t.learn.xpLabel}</span>
        </div>

        <Tilt as="a" href={href('/table')} className="tile tile-table glass" max={8} data-cursor={t.learn.cursorPlay}>
          <PokerChipIcon weight="fill" className="tile-icon tile-icon-chip" />
          <span className="tile-big display num">{money(bankroll)}</span>
          <span className="tile-label">{hands ? fill(t.learn.tableHands, { n: hands }) : t.learn.practiceTable}</span>
        </Tilt>
      </section>

      <div className="path">
        {UNITS.map((unit, ui) => {
          const text = course.units[unit.id];
          const done = unit.lessons.filter((l) => lessons[l.id]).length;
          const practiceIsTable = 'table' in unit.practice;
          return (
            <section key={unit.id} className="path-unit glass reveal-on-scroll" aria-labelledby={`unit-${unit.id}`}>
              <span className="path-ghost display" aria-hidden="true">
                {String(ui + 1).padStart(2, '0')}
              </span>
              <header className="path-head">
                <div>
                  <h2 id={`unit-${unit.id}`} className="display path-unit-title">
                    {text.title}
                  </h2>
                  <p>{text.blurb}</p>
                </div>
                <span className="path-progress num" data-full={done === unit.lessons.length}>
                  {done}/{unit.lessons.length}
                </span>
              </header>
              <ol className="path-list">
                {unit.lessons.map((lesson) => (
                  <LessonRow key={lesson.id} lesson={lesson} state={lessons[lesson.id] ? 'done' : next?.id === lesson.id ? 'next' : 'open'} />
                ))}
                <li className="path-item path-practice">
                  <a className="path-link" href={href('table' in unit.practice ? '/table' : `/train/${unit.practice.drill}`)}>
                    <span className="path-node path-node-practice" aria-hidden="true">
                      {practiceIsTable ? <PokerChipIcon weight="fill" /> : <BarbellIcon weight="fill" />}
                    </span>
                    <span className="path-text">
                      <span className="path-title">
                        {'table' in unit.practice ? t.learn.practiceTable : fill(t.learn.practiceDrill, { name: t.train.drills[unit.practice.drill].name })}
                      </span>
                    </span>
                  </a>
                </li>
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
