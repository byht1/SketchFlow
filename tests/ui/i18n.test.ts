import { describe, expect, it } from 'vitest';
import {
  dictionaries,
  initialLanguage,
  LANGUAGE_KEY,
  LANGUAGE_NAMES,
  LANGUAGES,
  parseLanguage,
  pickLanguage,
  translate,
} from '../../src/ui/i18n';

const keysOf = (o: object) => Object.keys(o).sort();

describe('i18n', () => {
  it('offers English, German and Ukrainian with native names', () => {
    expect(LANGUAGES).toEqual(['en', 'de', 'uk']);
    expect(LANGUAGE_NAMES).toEqual({ en: 'English', de: 'Deutsch', uk: 'Українська' });
  });

  it('picks the first supported language by prefix, else English', () => {
    expect(pickLanguage(['uk-UA', 'en'])).toBe('uk');
    expect(pickLanguage(['de-AT'])).toBe('de');
    expect(pickLanguage(['DE'])).toBe('de');
    expect(pickLanguage(['fr-FR', 'de-CH', 'en'])).toBe('de');
    expect(pickLanguage(['en-US', 'uk'])).toBe('en');
    expect(pickLanguage(['fr', 'pl'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
    // "ukr"/"dex" are not "uk"/"de".
    expect(pickLanguage(['dex', 'ukr'])).toBe('en');
  });

  it('parses a stored language and rejects anything else', () => {
    expect(parseLanguage('de')).toBe('de');
    expect(parseLanguage('uk')).toBe('uk');
    expect(parseLanguage('fr')).toBeNull();
    expect(parseLanguage('')).toBeNull();
    expect(parseLanguage(null)).toBeNull();
  });

  it('prefers the stored choice, then the browser languages', () => {
    expect(initialLanguage('uk', ['de-DE'])).toBe('uk');
    expect(initialLanguage(null, ['de-DE'])).toBe('de');
    expect(initialLanguage('garbage', ['de-DE'])).toBe('de');
    expect(initialLanguage(null, [])).toBe('en');
    expect(LANGUAGE_KEY).toBe('sketchflow:language');
  });

  it('has the same keys in every dictionary', () => {
    for (const lang of LANGUAGES)
      expect(keysOf(dictionaries[lang])).toEqual(keysOf(dictionaries.en));
  });

  it('has no empty translations', () => {
    for (const lang of LANGUAGES) {
      for (const [key, value] of Object.entries(dictionaries[lang]))
        expect(value.trim(), `${lang}.${key}`).not.toBe('');
    }
  });

  it('uses the same {placeholders} in every language', () => {
    const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const lang of LANGUAGES) {
      for (const [key, value] of Object.entries(dictionaries.en))
        expect(
          params(dictionaries[lang][key as keyof typeof dictionaries.en]),
          `${lang}.${key}`,
        ).toEqual(params(value));
    }
  });

  it('translates a key for a language', () => {
    expect(translate('en', 'clear')).toBe('Clear');
    expect(translate('de', 'clear')).toBe('Leeren');
    expect(translate('uk', 'clear')).toBe('Очистити');
  });

  it('fills {name} parameters and leaves unknown ones as they are', () => {
    expect(translate('en', 'openErrorTooLarge', { max: 20 })).toBe(
      'The file is too large (max. 20 MB)',
    );
    expect(translate('de', 'themeTitle', { mode: 'Hell', next: 'Dunkel' })).toContain('Hell');
    expect(translate('en', 'openErrorTooLarge')).toContain('{max}');
  });
});
