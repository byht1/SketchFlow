// @vitest-environment jsdom
/**
 * The landing page's inline language script hides the English HTML until
 * main.ts has translated it. It cannot import i18n.ts, so this test runs it and
 * checks it agrees with initialLanguage().
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialLanguage, LANGUAGE_KEY } from '../../src/ui/i18n';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
const script = scripts.find((s) => s.includes(LANGUAGE_KEY))!;

function boot(stored: string | null, browser: string[]) {
  const root = document.documentElement;
  root.removeAttribute('data-lang-pending');
  root.lang = 'en';
  localStorage.clear();
  if (stored !== null) localStorage.setItem(LANGUAGE_KEY, stored);
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(browser);
  new Function(script)();
  return { lang: root.lang, pending: root.hasAttribute('data-lang-pending') };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('index.html language boot script', () => {
  it('is an inline script in <head>, before the landing module', () => {
    expect(script).toBeDefined();
    expect(html.indexOf(script)).toBeLessThan(html.indexOf('type="module"'));
  });

  const cases: [string | null, string[]][] = [
    [null, ['en-US']],
    [null, ['de-AT', 'en']],
    [null, ['uk-UA']],
    [null, ['fr-FR', 'uk']],
    [null, ['fr', 'pl']],
    [null, []],
    ['de', ['uk-UA']],
    ['en', ['de-DE']],
    ['garbage', ['DE']],
  ];
  for (const [stored, browser] of cases) {
    it(`matches initialLanguage for stored=${stored} browser=${browser.join(',')}`, () => {
      const expected = initialLanguage(stored, browser);
      expect(boot(stored, browser)).toEqual({ lang: expected, pending: expected !== 'en' });
    });
  }

  it('never hides the page for long', () => {
    vi.useFakeTimers();
    expect(boot('uk', []).pending).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(document.documentElement.hasAttribute('data-lang-pending')).toBe(false);
  });
});
