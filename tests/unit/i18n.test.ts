// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AVAILABLE_LOCALES,
  getDictionary,
  resolveInitialLocale,
  useLocaleStore,
} from '@/i18n';

describe('i18n localization engine', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registers Turkish (tr) and English (en) in AVAILABLE_LOCALES', () => {
    const codes = AVAILABLE_LOCALES.map((l) => l.code);
    expect(codes).toContain('tr');
    expect(codes).toContain('en');
  });

  it('resolves Turkish when OS/browser locale starts with tr', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['tr-TR', 'en-US']);
    expect(resolveInitialLocale()).toBe('tr');
  });

  it('falls back to English (en) when OS/browser locale is unsupported', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ja-JP', 'fr-FR']);
    expect(resolveInitialLocale()).toBe('en');
  });

  it('prefers persisted localStorage locale over browser locale', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    useLocaleStore.getState().setLocale('tr');

    expect(window.localStorage.getItem('zd:locale')).toBe('tr');
    expect(resolveInitialLocale()).toBe('tr');
    expect(useLocaleStore.getState().locale).toBe('tr');
    expect(getDictionary('tr').topBar.menus.file).toBe('Dosya');
    expect(getDictionary('en').topBar.menus.file).toBe('File');
  });

  it('uses strictly English ASCII strings in the English dictionary', () => {
    const enJson = JSON.stringify(getDictionary('en'));
    // Must not contain Turkish-specific letters
    expect(enJson).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/);
  });
});
