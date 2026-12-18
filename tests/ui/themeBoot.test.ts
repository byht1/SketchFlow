// @vitest-environment jsdom
/**
 * The inline script in each page sets the theme before the page renders. It cannot
 * import theme.ts, so this test runs it and checks it agrees with theme.ts.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseThemeMode, resolveTheme, THEME_COLORS, THEME_KEY } from '../../src/ui/theme';

afterEach(() => vi.unstubAllGlobals());

const PAGES = ['index.html', 'app/index.html'];

for (const page of PAGES) {
  const html = readFileSync(resolve(process.cwd(), page), 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;

  function boot(stored: string | null, osDark: boolean) {
    document.head.innerHTML = '<meta name="theme-color" content="#000000" />';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
    localStorage.clear();
    if (stored !== null) localStorage.setItem(THEME_KEY, stored);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: osDark && q.includes('dark') }));
    new Function(script)();
    return {
      theme: document.documentElement.dataset.theme,
      scheme: document.documentElement.style.colorScheme,
      meta: document.querySelector('meta[name="theme-color"]')!.getAttribute('content'),
    };
  }

  describe(`${page} theme boot script`, () => {
    it('is a classic inline script placed in <head>, before the app module', () => {
      expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('</head>'));
      expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('type="module"'));
    });

    for (const stored of [null, 'system', 'light', 'dark', 'garbage']) {
      for (const osDark of [false, true]) {
        it(`matches theme.ts for stored=${stored} osDark=${osDark}`, () => {
          const expected = resolveTheme(parseThemeMode(stored), osDark);
          expect(boot(stored, osDark)).toEqual({
            theme: expected,
            scheme: expected,
            meta: THEME_COLORS[expected],
          });
        });
      }
    }

    it('follows the system when storage throws', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      expect(boot(null, true).theme).toBe('dark');
      expect(boot(null, false).theme).toBe('light');
      vi.restoreAllMocks();
    });

    it('copes with a browser without matchMedia', () => {
      document.head.innerHTML = '';
      vi.stubGlobal('matchMedia', undefined);
      localStorage.clear();
      new Function(script)();
      expect(document.documentElement.dataset.theme).toBe('light');
    });
  });
}
