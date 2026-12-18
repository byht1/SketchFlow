/**
 * Autosave to localStorage (or any key-value storage). Pure apart from the
 * injected storage, timer and logger, so it is unit-tested with fakes.
 */
import { deserialize, serialize } from '../export/json.ts';
import type { Diagram } from '../model/types.ts';

export const AUTOSAVE_KEY = 'sketchflow:autosave';
/** Debounce (ms) between the last change and the write. */
export const AUTOSAVE_DELAY_MS = 500;

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type Warn = (message: string, ...details: unknown[]) => void;

/** `window.localStorage`, or null where it is missing or blocked (e.g. privacy mode). */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * The autosaved diagram, or null if there is none. Corrupted or unreadable data is
 * ignored with a warning (the app then starts empty).
 */
export function loadAutosave(
  storage: KeyValueStorage | null,
  warn: Warn = console.warn,
): Diagram | null {
  if (!storage) return null;
  let text: string | null;
  try {
    text = storage.getItem(AUTOSAVE_KEY);
  } catch (err) {
    warn('SketchFlow: cannot read the autosaved diagram; starting empty.', err);
    return null;
  }
  if (text === null) return null;
  try {
    return deserialize(text);
  } catch (err) {
    warn('SketchFlow: ignoring a corrupted autosaved diagram; starting empty.', err);
    return null;
  }
}

/** Write `d` now. Returns false (with a warning) if the storage refuses, e.g. it is full. */
export function writeAutosave(
  storage: KeyValueStorage | null,
  d: Diagram,
  warn: Warn = console.warn,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(AUTOSAVE_KEY, serialize(d));
    return true;
  } catch (err) {
    warn('SketchFlow: autosave failed.', err);
    return false;
  }
}

export interface Autosaver {
  /** Save `d` after the debounce delay; a newer call replaces a pending one. */
  schedule(d: Diagram): void;
  /** Write the pending diagram now (e.g. when the page is hidden). */
  flush(): void;
  /** Drop the pending write. */
  cancel(): void;
}

export interface AutosaverOptions {
  delayMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  warn?: Warn;
}

export function createAutosaver(
  storage: KeyValueStorage | null,
  opts: AutosaverOptions = {},
): Autosaver {
  const delay = opts.delayMs ?? AUTOSAVE_DELAY_MS;
  const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const warn = opts.warn ?? console.warn;
  let pending: Diagram | null = null;
  let timer: unknown = null;
  let last: Diagram | null = null;

  const flush = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    const d = pending;
    pending = null;
    // Skip rewriting the same snapshot (e.g. a flush right after the timed write).
    if (d && d !== last && writeAutosave(storage, d, warn)) last = d;
  };

  return {
    schedule(d) {
      pending = d;
      if (timer !== null) clearTimer(timer);
      timer = setTimer(flush, delay);
    },
    flush,
    cancel() {
      if (timer !== null) clearTimer(timer);
      timer = null;
      pending = null;
    },
  };
}
