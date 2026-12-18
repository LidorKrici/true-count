import type { ChartKind } from '../engine/strategy';

/**
 * The course structure. It holds no language: every piece of text lives in the
 * locale files under the same unit, lesson and step ids. Answers to play,
 * count and bet questions are computed by the engine, never typed by hand.
 */

export type Visual =
  | { kind: 'cards'; cards: string[]; tags?: boolean }
  | { kind: 'hand'; player: string[]; dealer: string[]; hole?: boolean }
  | { kind: 'chart'; chart: ChartKind }
  | { kind: 'tags' }
  | { kind: 'tray'; decks: number; dealt: number }
  | { kind: 'edge' }
  | { kind: 'ramp' }
  | { kind: 'indexes'; group: 'rich' | 'poor' | 'surrender' };

export type Step =
  | { id: string; type: 'read'; visual?: Visual }
  | { id: string; type: 'choice'; correct: number; visual?: Visual }
  | { id: string; type: 'action'; player: string[]; dealer: string; tc?: number }
  | { id: string; type: 'tag'; cards: string[] }
  | { id: string; type: 'count'; cards: string[]; start?: number }
  | { id: string; type: 'true'; rc: number; decksLeft: number }
  | { id: string; type: 'bet'; tc: number };

export type DrillId = 'tag' | 'flash' | 'countdown' | 'true' | 'strategy' | 'index' | 'bet';

export interface Lesson {
  id: string;
  minutes: number;
  steps: Step[];
}

export interface Unit {
  id: string;
  lessons: Lesson[];
  /** Where to practise what the unit taught. */
  practice: { drill: DrillId } | { table: true };
}

const read = (id: string, visual?: Visual): Step => ({ id, type: 'read', visual });
const choice = (id: string, correct: number, visual?: Visual): Step => ({ id, type: 'choice', correct, visual });
const action = (id: string, player: string[], dealer: string, tc?: number): Step => ({ id, type: 'action', player, dealer, tc });
const count = (id: string, cards: string[], start?: number): Step => ({ id, type: 'count', cards, start });
const tc = (id: string, rc: number, decksLeft: number): Step => ({ id, type: 'true', rc, decksLeft });

