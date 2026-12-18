/**
 * i18n core (pure): the dictionaries, language choice and `translate`. React
 * components read the current language through `useT()` (see i18nContext.ts).
 */
import { de } from './locales/de.ts';
import { en } from './locales/en.ts';
import type { Dictionary, MessageKey } from './locales/en.ts';
import { uk } from './locales/uk.ts';

export type { Dictionary, MessageKey };

export const LANGUAGES = ['en', 'de', 'uk'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Each language in its own name: the switcher shows these untranslated. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  de: 'Deutsch',
  uk: 'Українська',
};

export const DEFAULT_LANGUAGE: Language = 'en';

/** localStorage key of the chosen language (separate from the diagram autosave). */
export const LANGUAGE_KEY = 'sketchflow:language';

export const dictionaries: Record<Language, Dictionary> = { en, de, uk };

export type MessageParams = Record<string, string | number>;

/** A stored value if it names a supported language, else null. */
export const parseLanguage = (value: string | null | undefined): Language | null =>
  (LANGUAGES as readonly string[]).includes(value ?? '') ? (value as Language) : null;

/** First supported language among the browser's (`de-AT` → `de`), else English. */
export function pickLanguage(candidates: readonly string[]): Language {
  for (const tag of candidates) {
    const found = parseLanguage(tag.toLowerCase().split('-')[0]);
    if (found) return found;
  }
  return DEFAULT_LANGUAGE;
}

/** The stored choice if valid, else the best browser match, else English. */
export const initialLanguage = (stored: string | null, browser: readonly string[]): Language =>
  parseLanguage(stored) ?? pickLanguage(browser);

/** `text` with `{name}` replaced by `params.name` (unknown names stay as they are). */
export function fillParams(text: string, params?: MessageParams): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

/** `key` in `lang`, with `{name}` placeholders filled from `params`. */
export const translate = (lang: Language, key: MessageKey, params?: MessageParams): string =>
  fillParams(dictionaries[lang][key], params);

export type Translate = (key: MessageKey, params?: MessageParams) => string;
