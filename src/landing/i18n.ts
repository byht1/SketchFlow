/**
 * Landing page strings. Languages, detection and the stored choice are the
 * editor's (src/ui/i18n.ts), so both pages always speak the same language.
 */
import { fillParams } from '../ui/i18n.ts';
import type { Language, MessageParams } from '../ui/i18n.ts';
import { de } from './locales/de.ts';
import { en } from './locales/en.ts';
import type { LandingDictionary, LandingKey } from './locales/en.ts';
import { uk } from './locales/uk.ts';

export type { LandingDictionary, LandingKey };

export const landingDictionaries: Record<Language, LandingDictionary> = { en, de, uk };

/** `key` in `lang`, with `{name}` placeholders filled from `params`. */
export const landingText = (lang: Language, key: LandingKey, params?: MessageParams): string =>
  fillParams(landingDictionaries[lang][key], params);
