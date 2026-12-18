import { describe, expect, it } from 'vitest';
import { combineArrow, COMBINE_DISTANCE, COMBINE_WINDOW_MS } from '../../src/recognition';
import type { RecentLine } from '../../src/recognition';

const line: RecentLine = { from: { x: 0, y: 0 }, to: { x: 200, y: 0 }, time: 1000 };

describe('combineArrow', () => {
  it('points the arrow at the end of the line nearest the head tip', () => {
    const r = combineArrow(line, { tip: { x: 205, y: 4 } }, 1500);
    expect(r).toEqual({ from: { x: 0, y: 0 }, to: { x: 200, y: 0 } });
  });

  it('can point the arrow at the start of the line', () => {
    const r = combineArrow(line, { tip: { x: -6, y: 3 } }, 1500);
    expect(r).toEqual({ from: { x: 200, y: 0 }, to: { x: 0, y: 0 } });
  });

  it('rejects a head too far from both ends', () => {
    expect(combineArrow(line, { tip: { x: 100, y: 0 } }, 1500)).toBeNull();
    expect(combineArrow(line, { tip: { x: 200 + COMBINE_DISTANCE + 1, y: 0 } }, 1500)).toBeNull();
  });

  it('accepts a head exactly at the distance limit', () => {
    expect(combineArrow(line, { tip: { x: 200 + COMBINE_DISTANCE, y: 0 } }, 1500)).not.toBeNull();
  });

  it('rejects a head drawn too late', () => {
    expect(combineArrow(line, { tip: { x: 200, y: 0 } }, 1000 + COMBINE_WINDOW_MS + 1)).toBeNull();
    expect(combineArrow(line, { tip: { x: 200, y: 0 } }, 1000 + COMBINE_WINDOW_MS)).not.toBeNull();
  });

  it('rejects when there is no previous line or time runs backwards', () => {
    expect(combineArrow(null, { tip: { x: 200, y: 0 } }, 1500)).toBeNull();
    expect(combineArrow(line, { tip: { x: 200, y: 0 } }, 500)).toBeNull();
  });
});
