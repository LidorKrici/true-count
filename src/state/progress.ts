import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { daysBetween, today } from '../lib/format';

export interface LessonRecord {
  at: number;
  /** Share of interactive steps answered right first time, 0 to 100. */
  score: number;
}

export interface DrillRecord {
  plays: number;
  /** Best accuracy, 0 to 100. */
  best: number;
  last: number;
  /** Fastest clean run in milliseconds, for timed drills. */
  bestMs?: number;
  at: number;
}

export interface TableStats {
  hands: number;
  decisions: number;
  correct: number;
  countChecks: number;
  countCorrect: number;
  net: number;
  rebuys: number;
  peak: number;
}

/** Everything that follows a user between devices. */
export interface ProgressData {
  lessons: Record<string, LessonRecord>;
  drills: Record<string, DrillRecord>;
  table: TableStats;
  bankroll: number;
  bankrollAt: number;
  xp: number;
  streak: { days: number; last: string };
  updatedAt: number;
}

export const START_BANKROLL = 5000;

export function emptyProgress(): ProgressData {
  return {
    lessons: {},
    drills: {},
    table: { hands: 0, decisions: 0, correct: 0, countChecks: 0, countCorrect: 0, net: 0, rebuys: 0, peak: START_BANKROLL },
    bankroll: START_BANKROLL,
    bankrollAt: 0,
    xp: 0,
    streak: { days: 0, last: '' },
    updatedAt: 0,
  };
}

/**
 * Combine two copies of a user's progress so nothing earned on either device
 * is lost. Counters keep the larger value; the bankroll follows whichever
 * device played most recently.
 */
export function mergeProgress(a: ProgressData, b: ProgressData): ProgressData {
  const lessons: Record<string, LessonRecord> = { ...a.lessons };
  for (const [id, rec] of Object.entries(b.lessons)) {
    const mine = lessons[id];
    lessons[id] = mine ? { at: Math.min(mine.at, rec.at), score: Math.max(mine.score, rec.score) } : rec;
  }

  const drills: Record<string, DrillRecord> = { ...a.drills };
  for (const [id, rec] of Object.entries(b.drills)) {
    const mine = drills[id];
    if (!mine) {
      drills[id] = rec;
      continue;
    }
    const newer = rec.at > mine.at ? rec : mine;
    const times = [mine.bestMs, rec.bestMs].filter((x): x is number => typeof x === 'number');
    drills[id] = {
      plays: Math.max(mine.plays, rec.plays),
      best: Math.max(mine.best, rec.best),
      last: newer.last,
      at: newer.at,
      ...(times.length ? { bestMs: Math.min(...times) } : {}),
    };
  }

  const busier = b.table.hands > a.table.hands ? b.table : a.table;
  const table: TableStats = {
    ...busier,
    countChecks: Math.max(a.table.countChecks, b.table.countChecks),
    countCorrect: Math.max(a.table.countCorrect, b.table.countCorrect),
    rebuys: Math.max(a.table.rebuys, b.table.rebuys),
    peak: Math.max(a.table.peak, b.table.peak),
  };

  const money = b.bankrollAt > a.bankrollAt ? b : a;
  let streak = a.streak;
  if (b.streak.last > a.streak.last || (b.streak.last === a.streak.last && b.streak.days > a.streak.days)) {
    streak = b.streak;
  }

  return {
    lessons,
    drills,
    table,
    bankroll: money.bankroll,
    bankrollAt: money.bankrollAt,
    xp: Math.max(a.xp, b.xp),
    streak,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}

interface ProgressStore extends ProgressData {
  completeLesson: (id: string, score: number) => void;
  recordDrill: (id: string, accuracy: number, ms?: number) => void;
  recordDecision: (correct: boolean) => void;
  recordCountCheck: (correct: boolean) => void;
  recordRound: (net: number, bankroll: number) => void;
  rebuy: () => void;
  replace: (data: ProgressData) => void;
  reset: () => void;
}

function touch(streak: ProgressData['streak']): ProgressData['streak'] {
  const day = today();
  if (streak.last === day) return streak;
  const gap = streak.last ? daysBetween(streak.last, day) : 0;
  return { days: gap === 1 ? streak.days + 1 : 1, last: day };
}

export const XP = { lesson: 30, drill: 10, drillPerfect: 20, countCheck: 5 } as const;

export const useProgress = create<ProgressStore>()(
  persist(
    (set) => ({
      ...emptyProgress(),

      completeLesson: (id, score) =>
        set((s) => {
          const prev = s.lessons[id];
          return {
            lessons: { ...s.lessons, [id]: { at: prev?.at ?? Date.now(), score: Math.max(prev?.score ?? 0, score) } },
            xp: s.xp + (prev ? 5 : XP.lesson),
            streak: touch(s.streak),
            updatedAt: Date.now(),
          };
        }),

      recordDrill: (id, accuracy, ms) =>
        set((s) => {
          const prev = s.drills[id];
          const clean = accuracy === 100 && typeof ms === 'number';
          const bestMs = clean ? Math.min(prev?.bestMs ?? Infinity, ms) : prev?.bestMs;
          return {
            drills: {
              ...s.drills,
              [id]: {
                plays: (prev?.plays ?? 0) + 1,
                best: Math.max(prev?.best ?? 0, accuracy),
                last: accuracy,
                at: Date.now(),
                ...(bestMs !== undefined ? { bestMs } : {}),
              },
            },
            xp: s.xp + (accuracy === 100 ? XP.drillPerfect : XP.drill),
            streak: touch(s.streak),
            updatedAt: Date.now(),
          };
        }),

      recordDecision: (correct) =>
        set((s) => ({
          table: { ...s.table, decisions: s.table.decisions + 1, correct: s.table.correct + (correct ? 1 : 0) },
          updatedAt: Date.now(),
        })),

      recordCountCheck: (correct) =>
        set((s) => ({
          table: {
            ...s.table,
            countChecks: s.table.countChecks + 1,
            countCorrect: s.table.countCorrect + (correct ? 1 : 0),
          },
          xp: s.xp + (correct ? XP.countCheck : 0),
          updatedAt: Date.now(),
        })),

      recordRound: (net, bankroll) =>
        set((s) => ({
          table: {
            ...s.table,
            hands: s.table.hands + 1,
            net: s.table.net + net,
            peak: Math.max(s.table.peak, bankroll),
          },
          bankroll,
          bankrollAt: Date.now(),
          streak: touch(s.streak),
          updatedAt: Date.now(),
        })),

      rebuy: () =>
        set((s) => ({
          bankroll: START_BANKROLL,
          bankrollAt: Date.now(),
          table: { ...s.table, rebuys: s.table.rebuys + 1 },
          updatedAt: Date.now(),
        })),

      replace: (data) => set({ ...data }),
      reset: () => set({ ...emptyProgress(), updatedAt: Date.now() }),
    }),
    { name: 'tc.progress.v1' },
  ),
);

export function snapshot(s: ProgressData): ProgressData {
  return {
    lessons: s.lessons,
    drills: s.drills,
    table: s.table,
    bankroll: s.bankroll,
    bankrollAt: s.bankrollAt,
    xp: s.xp,
    streak: s.streak,
    updatedAt: s.updatedAt,
  };
}
