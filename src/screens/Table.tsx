import {
  ArrowCounterClockwiseIcon,
  ArrowsSplitIcon,
  EyeIcon,
  EyeSlashIcon,
  FlagIcon,
  GearSixIcon,
  GridFourIcon,
  HandPalmIcon,
  PlusIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
} from '@phosphor-icons/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { betUnits, estimateDecksLeft, hiLoTag, trueCount, trueCountExact } from '../engine/counting';
import { bestPlay, shouldInsure, type Deviation } from '../engine/deviations';
import {
  act,
  cardsRemaining,
  clearTable,
  deal,
  dealerStep,
  insuranceCost,
  insure,
  newGame,
  options,
  shuffleShoe,
  type GameState,
  type Outcome,
  type PlayerHand,
  type TableCard,
} from '../engine/game';
import { handValue } from '../engine/hand';
import { basicStrategy, type Action } from '../engine/strategy';
import { useT } from '../i18n';
import { fill, money, percent, signed, signedMoney } from '../lib/format';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { START_BANKROLL, useProgress } from '../state/progress';
import { helpLevel, SPEED_FACTOR, useSettings, type HelpLevel } from '../state/settings';
import { burst, useDrawIn } from '../fx/effects';
import { sfx } from '../fx/sound';
import { celebrate } from '../fx/lottie';
import { Box3D } from '../ui/Box3D';
import { Card3D } from '../ui/Card3D';
import { CardBack } from '../ui/CardFace';
import { NumberPad, Sheet, Verdict } from '../ui/kit';
import { CountMark, CountPanel, decksText } from '../ui/CountMark';
import { Chip, ChipStack3D, Tally, toChips } from '../ui/pieces';
import { Stage } from '../ui/Stage';
import { webglAvailable } from '../table3d/support';
import type { Pin, Sign, TableApi } from '../table3d/Table3D';
import type { CardSpec, Fate, SceneSpec, StackSpec } from '../table3d/world';
import { ChartSheet } from './Chart';
import { TableSettings } from './TableSettings';

// The live 3D table is its own chunk: three.js loads only when the table is opened.
const Table3D = lazy(() => import('../table3d/Table3D'));
let canWebGL: boolean | undefined;

const W = 640;
const H = 660;
const VIEW = 560;
const TILT = 32;
const SHOE = { x: 562, y: 92 };
const TRAY = { x: 78, y: 92 };
const DEALER_Y = 164;
const HAND_Y = 452;
const BET_Y = 596;
const STAGGER = 0.2;
const TRAVEL = 0.62;
const RACK = [25, 100, 500] as const;

const HAND_X: Record<number, number[]> = {
  1: [320],
  2: [204, 436],
  3: [124, 320, 516],
  4: [90, 243, 397, 550],
};
const HAND_W: Record<number, number> = { 1: 112, 2: 100, 3: 84, 4: 72 };

function playerSlot(cx: number, w: number, i: number, n: number, sideways: boolean) {
  const dx = w * 0.3;
  const dy = w * 0.2;
  const x = cx + (i - (n - 1) / 2) * dx;
  const y = HAND_Y - i * dy + ((n - 1) * dy) / 2;
  // A doubled card is laid across the hand, the way dealers mark a double.
  return sideways ? { x: cx, y: y - w * 0.42, rot: 90 } : { x, y, rot: 0 };
}

function dealerSlot(i: number, n: number) {
  const w = 100;
  return { x: 320 + (i - (n - 1) / 2) * w * 0.74, y: DEALER_Y, w };
}

interface Feedback {
  ok: boolean;
  text: string;
  detail?: string;
}

interface CheckState {
  stage: 'rc' | 'rc-done' | 'tc' | 'tc-done';
  rcGuess?: number;
  tcGuess?: number;
  beforeShuffle: boolean;
  /** The automatic help level moved after this check: 1 is less help, -1 more. */
  step?: -1 | 0 | 1;
  level?: HelpLevel;
}

/** A count tag held to one card. */
interface Mark {
  id: number;
  x: number;
  y: number;
  z: number;
  value: number;
  /** Seconds until the card has landed or turned over. */
  at: number;
}

/**
 * Tags sit just above each card's top-left corner. In a fanned hand the next card is
 * laid up and to the right, so that corner is the one part of every card left uncovered,
 * and the tag never hides the rank in the corner.
 */
function markSpot(x: number, y: number, w: number, rot: number) {
  const halfW = rot === 90 ? w * 0.7 : w * 0.5;
  const halfH = rot === 90 ? w * 0.5 : w * 0.7;
  return { x: x - halfW + w * 0.15, y: y - halfH - 13 };
}

interface Session {
  hands: number;
  plays: number;
  right: number;
  checks: number;
  checksRight: number;
  net: number;
}

/** Each play has its own coin: the colour and glyph a player learns to hit without reading. */
const ACTION_GLYPH: Record<Action, ReactNode> = {
  H: <PlusIcon weight="bold" />,
  S: <HandPalmIcon weight="fill" />,
  D: <span className="action-glyph">2×</span>,
  P: <ArrowsSplitIcon weight="bold" />,
  R: <FlagIcon weight="fill" />,
};
const ACTION_ORDER: Action[] = ['R', 'D', 'H', 'S', 'P'];

const OUTCOME_TONE: Record<Outcome, 'pos' | 'neg' | 'flat'> = {
  blackjack: 'pos',
  win: 'pos',
  push: 'flat',
  lose: 'neg',
  bust: 'neg',
  surrender: 'neg',
};

/** A small sign standing upright on the felt, facing the camera. */
function Billboard({ x, y, tone = 'flat', children }: { x: number; y: number; tone?: 'pos' | 'neg' | 'flat' | 'quiet'; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from(ref.current!.firstElementChild, { scale: 0.86, opacity: 0, y: 8, duration: 0.24, ease: 'ui' });
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className="billboard" style={{ left: x, top: y }}>
      <span className="billboard-face" data-tone={tone}>
        {children}
      </span>
    </div>
  );
}

