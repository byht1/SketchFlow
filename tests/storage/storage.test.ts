import { describe, expect, it, vi } from 'vitest';
import { serialize } from '../../src/export';
import { emptyDiagram } from '../../src/model';
import {
  AUTOSAVE_KEY,
  createAutosaver,
  fileName,
  loadAutosave,
  readFileText,
  writeAutosave,
} from '../../src/storage';
import type { KeyValueStorage } from '../../src/storage';
import { sample } from '../export/sample';

class FakeStorage implements KeyValueStorage {
  data = new Map<string, string>();
  writes = 0;
  full = false;
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.full) throw new Error('QuotaExceededError');
    this.writes++;
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

/** Manual timers: `run()` fires everything that is pending. */
function fakeTimers() {
  let next = 1;
  const pending = new Map<number, () => void>();
  return {
    setTimer: (fn: () => void) => {
      pending.set(next, fn);
      return next++;
    },
    clearTimer: (h: unknown) => pending.delete(h as number),
    run: () => {
      const fns = [...pending.values()];
      pending.clear();
      fns.forEach((f) => f());
    },
    count: () => pending.size,
  };
}

describe('loadAutosave', () => {
  it('returns null without storage or without a saved diagram', () => {
    expect(loadAutosave(null)).toBeNull();
    expect(loadAutosave(new FakeStorage())).toBeNull();
  });

  it('restores a saved diagram', () => {
    const s = new FakeStorage();
    s.setItem(AUTOSAVE_KEY, serialize(sample()));
    expect(loadAutosave(s)).toEqual(sample());
  });

  it('ignores corrupted data with a warning', () => {
    const s = new FakeStorage();
    s.setItem(AUTOSAVE_KEY, '{"format":"sketchflow","version":1,"diagram":{"nodes":7}}');
    const warn = vi.fn();
    expect(loadAutosave(s, warn)).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls[0]![0])).toMatch(/corrupted/);
  });

  it('survives a storage that throws on read', () => {
    const warn = vi.fn();
    const s: KeyValueStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(loadAutosave(s, warn)).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe('writeAutosave', () => {
  it('writes the file format and reports a full storage', () => {
    const s = new FakeStorage();
    expect(writeAutosave(s, emptyDiagram())).toBe(true);
    expect(JSON.parse(s.getItem(AUTOSAVE_KEY)!).format).toBe('sketchflow');
    s.full = true;
    const warn = vi.fn();
    expect(writeAutosave(s, sample(), warn)).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe('createAutosaver', () => {
  it('debounces: many changes, one write of the latest diagram', () => {
    const s = new FakeStorage();
    const timers = fakeTimers();
    const saver = createAutosaver(s, timers);
    const a = emptyDiagram();
    const b = sample();
    saver.schedule(a);
    saver.schedule(b);
    expect(timers.count()).toBe(1);
    expect(s.writes).toBe(0);
    timers.run();
    expect(s.writes).toBe(1);
    expect(loadAutosave(s)).toEqual(b);
  });

  it('flushes now, skips rewriting the same snapshot, and can cancel', () => {
    const s = new FakeStorage();
    const timers = fakeTimers();
    const saver = createAutosaver(s, timers);
    const d = sample();
    saver.schedule(d);
    saver.flush();
    expect(s.writes).toBe(1);
    expect(timers.count()).toBe(0);
    saver.schedule(d);
    saver.flush();
    expect(s.writes).toBe(1);
    saver.schedule(emptyDiagram());
    saver.cancel();
    timers.run();
    expect(s.writes).toBe(1);
  });
});

describe('files', () => {
  it('names files with a local timestamp', () => {
    expect(fileName('.svg', new Date(2026, 11, 18, 9, 5))).toBe('sketchflow-2026-12-18-0905.svg');
    expect(fileName('.sketchflow.json', new Date(2026, 0, 2, 23, 59))).toBe(
      'sketchflow-2026-01-02-2359.sketchflow.json',
    );
  });

  it('refuses files that are too large', async () => {
    const file = new File(['x'.repeat(20)], 'big.json');
    await expect(readFileText(file, 10)).rejects.toThrow(/too large/);
    await expect(readFileText(file, 100)).resolves.toBe('x'.repeat(20));
  });
});
