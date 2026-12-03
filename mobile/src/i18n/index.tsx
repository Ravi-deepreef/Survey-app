// App language (English / Hindi). The surveyor picks it right after sign-in;
// it is saved on the device and drives UI text, the AI voice and speech understanding.
//
// Strings live in one file per area so parallel work never edits the same file:
//   strings/app.ts  -> every screen except AI mode
//   strings/ai.ts   -> AI mode (AiQuestion + components/ai/**)
// Each file exports { en: {...}, hi: {...} } with dotted keys, e.g. 'language.title'.
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ai } from './strings/ai';
import { app } from './strings/app';

export type Lang = 'en' | 'hi';
type Dict = Record<string, string>;

export const LANGUAGES: { code: Lang; name: string; nativeName: string }[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
];

const STORAGE_KEY = 'survey.language';

const DICTS: Record<Lang, Dict> = {
  en: { ...app.en, ...ai.en },
  hi: { ...app.hi, ...ai.hi },
};

/** Look up a string; falls back to English, then to the key. Fills {placeholders}. */
export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const raw = DICTS[lang][key] ?? DICTS.en[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/** expo-speech voice for a language (Indian English / Hindi). */
export function speechLocale(lang: Lang): 'en-IN' | 'hi-IN' {
  return lang === 'hi' ? 'hi-IN' : 'en-IN';
}

// Module-level mirror for non-React code (e.g. building API URLs: `?lang=${currentLang()}`).
let current: Lang = 'en';
export const currentLang = (): Lang => current;

type I18nValue = {
  lang: Lang;
  /** True once the surveyor has picked a language (saved on the device). */
  hasChosen: boolean;
  /** False until the saved choice has been read from storage. */
  ready: boolean;
  setLang: (lang: Lang) => Promise<void>;
  t: (key: string, vars?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  const [hasChosen, setHasChosen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    SecureStore.getItemAsync(STORAGE_KEY)
      .then((saved) => {
        if (!alive) return;
        if (saved === 'en' || saved === 'hi') {
          current = saved;
          setLangState(saved);
          setHasChosen(true);
        }
      })
      .catch(() => {})
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const setLang = useCallback(async (next: Lang) => {
    current = next;
    setLangState(next);
    setHasChosen(true);
    try {
      await SecureStore.setItemAsync(STORAGE_KEY, next);
    } catch {
      // not persisted; the choice still applies for this session
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({ lang, hasChosen, ready, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, hasChosen, ready, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Outside a provider (e.g. isolated component tests) this falls back to English. */
export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;
  return {
    lang: 'en',
    hasChosen: true,
    ready: true,
    setLang: async () => {},
    t: (key, vars) => translate('en', key, vars),
  };
}
