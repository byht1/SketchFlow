import { describe, expect, it } from 'vitest';
import { readPreference, writePreference } from '../../src/storage';
import type { KeyValueStorage } from '../../src/storage';

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

const broken: KeyValueStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {},
};

describe('preferences', () => {
  it('writes and reads a value under its key', () => {
    const s = memory();
    expect(writePreference(s, 'sketchflow:theme', 'dark')).toBe(true);
    expect(readPreference(s, 'sketchflow:theme')).toBe('dark');
    expect(readPreference(s, 'sketchflow:language')).toBeNull();
  });

  it('never throws when storage is missing or fails', () => {
    expect(readPreference(null, 'k')).toBeNull();
    expect(writePreference(null, 'k', 'v')).toBe(false);
    expect(readPreference(broken, 'k')).toBeNull();
    expect(writePreference(broken, 'k', 'v')).toBe(false);
  });
});