export const UNITS: Unit[] = [
  {
    id: 'rules',
    practice: { table: true },
    lessons: [
      {
        id: 'goal',
        minutes: 3,
        steps: [
          read('s1', { kind: 'hand', player: ['KH', '9S'], dealer: ['7D', '10C'] }),
          read('s2', { kind: 'cards', cards: ['7D', 'KS', 'AH'] }),
          choice('s3', 0, { kind: 'cards', cards: ['QH', '6C'] }),
          choice('s4', 1, { kind: 'cards', cards: ['AS', '8D'] }),
          read('s5', { kind: 'cards', cards: ['AS', 'KD'] }),
          choice('s6', 0, { kind: 'cards', cards: ['10H', '6C', '8S'] }),
        ],
      },
      {
        id: 'soft-hard',
        minutes: 3,
        steps: [
          read('s1', { kind: 'cards', cards: ['AD', '6S'] }),
          read('s2', { kind: 'cards', cards: ['AD', '6S', '9H'] }),
          choice('s3', 0, { kind: 'cards', cards: ['AC', '4D', '8S'] }),
          choice('s4', 0, { kind: 'cards', cards: ['AH', 'AS'] }),
          read('s5'),
          choice('s6', 1),
        ],
      },
      {
        id: 'moves',
        minutes: 4,
        steps: [
          read('s1'),
          read('s2', { kind: 'hand', player: ['6H', '5S'], dealer: ['6D', '10C'], hole: true }),
          read('s3', { kind: 'cards', cards: ['8H', '8S'] }),
          read('s4', { kind: 'hand', player: ['10H', '6S'], dealer: ['KD', '9C'], hole: true }),
          choice('s5', 0),
          choice('s6', 0),
          choice('s7', 0),
        ],
      },
      {
        id: 'dealer',
        minutes: 4,
        steps: [
          read('s1', { kind: 'hand', player: ['10H', '8S'], dealer: ['6D', '10C'], hole: true }),
          read('s2'),
          read('s3'),
          choice('s4', 0, { kind: 'cards', cards: ['10D', '6C'] }),
          read('s5', { kind: 'hand', player: ['10H', '9S'], dealer: ['AD', '5C'], hole: true }),
          choice('s6', 0),
          choice('s7', 0),
        ],
      },
    ],
  },
  {
    id: 'strategy',
    practice: { drill: 'strategy' },
    lessons: [
      {
        id: 'bs-why',
        minutes: 3,
        steps: [
          read('s1'),
          read('s2', { kind: 'cards', cards: ['4D', '5S', '6H'] }),
          choice('s3', 0),
          read('s4'),
          action('s5', ['10S', '6H'], '7D'),
          action('s6', ['10S', '3H'], '6D'),
        ],
      },
      {
        id: 'bs-hard',
        minutes: 5,
        steps: [
          read('s1', { kind: 'chart', chart: 'hard' }),
          read('s2'),
          action('s3', ['10S', '2H'], '3D'),
          action('s4', ['9S', '5H'], '10D'),
          read('s5'),
          action('s6', ['6S', '5H'], '10D'),
          action('s7', ['6S', '4H'], 'AD'),
          action('s8', ['5S', '4H'], '4D'),
          action('s9', ['10S', '7H'], '9D'),
        ],
      },
      {
        id: 'bs-soft',
        minutes: 4,
        steps: [
          read('s1', { kind: 'chart', chart: 'soft' }),
          read('s2', { kind: 'cards', cards: ['AS', '7H'] }),
          action('s3', ['AS', '7H'], '9D'),
          action('s4', ['AS', '6H'], '5D'),
          action('s5', ['AS', '7H'], '7D'),
          action('s6', ['AS', '2H'], '4D'),
          action('s7', ['AS', '8H'], '6D'),
        ],
      },
      {
        id: 'bs-pairs',
        minutes: 4,
        steps: [
          read('s1', { kind: 'chart', chart: 'pairs' }),
          read('s2'),
          action('s3', ['8S', '8H'], '10D'),
          action('s4', ['10S', 'KH'], '6D'),
          action('s5', ['9S', '9H'], '7D'),
          action('s6', ['5S', '5H'], '8D'),
          read('s7'),
          action('s8', ['10S', '6H'], '10D'),
          action('s9', ['10S', '5H'], '9D'),
        ],
      },
    ],
  },
  {
    id: 'count',
    practice: { drill: 'flash' },
    lessons: [
      {
        id: 'why-count',
        minutes: 3,
        steps: [read('s1'), read('s2', { kind: 'cards', cards: ['AS', 'KH', 'QD', '10C'] }), choice('s3', 0), read('s4'), choice('s5', 0)],
      },
      {
        id: 'tags',
        minutes: 4,
        steps: [
          read('s1', { kind: 'tags' }),
          read('s2'),
          { id: 's3', type: 'tag', cards: ['5H', 'KS', '8D', '2C', 'AS', '9H', '6D', '10C'] },
          choice('s4', 0),
          { id: 's5', type: 'tag', cards: ['JH', '7S', '3D', 'QC', '4S', 'AH', '9D', '6C', '10S', '2H'] },
        ],
      },
      {
        id: 'running',
        minutes: 5,
        steps: [
          read('s1', { kind: 'cards', cards: ['4H', 'JS', '6D'], tags: true }),
          count('s2', ['3H', '9S', 'KD']),
          count('s3', ['5H', '6S', '2D', 'QC']),
          read('s4', { kind: 'cards', cards: ['KH', '5S'], tags: true }),
          count('s5', ['10H', '4S', '7D', '8C', 'JS', '2D']),
          count('s6', ['AS', 'KH', '9D', 'QC'], 3),
          read('s7'),
        ],
      },
      {
        id: 'table-count',
        minutes: 4,
        steps: [
          read('s1', { kind: 'hand', player: ['9H', '5S'], dealer: ['6D', '10C'], hole: true }),
          choice('s2', 0),
          count('s3', ['9H', '6D', '5S', '10C', '7H']),
          read('s4'),
          count('s5', ['KS', 'QH', '3D', 'AC', '5H'], -1),
          read('s6'),
        ],
      },
    ],
  },
  {
    id: 'true',
    practice: { drill: 'true' },
    lessons: [
      {
        id: 'true-count',
        minutes: 4,
        steps: [read('s1'), read('s2'), tc('s3', 8, 4), tc('s4', 9, 2), tc('s5', -6, 3), read('s6'), tc('s7', 7, 2), tc('s8', 5, 1.5), read('s9')],
      },
      {
        id: 'tray',
        minutes: 3,
        steps: [
          read('s1', { kind: 'tray', decks: 6, dealt: 104 }),
          choice('s2', 0, { kind: 'tray', decks: 6, dealt: 156 }),
          read('s3'),
          choice('s4', 0, { kind: 'tray', decks: 6, dealt: 234 }),
          choice('s5', 0, { kind: 'tray', decks: 6, dealt: 52 }),
          read('s6'),
        ],
      },
    ],
  },
  {
    id: 'bet',
    practice: { drill: 'bet' },
    lessons: [
      {
        id: 'edge',
        minutes: 4,
        steps: [
          read('s1', { kind: 'edge' }),
          choice('s2', 0),
          read('s3', { kind: 'ramp' }),
          { id: 's4', type: 'bet', tc: 3 },
          { id: 's5', type: 'bet', tc: -2 },
          { id: 's6', type: 'bet', tc: 5 },
          read('s7'),
        ],
      },
      {
        id: 'bankroll',
        minutes: 4,
        steps: [read('s1'), read('s2'), choice('s3', 0), read('s4'), choice('s5', 0)],
      },
    ],
  },
  {
    id: 'index',
    practice: { drill: 'index' },
    lessons: [
      {
        id: 'first-indexes',
        minutes: 4,
        steps: [
          read('s1'),
          read('s2', { kind: 'hand', player: ['10H', '9S'], dealer: ['AD', '5C'], hole: true }),
          choice('s3', 0),
          read('s4'),
          action('s5', ['7S', '5H', '4D'], '10D', 1),
          action('s6', ['7S', '5H', '4D'], '10C', -1),
          read('s7'),
          action('s8', ['10S', '2H'], '3D', 2),
        ],
      },
      {
        id: 'i18',
        minutes: 5,
        steps: [
          read('s1'),
          read('s2', { kind: 'indexes', group: 'rich' }),
          action('s3', ['6S', '4H'], 'KD', 4),
          action('s4', ['5S', '4H'], '2D', 1),
          read('s5', { kind: 'indexes', group: 'poor' }),
          action('s6', ['10S', '2H'], '4D', -1),
          action('s7', ['10S', '3H'], '2D', -2),
          read('s8', { kind: 'indexes', group: 'surrender' }),
          action('s9', ['10S', '4H'], 'QD', 3),
        ],
      },
    ],
  },
  {
    id: 'casino',
    practice: { table: true },
    lessons: [
      { id: 'cover', minutes: 4, steps: [read('s1'), read('s2'), read('s3'), choice('s4', 0), choice('s5', 0)] },
      { id: 'plan', minutes: 3, steps: [read('s1'), read('s2'), read('s3'), choice('s4', 0)] },
    ],
  },
];

export const ALL_LESSONS: Lesson[] = UNITS.flatMap((u) => u.lessons);

export function findLesson(id: string): { lesson: Lesson; unit: Unit; index: number } | undefined {
  for (const unit of UNITS) {
    const lesson = unit.lessons.find((l) => l.id === id);
    if (lesson) return { lesson, unit, index: ALL_LESSONS.indexOf(lesson) };
  }
  return undefined;
}

export function nextLesson(id: string): Lesson | undefined {
  const i = ALL_LESSONS.findIndex((l) => l.id === id);
  return i >= 0 ? ALL_LESSONS[i + 1] : undefined;
}

export const DRILL_IDS: DrillId[] = ['tag', 'flash', 'countdown', 'true', 'strategy', 'index', 'bet'];
