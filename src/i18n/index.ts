import { create } from 'zustand';
import type { UI } from './en';
import type { CourseText } from './types';

export interface LocaleInfo {
  code: string;
  /** The language's own name, shown in the language picker. */
  name: string;
  dir: 'ltr' | 'rtl';
}

/**
 * To add a language: create `<code>.ts` exporting `ui` and `course` in the
 * same shape as `en.ts`, then add one line here and one loader below.
 */
export const LOCALES: LocaleInfo[] = [
  { code: 'en', name: 'English', dir: 'ltr' },
  { code: 'he', name: 'עברית', dir: 'rtl' },
];

interface Bundle {
  ui: UI;
  course: CourseText;
}

const loaders: Record<string, () => Promise<Bundle>> = {
  en: () => import('./en'),
  he: () => import('./he'),
};

interface I18nStore {
  locale: string;
  dir: 'ltr' | 'rtl';
  t: UI;
  course: CourseText;
}

export const useI18n = create<I18nStore>(() => ({
  locale: 'en',
  dir: 'ltr',
  t: undefined as unknown as UI,
  course: undefined as unknown as CourseText,
}));

export function detectLocale(): string {
  const wanted = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of wanted) {
    const code = tag.toLowerCase().split('-')[0];
    // Browsers still report Hebrew under its old code "iw".
    const match = LOCALES.find((l) => l.code === (code === 'iw' ? 'he' : code));
    if (match) return match.code;
  }
  return 'en';
}

export async function loadLocale(code: string): Promise<void> {
  const info = LOCALES.find((l) => l.code === code) ?? LOCALES[0];
  const bundle = await loaders[info.code]();
  document.documentElement.lang = info.code;
  document.documentElement.dir = info.dir;
  useI18n.setState({ locale: info.code, dir: info.dir, t: bundle.ui, course: bundle.course });
}

export function useT(): UI {
  return useI18n((s) => s.t);
}

export function useCourse(): CourseText {
  return useI18n((s) => s.course);
}

export function useDir(): 'ltr' | 'rtl' {
  return useI18n((s) => s.dir);
}
