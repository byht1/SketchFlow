import { describe, expect, it } from 'vitest';
import { diamondPoints, smoothPath } from '../../src/render/paths';

describe('smoothPath', () => {
  it('returns an empty path for no points', () => {
    expect(smoothPath([])).toBe('');
  });

  it('draws a dot-like segment for one point', () => {
    expect(smoothPath([{ x: 1, y: 2 }])).toBe('M1 2 L1 2');
  });

  it('draws a straight line for two points', () => {
    expect(
      smoothPath([
        { x: 0, y: 0 },
        { x: 10, y: 5 },
      ]),
    ).toBe('M0 0 L10 5');
  });

  it('uses quadratic curves through midpoints for longer strokes', () => {
    const d = smoothPath([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
    expect(d).toBe('M0 0 Q10 0 10 5 L10 10');
  });
});

describe('diamondPoints', () => {
  it('puts corners at edge midpoints', () => {
    expect(diamondPoints({ x: 0, y: 0, width: 10, height: 20 })).toBe('5,0 10,10 5,20 0,10');
  });
});
