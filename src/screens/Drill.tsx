import { ArrowCounterClockwiseIcon, PlayIcon, TimerIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DRILL_IDS, type DrillId } from '../content/curriculum';
import {
  betQuestion,
  countdownDeck,
  FLASH_MS,
  indexQuestion,
  randomCards,
  strategyQuestion,
  tagDeck,
  trueQuestion,
  type PlayQuestion,
} from '../content/drills';
import { cardCode, type Card } from '../engine/cards';
import { hiLoTag, runningCount } from '../engine/counting';
import { handValue } from '../engine/hand';
import type { Action } from '../engine/strategy';
import { useT } from '../i18n';
import { fill, percent, seconds, signed } from '../lib/format';
import { burst } from '../fx/effects';
import { celebrate, LottieOnce } from '../fx/lottie';
import { Scramble } from '../lib/fx';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { go, href } from '../lib/router';
import { useProgress } from '../state/progress';
import { useSettings, type Speed } from '../state/settings';
import { Card3D } from '../ui/Card3D';
import { NumberPad, Seg, Verdict } from '../ui/kit';
import { CountMark } from '../ui/CountMark';
import { Card2D, Tally } from '../ui/pieces';
import { Stage } from '../ui/Stage';
import { TagSorter } from '../ui/TagSorter';
import { HandScene, TrayView } from './LessonVisual';

interface Result {
  right: number;
  total: number;
  ms: number;
  /** Extra lines for the summary, already translated. */
  notes?: string[];
}

interface RunnerProps {
  onDone: (r: Result) => void;
}

const UNITS = [1, 2, 4, 8, 12];
const ACTIONS: Action[] = ['H', 'S', 'D', 'P', 'R'];

function useClock() {
  const start = useRef(performance.now());
  return () => performance.now() - start.current;
}

/** Thin progress line shared by question drills. */
function Progress({ at, of }: { at: number; of: number }) {
  return (
    <div className="drill-progress" role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={at}>
      <i style={{ transform: `scaleX(${at / of})` }} />
    </div>
  );
}

// ---------------------------------------------------------------- tag

function TagRunner({ onDone }: RunnerProps) {
  const cards = useMemo(() => tagDeck(26), []);
  return <TagSorter cards={cards} onDone={(misses, ms) => onDone({ right: cards.length - misses, total: cards.length, ms })} />;
}

// ---------------------------------------------------------------- flash

/** Cards land on a pile one after another at a fixed pace; then the learner gives the count. */
function FlashPile({ cards, ms, onEnd, tags }: { cards: Card[]; ms: number; onEnd: () => void; tags: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= cards.length) {
      const id = setTimeout(onEnd, ms);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 350 : ms);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  const visible = cards.slice(0, shown).map((c, i) => ({ c, i })).slice(-4);
  return (
    <Stage width={600} height={320} tilt={22} view={290} maxScale={1.15} className="visual-stage">
      <div className="visual-felt" />
      {visible.map(({ c, i }) => (
        <Card3D
          key={i}
          card={c}
          faceUp
          x={300 + ((i * 37) % 23) - 11}
          y={160 + ((i * 53) % 17) - 8}
          z={i * 0.6}
          rot={((i * 47) % 21) - 10}
          w={128}
          from={{ x: 620, y: -40, z: 70, rot: 30 }}
          speed={Math.min(1, ms / 700)}
        />
      ))}
      {/* With tags on, the top card shows its tag the moment it lands, as at the table. */}
      {tags && visible.length > 0 && (() => {
        const { c, i } = visible[visible.length - 1];
        return (
          <div key={i} className="billboard mark2" style={{ left: 300 + ((i * 37) % 23) - 11 - 45, top: 160 + ((i * 53) % 17) - 8 - 103, transform: 'translateZ(40px) rotateX(-22deg)' }}>
            <CountMark value={hiLoTag(c.rank)} at={Math.min(0.25, ms / 4000)} fly={false} size={24} />
          </div>
        );
      })()}
    </Stage>
  );
}

