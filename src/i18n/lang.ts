import { useSyncExternalStore } from 'react';

export type Lang = 'ru' | 'en';
export const LANGS: readonly Lang[] = ['ru', 'en'];

/** A visitor-facing string in both languages. */
export interface Localized {
  ru: string;
  en: string;
}

/**
 * Plain strings are language-neutral (formulas, names) or not yet translated;
 * they are shown as is in both languages.
 */
export type Text = string | Localized;

const KEY = 'easy-rule:lang';
const listeners = new Set<() => void>();

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'ru' || saved === 'en') return saved;
  } catch {
    // Storage can be unavailable in private modes; fall through to the browser language.
  }
  const nav = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  return nav.some((l) => l?.toLowerCase().startsWith('ru')) ? 'ru' : 'en';
}

let current: Lang = typeof window !== 'undefined' ? detect() : 'en';

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // The choice still applies for this visit.
  }
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => 'en' as Lang);
}

export function tr(text: Text, lang: Lang): string {
  return typeof text === 'string' ? text : text[lang];
}

/** Returns a translator bound to the current language. */
export function useT(): (text: Text) => string {
  const lang = useLang();
  return (text) => tr(text, lang);
}

/** Number with a locale decimal separator and thin-space thousands, e.g. 1 333,5. */
export function formatNumber(v: number, digits: number, lang: Lang): string {
  const s = v.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  });
  return s.replace(/\u00a0|\u202f/g, '\u2009');
}
