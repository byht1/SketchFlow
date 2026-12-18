import { describe, expect, it } from 'vitest';
import {
  appendPoint,
  createStrokeId,
  isDrawingPointer,
  smoothPoints,
  toCanvasPoint,
} from '../../src/input/helpers';
import type { StrokePoint } from '../../src/input/types';

const pt = (x: number, y: number, t = 0): StrokePoint => ({ x, y, t });

describe('toCanvasPoint', () => {
  it('converts client coordinates to canvas-local coordinates', () => {
    const p = toCanvasPoint(
      { clientX: 120, clientY: 80, pressure: 0.5 },
      { left: 20, top: 30 },
      42,
    );
    expect(p).toEqual({ x: 100, y: 50, t: 42, pressure: 0.5 });
  });

  it('omits the pressure field when the device reports none', () => {
    const p = toCanvasPoint({ clientX: 10, clientY: 10, pressure: 0 }, { left: 0, top: 0 }, 1);
    expect(p).toEqual({ x: 10, y: 10, t: 1 });
    expect('pressure' in p).toBe(false);
  });
});

describe('isDrawingPointer', () => {
  it('accepts the primary pointer with the main button', () => {
    expect(isDrawingPointer({ isPrimary: true, button: 0, pointerType: 'mouse' })).toBe(true);
    expect(isDrawingPointer({ isPrimary: true, button: 0, pointerType: 'pen' })).toBe(true);
    expect(isDrawingPointer({ isPrimary: true, button: 0, pointerType: 'touch' })).toBe(true);
  });

  it('rejects non-primary pointers and other mouse buttons', () => {
    expect(isDrawingPointer({ isPrimary: false, button: 0, pointerType: 'touch' })).toBe(false);
    expect(isDrawingPointer({ isPrimary: true, button: 2, pointerType: 'mouse' })).toBe(false);
    expect(isDrawingPointer({ isPrimary: true, button: 1, pointerType: 'mouse' })).toBe(false);
  });
});

describe('appendPoint', () => {
  it('appends points that moved far enough', () => {
    const pts = appendPoint([pt(0, 0)], pt(5, 0, 1));
    expect(pts).toHaveLength(2);
  });

  it('drops near-duplicate points', () => {
    const start = [pt(0, 0)];
    expect(appendPoint(start, pt(0.3, 0.2, 1))).toBe(start);
  });

  it('always accepts the first point', () => {
    expect(appendPoint([], pt(1, 1))).toEqual([pt(1, 1)]);
  });
});

describe('smoothPoints', () => {
  it('keeps endpoints and the number of points', () => {
    const pts = [pt(0, 0), pt(1, 5), pt(2, -5), pt(3, 5), pt(4, 0)];
    const s = smoothPoints(pts);
    expect(s).toHaveLength(pts.length);
    expect(s[0]).toEqual(pts[0]);
    expect(s[4]).toEqual(pts[4]);
  });

  it('reduces jitter', () => {
    const pts = [pt(0, 0), pt(1, 5), pt(2, -5), pt(3, 5), pt(4, 0)];
    const s = smoothPoints(pts);
    const amp = (arr: { y: number }[]) => Math.max(...arr.map((p) => Math.abs(p.y)));
    expect(amp(s.slice(1, -1))).toBeLessThan(amp(pts.slice(1, -1)));
  });

  it('returns short inputs unchanged', () => {
    const pts = [pt(0, 0), pt(1, 1)];
    expect(smoothPoints(pts)).toEqual(pts);
  });
});

describe('createStrokeId', () => {
  it('creates unique ids', () => {
    const ids = new Set(Array.from({ length: 50 }, () => createStrokeId()));
    expect(ids.size).toBe(50);
  });
});