function FlashRunner({ onDone, speed, length, tags }: RunnerProps & { speed: Speed; length: number; tags: boolean }) {
  const t = useT();
  const ROUNDS = 5;
  const [round, setRound] = useState(0);
  const [cards, setCards] = useState(() => randomCards(length));
  const [phase, setPhase] = useState<'show' | 'ask' | 'answer'>('show');
  const [guess, setGuess] = useState(0);
  const right = useRef(0);
  const clock = useClock();
  const answer = runningCount(cards);

  const submit = (v: number) => {
    setGuess(v);
    if (v === answer) right.current++;
    setPhase('answer');
  };
  const next = () => {
    if (round + 1 >= ROUNDS) {
      onDone({ right: right.current, total: ROUNDS, ms: clock() });
      return;
    }
    setRound(round + 1);
    setCards(randomCards(length));
    setPhase('show');
  };

  return (
    <div className="drill-run">
      <Progress at={round + (phase === 'answer' ? 1 : 0)} of={ROUNDS} />
      {phase === 'show' && <FlashPile key={round} cards={cards} ms={FLASH_MS[speed]} onEnd={() => setPhase('ask')} tags={tags} />}
      {phase === 'ask' && (
        <>
          <p className="lesson-prompt">{t.drill.flashAsk}</p>
          <NumberPad onSubmit={submit} />
        </>
      )}
      {phase === 'answer' && (
        <>
          {/* Each card, its tag, and the count after it: the learner can find the card where their count went wrong. */}
          <div className="drill-review">
            {cards.map((c, i) => (
              <span key={i} className="drill-review-card" style={{ '--i': i } as CSSProperties}>
                <Card2D card={c} w={40} />
                <span className="num drill-review-tag" data-sign={hiLoTag(c.rank)}>
                  {signed(hiLoTag(c.rank))}
                </span>
                <span className="num drill-review-run" data-sign={Math.sign(runningCount(cards.slice(0, i + 1)))}>
                  {signed(runningCount(cards.slice(0, i + 1)))}
                </span>
              </span>
            ))}
          </div>
          <p className="drill-review-key muted">{t.drill.reviewKey}</p>
          <Verdict ok={guess === answer} title={guess === answer ? t.common.correct : fill(t.drill.wasCount, { x: signed(answer), y: signed(guess) })} />
          <button type="button" className="btn btn-primary btn-block" onClick={next} autoFocus>
            {round + 1 >= ROUNDS ? t.drill.seeResults : t.common.next}
          </button>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- countdown

function CountdownRunner({ onDone }: RunnerProps) {
  const t = useT();
  const deck = useMemo(() => countdownDeck(), []);
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<'deal' | 'ask' | 'answer'>('deal');
  const [guess, setGuess] = useState(0);
  const startedAt = useRef(0);
  const [elapsed, setElapsed] = useState(0);

  const flip = () => {
    if (phase !== 'deal') return;
    if (!startedAt.current) startedAt.current = performance.now();
    if (shown >= deck.cards.length) {
      setElapsed(performance.now() - startedAt.current);
      setPhase('ask');
      return;
    }
    setShown((n) => n + 1);
  };
  const flipRef = useRef(flip);
  flipRef.current = flip;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter') {
        if (phase !== 'deal') return;
        e.preventDefault();
        flipRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const visible = deck.cards.slice(0, shown).map((c, i) => ({ c, i })).slice(-3);
  const ok = guess === deck.answer;

  return (
    <div className="drill-run">
      <Progress at={shown} of={deck.cards.length} />
      {phase === 'deal' && (
        <>
          <button type="button" className="countdown-hit" onClick={flip} aria-label={t.drill.nextCard}>
            <Stage width={600} height={320} tilt={22} view={290} maxScale={1.15} className="visual-stage">
              <div className="visual-felt" />
              {visible.map(({ c, i }) => (
                <Card3D key={i} card={c} faceUp x={300} y={160} z={i * 0.5} rot={((i * 47) % 13) - 6} w={132} from={{ x: 300, y: 330, z: 40, rot: 0 }} speed={0.42} />
              ))}
            </Stage>
          </button>
          <p className="muted drill-hint">{shown === 0 ? t.drill.countdownStart : fill(t.drill.cardsLeft, { n: deck.cards.length - shown })}</p>
        </>
      )}
      {phase === 'ask' && (
        <>
          <p className="lesson-prompt">{t.drill.countdownAsk}</p>
          <NumberPad
            onSubmit={(v) => {
              setGuess(v);
              setPhase('answer');
            }}
          />
        </>
      )}
      {phase === 'answer' && (
        <>
          <div className="countdown-answer">
            <Card2D card={deck.missing} w={86} />
            <div className="stack" style={{ '--gap': '6px' } as CSSProperties}>
              <span className="muted">{t.drill.missingCard}</span>
              <Tally value={deck.answer} size="md" />
              <span className="pill">
                <TimerIcon />
                {fill(t.drill.seconds, { n: seconds(elapsed) })}
              </span>
            </div>
          </div>
          <Verdict ok={ok} title={ok ? t.common.correct : fill(t.drill.wasCount, { x: signed(deck.answer), y: signed(guess) })}>
            {t.drill.countdownExplain}
          </Verdict>
          <button type="button" className="btn btn-primary btn-block" onClick={() => onDone({ right: ok ? 1 : 0, total: 1, ms: elapsed })} autoFocus>
            {t.drill.seeResults}
          </button>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- generic question loop

interface Question<Q> {
  make: () => Q;
  view: (q: Q, answered: boolean) => ReactNode;
  /** Buttons or pad; call answer(ok, note) once. */
  input: (q: Q, answer: (ok: boolean, note?: string) => void, answered: boolean) => ReactNode;
}

function QuestionRunner<Q>({ onDone, rounds, spec }: RunnerProps & { rounds: number; spec: Question<Q> }) {
  const t = useT();
  const [i, setI] = useState(0);
  const [q, setQ] = useState(spec.make);
  const [result, setResult] = useState<{ ok: boolean; note?: string } | null>(null);
  const right = useRef(0);
  const clock = useClock();

  const answer = (ok: boolean, note?: string) => {
    if (result) return;
    if (ok) right.current++;
    setResult({ ok, note });
  };
  const next = () => {
    if (i + 1 >= rounds) {
      onDone({ right: right.current, total: rounds, ms: clock() });
      return;
    }
    setI(i + 1);
    setQ(spec.make());
    setResult(null);
  };

  // Keep the pace up: a right answer moves on by itself.
  useEffect(() => {
    if (!result?.ok) return;
    const id = setTimeout(next, reducedMotion() ? 500 : 750);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  return (
    <div className="drill-run">
      <Progress at={i + (result ? 1 : 0)} of={rounds} />
      <div key={i} className="drill-q">
        {spec.view(q, result !== null)}
        {spec.input(q, answer, result !== null)}
      </div>
      {result && (
        <>
          <Verdict ok={result.ok} title={result.ok ? t.common.correct : t.common.wrong}>
            {result.note}
          </Verdict>
          {!result.ok && (
            <button type="button" className="btn btn-primary btn-block" onClick={next} autoFocus>
              {i + 1 >= rounds ? t.drill.seeResults : t.common.next}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function ActionButtons({ q, answered, onPick }: { q: PlayQuestion; answered: boolean; onPick: (a: Action) => void }) {
  const t = useT();
  const [picked, setPicked] = useState<Action | null>(null);
  const can: Record<Action, boolean> = { H: true, S: true, D: q.options.canDouble, P: q.options.canSplit, R: q.options.canSurrender };
  return (
    <div className="lesson-actions">
      {ACTIONS.map((a) => (
        <button
          key={a}
          type="button"
          className="option option-center"
          data-state={!answered ? 'idle' : a === q.answer ? 'right' : a === picked ? 'wrong' : 'rest'}
          disabled={answered || !can[a]}
          onClick={() => {
            setPicked(a);
            onPick(a);
          }}
        >
          {t.actions[a]}
        </button>
      ))}
    </div>
  );
}

function usePlaySpec(kind: 'strategy' | 'index'): Question<PlayQuestion & { insurance?: boolean }> {
  const t = useT();
  const rules = useSettings((s) => s.rules);
  const describe = (q: PlayQuestion) => {
    const v = handValue(q.player);
    return v.soft ? fill(t.table.soft, { n: v.total }) : String(v.total);
  };
  return {
    make: () => (kind === 'strategy' ? strategyQuestion(rules) : indexQuestion(rules)),
    view: (q) => <HandScene player={q.player.map(cardCode)} dealer={[cardCode(q.up), '2C']} hole tc={q.tc} />,
    input: (q, answer, answered) => {
      if (q.insurance) {
        const take = (q.tc ?? 0) >= 3;
        return (
          <div className="choice-bar">
            <p className="choice-ask">{t.drill.insuranceAsk}</p>
            <div className="choice-buttons">
              {[false, true].map((yes) => (
                <button key={String(yes)} type="button" className="option option-center" disabled={answered} onClick={() => answer(yes === take, fill(t.table.coach.insIndex, { tc: signed(q.tc ?? 0) }))}>
                  {yes ? t.table.insuranceYes : t.table.insuranceNo}
                </button>
              ))}
            </div>
          </div>
        );
      }
      const where = { hand: describe(q), up: q.up.rank === 'A' ? t.table.ace : q.up.rank, play: t.actions[q.answer], tc: signed(q.tc ?? 0) };
      return (
        <ActionButtons
          q={q}
          answered={answered}
          onPick={(a) => answer(a === q.answer, kind === 'index' && q.answer !== q.basic ? fill(t.table.coach.index, where) : fill(t.table.coach.spot, where))}
        />
      );
    },
  };
}

// ---------------------------------------------------------------- shell

export function Drill({ id }: { id: string }) {
  const t = useT();
  const drillId = DRILL_IDS.includes(id as DrillId) ? (id as DrillId) : null;
  const record = useProgress((s) => (drillId ? s.drills[drillId] : undefined));
  const recordDrill = useProgress((s) => s.recordDrill);
  const [phase, setPhase] = useState<'intro' | 'run' | 'done'>('intro');
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [length, setLength] = useState(12);
  const [tags, setTags] = useState(true);
  const body = useRef<HTMLDivElement>(null);
  const strategySpec = usePlaySpec('strategy');
  const indexSpec = usePlaySpec('index');

  useEffect(() => {
    if (!drillId) go('/train', true);
  }, [drillId]);

  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from(body.current!.children, { opacity: 0, y: 14, duration: 0.36, ease: 'ui', stagger: 0.05, clearProps: 'opacity,transform' });
    },
    { dependencies: [phase, run], scope: body },
  );

  if (!drillId) return null;
  const text = t.train.drills[drillId];

  const finish = (r: Result) => {
    const accuracy = percent(r.right, r.total);
    const timed = drillId === 'countdown' || drillId === 'tag';
    recordDrill(drillId, accuracy, timed ? r.ms : undefined);
    setResult(r);
    setPhase('done');
    if (accuracy === 100) {
      setTimeout(() => burst(window.innerWidth / 2, window.innerHeight * 0.35, { count: 44 }), 700);
      setTimeout(() => celebrate('confetti'), 500);
    }
  };
  const start = () => {
    setRun((n) => n + 1);
    setPhase('run');
  };

  const runner = () => {
    switch (drillId) {
      case 'tag':
        return <TagRunner onDone={finish} />;
      case 'flash':
        return <FlashRunner onDone={finish} speed={speed} length={length} tags={tags} />;
      case 'countdown':
        return <CountdownRunner onDone={finish} />;
      case 'strategy':
        return <QuestionRunner onDone={finish} rounds={20} spec={strategySpec} />;
      case 'index':
        return <QuestionRunner onDone={finish} rounds={15} spec={indexSpec} />;
      case 'true':
        return (
          <QuestionRunner
            onDone={finish}
            rounds={10}
            spec={{
              make: () => trueQuestion(),
              view: (q) => (
                <div className="true-setup">
                  <div className="true-item">
                    <span className="muted">{t.common.runningCount}</span>
                    <Tally value={q.rc} size="md" />
                  </div>
                  <TrayView decks={q.decks} dealt={q.dealt} large />
                </div>
              ),
              input: (q, answer, answered) =>
                answered ? (
                  <div className="lesson-tally">
                    <Tally value={q.answer} size="lg" label={t.common.trueCount} />
                  </div>
                ) : (
                  <>
                    <p className="lesson-prompt">{t.drill.trueAsk}</p>
                    <NumberPad onSubmit={(v) => answer(v === q.answer, fill(t.drill.trueExplain, { rc: signed(q.rc), d: q.decksLeft, tc: signed(q.answer) }))} />
                  </>
                ),
            }}
          />
        );
      case 'bet':
        return (
          <QuestionRunner
            onDone={finish}
            rounds={12}
            spec={{
              make: () => betQuestion(),
              view: (q) => (
                <div className="lesson-tally">
                  <span className="muted">{t.common.trueCount}</span>
                  <Tally value={q.tc} size="lg" />
                </div>
              ),
              input: (q, answer, answered) => (
                <>
                  <p className="lesson-prompt">{t.drill.betAsk}</p>
                  <div className="unit-buttons">
                    {UNITS.map((u) => (
                      <button key={u} type="button" className="option option-center" data-state={answered && u === q.answer ? 'right' : 'idle'} disabled={answered} onClick={() => answer(u === q.answer, fill(t.drill.betExplain, { tc: signed(q.tc), n: q.answer }))}>
                        <span className="num">{u}</span>
                      </button>
                    ))}
                  </div>
                </>
              ),
            }}
          />
        );
    }
  };

  const accuracy = result ? percent(result.right, result.total) : 0;
  return (
    <div className="lesson drill">
      <header className="lesson-head">
        <a className="icon-btn" href={href('/train')} aria-label={t.common.close}>
          <XIcon />
        </a>
        <h1 className="drill-name">{text.name}</h1>
      </header>

      <div className="lesson-body" ref={body} key={`${phase}-${run}`}>
        {phase === 'intro' && (
          <>
            <div className="drill-intro">
              <h2>{text.name}</h2>
              <p>{text.body}</p>
              {record && (
                <p className="drill-record">
                  <span className="pill">{fill(t.drill.best, { n: record.best })}</span>
                  {record.bestMs !== undefined && (
                    <span className="pill">
                      <TimerIcon />
                      {fill(t.drill.seconds, { n: seconds(record.bestMs) })}
                    </span>
                  )}
                  <span className="pill">{fill(t.drill.plays, { n: record.plays })}</span>
                </p>
              )}
            </div>
            {drillId === 'flash' && (
              <div className="stack">
                <div className="field">
                  <span className="field-label">{t.drill.speed}</span>
                  <Seg<Speed>
                    label={t.drill.speed}
                    value={speed}
                    onChange={setSpeed}
                    options={(['slow', 'normal', 'fast'] as Speed[]).map((s) => ({ value: s, label: t.drill.speeds[s] }))}
                  />
                </div>
                <div className="field">
                  <span className="field-label">{t.drill.length}</span>
                  <Seg<number> label={t.drill.length} value={length} onChange={setLength} options={[8, 12, 20].map((n) => ({ value: n, label: fill(t.drill.cards, { n }) }))} />
                </div>
                <div className="field">
                  <span className="field-label">{t.drill.tags}</span>
                  <Seg<boolean>
                    label={t.drill.tags}
                    value={tags}
                    onChange={setTags}
                    options={[
                      { value: true, label: t.common.on },
                      { value: false, label: t.common.off },
                    ]}
                  />
                  <span className="field-hint">{t.drill.tagsHint}</span>
                </div>
              </div>
            )}
          </>
        )}
        {phase === 'run' && <div key={run}>{runner()}</div>}
        {phase === 'done' && result && (
          <div className="drill-done">
            {accuracy >= 90 && <LottieOnce name="trophy" className="done-trophy" />}
            <span className="muted">{t.drill.score}</span>
            <p className="drill-score num" data-tone={accuracy >= 90 ? 'pos' : accuracy >= 60 ? 'flat' : 'neg'}>
              <Scramble text={String(accuracy)} />%
            </p>
            <p className="drill-sub">
              {fill(t.drill.rightOf, { a: result.right, b: result.total })}
              {(drillId === 'countdown' || drillId === 'tag') && <> &middot; {fill(t.drill.seconds, { n: seconds(result.ms) })}</>}
            </p>
            <p className="drill-coach">{accuracy === 100 ? t.drill.perfect : accuracy >= 80 ? t.drill.good : t.drill.keepGoing}</p>
          </div>
        )}
      </div>

      <footer className="lesson-foot">
        {phase === 'intro' && (
          <button type="button" className="btn btn-primary btn-block" onClick={start}>
            <PlayIcon weight="fill" />
            {t.drill.start}
          </button>
        )}
        {phase === 'done' && (
          <div className="choice-buttons">
            <a className="btn btn-quiet" href={href('/train')}>
              {t.drill.allDrills}
            </a>
            <button type="button" className="btn btn-primary" onClick={start}>
              <ArrowCounterClockwiseIcon weight="bold" />
              {t.drill.again}
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