/*
  The padded rail around the player side of the table: the lower half of an
  ellipse, built from stacked layers so it has real height on the tilted stage.
*/
const RAIL = { cx: 320, cy: 300, rx: 432, ry: 362, width: 44 };
const railArc = (grow: number, sweep: 0 | 1, from: 'left' | 'right') => {
  const rx = RAIL.rx + grow;
  const ry = RAIL.ry + grow;
  const l = RAIL.cx - rx;
  const r = RAIL.cx + rx;
  return from === 'left' ? `M ${l} ${RAIL.cy} A ${rx} ${ry} 0 0 ${sweep} ${r} ${RAIL.cy}` : `L ${r} ${RAIL.cy} A ${rx} ${ry} 0 0 ${sweep} ${l} ${RAIL.cy}`;
};
const RAIL_BAND = `${railArc(RAIL.width, 0, 'left')} ${railArc(0, 1, 'right')} Z`;
// Above the curve the rail runs straight up the sides, so the table reads as one U-shaped piece.
const SIDE_TOP = -620;
const railSide = (x0: number, x1: number) => `M ${x0} ${SIDE_TOP} L ${x1} ${SIDE_TOP} L ${x1} ${RAIL.cy} L ${x0} ${RAIL.cy} Z`;
const RAIL_L = RAIL.cx - RAIL.rx - RAIL.width;
const RAIL_R = RAIL.cx + RAIL.rx + RAIL.width;
const RAIL_SIDES = `${railSide(RAIL_L, RAIL.cx - RAIL.rx)} ${railSide(RAIL.cx + RAIL.rx, RAIL_R)}`;
const OUTSIDE = `M -700 ${SIDE_TOP} L ${RAIL_L} ${SIDE_TOP} L ${RAIL_L} ${RAIL.cy} L -700 ${RAIL.cy} Z M ${RAIL_R} ${SIDE_TOP} L 1340 ${SIDE_TOP} L 1340 ${RAIL.cy} L ${RAIL_R} ${RAIL.cy} Z M -700 ${RAIL.cy} L ${RAIL.cx - RAIL.rx - RAIL.width} ${RAIL.cy} A ${RAIL.rx + RAIL.width} ${RAIL.ry + RAIL.width} 0 0 0 ${RAIL.cx + RAIL.rx + RAIL.width} ${RAIL.cy} L 1340 ${RAIL.cy} L 1340 1400 L -700 1400 Z`;

function TableRail() {
  return (
    <>
      <svg className="rail rail-floor" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <path d={OUTSIDE} />
      </svg>
      {[2, 6, 10].map((z) => (
        <svg key={z} className="rail rail-side" viewBox={`0 0 ${W} ${H}`} style={{ transform: `translateZ(${z}px)` }} aria-hidden="true">
          <path d={`${RAIL_BAND} ${RAIL_SIDES}`} />
        </svg>
      ))}
      {/* Padded leather and a lacquered chip rail, path-traced in Blender (tools/blender/table.py). */}
      <img className="rail-top" src={`${import.meta.env.BASE_URL}tex/rail.webp`} alt="" decoding="async" draggable={false} />
    </>
  );
}

/** The dealer's chip rack: lacquered wood and clay chips on edge, rendered in Blender (tools/blender/props.py). */
function ChipRack() {
  return <Box3D x={320} y={36} w={250} d={48} h={12} className="rack" top={<div className="rack-img" />} />;
}

// The insurance band: a quadratic arc from rail to rail, passing under the player's cards.
const bandArc = (dy: number) => `M 40 ${380 + dy} Q 320 ${560 + dy} 600 ${380 + dy}`;

function FeltPrint({ hands, h17, bjPays }: { hands: number; h17: boolean; bjPays: number }) {
  const circles = HAND_X[Math.max(1, hands)];
  const r = hands >= 3 ? 30 : 38;
  const ref = useDrawIn('.felt-ring, .felt-line');
  return (
    <svg ref={ref as React.Ref<SVGSVGElement>} className="felt-print" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <path id="arc-pays" d="M 92 368 Q 320 280 548 368" />
        <path id="arc-rule" d="M 124 398 Q 320 316 516 398" />
        <path id="arc-ins" d={bandArc(4)} />
        {/* Gold foil: the sheen runs across the table, so the print catches the lamp unevenly. */}
        <linearGradient id="foil" gradientUnits="userSpaceOnUse" x1="0" y1="260" x2="640" y2="620">
          <stop offset="0" stopColor="#8c6b2c" />
          <stop offset="0.28" stopColor="#e9d08c" />
          <stop offset="0.46" stopColor="#a8833a" />
          <stop offset="0.62" stopColor="#f4e3a8" />
          <stop offset="0.82" stopColor="#9a7733" />
          <stop offset="1" stopColor="#d8bb72" />
        </linearGradient>
        {/* Worn print: fine noise eats a little of the ink, the way felt wears under hands and chips. */}
        <filter id="worn" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n" />
          <feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.05" result="keep" />
          <feComposite in="SourceGraphic" in2="keep" operator="in" />
        </filter>
      </defs>
      <g filter="url(#worn)">
        <text className="felt-text felt-text-lg" fill="url(#foil)">
          <textPath href="#arc-pays" startOffset="50%" textAnchor="middle">
            {bjPays === 1.5 ? 'BLACKJACK PAYS 3 TO 2' : 'BLACKJACK PAYS 6 TO 5'}
          </textPath>
        </text>
        <text className="felt-text" fill="url(#foil)">
          <textPath href="#arc-rule" startOffset="50%" textAnchor="middle">
            {h17 ? 'DEALER MUST HIT SOFT 17' : 'DEALER MUST STAND ON ALL 17s'}
          </textPath>
        </text>
        <path className="felt-line" d={bandArc(-13)} stroke="url(#foil)" />
        <path className="felt-line" d={bandArc(13)} stroke="url(#foil)" />
        {['21%', '79%'].map((at) => (
          <text key={at} className="felt-text felt-text-sm" fill="url(#foil)">
            <textPath href="#arc-ins" startOffset={at} textAnchor="middle">
              INSURANCE PAYS 2 TO 1
            </textPath>
          </text>
        ))}
        {circles.map((cx) => (
          <circle key={cx} className="felt-ring" cx={cx} cy={BET_Y} r={r} stroke="url(#foil)" />
        ))}
      </g>
    </svg>
  );
}

