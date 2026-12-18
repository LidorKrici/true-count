import { ArrowRightIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findLesson, nextLesson, type Step } from '../content/curriculum';
import { parseCard, parseCards } from '../engine/cards';
import { betUnits, runningCount, trueCountFromDecks } from '../engine/counting';
import { bestPlay } from '../engine/deviations';
import { isPair } from '../engine/hand';
import { DEFAULT_RULES } from '../engine/rules';
import { basicStrategy, type Action, type Options } from '../engine/strategy';
import { useCourse, useT } from '../i18n';
import type { StepText } from '../i18n/types';
import { fill, signed } from '../lib/format';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { go, href } from '../lib/router';
import { burst } from '../fx/effects';
import { celebrate, LottieOnce } from '../fx/lottie';
import { useProgress, XP } from '../state/progress';
import { NumberPad, Rich, Verdict } from '../ui/kit';
import { Tally } from '../ui/pieces';
import { TagSorter } from '../ui/TagSorter';
import { CardRow, HandScene, LessonVisual, TrayView } from './LessonVisual';

const ACTIONS: Action[] = ['H', 'S', 'D', 'P', 'R'];
const UNIT_CHOICES = [1, 2, 4, 8, 12];

/** Stable shuffle so the right answer is not always first, and does not move on re-render. */
function orderFor(seed: string, n: number): number[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function actionOptions(player: string[]): Options {
  const cards = parseCards(player);
  return { canDouble: cards.length === 2, canSplit: isPair(cards), canSurrender: cards.length === 2 };
}

function rightAction(step: Extract<Step, { type: 'action' }>): Action {
  const cards = parseCards(step.player);
  const up = parseCard(step.dealer).rank;
  const opts = actionOptions(step.player);
  return step.tc === undefined
    ? basicStrategy(cards, up, DEFAULT_RULES, opts)
    : bestPlay(cards, up, DEFAULT_RULES, opts, step.tc).action;
}

interface StepProps<S extends Step> {
  step: S;
  text: StepText;
  /** Called once with whether the learner got it right first time. */
  onAnswer: (ok: boolean) => void;
  answered: boolean;
}

function Prose({ text }: { text: StepText }) {
  return (
    <div className="lesson-text prose">
      {text.title && <h2>{text.title}</h2>}
      {text.body?.map((p, i) => (
        <p key={i}>
          <Rich text={p} />
        </p>
      ))}
    </div>
  );
}

function ChoiceStep({ step, text, onAnswer, answered, seed }: StepProps<Extract<Step, { type: 'choice' }>> & { seed: string }) {
  const t = useT();
  const options = text.options ?? [];
  const order = useMemo(() => orderFor(seed, options.length), [seed, options.length]);
  const [picked, setPicked] = useState<number | null>(null);
  const pick = (i: number) => {
    if (answered) return;
    setPicked(i);
    onAnswer(i === step.correct);
  };
  return (
    <>
      {step.visual && <LessonVisual visual={step.visual} />}
      <p className="lesson-prompt">{text.prompt}</p>
      <div className="options" role="group" aria-label={text.prompt}>
        {order.map((i) => (
          <button
            key={i}
            type="button"
            className="option"
            data-state={!answered ? 'idle' : i === step.correct ? 'right' : i === picked ? 'wrong' : 'rest'}
            onClick={() => pick(i)}
            disabled={answered}
          >
            <Rich text={options[i]} />
          </button>
        ))}
      </div>
      {answered && (
        <Verdict ok={picked === step.correct} title={picked === step.correct ? t.common.correct : t.common.wrong}>
          {text.explain}
        </Verdict>
      )}
    </>
  );
}

function ActionStep({ step, text, onAnswer, answered }: StepProps<Extract<Step, { type: 'action' }>>) {
  const t = useT();
  const right = useMemo(() => rightAction(step), [step]);
  const opts = actionOptions(step.player);
  const can: Record<Action, boolean> = { H: true, S: true, D: opts.canDouble, P: opts.canSplit, R: opts.canSurrender };
  const [picked, setPicked] = useState<Action | null>(null);
  const pick = (a: Action) => {
    if (answered || !can[a]) return;
    setPicked(a);
    onAnswer(a === right);
  };
  return (
    <>
      <HandScene player={step.player} dealer={[step.dealer, '2C']} hole tc={step.tc} />
      <p className="lesson-prompt">{text.prompt}</p>
      <div className="lesson-actions">
        {ACTIONS.map((a) => (
          <button
            key={a}
            type="button"
            className="option option-center"
            data-state={!answered ? 'idle' : a === right ? 'right' : a === picked ? 'wrong' : 'rest'}
            onClick={() => pick(a)}
            disabled={answered || !can[a]}
          >
            {t.actions[a]}
          </button>
        ))}
      </div>
      {answered && (
        <Verdict ok={picked === right} title={picked === right ? t.common.correct : fill(t.lesson.rightPlay, { play: t.actions[right] })}>
          {text.explain}
        </Verdict>
      )}
    </>
  );
}

function TagStep({ step, text, onAnswer, answered }: StepProps<Extract<Step, { type: 'tag' }>>) {
  const t = useT();
  const cards = useMemo(() => parseCards(step.cards), [step.cards]);
  const [misses, setMisses] = useState(0);
  return (
    <>
      <p className="lesson-prompt">{text.prompt}</p>
      {!answered ? (
        <TagSorter
          cards={cards}
          onDone={(m) => {
            setMisses(m);
            onAnswer(m === 0);
          }}
        />
      ) : (
        <Verdict ok={misses === 0} title={fill(t.lesson.sorted, { a: cards.length - misses, b: cards.length })} />
      )}
    </>
  );
}

function CountStep({ step, text, onAnswer, answered }: StepProps<Extract<Step, { type: 'count' }>>) {
  const t = useT();
  const start = step.start ?? 0;
  const right = start + runningCount(parseCards(step.cards));
  const [guess, setGuess] = useState<number | null>(null);
  return (
    <>
      {step.start !== undefined && (
        <div className="lesson-tally">
          <span className="muted">{t.lesson.countBefore}</span>
          <Tally value={start} size="md" />
        </div>
      )}
      <CardRow cards={step.cards} tags={answered} />
      <p className="lesson-prompt">{text.prompt}</p>
      {!answered ? (
        <NumberPad
          onSubmit={(v) => {
            setGuess(v);
            onAnswer(v === right);
          }}
        />
      ) : (
        <>
          <div className="lesson-tally">
            <Tally value={right} size="lg" label={t.common.runningCount} />
          </div>
          <Verdict ok={guess === right} title={guess === right ? t.common.correct : fill(t.lesson.youSaid, { x: signed(guess ?? 0) })}>
            {text.explain}
          </Verdict>
        </>
      )}
    </>
  );
}

function TrueStep({ step, text, onAnswer, answered }: StepProps<Extract<Step, { type: 'true' }>>) {
  const t = useT();
  const right = trueCountFromDecks(step.rc, step.decksLeft);
  const [guess, setGuess] = useState<number | null>(null);
  return (
    <>
      <div className="true-setup">
        <div className="true-item">
          <span className="muted">{t.common.runningCount}</span>
          <Tally value={step.rc} size="md" />
        </div>
        <div className="true-item">
          <span className="muted">{t.common.decksLeft}</span>
          <span className="num true-decks">{step.decksLeft}</span>
        </div>
        <TrayView decks={6} dealt={(6 - step.decksLeft) * 52} />
      </div>
      <p className="lesson-prompt">{text.prompt}</p>
      {!answered ? (
        <NumberPad
          onSubmit={(v) => {
            setGuess(v);
            onAnswer(v === right);
          }}
        />
      ) : (
        <>
          <div className="lesson-tally">
            <Tally value={right} size="lg" label={t.common.trueCount} />
          </div>
          <Verdict ok={guess === right} title={guess === right ? t.common.correct : fill(t.lesson.youSaid, { x: signed(guess ?? 0) })}>
            {text.explain}
          </Verdict>
        </>
      )}
    </>
  );
}

function BetStep({ step, text, onAnswer, answered }: StepProps<Extract<Step, { type: 'bet' }>>) {
  const t = useT();
  const right = betUnits(step.tc);
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <>
      <div className="lesson-tally">
        <span className="muted">{t.common.trueCount}</span>
        <Tally value={step.tc} size="lg" />
      </div>
      <p className="lesson-prompt">{text.prompt}</p>
      <div className="unit-buttons">
        {UNIT_CHOICES.map((u) => (
          <button
            key={u}
            type="button"
            className="option option-center"
            data-state={!answered ? 'idle' : u === right ? 'right' : u === picked ? 'wrong' : 'rest'}
            disabled={answered}
            onClick={() => {
              setPicked(u);
              onAnswer(u === right);
            }}
          >
            <span className="num">{u}</span>
          </button>
        ))}
      </div>
      {answered && (
        <Verdict ok={picked === right} title={picked === right ? t.common.correct : t.common.wrong}>
          {text.explain}
        </Verdict>
      )}
    </>
  );
}

