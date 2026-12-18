/**
 * Small UI preferences (theme, language) in localStorage, each under its own key.
 * Never throws: blocked or full storage just means "no stored choice".
 */
import type { KeyValueStorage } from './autosave.ts';

/** The stored text for `key`, or null if there is none or storage fails. */
export function readPreference(storage: KeyValueStorage | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/** Store `value` under `key`. Returns false if storage is missing or refuses. */
export function writePreference(
  storage: KeyValueStorage | null,
  key: string,
  value: string,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
