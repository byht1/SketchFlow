import { describe, expect, it } from 'vitest';
import { dictionaries, pickLocale, translate } from '../../src/ui/i18n';

describe('i18n', () => {
  it('picks Ukrainian for uk* languages and English otherwise', () => {
    expect(pickLocale('uk')).toBe('uk');
    expect(pickLocale('uk-UA')).toBe('uk');
    expect(pickLocale('en-US')).toBe('en');
    expect(pickLocale('de')).toBe('en');
    expect(pickLocale(undefined)).toBe('en');
  });

  it('has the same keys in every dictionary', () => {
    expect(Object.keys(dictionaries.uk).sort()).toEqual(Object.keys(dictionaries.en).sort());
  });

  it('has no empty strings', () => {
    for (const dict of Object.values(dictionaries)) {
      for (const value of Object.values(dict)) expect(value.trim()).not.toBe('');
    }
  });

  it('translates a key for a locale', () => {
    expect(translate('en', 'clear')).toBe('Clear');
    expect(translate('uk', 'clear')).toBe('Очистити');
  });
});
