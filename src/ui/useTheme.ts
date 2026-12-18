import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { browserStorage, readPreference, writePreference } from '../storage/index.ts';
import { applyTheme, DARK_QUERY, parseThemeMode, resolveTheme, THEME_KEY } from './theme.ts';
import type { ResolvedTheme, ThemeMode } from './theme.ts';

const darkQuery = (): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(DARK_QUERY)
    : null;

/** Re-render when the OS switches between light and dark. */
function subscribe(onChange: () => void): () => void {
  const query = darkQuery();
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

const prefersDark = (): boolean => darkQuery()?.matches ?? false;

export interface ThemeState {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
}

/**
 * The stored theme mode, live OS preference, and the resolved theme applied to
 * <html>. Changing the mode stores it.
 */
export function useTheme(): ThemeState {
  const [storage] = useState(browserStorage);
  const [mode, setModeState] = useState<ThemeMode>(() =>
    parseThemeMode(readPreference(storage, THEME_KEY)),
  );
  const osDark = useSyncExternalStore(subscribe, prefersDark, () => false);
  const resolved = resolveTheme(mode, osDark);

  useLayoutEffect(() => {
    applyTheme(
      resolved,
      document.documentElement,
      document.querySelector('meta[name="theme-color"]'),
    );
  }, [resolved]);

  const setMode = useCallback(
    (next: ThemeMode) => {
      writePreference(storage, THEME_KEY, next);
      setModeState(next);
    },
    [storage],
  );
  return { mode, resolved, setMode };
}
