import { describe, expect, it } from 'vitest';
import { formatSnap, parseSnap, SNAP_KEY } from '../../src/ui/snapPreference';

describe('snap preference', () => {
  it('is on unless stored as off; corrupted values count as on', () => {
    expect(SNAP_KEY).toBe('sketchflow:snap');
    expect(parseSnap(null)).toBe(true);
    expect(parseSnap('on')).toBe(true);
    expect(parseSnap('garbage')).toBe(true);
    expect(parseSnap('off')).toBe(false);
    expect(parseSnap(formatSnap(false))).toBe(false);
    expect(parseSnap(formatSnap(true))).toBe(true);
  });
});
