import { describe, expect, it } from 'vitest';
import { distanceToPolyline } from '../../src/geometry/path';
import { SHAPE_KINDS } from '../../src/model';
import type { DiagramNode, ShapeKind } from '../../src/model';
import {
  containsPoint,
  distanceToOutline,
  outlinePointAxisAligned,
  outlinePointToward,
  outlinePolygon,
} from '../../src/model/shapeGeometry';
import { cylinderCap, parallelogramSlant, roundedRadius } from '../../src/model/shapeOutline';

const node = (shape: ShapeKind, x = 0, y = 0, width = 200, height = 100): DiagramNode => ({
  id: `n-${shape}`,
  shape,
  bounds: { x, y, width, height },
  label: '',
});

const onOutline = (n: DiagramNode, p: { x: number; y: number }) =>
  distanceToPolyline(p, outlinePolygon(n), true);

describe('new shapes: dimensions', () => {
  it('rounded: the radius is half the short side (a pill)', () => {
    expect(roundedRadius({ x: 0, y: 0, width: 200, height: 100 })).toBe(50);
    expect(roundedRadius({ x: 0, y: 0, width: 40, height: 100 })).toBe(20);
  });

  it('parallelogram: slanted about 15°, at most a third of the width', () => {
    expect(parallelogramSlant({ x: 0, y: 0, width: 200, height: 100 })).toBeCloseTo(26.79, 1);
    expect(parallelogramSlant({ x: 0, y: 0, width: 30, height: 100 })).toBeCloseTo(10);
  });

  it('cylinder: the cap is a flat ellipse', () => {
    expect(cylinderCap({ x: 0, y: 0, width: 200, height: 100 })).toBeCloseTo(15);
    expect(cylinderCap({ x: 0, y: 0, width: 20, height: 100 })).toBeCloseTo(5);
  });
});

describe('new shapes: containment', () => {
  it('rounded: corners are outside, the straight middle is inside', () => {
    const n = node('rounded');
    expect(containsPoint(n, { x: 3, y: 3 })).toBe(false);
    expect(containsPoint(n, { x: 100, y: 2 })).toBe(true);
    expect(containsPoint(n, { x: 2, y: 50 })).toBe(true);
    // On the end arc: center (50, 50), radius 50 → (50 - 35.36, 50 - 35.36) is on it.
    expect(containsPoint(n, { x: 15.5, y: 15.5 })).toBe(true);
    expect(containsPoint(n, { x: 13.5, y: 13.5 })).toBe(false);
  });

  it('parallelogram: the slanted corners are outside', () => {
    const n = node('parallelogram');
    expect(containsPoint(n, { x: 5, y: 5 })).toBe(false); // top-left cut
    expect(containsPoint(n, { x: 195, y: 95 })).toBe(false); // bottom-right cut
    expect(containsPoint(n, { x: 195, y: 5 })).toBe(true);
    expect(containsPoint(n, { x: 5, y: 95 })).toBe(true);
  });

  it('cylinder: the corners above the top cap are outside', () => {
    const n = node('cylinder');
    expect(containsPoint(n, { x: 2, y: 2 })).toBe(false);
    expect(containsPoint(n, { x: 100, y: 1 })).toBe(true);
    expect(containsPoint(n, { x: 2, y: 50 })).toBe(true);
    expect(containsPoint(n, { x: 2, y: 98 })).toBe(false);
  });

  it('scales every shape around its center', () => {
    for (const shape of SHAPE_KINDS) {
      const n = node(shape);
      expect(containsPoint(n, { x: 100, y: 50 }, 0.6), shape).toBe(true);
      expect(containsPoint(n, { x: 100, y: 15 }, 0.6), shape).toBe(false);
      expect(containsPoint(n, { x: 35, y: 50 }, 0.6), shape).toBe(false);
    }
  });
});

describe('new shapes: outline', () => {
  it('every outline is closed around the center and stays inside the bounds', () => {
    for (const shape of SHAPE_KINDS) {
      const poly = outlinePolygon(node(shape, 10, 20));
      expect(poly.length, shape).toBeGreaterThanOrEqual(4);
      for (const p of poly) {
        expect(p.x, shape).toBeGreaterThanOrEqual(10 - 1e-9);
        expect(p.x, shape).toBeLessThanOrEqual(210 + 1e-9);
        expect(p.y, shape).toBeGreaterThanOrEqual(20 - 1e-9);
        expect(p.y, shape).toBeLessThanOrEqual(120 + 1e-9);
      }
    }
  });

  it('measures the distance to the outline', () => {
    expect(distanceToOutline(node('rounded'), { x: 100, y: -10 })).toBeCloseTo(10);
    expect(distanceToOutline(node('cylinder'), { x: 230, y: 50 })).toBeCloseTo(30);
    expect(distanceToOutline(node('parallelogram'), { x: 100, y: 110 })).toBeCloseTo(10);
  });

  it('a ray toward any point meets the outline on the segment from the center', () => {
    const targets = [
      { x: 500, y: 50 },
      { x: -300, y: 60 },
      { x: 100, y: -400 },
      { x: 90, y: 400 },
      { x: 400, y: 350 },
      { x: -200, y: -250 },
    ];
    for (const shape of SHAPE_KINDS) {
      const n = node(shape);
      for (const t of targets) {
        const p = outlinePointToward(n, t);
        expect(onOutline(n, p), `${shape} → ${t.x},${t.y}`).toBeLessThan(0.25);
        // Collinear with center → target and on the target's side.
        const cross = (p.x - 100) * (t.y - 50) - (p.y - 50) * (t.x - 100);
        expect(Math.abs(cross), shape).toBeLessThan(1e-6 * Math.hypot(t.x, t.y) * 200);
        expect((p.x - 100) * (t.x - 100) + (p.y - 50) * (t.y - 50), shape).toBeGreaterThan(0);
      }
    }
  });

  it('axis-aligned approach lands on the facing side', () => {
    for (const shape of SHAPE_KINDS) {
      const n = node(shape);
      const fromAbove = outlinePointAxisAligned(n, { x: 120, y: -50 })!;
      expect(fromAbove.x, shape).toBe(120);
      expect(fromAbove.y, shape).toBeLessThan(50);
      expect(onOutline(n, fromAbove), shape).toBeLessThan(0.25);
      const fromRight = outlinePointAxisAligned(n, { x: 400, y: 40 })!;
      expect(fromRight.y, shape).toBe(40);
      expect(fromRight.x, shape).toBeGreaterThan(100);
      expect(onOutline(n, fromRight), shape).toBeLessThan(0.25);
      expect(outlinePointAxisAligned(n, { x: 400, y: 400 }), shape).toBeNull();
    }
  });

  it('cylinder: a vertical approach from above meets the top arc', () => {
    const p = outlinePointAxisAligned(node('cylinder'), { x: 100, y: -50 })!;
    expect(p.x).toBe(100);
    expect(p.y).toBeCloseTo(0, 6);
    const side = outlinePointAxisAligned(node('cylinder'), { x: 2, y: -50 })!;
    expect(side.y).toBeGreaterThan(5);
  });
});
