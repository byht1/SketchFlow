import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { browserStorage, readPreference, writePreference } from '../storage/index.ts';
import { initialLanguage, LANGUAGE_KEY, translate } from './i18n.ts';
import type { Language } from './i18n.ts';
import { I18nContext } from './i18nContext.ts';

const browserLanguages = (): readonly string[] => {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
};

/**
 * Holds the UI language: the stored choice, else the best browser match. Switching
 * re-renders every `useT()` user at once, is stored, and sets `<html lang>`.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [storage] = useState(browserStorage);
  const [lang, setLangState] = useState<Language>(() =>
    initialLanguage(readPreference(storage, LANGUAGE_KEY), browserLanguages()),
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback(
    (next: Language) => {
      writePreference(storage, LANGUAGE_KEY, next);
      setLangState(next);
    },
    [storage],
  );

  const value = useMemo(() => ({ lang, setLang, t: translate.bind(null, lang) }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
