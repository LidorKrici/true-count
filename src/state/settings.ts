import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_RULES, type Rules } from '../engine/rules';

export type CountDisplay = 'shown' | 'peek' | 'hidden';
export type CountCheck = 'off' | 'round' | 'three' | 'shuffle';
export type Coach = 'off' | 'basic' | 'index';
export type Speed = 'slow' | 'normal' | 'fast';
/** Where the learner asked to start the course. */
export type Placement = 'new' | 'rules' | 'strategy';

export interface TrainerSettings {
  countDisplay: CountDisplay;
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
  setLocale: (locale: string) => void;
  setOnboarded: (placement: Placement) => void;
  setRules: (patch: Partial<Rules>) => void;
  setSound: (on: boolean) => void;
  setTable3d: (on: boolean) => void;
  setTrainer: (patch: Partial<TrainerSettings>) => void;
}

export const SPEED_FACTOR: Record<Speed, number> = { slow: 1.45, normal: 1, fast: 0.62 };

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      locale: '',
      onboarded: false,
      placement: 'new',
      sound: true,
      table3d: true,
      rules: DEFAULT_RULES,
      trainer: {
        countDisplay: 'peek',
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
      setTrainer: (patch) => set((s) => ({ trainer: { ...s.trainer, ...patch } })),
    }),
    { name: 'tc.settings.v1' },
  ),
);
