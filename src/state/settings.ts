import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_RULES, type Rules } from '../engine/rules';

/**
 * How much the table helps with the count, from most to least:
 * full: a tag on every card that flies into a live meter, and the true count as a sum.
 * tags: the tags stay on the cards; the learner adds them up.
 * peek: no tags; the count is one tap away.
 * off: nothing on screen.
 * auto starts at full and steps down after three right count checks in a row.
 */
export type HelpLevel = 'full' | 'tags' | 'peek' | 'off';
export type CountHelp = 'auto' | HelpLevel;
export const HELP_LEVELS: readonly HelpLevel[] = ['full', 'tags', 'peek', 'off'];
/** Right checks in a row that earn one step less help. */
export const HELP_STREAK = 3;
export type CountCheck = 'off' | 'round' | 'three' | 'shuffle';
export type Coach = 'off' | 'basic' | 'index';
export type Speed = 'slow' | 'normal' | 'fast';
/** Where the learner asked to start the course. */
export type Placement = 'new' | 'rules' | 'strategy';

export interface TrainerSettings {
  countHelp: CountHelp;
  countCheck: CountCheck;
  /** Also ask for the true count at each check. */
  askTrue: boolean;
  coach: Coach;
  speed: Speed;
}

export interface Settings {
  /** Empty until the user or the browser language decides. */
  locale: string;
  onboarded: boolean;
  placement: Placement;
  sound: boolean;
  /** Draw the table in WebGL; off falls back to the flat CSS table. */
  table3d: boolean;
  rules: Rules;
  trainer: TrainerSettings;
  /** Where the automatic help level stands, and the run of right checks towards the next step. */
  autoHelp: { level: number; streak: number };
  setLocale: (locale: string) => void;
  setOnboarded: (placement: Placement) => void;
  setRules: (patch: Partial<Rules>) => void;
  setSound: (on: boolean) => void;
  setTable3d: (on: boolean) => void;
  setTrainer: (patch: Partial<TrainerSettings>) => void;
  /** Feed one count check into the automatic level. Returns the step taken, if any. */
  scoreCheck: (ok: boolean) => -1 | 0 | 1;
}

export function helpLevel(s: Pick<Settings, 'trainer' | 'autoHelp'>): HelpLevel {
  if (s.trainer.countHelp !== 'auto') return s.trainer.countHelp;
  return HELP_LEVELS[Math.min(HELP_LEVELS.length - 1, Math.max(0, s.autoHelp.level))];
}

export const SPEED_FACTOR: Record<Speed, number> = { slow: 1.45, normal: 1, fast: 0.62 };

export const useSettings = create<Settings>()(
  persist(
    (set, get) => ({
      locale: '',
      onboarded: false,
      placement: 'new',
      sound: true,
      table3d: true,
      rules: DEFAULT_RULES,
      trainer: {
        countHelp: 'auto',
        countCheck: 'three',
        askTrue: false,
        coach: 'basic',
        speed: 'normal',
      },
      setLocale: (locale) => set({ locale }),
      setOnboarded: (placement) => set({ onboarded: true, placement }),
      setRules: (patch) => set((s) => ({ rules: { ...s.rules, ...patch } })),
      setSound: (sound) => set({ sound }),
      setTable3d: (table3d) => set({ table3d }),
      autoHelp: { level: 0, streak: 0 },
      setTrainer: (patch) => set((s) => ({ trainer: { ...s.trainer, ...patch } })),
      scoreCheck: (ok) => {
        const { trainer, autoHelp } = get();
        if (trainer.countHelp !== 'auto') return 0;
        let { level, streak } = autoHelp;
        let step: -1 | 0 | 1 = 0;
        if (ok) {
          streak++;
          if (streak >= HELP_STREAK && level < HELP_LEVELS.length - 1) {
            level++;
            streak = 0;
            step = 1;
          }
        } else {
          streak = 0;
          if (level > 0) {
            level--;
            step = -1;
          }
        }
        set({ autoHelp: { level, streak } });
        return step;
      },
    }),
    {
      name: 'tc.settings.v1',
      version: 2,
      // Version 1 had a three-way "count on screen". Always maps to full help, never to off;
      // the old default (on tap) joins the automatic ladder from the start.
      migrate: (old, version) => {
        const s = (old ?? {}) as Record<string, unknown> & { trainer?: Record<string, unknown> };
        if (version < 2 && s.trainer) {
          const was = s.trainer.countDisplay;
          s.trainer.countHelp = was === 'shown' ? 'full' : was === 'hidden' ? 'off' : 'auto';
          delete s.trainer.countDisplay;
        }
        return s as unknown as Settings;
      },
    },
  ),
);