export function Table() {
  const t = useT();
  const rules = useSettings((s) => s.rules);
  const trainer = useSettings((s) => s.trainer);
  const progress = useProgress;
  const f = SPEED_FACTOR[trainer.speed];

  const [game, setGame] = useState<GameState>(() => newGame(rules, { bankroll: progress.getState().bankroll }));
  const [bet, setBet] = useState<number[]>([]);
  const lastBet = useRef<number[]>([]);
  const [locked, setLocked] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [check, setCheck] = useState<CheckState | null>(null);
  const [peek, setPeek] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [session, setSession] = useState<Session>({ hands: 0, plays: 0, right: 0, checks: 0, checksRight: 0, net: 0 });
  const level = useSettings(helpLevel);
  const scoreCheck = useSettings((s) => s.scoreCheck);
  const showTags = level === 'full' || level === 'tags';
  const flyTags = level === 'full';
  // Cards whose tag has reached the meter. Until it arrives, the meter leaves that card out.
  const [counted, setCounted] = useState<ReadonlySet<number>>(() => new Set());
  const markCounted = useCallback((id: number) => setCounted((had) => (had.has(id) ? had : new Set(had).add(id))), []);

  const plane = useRef<HTMLDivElement>(null);
  const table3d = useSettings((s) => s.table3d);
  const [failed3d, setFailed3d] = useState(false);
  if (canWebGL === undefined) canWebGL = webglAvailable();
  const use3D = table3d && canWebGL && !failed3d;
  const api = useRef<TableApi | null>(null);
  // Room for the header, status line, controls and, on phones, the tab bar.
  const wide = typeof window !== 'undefined' && window.innerWidth >= 900;
  const stageReserve = (wide ? 318 : 280) + (level === 'full' && !wide ? 54 : 0);
  const sound = useSettings((s) => s.sound);
  const setSound = useSettings((s) => s.setSound);
  const lockTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const peekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const recorded = useRef(0);
  const sinceCheck = useRef(0);
  const rulesRef = useRef(rules);

  const left = cardsRemaining(game);
  const tcNow = trueCount(game.runningCount, left);
  const upCards = [...game.dealer, ...game.hands.flatMap((h) => h.cards)].filter((c) => c.faceUp);
  const pending = flyTags ? upCards.reduce((sum, c) => (counted.has(c.id) ? sum : sum + hiLoTag(c.rank)), 0) : 0;
  const shownRc = game.runningCount - pending;
  const shownTc = trueCount(shownRc, left);
  const decksLeft = estimateDecksLeft(left);
  const betTotal = bet.reduce((a, b) => a + b, 0);
  const opts = options(game);
  const modal = settingsOpen || chartOpen || check !== null;

  // A change of rules means a different game: start a fresh shoe.
  useEffect(() => {
    if (rulesRef.current === rules) return;
    rulesRef.current = rules;
    setGame(newGame(rules, { bankroll: progress.getState().bankroll }));
    setBet([]);
    setFeedback(null);
    setCounted(new Set());
    sinceCheck.current = 0;
  }, [rules, progress]);

  useEffect(() => () => {
    clearTimeout(lockTimer.current);
    clearTimeout(peekTimer.current);
  }, []);

  const lockFor = (ms: number) => {
    setLocked(true);
    clearTimeout(lockTimer.current);
    lockTimer.current = setTimeout(() => setLocked(false), reducedMotion() ? 120 : ms);
  };

  /** Move to a new state and hold input until its cards have landed. */
  const apply = (next: GameState, prev: GameState = game) => {
    const fresh = [...next.dealer, ...next.hands.flatMap((h) => h.cards)].filter((c) => c.id >= next.batchStart).length;
    const flipped = prev.dealer[1] && !prev.dealer[1].faceUp && next.dealer[1]?.faceUp && fresh === 0;
    setGame(next);
    if (fresh > 0) lockFor(((fresh - 1) * STAGGER + TRAVEL) * f * 1000 + 90);
    else if (flipped) lockFor(560 * f);
  };

  // The dealer plays one visible step at a time.
  useEffect(() => {
    if (game.phase !== 'dealer' || locked) return;
    const id = setTimeout(() => apply(dealerStep(game)), 340 * f);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, locked]);

  // Book-keeping once a round is settled and the cards have stopped moving.
  useEffect(() => {
    if (game.phase !== 'settled' || locked || recorded.current === game.round) return;
    recorded.current = game.round;
    progress.getState().recordRound(game.lastNet, game.bankroll);
    // A natural deserves a fuss: chips fly out of the winning hand.
    if (game.hands.some((h) => h.outcome === 'blackjack')) {
      sfx.blackjack();
      const sign = plane.current?.querySelector('.billboard-face[data-tone="pos"]')?.getBoundingClientRect();
      if (sign) {
        burst(sign.left + sign.width / 2, sign.top + sign.height / 2, { count: 34 });
        celebrate('coins', { x: sign.left + sign.width / 2, y: sign.top, size: 340 });
      }
      celebrate('confetti');
    } else if (game.lastNet > 0) {
      sfx.win();
      const sign = plane.current?.querySelector('.billboard-face[data-tone="pos"]')?.getBoundingClientRect();
      if (sign) {
        burst(sign.left + sign.width / 2, sign.top + sign.height / 2, { count: 10, power: 0.6 });
        celebrate('coins', { x: sign.left + sign.width / 2, y: sign.top, size: 240 });
      }
    } else if (game.lastNet < 0) {
      sfx.lose();
    }
    setSession((s) => ({ ...s, hands: s.hands + 1, net: s.net + game.lastNet }));
    sinceCheck.current++;
    const due =
      trainer.countCheck === 'round' ||
      (trainer.countCheck === 'three' && sinceCheck.current >= 3) ||
      (trainer.countCheck !== 'off' && game.needsShuffle);
    if (due) {
      sinceCheck.current = 0;
      const id = setTimeout(() => setCheck({ stage: 'rc', beforeShuffle: game.needsShuffle }), 700);
      return () => clearTimeout(id);
    }
  }, [game, locked, trainer.countCheck, progress]);

  const fresh = useMemo(() => {
    const ids = [...game.dealer, ...game.hands.flatMap((h) => h.cards)]
      .filter((c) => c.id >= game.batchStart)
      .map((c) => c.id)
      .sort((a, b) => a - b);
    return new Map(ids.map((id, i) => [id, i]));
  }, [game]);
  const delayOf = (c: TableCard) => (fresh.get(c.id) ?? 0) * STAGGER * f;

  const { contextSafe } = useGSAP({ scope: plane });

  const finishClear = (settled: GameState) => {
    const next = clearTable(settled);
    setClearing(false);
    setCounted(new Set());
    const again = lastBet.current.reduce((a, b) => a + b, 0);
    setBet(again > 0 && again <= next.bankroll ? lastBet.current : []);
    if (!next.needsShuffle) {
      setGame(next);
      return;
    }
    setGame(next);
    setShuffling(true);
    setTimeout(
      () => {
        setGame((g) => shuffleShoe(g));
        setShuffling(false);
        sinceCheck.current = 0;
      },
      reducedMotion() ? 500 : 1500,
    );
  };

  /** Sweep the finished round into the discard tray, then open betting. */
  const clearRound = contextSafe(() => {
    if (clearing || game.phase !== 'settled') return;
    setClearing(true);
    setFeedback(null);
    const settled = game;
    if (use3D) {
      if (api.current) void api.current.sweep(f).then(() => finishClear(settled));
      else setTimeout(() => finishClear(settled), 140);
      return;
    }
    const cards = gsap.utils.toArray<HTMLElement>('[data-card]', plane.current);
    if (!cards.length || reducedMotion()) {
      setTimeout(() => finishClear(settled), 140);
      return;
    }
    const lift = settled.pos * 0.27 + 10;
    const tl = gsap.timeline({ onComplete: () => finishClear(settled) });
    cards.forEach((el, i) => {
      const at = i * 0.035 * f;
      tl.to(el, { x: TRAY.x, y: TRAY.y, duration: 0.44 * f, ease: 'power2.inOut' }, at)
        .to(el.querySelector('.c3-body'), { rotationY: 180, rotationZ: 0, z: lift, duration: 0.44 * f, ease: 'power2.inOut' }, at)
        .to(el.querySelector('.c3-shadow'), { opacity: 0, duration: 0.18 }, at);
    });
  });

  const addChip = (v: number) => {
    if (game.phase !== 'bet' || shuffling) return;
    if (betTotal + v > Math.min(rules.maxBet, game.bankroll)) return;
    setBet((b) => [...b, v]);
  };

  const startRound = () => {
    if (game.phase !== 'bet' || shuffling || locked || betTotal < rules.minBet) return;
    lastBet.current = bet;
    const tcBefore = trueCount(game.runningCount, left);
    const next = deal(game, betTotal);
    if (next === game) return;
    if (trainer.coach === 'index') {
      const want = betUnits(tcBefore) * rules.minBet;
      setFeedback(
        betTotal === want
          ? null
          : {
              ok: false,
              text: fill(t.table.coach.betNote, { tc: signed(tcBefore), units: betUnits(tcBefore), amount: money(want) }),
            },
      );
    } else {
      setFeedback(null);
    }
    apply(next);
  };

  const describe = (hand: PlayerHand): string => {
    const v = handValue(hand.cards);
    return v.soft ? fill(t.table.soft, { n: v.total }) : String(v.total);
  };

  const upLabel = (g: GameState) => (g.dealer[0].rank === 'A' ? t.table.ace : g.dealer[0].rank);

  const play = (a: Action) => {
    if (locked || modal || game.phase !== 'player') return;
    if ((a === 'D' && !opts.canDouble) || (a === 'P' && !opts.canSplit) || (a === 'R' && !opts.canSurrender)) return;
    const hand = game.hands[game.active];
    if (trainer.coach !== 'off') {
      const up = game.dealer[0].rank;
      const book = basicStrategy(hand.cards, up, rules, opts);
      const best: { action: Action; deviation?: Deviation } =
        trainer.coach === 'index' ? bestPlay(hand.cards, up, rules, opts, tcNow) : { action: book };
      const ok = best.action === a;
      progress.getState().recordDecision(ok);
      setSession((s) => ({ ...s, plays: s.plays + 1, right: s.right + (ok ? 1 : 0) }));
      const where = { hand: describe(hand), up: upLabel(game), play: t.actions[best.action], tc: signed(tcNow) };
      setFeedback({
        ok,
        text: fill(ok ? t.table.coach.right : t.table.coach.wrong, where),
        detail: best.deviation
          ? fill(t.table.coach.index, where)
          : ok
            ? undefined
            : fill(t.table.coach.spot, where),
      });
    }
    apply(act(game, a));
  };

  const decideInsurance = (take: boolean) => {
    if (locked || game.phase !== 'insurance') return;
    if (trainer.coach !== 'off') {
      const right = trainer.coach === 'index' ? shouldInsure(tcNow) : false;
      const ok = right === take;
      progress.getState().recordDecision(ok);
      setSession((s) => ({ ...s, plays: s.plays + 1, right: s.right + (ok ? 1 : 0) }));
      setFeedback({
        ok,
        text: right ? t.table.coach.insTake : t.table.coach.insSkip,
        detail: trainer.coach === 'index' ? fill(t.table.coach.insIndex, { tc: signed(tcNow) }) : undefined,
      });
    }
    apply(insure(game, take));
  };

  const rebuy = () => {
    progress.getState().rebuy();
    setGame((g) => ({ ...g, bankroll: START_BANKROLL }));
  };

  const showCount = () => {
    setPeek(true);
    clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeek(false), 2600);
  };

  // Keyboard: the same keys a table-games player would expect.
  const keys = useRef({ play, startRound, clearRound, addChip, decideInsurance });
  keys.current = { play, startRound, clearRound, addChip, decideInsurance };
  const phaseRef = useRef({ phase: game.phase, modal });
  phaseRef.current = { phase: game.phase, modal };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current.modal || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const phase = phaseRef.current.phase;
      const map: Record<string, Action> = { h: 'H', s: 'S', d: 'D', p: 'P', r: 'R' };
      if (phase === 'player' && map[k]) keys.current.play(map[k]);
      else if (phase === 'insurance' && (k === 'y' || k === 'n')) keys.current.decideInsurance(k === 'y');
      else if (phase === 'bet' && ['1', '2', '3'].includes(k)) keys.current.addChip(RACK[Number(k) - 1]);
      else if (k === ' ' || k === 'enter') {
        if ((e.target as HTMLElement).closest('button, a, input')) return;
        if (phase === 'bet') keys.current.startRound();
        else if (phase === 'settled') keys.current.clearRound();
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- Count check ----
  const exactTc = Math.floor(trueCountExact(game.runningCount, left));
  const submitCheck = (value: number) => {
    if (!check) return;
    if (check.stage === 'rc') {
      const ok = value === game.runningCount;
      let step: CheckState['step'] = 0;
      if (!trainer.askTrue) {
        progress.getState().recordCountCheck(ok);
        setSession((s) => ({ ...s, checks: s.checks + 1, checksRight: s.checksRight + (ok ? 1 : 0) }));
        step = scoreCheck(ok);
      }
      setCheck({ ...check, stage: 'rc-done', rcGuess: value, step, level: helpLevel(useSettings.getState()) });
    } else if (check.stage === 'tc') {
      const ok = (value === tcNow || value === exactTc) && check.rcGuess === game.runningCount;
      progress.getState().recordCountCheck(ok);
      setSession((s) => ({ ...s, checks: s.checks + 1, checksRight: s.checksRight + (ok ? 1 : 0) }));
      const step = scoreCheck(ok);
      setCheck({ ...check, stage: 'tc-done', tcGuess: value, step, level: helpLevel(useSettings.getState()) });
    }
  };
  const advanceCheck = () => {
    if (check?.stage === 'rc-done' && trainer.askTrue) setCheck({ ...check, stage: 'tc' });
    else setCheck(null);
  };

  // ---- Render ----
  const n = Math.max(1, game.hands.length);
  const xs = HAND_X[n];
  const w = HAND_W[n];
  const chipSize = n >= 3 ? 38 : 46;
  const settled = game.phase === 'settled';
  const dealerShown = game.dealer.filter((c) => c.faceUp);
  const panelLabels = { rc: t.common.runningCount, tc: t.common.trueCount, decks: t.common.decksLeft };
  const countPanel = (floating: boolean) => (
    <CountPanel rc={shownRc} tc={shownTc} decksLeft={decksLeft} decks={rules.decks} labels={panelLabels} masked={check !== null} floating={floating} />
  );
  const broke = game.phase === 'bet' && game.bankroll < rules.minBet && betTotal === 0;
  const trayHeight = shuffling ? 0 : game.pos * 0.27;

  const net = game.lastNet;
  const netText =
    net > 0 ? fill(t.table.net.win, { x: money(net) }) : net < 0 ? fill(t.table.net.lose, { x: money(-net) }) : t.table.net.push;

  // ---- Count tags on the cards, and how many decks sit in the shoe and the tray ----
  const marks: Mark[] = [];
  if (showTags && !clearing && !shuffling) {
    const landAt = (c: TableCard) => (fresh.has(c.id) ? delayOf(c) + TRAVEL * f + 0.08 : 0.5 * f);
    game.dealer.forEach((c, i) => {
      if (!c.faceUp) return;
      const slot = dealerSlot(i, game.dealer.length);
      marks.push({ id: c.id, ...markSpot(slot.x, slot.y, slot.w, 0), z: i, value: hiLoTag(c.rank), at: landAt(c) });
    });
    game.hands.forEach((hand, hi) =>
      hand.cards.forEach((c, i) => {
        if (!c.faceUp) return;
        const side = hand.doubled && i === hand.cards.length - 1 && hand.cards.length === 3;
        const slot = playerSlot(xs[hi], w, i, hand.cards.length, side);
        marks.push({ id: c.id, ...markSpot(slot.x, slot.y, w, slot.rot), z: i, value: hiLoTag(c.rank), at: landAt(c) });
      }),
    );
  }
  const markSize = n >= 4 ? 11 : n === 3 ? 12 : 14;
  const markNode = (m: Mark) => (
    <CountMark value={m.value} at={m.at} fly={flyTags && !counted.has(m.id)} scope=".table-page" size={markSize} onCounted={() => markCounted(m.id)} />
  );
  const deckPins: { key: string; x: number; y: number; text: string }[] =
    level === 'full' && !shuffling
      ? [
          { key: 'tray', x: TRAY.x + 22, y: TRAY.y + 96, text: fill(t.table.pinTray, { n: decksText(Math.max(0, rules.decks - decksLeft)) }) },
          { key: 'shoe', x: SHOE.x - 22, y: SHOE.y + 104, text: fill(t.table.pinShoe, { n: decksText(decksLeft) }) },
        ]
      : [];
  const pins: Pin[] = [
    ...marks.map((m) => ({ key: `m${m.id}`, x: m.x, y: m.y, h: 3 + m.z, node: markNode(m) })),
    ...deckPins.map((p) => ({ key: p.key, x: p.x, y: p.y, h: 2, node: <span className="deck-pin">{p.text}</span> })),
  ];

  // ---- The same layout, described for the 3D table ----
  const scene = useMemo((): { spec: SceneSpec; signs: Sign[] } | null => {
    if (!use3D) return null;
    const cards: CardSpec[] = [];
    game.dealer.forEach((c, i) => {
      const slot = dealerSlot(i, game.dealer.length);
      cards.push({ id: c.id, card: c, faceUp: c.faceUp, x: slot.x, y: slot.y, z: i, rot: 0, w: slot.w, delay: delayOf(c), dim: false });
    });
    game.hands.forEach((hand, hi) =>
      hand.cards.forEach((c, i) => {
        const side = hand.doubled && i === hand.cards.length - 1 && hand.cards.length === 3;
        const slot = playerSlot(xs[hi], w, i, hand.cards.length, side);
        const dim = game.phase === 'player' && game.hands.length > 1 && hi !== game.active;
        cards.push({ id: c.id, card: c, faceUp: c.faceUp, x: slot.x, y: slot.y, z: i, rot: slot.rot, w, delay: delayOf(c), dim });
      }),
    );
    const stacks: StackSpec[] = [];
    const signs: Sign[] = [];
    game.hands.forEach((hand, hi) => {
      const cx = xs[hi];
      const dimmed = game.phase === 'player' && game.hands.length > 1 && hi !== game.active;
      const base = hand.doubled ? hand.bet / 2 : hand.bet;
      const lost = hand.outcome === 'lose' || hand.outcome === 'bust' || hand.outcome === 'surrender';
      const won = hand.outcome === 'win' || hand.outcome === 'blackjack';
      const fate: Fate = lost ? 'dealer' : clearing ? 'player' : 'stay';
      const gap = chipSize * 0.62;
      const common = { y: BET_Y, size: chipSize, from: 'player' as const, delay: 0, fate };
      stacks.push({ key: `${hand.id}-a`, chips: toChips(base, 10), x: hand.doubled ? cx - gap : cx, ...common });
      if (hand.doubled) stacks.push({ key: `${hand.id}-b`, chips: toChips(base, 10), x: cx + gap, ...common });
      if (won && hand.returned !== undefined) {
        stacks.push({ ...common, key: `${hand.id}-w`, chips: toChips(hand.returned - hand.bet, 12), x: cx, y: BET_Y - chipSize * 1.25, from: 'dealer', delay: 0.25 });
      }
      if (hand.cards.length > 0 && !clearing) {
        signs.push({
          key: `${hand.id}-${hand.outcome ?? 'total'}`,
          x: n <= 2 ? cx - w * 0.62 - (hand.cards.length - 1) * w * 0.15 - 30 : cx,
          y: n <= 2 ? HAND_Y + 18 : HAND_Y + w * 0.92,
          tone: hand.outcome ? OUTCOME_TONE[hand.outcome] : dimmed ? 'quiet' : 'flat',
          text: hand.outcome ? t.table.outcome[hand.outcome] : describe(hand),
        });
      }
    });
    if (game.phase === 'bet' && bet.length > 0) stacks.push({ key: 'bet', chips: bet, x: 320, y: BET_Y, size: 46, from: 'player', delay: 0, fate: 'stay' });
    if (game.insurance > 0) {
      const fate: Fate = settled ? (handValue(game.dealer).total === 21 && game.dealer.length === 2 ? (clearing ? 'player' : 'stay') : 'dealer') : 'stay';
      stacks.push({ key: 'ins', chips: toChips(game.insurance, 8), x: 410, y: BET_Y, size: 36, from: 'player', delay: 0, fate });
    }
    if (dealerShown.length > 0 && !clearing) {
      const bust = settled && handValue(game.dealer).total > 21;
      signs.push({ key: settled ? 'dealer-end' : 'dealer-live', x: 320, y: DEALER_Y + 106, tone: bust ? 'pos' : 'flat', text: bust ? t.table.outcome.bust : handValue(dealerShown).total });
    }
    return {
      spec: {
        cards,
        stacks,
        trayHeight,
        shuffling,
        speed: f,
        print: { hands: game.hands.length, rings: HAND_X[Math.max(1, game.hands.length)], ringR: game.hands.length >= 3 ? 30 : 38, ringY: BET_Y, h17: rules.h17, bjPays: rules.bjPays },
      },
      signs,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [use3D, game, bet, clearing, shuffling, f, rules.h17, rules.bjPays, t]);

  return (
    <div className="table-page">
      {/* The casino floor behind the table, out of focus (tools/blender/room.py). */}
      <div className="table-room" aria-hidden="true" />
      <div className="table-main">
        <header className="table-hud" data-panel={level === 'full' ? '' : undefined}>
          <div className="hud-left">
            <div className="hud-money">
              <span className="hud-label">{t.table.bankroll}</span>
              <span className="num hud-value">{money(game.bankroll)}</span>
            </div>
            <dl className="hud-session" aria-label={t.table.session.title}>
              <div>
                <dt>{t.table.session.hands}</dt>
                <dd className="num">{session.hands}</dd>
              </div>
              <div>
                <dt>{t.table.session.net}</dt>
                <dd className="num" data-tone={session.net > 0 ? 'pos' : session.net < 0 ? 'neg' : 'flat'}>
                  {signedMoney(session.net)}
                </dd>
              </div>
              <div>
                <dt>{t.table.session.plays}</dt>
                <dd className="num">{session.plays ? `${percent(session.right, session.plays)}%` : t.table.session.none}</dd>
              </div>
              <div>
                <dt>{t.table.session.checks}</dt>
                <dd className="num">{session.checks ? `${session.checksRight}/${session.checks}` : t.table.session.none}</dd>
              </div>
            </dl>
          </div>
          <div className="hud-count">
            {level === 'full' ? (
              countPanel(false)
            ) : level === 'off' ? (
              <span className="pill">
                <EyeSlashIcon />
                {t.table.countHidden}
              </span>
            ) : (
              <button type="button" className="btn btn-quiet btn-sm" onClick={showCount} aria-expanded={peek}>
                <EyeIcon />
                {t.table.showCount}
              </button>
            )}
          </div>
          <div className="hud-tools">
            <button type="button" className="icon-btn" onClick={() => setSound(!sound)} aria-label={sound ? t.table.soundOff : t.table.soundOn} aria-pressed={sound}>
              {sound ? <SpeakerHighIcon /> : <SpeakerSlashIcon />}
            </button>
            <button type="button" className="icon-btn" onClick={() => setChartOpen(true)} aria-label={t.nav.chart}>
              <GridFourIcon />
            </button>
            <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label={t.table.settings.title}>
              <GearSixIcon />
            </button>
          </div>
          {peek && (level === 'tags' || level === 'peek') && countPanel(true)}
        </header>

        <div className="table-stage-wrap">
        {scene ? (
          <Suspense fallback={<div className="stage3" style={{ height: Math.round(VIEW * 0.9) }} />}>
            <Table3D
              spec={scene.spec}
              signs={scene.signs}
              pins={pins}
              view={VIEW}
              width={W}
              maxScale={1.42}
              reserve={stageReserve}
              cropX={wide ? 0 : 0.34}
              planeRef={plane}
              apiRef={api}
              onFail={() => setFailed3d(true)}
            />
          </Suspense>
        ) : (
        <Stage width={W} height={H} tilt={TILT} view={VIEW} maxScale={1.42} reserve={stageReserve} cropX={wide ? 0 : 0.34} parallax planeRef={plane} className="table-stage" overlay={<><div className="table-spot" /><div className="table-vignette" /></>}>
          <div className="felt" />
          <TableRail />
          <ChipRack />
          <FeltPrint hands={game.hands.length} h17={rules.h17} bjPays={rules.bjPays} />

          <Box3D x={SHOE.x} y={SHOE.y} w={98} d={136} h={54} className="shoe">
            <div className="shoe-mouth" style={{ fontSize: 7.4 }}>
              <CardBack />
            </div>
          </Box3D>
          <Box3D x={TRAY.x} y={TRAY.y} w={104} d={142} h={3} className="tray-base" />
          {trayHeight > 0.5 && <Box3D x={TRAY.x} y={TRAY.y} w={80} d={112} h={trayHeight} className="tray-stack" top={<CardBack />} />}

          {game.dealer.map((c, i) => {
            const slot = dealerSlot(i, game.dealer.length);
            return <Card3D key={c.id} card={c} faceUp={c.faceUp} x={slot.x} y={slot.y} z={i} w={slot.w} from={SHOE} delay={delayOf(c)} speed={f} />;
          })}

          {/* One flat list keyed by card, so a card moved by a split slides over instead of being dealt again. */}
          {game.hands.flatMap((hand, hi) =>
            hand.cards.map((c, i) => {
              const side = hand.doubled && i === hand.cards.length - 1 && hand.cards.length === 3;
              const slot = playerSlot(xs[hi], w, i, hand.cards.length, side);
              const dimmed = game.phase === 'player' && game.hands.length > 1 && hi !== game.active;
              return <Card3D key={c.id} card={c} faceUp={c.faceUp} x={slot.x} y={slot.y} z={i} rot={slot.rot} w={w} from={SHOE} delay={delayOf(c)} speed={f} dim={dimmed} />;
            }),
          )}

          {game.hands.map((hand, hi) => {
            const cx = xs[hi];
            const dimmed = game.phase === 'player' && game.hands.length > 1 && hi !== game.active;
            const base = hand.doubled ? hand.bet / 2 : hand.bet;
            const lost = hand.outcome === 'lose' || hand.outcome === 'bust' || hand.outcome === 'surrender';
            const won = hand.outcome === 'win' || hand.outcome === 'blackjack';
            const fate = lost ? 'dealer' : clearing ? 'player' : 'stay';
            const gap = chipSize * 0.62;
            return (
              <div key={hand.id} className="hand3" style={{ transformStyle: 'preserve-3d' }}>
                <ChipStack3D chips={toChips(base, 10)} x={hand.doubled ? cx - gap : cx} y={BET_Y} size={chipSize} fate={fate} />
                {hand.doubled && <ChipStack3D chips={toChips(base, 10)} x={cx + gap} y={BET_Y} size={chipSize} fate={fate} />}
                {won && hand.returned !== undefined && (
                  <ChipStack3D chips={toChips(hand.returned - hand.bet, 12)} x={cx} y={BET_Y - chipSize * 1.25} size={chipSize} from="dealer" delay={0.25} fate={fate} />
                )}
                {hand.cards.length > 0 && !clearing && (
                  <Billboard
                    key={hand.outcome ?? 'total'}
                    x={n <= 2 ? cx - w * 0.62 - (hand.cards.length - 1) * w * 0.15 - 30 : cx}
                    y={n <= 2 ? HAND_Y + 18 : HAND_Y + w * 0.92}
                    tone={hand.outcome ? OUTCOME_TONE[hand.outcome] : dimmed ? 'quiet' : 'flat'}
                  >
                    {hand.outcome ? t.table.outcome[hand.outcome] : describe(hand)}
                  </Billboard>
                )}
              </div>
            );
          })}

          {game.phase === 'bet' && bet.length > 0 && <ChipStack3D chips={bet} x={320} y={BET_Y} size={46} />}
          {game.insurance > 0 && (
            <ChipStack3D
              chips={toChips(game.insurance, 8)}
              x={410}
              y={BET_Y}
              size={36}
              fate={settled ? (handValue(game.dealer).total === 21 && game.dealer.length === 2 ? (clearing ? 'player' : 'stay') : 'dealer') : 'stay'}
            />
          )}

          {dealerShown.length > 0 && !clearing && (
            <Billboard key={settled ? 'end' : 'live'} x={320} y={DEALER_Y + 106} tone={settled && handValue(game.dealer).total > 21 ? 'pos' : 'flat'}>
              {settled && handValue(game.dealer).total > 21 ? t.table.outcome.bust : handValue(dealerShown).total}
            </Billboard>
          )}

          {marks.map((m) => (
            <div key={`m${m.id}`} className="billboard mark2" style={{ left: m.x, top: m.y, transform: `translateZ(${10 + m.z * 3}px) rotateX(-30deg)` }}>
              {markNode(m)}
            </div>
          ))}
          {deckPins.map((p) => (
            <div key={p.key} className="billboard mark2" style={{ left: p.x, top: p.y }}>
              <span className="deck-pin">{p.text}</span>
            </div>
          ))}

          {shuffling && <ShuffleFx />}
        </Stage>
        )}
        </div>

        <div className="table-status" aria-live="polite">
          {shuffling ? (
            <p className="status-line">{t.table.shuffling}</p>
          ) : feedback ? (
            <Verdict ok={feedback.ok} title={feedback.text}>
              {feedback.detail}
            </Verdict>
          ) : settled && !locked ? (
            <p className="status-line status-strong" data-tone={net > 0 ? 'pos' : net < 0 ? 'neg' : 'flat'}>
              {netText}
            </p>
          ) : game.phase === 'bet' ? (
            <p className="status-line">{broke ? fill(t.table.rebuy, { x: money(START_BANKROLL) }) : fill(t.table.placeBet, { min: money(rules.minBet) })}</p>
          ) : game.phase === 'dealer' ? (
            <p className="status-line">{t.table.dealerTurn}</p>
          ) : (
            <p className="status-line">&nbsp;</p>
          )}
        </div>

        <div className="table-controls">
          {game.phase === 'bet' &&
            (broke ? (
              <button type="button" className="btn btn-primary btn-block" onClick={rebuy}>
                {t.table.rebuyBtn}
              </button>
            ) : (
              <div className="bet-bar">
                <div className="rack">
                  {RACK.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className="rack-chip"
                      onClick={() => addChip(v)}
                      disabled={shuffling || betTotal + v > Math.min(rules.maxBet, game.bankroll)}
                      aria-label={fill(t.table.addChip, { x: money(v) })}
                    >
                      <Chip value={v} size={54} />
                    </button>
                  ))}
                </div>
                <div className="bet-side">
                  <div className="bet-readout">
                    <span className="hud-label">{t.table.bet}</span>
                    <span className="num hud-value">{money(betTotal)}</span>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => setBet((b) => b.slice(0, -1))} disabled={!bet.length} aria-label={t.table.undo}>
                    <ArrowCounterClockwiseIcon />
                  </button>
                </div>
                <button type="button" className="btn btn-primary deal-btn" onClick={startRound} disabled={shuffling || betTotal < rules.minBet}>
                  {t.table.deal}
                </button>
              </div>
            ))}

          {game.phase === 'insurance' && (
            <div className="choice-bar">
              <p className="choice-ask">{fill(t.table.insuranceAsk, { cost: money(insuranceCost(game)) })}</p>
              <div className="choice-buttons">
                <button type="button" className="btn btn-quiet" onClick={() => decideInsurance(false)} disabled={locked}>
                  {t.table.insuranceNo}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => decideInsurance(true)} disabled={locked || game.bankroll < insuranceCost(game)}>
                  {t.table.insuranceYes}
                </button>
              </div>
            </div>
          )}

          {(game.phase === 'player' || game.phase === 'dealer') && (
            <div className="actions">
              {ACTION_ORDER.map((a) => {
                const can = { H: opts.canHit, S: opts.canStand, D: opts.canDouble, P: opts.canSplit, R: opts.canSurrender }[a];
                return (
                  <button key={a} type="button" className="action-btn" data-action={a} onClick={() => play(a)} disabled={!can || locked}>
                    <span className="action-coin" aria-hidden="true">
                      {ACTION_GLYPH[a]}
                      <kbd className="action-key">{a}</kbd>
                    </span>
                    <span className="action-name">{t.actions[a]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {settled && (
            <button type="button" className="btn btn-primary btn-block" onClick={clearRound} disabled={locked || clearing || check !== null}>
              {t.table.nextHand}
            </button>
          )}
        </div>
      </div>

      <Sheet open={check !== null} onClose={() => setCheck(null)} title={t.table.check.title}>
        {check && (
          <div className="check">
            {check.beforeShuffle && check.stage === 'rc' && <p className="muted">{t.table.check.beforeShuffle}</p>}
            {(check.stage === 'rc' || check.stage === 'tc') && (
              <>
                <p className="check-ask">{check.stage === 'rc' ? t.table.check.rcAsk : t.table.check.tcAsk}</p>
                <NumberPad key={check.stage} onSubmit={submitCheck} />
              </>
            )}
            {check.stage === 'rc-done' && (
              <>
                <div className="check-answer">
                  <Tally value={game.runningCount} size="lg" label={t.common.runningCount} />
                </div>
                <Verdict
                  ok={check.rcGuess === game.runningCount}
                  title={check.rcGuess === game.runningCount ? t.table.check.right : fill(t.table.check.wrong, { x: signed(check.rcGuess ?? 0) })}
                />
                <HelpStep check={check} />
                <button type="button" className="btn btn-primary btn-block" onClick={advanceCheck} autoFocus>
                  {t.common.continue}
                </button>
              </>
            )}
            {check.stage === 'tc-done' && (
              <>
                <div className="check-answer">
                  <Tally value={tcNow} size="lg" label={t.common.trueCount} />
                </div>
                <Verdict
                  ok={check.tcGuess === tcNow || check.tcGuess === exactTc}
                  title={
                    check.tcGuess === tcNow || check.tcGuess === exactTc
                      ? t.table.check.right
                      : fill(t.table.check.wrong, { x: signed(check.tcGuess ?? 0) })
                  }
                >
                  {fill(t.table.check.tcDetail, { rc: signed(game.runningCount), decks: decksText(estimateDecksLeft(left)) })}
                </Verdict>
                <HelpStep check={check} />
                <button type="button" className="btn btn-primary btn-block" onClick={advanceCheck} autoFocus>
                  {t.common.continue}
                </button>
              </>
            )}
          </div>
        )}
      </Sheet>

      <TableSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <ChartSheet open={chartOpen} onClose={() => setChartOpen(false)} />
    </div>
  );
}

/** After a count check: the automatic help just stepped, so say what changes on the table. */
function HelpStep({ check }: { check: CheckState }) {
  const t = useT();
  if (!check.step || !check.level) return null;
  const h = t.table.help;
  const text = check.step > 0 ? h.less[check.level] : fill(h.more, { level: h.names[check.level] });
  return (
    <p className="help-step" data-dir={check.step > 0 ? 'less' : 'more'}>
      {text}
    </p>
  );
}

/** Cards streaming from the tray back into the shoe while a new shoe is prepared. */
function ShuffleFx() {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => (
        <Card3D key={i} card={{ rank: 'A', suit: 'S' }} faceUp={false} x={SHOE.x} y={SHOE.y} z={56 + i} w={74} from={{ x: TRAY.x, y: TRAY.y, z: 30, rot: (i % 2 ? 1 : -1) * 22 }} delay={i * 0.11} speed={1.15} />
      ))}
    </>
  );
}
