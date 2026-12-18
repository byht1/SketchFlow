import { describe, expect, it } from 'vitest';
import type { DiagramNode } from '../../src/model';
import {
  containsPoint,
  distanceToOutline,
  nodeCenter,
  outlinePointToward,
} from '../../src/model/shapeGeometry';
import type { ShapeKind } from '../../src/recognition';

const node = (shape: ShapeKind, x = 0, y = 0, width = 200, height = 100): DiagramNode => ({
  id: `n-${shape}`,
  shape,
  bounds: { x, y, width, height },
  label: '',
});

describe('shape geometry', () => {
  it('finds the center of the bounds', () => {
    expect(nodeCenter(node('rectangle', 10, 20))).toEqual({ x: 110, y: 70 });
  });

  it('tests containment per shape', () => {
    const corner = { x: 5, y: 5 };
    expect(containsPoint(node('rectangle'), corner)).toBe(true);
    expect(containsPoint(node('ellipse'), corner)).toBe(false);
    expect(containsPoint(node('diamond'), corner)).toBe(false);
    expect(containsPoint(node('diamond'), { x: 100, y: 50 })).toBe(true);
    expect(containsPoint(node('ellipse'), { x: 195, y: 50 })).toBe(true);
  });

  it('scales the shape around its center for containment', () => {
    // inner 60% of a 200x100 rectangle is x 40..160, y 20..80
    expect(containsPoint(node('rectangle'), { x: 45, y: 25 }, 0.6)).toBe(true);
    expect(containsPoint(node('rectangle'), { x: 35, y: 50 }, 0.6)).toBe(false);
  });

  it('measures the distance to the outline', () => {
    expect(distanceToOutline(node('rectangle'), { x: 220, y: 50 })).toBeCloseTo(20);
    expect(distanceToOutline(node('rectangle'), { x: 100, y: 40 })).toBeCloseTo(40);
    expect(distanceToOutline(node('diamond'), { x: 100, y: -10 })).toBeCloseTo(10);
    expect(distanceToOutline(node('ellipse'), { x: 230, y: 50 })).toBeCloseTo(30, 0);
  });

  describe('outline intersection toward a point', () => {
    it('rectangle: hits the side facing the point', () => {
      const n = node('rectangle');
      expect(outlinePointToward(n, { x: 500, y: 50 })).toEqual({ x: 200, y: 50 });
      expect(outlinePointToward(n, { x: 100, y: -300 })).toEqual({ x: 100, y: 0 });
      const diag = outlinePointToward(n, { x: 300, y: 150 }); // direction (200, 100)
      expect(diag.x).toBeCloseTo(200);
      expect(diag.y).toBeCloseTo(100);
    });

    it('ellipse: the point lies on the ellipse', () => {
      const n = node('ellipse');
      expect(outlinePointToward(n, { x: 500, y: 50 })).toEqual({ x: 200, y: 50 });
      const p = outlinePointToward(n, { x: 400, y: 350 });
      const nx = (p.x - 100) / 100;
      const ny = (p.y - 50) / 50;
      expect(nx * nx + ny * ny).toBeCloseTo(1);
      // and it is on the segment center → target
      expect((p.y - 50) / (p.x - 100)).toBeCloseTo(300 / 300);
    });

    it('diamond: the point lies on the diamond edge', () => {
      const n = node('diamond');
      expect(outlinePointToward(n, { x: 100, y: 400 })).toEqual({ x: 100, y: 100 });
      const p = outlinePointToward(n, { x: 400, y: 350 });
      expect(Math.abs(p.x - 100) / 100 + Math.abs(p.y - 50) / 50).toBeCloseTo(1);
      expect((p.y - 50) / (p.x - 100)).toBeCloseTo(1);
    });

    it('returns the center when the point is the center', () => {
      expect(outlinePointToward(node('ellipse'), { x: 100, y: 50 })).toEqual({ x: 100, y: 50 });
    });
  });
});
