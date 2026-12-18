/**
 * Colour theme (pure apart from applyTheme). Modes: follow the OS, or force light
 * or dark. The CSS reads `data-theme` on <html>; see styles.css for the tokens.
 * The inline script in index.html and app/index.html repeats parse + resolve to avoid a flash on load
 * (tests/ui/themeBoot.test.ts keeps both in sync).
 */
export const THEME_MODES = ['system', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type ResolvedTheme = 'light' | 'dark';

export const DEFAULT_THEME_MODE: ThemeMode = 'system';

/** localStorage key of the chosen mode (separate from the diagram autosave). */
export const THEME_KEY = 'sketchflow:theme';

/** Media query of the OS dark preference. */
export const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Page background per theme, for the `theme-color` meta (browser chrome). */
export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: '#fbfbf9',
  dark: '#16181d',
};

/** A stored mode if valid, else the default (corrupted values are ignored). */
export const parseThemeMode = (value: string | null | undefined): ThemeMode =>
  (THEME_MODES as readonly string[]).includes(value ?? '')
    ? (value as ThemeMode)
    : DEFAULT_THEME_MODE;

export const resolveTheme = (mode: ThemeMode, prefersDark: boolean): ResolvedTheme =>
  mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;

/** The mode after `mode` in the toolbar cycle. */
export const nextThemeMode = (mode: ThemeMode): ThemeMode =>
  THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length]!;

/** Set `data-theme` and `color-scheme` on `root`, and the browser chrome colour. */
export function applyTheme(theme: ResolvedTheme, root: HTMLElement, meta: Element | null): void {
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  meta?.setAttribute('content', THEME_COLORS[theme]);
}
