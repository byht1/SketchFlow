import { createContext, useContext } from 'react';
import { DEFAULT_LANGUAGE, translate } from './i18n.ts';
import type { Language, Translate } from './i18n.ts';

export interface I18n {
  lang: Language;
  setLang: (lang: Language) => void;
  t: Translate;
}

/** Without a provider: English, and switching does nothing (isolated component tests). */
export const I18nContext = createContext<I18n>({
  lang: DEFAULT_LANGUAGE,
  setLang: () => {},
  t: (key, params) => translate(DEFAULT_LANGUAGE, key, params),
});

export const useI18n = (): I18n => useContext(I18nContext);

/** `t(key, params?)` in the current language; components re-render when it changes. */
export const useT = (): Translate => useContext(I18nContext).t;
