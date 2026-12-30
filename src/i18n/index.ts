import { create } from 'zustand';
import { enLocale } from './locales/en';
import { trLocale } from './locales/tr';
import type { LocaleDictionary, LocaleMeta } from './types';

export type { LocaleDictionary, LocaleMeta, ShortcutGroupText } from './types';

const LOCALE_STORAGE_KEY = 'zd:locale';
const FALLBACK_LOCALE_CODE = 'en';

/**
 * Open-source contributor registry:
 * To add a new language, create `src/i18n/locales/<code>.ts` implementing `LocaleDictionary`
 * and register it in this array. The TopBar language dropdown updates automatically.
 */
export const LOCALE_REGISTRY: readonly LocaleDictionary[] = [
  trLocale,
  enLocale,
];

const LOCALE_MAP: ReadonlyMap<string, LocaleDictionary> = new Map(
  LOCALE_REGISTRY.map((entry) => [entry.meta.code.toLowerCase(), entry]),
);

export const AVAILABLE_LOCALES: readonly LocaleMeta[] = LOCALE_REGISTRY.map(
  (entry) => entry.meta,
);

function matchSupportedLocale(candidate: string | null | undefined): string | null {
  if (!candidate) {
    return null;
  }
  const normalized = candidate.trim().toLowerCase();
  if (LOCALE_MAP.has(normalized)) {
    return normalized;
  }
  const primarySubtag = normalized.split(/[-_]/)[0];
  if (primarySubtag && LOCALE_MAP.has(primarySubtag)) {
    return primarySubtag;
  }
  return null;
}

/**
 * Resolves the initial UI locale:
 * 1. Persisted user preference in `localStorage` (`zd:locale`)
 * 2. Browser / OS locale (`navigator.languages` or `navigator.language`)
 * 3. Automatic fallback to English (`en`) when no supported language matches.
 */
export function resolveInitialLocale(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      const matchedSaved = matchSupportedLocale(saved);
      if (matchedSaved) {
        return matchedSaved;
      }
    } catch {
      // Ignore storage access errors
    }
  }

  if (typeof navigator !== 'undefined') {
    const candidates: readonly string[] =
      Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : [];

    for (const lang of candidates) {
      const matched = matchSupportedLocale(lang);
      if (matched) {
        return matched;
      }
    }
  }

  return FALLBACK_LOCALE_CODE;
}

export function getDictionary(code: string): LocaleDictionary {
  const matched = matchSupportedLocale(code) ?? FALLBACK_LOCALE_CODE;
  return LOCALE_MAP.get(matched) ?? enLocale;
}

export interface LocaleStoreState {
  readonly locale: string;
  setLocale(code: string): void;
}

export const useLocaleStore = create<LocaleStoreState>((set) => ({
  locale: resolveInitialLocale(),
  setLocale: (code) => {
    const matched = matchSupportedLocale(code) ?? FALLBACK_LOCALE_CODE;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, matched);
      } catch {
        // Ignore storage quota errors
      }
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = matched;
    }
    set({ locale: matched });
  },
}));

export function useI18n(): {
  readonly locale: string;
  readonly setLocale: (code: string) => void;
  readonly availableLocales: readonly LocaleMeta[];
  readonly t: LocaleDictionary;
} {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  const t = getDictionary(locale);
  return {
    locale,
    setLocale,
    availableLocales: AVAILABLE_LOCALES,
    t,
  };
}