export function Lesson({ id }: { id: string }) {
  const t = useT();
  const course = useCourse();
  const found = findLesson(id);
  const [stepIndex, setStepIndex] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [finished, setFinished] = useState(false);
  const results = useRef<boolean[]>([]);
  const body = useRef<HTMLDivElement>(null);
  const completeLesson = useProgress((s) => s.completeLesson);
  const wasDone = useRef(Boolean(useProgress.getState().lessons[id]));

  useEffect(() => {
    if (!found) go('/learn', true);
  }, [found]);

  useEffect(() => {
    if (finished) {
      setTimeout(() => burst(window.innerWidth / 2, window.innerHeight * 0.3, { count: 40 }), 450);
      setTimeout(() => celebrate('confetti'), 250);
    }
  }, [finished]);

  // Each step slides in from the reading direction's far side.
  useGSAP(
    () => {
      if (reducedMotion()) return;
      const dir = document.documentElement.dir === 'rtl' ? -1 : 1;
      gsap.from(body.current!.children, { opacity: 0, x: 44 * dir, z: -80, rotationY: -16 * dir, transformPerspective: 1100, transformOrigin: dir > 0 ? '0% 50%' : '100% 50%', duration: 0.6, ease: 'expo.out', stagger: 0.06, clearProps: 'opacity,transform' });
    },
    { dependencies: [stepIndex, finished], scope: body },
  );

  if (!found) return null;
  const { lesson, unit } = found;
  const texts = course.lessons[lesson.id];
  const step = lesson.steps[stepIndex];
  const text = texts.steps[step.id] ?? {};
  const isRead = step.type === 'read';
  const ready = isRead || answered;
  const quizCount = lesson.steps.filter((s) => s.type !== 'read').length;

  const onAnswer = (ok: boolean) => {
    results.current.push(ok);
    setAnswered(true);
  };

  const advance = () => {
    if (!ready) return;
    if (stepIndex + 1 < lesson.steps.length) {
      setStepIndex(stepIndex + 1);
      setAnswered(false);
      window.scrollTo(0, 0);
      return;
    }
    const right = results.current.filter(Boolean).length;
    completeLesson(lesson.id, quizCount ? Math.round((right / quizCount) * 100) : 100);
    setFinished(true);
    window.scrollTo(0, 0);
  };

  const upNext = nextLesson(lesson.id);
  const lastInUnit = unit.lessons[unit.lessons.length - 1].id === lesson.id;
  const practiceHref = 'table' in unit.practice ? '/table' : `/train/${unit.practice.drill}`;

  if (finished) {
    const right = results.current.filter(Boolean).length;
    return (
      <div className="lesson">
        <div className="lesson-body lesson-done" ref={body}>
          <LottieOnce name="trophy" className="done-trophy" />
          <h1>{t.lesson.completeTitle}</h1>
          <p className="lesson-done-score">
            {quizCount > 0 && <span>{fill(t.lesson.completeBody, { a: right, b: quizCount })}</span>}
            <span className="pill pill-accent">{fill(t.common.xp, { n: `+${wasDone.current ? 5 : XP.lesson}` })}</span>
          </p>
          <div className="lesson-done-actions">
            {lastInUnit && (
              <a className="btn btn-primary btn-block" href={href(practiceHref)}>
                {t.lesson.practiceNow}
              </a>
            )}
            {upNext && (
              <a className={`btn ${lastInUnit ? 'btn-quiet' : 'btn-primary'} btn-block`} href={href(`/lesson/${upNext.id}`)}>
                {t.lesson.nextLesson}: {course.lessons[upNext.id].title}
              </a>
            )}
            <a className="btn btn-line btn-block" href={href('/learn')}>
              {t.lesson.toCourse}
            </a>
          </div>
        </div>
      </div>
    );
  }

  const shared = { text, onAnswer, answered };
  return (
    <div className="lesson">
      <header className="lesson-head">
        <a className="icon-btn" href={href('/learn')} aria-label={t.common.close}>
          <XIcon />
        </a>
        <div className="lesson-progress" role="progressbar" aria-valuemin={1} aria-valuemax={lesson.steps.length} aria-valuenow={stepIndex + 1} aria-label={texts.title}>
          {lesson.steps.map((s, i) => (
            <i key={s.id} data-state={i < stepIndex ? 'done' : i === stepIndex ? 'now' : 'todo'} />
          ))}
        </div>
      </header>

      <div className="lesson-body" ref={body} key={step.id}>
        {step.type === 'read' && (
          <>
            {step.visual && <LessonVisual visual={step.visual} />}
            <Prose text={text} />
          </>
        )}
        {step.type === 'choice' && <ChoiceStep step={step} seed={`${lesson.id}.${step.id}`} {...shared} />}
        {step.type === 'action' && <ActionStep step={step} {...shared} />}
        {step.type === 'tag' && <TagStep step={step} {...shared} />}
        {step.type === 'count' && <CountStep step={step} {...shared} />}
        {step.type === 'true' && <TrueStep step={step} {...shared} />}
        {step.type === 'bet' && <BetStep step={step} {...shared} />}
      </div>

      {/* Questions carry their own buttons; Continue appears once the step is answered. */}
      {ready && (
        <footer className="lesson-foot">
          <button type="button" className="btn btn-primary btn-block" onClick={advance} autoFocus={!isRead}>
            {stepIndex + 1 < lesson.steps.length ? t.common.continue : t.lesson.finish}
            <ArrowRightIcon weight="bold" className="flip-rtl" />
          </button>
        </footer>
      )}
    </div>
  );
}
