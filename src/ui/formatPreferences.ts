/**
 * Formatting timing preferences, each in localStorage under its own key. They
 * are personal settings, not part of the diagram. Corrupted values → defaults.
 */
import { useCallback, useState } from 'react';
import { browserStorage, readPreference, writePreference } from '../storage/index.ts';
import type { DrawMode } from './pendingTimer.ts';

export const MODE_KEY = 'sketchflow:mode';
export const RECOGNIZE_DELAY_KEY = 'sketchflow:recognize-delay';
export const AUTOLAYOUT_DELAY_KEY = 'sketchflow:autolayout-delay';

/** "Recognize after pause" choices (ms); 0 = at once. */
export const RECOGNIZE_DELAYS = [0, 500, 1000, 2000, 3000] as const;
/** "Auto-align after pause" choices (ms). */
export const AUTOLAYOUT_DELAYS = [600, 1000, 2000, 3000, 5000] as const;
export const DEFAULT_RECOGNIZE_DELAY = 0;
export const DEFAULT_AUTOLAYOUT_DELAY = 600;

export const parseMode = (v: string | null | undefined): DrawMode =>
  v === 'sketch' ? 'sketch' : 'instant';

/** A stored delay: one of `choices` written as whole ms, else `fallback`. */
export function parseDelay(
  v: string | null | undefined,
  choices: readonly number[],
  fallback: number,
): number {
  if (typeof v !== 'string' || !/^\d{1,6}$/.test(v)) return fallback;
  const n = Number(v);
  return choices.includes(n) ? n : fallback;
}

export const parseRecognizeDelay = (v: string | null | undefined): number =>
  parseDelay(v, RECOGNIZE_DELAYS, DEFAULT_RECOGNIZE_DELAY);
export const parseAutoLayoutDelay = (v: string | null | undefined): number =>
  parseDelay(v, AUTOLAYOUT_DELAYS, DEFAULT_AUTOLAYOUT_DELAY);

export interface FormatPreferences {
  mode: DrawMode;
  setMode: (m: DrawMode) => void;
  recognizeDelay: number;
  setRecognizeDelay: (ms: number) => void;
  autoLayoutDelay: number;
  setAutoLayoutDelay: (ms: number) => void;
}

function useStored<T>(key: string, parse: (v: string | null) => T, format: (v: T) => string) {
  const [storage] = useState(browserStorage);
  const [value, setValue] = useState(() => parse(readPreference(storage, key)));
  const set = useCallback(
    (next: T) => {
      writePreference(storage, key, format(next));
      setValue(next);
    },
    [storage, key, format],
  );
  return [value, set] as const;
}

const asText = (v: number | string): string => String(v);

/** The draw mode and the two formatting delays, stored as the user changes them. */
export function useFormatPreferences(): FormatPreferences {
  const [mode, setMode] = useStored<DrawMode>(MODE_KEY, parseMode, asText);
  const [recognizeDelay, setRecognizeDelay] = useStored(
    RECOGNIZE_DELAY_KEY,
    parseRecognizeDelay,
    asText,
  );
  const [autoLayoutDelay, setAutoLayoutDelay] = useStored(
    AUTOLAYOUT_DELAY_KEY,
    parseAutoLayoutDelay,
    asText,
  );
  return { mode, setMode, recognizeDelay, setRecognizeDelay, autoLayoutDelay, setAutoLayoutDelay };
}
