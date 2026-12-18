import { describe, expect, it } from 'vitest';
import { landingDictionaries, landingText } from '../../src/landing/i18n';
import { LANGUAGES } from '../../src/ui/i18n';

const keysOf = (o: object) => Object.keys(o).sort();
const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('landing i18n', () => {
  it('has a dictionary for every editor language', () => {
    expect(keysOf(landingDictionaries)).toEqual([...LANGUAGES].sort());
  });

  it('has the same keys in every language', () => {
    for (const lang of LANGUAGES)
      expect(keysOf(landingDictionaries[lang]), lang).toEqual(keysOf(landingDictionaries.en));
  });

  it('has no empty strings', () => {
    for (const lang of LANGUAGES)
      for (const [key, value] of Object.entries(landingDictionaries[lang]))
        expect(value.trim(), `${lang}.${key}`).not.toBe('');
  });

  it('uses the same {placeholders} in every language', () => {
    for (const lang of LANGUAGES)
      for (const [key, value] of Object.entries(landingDictionaries.en))
        expect(
          params(landingDictionaries[lang][key as keyof typeof landingDictionaries.en]),
          `${lang}.${key}`,
        ).toEqual(params(value));
  });

  it('translates German and Ukrainian, not copies English', () => {
    // Brand names (and the German loanword "Export") may repeat; prose must not.
    const same = (lang: 'de' | 'uk') =>
      Object.entries(landingDictionaries.en)
        .filter(([key, value]) => landingDictionaries[lang][key as 'ctaOpen'] === value)
        .map(([key]) => key);
    expect(same('de')).toEqual(['ctaGithub', 'featureExportTitle']);
    expect(same('uk')).toEqual(['ctaGithub']);
  });

  it('fills placeholders', () => {
    expect(landingText('en', 'footerCredit', { elkjs: 'elkjs' })).toBe('Layout made with elkjs.');
    expect(landingText('uk', 'ctaOpen')).toBe('Відкрити редактор');
  });
});
