import { describe, expect, it } from 'vitest';
import {
  add,
  angleOf,
  boundingBox,
  centroid,
  closestPointOnSegment,
  distance,
  distanceToPolyline,
  dot,
  lerp,
  normalize,
  pathLength,
  pointToSegmentDistance,
  rectCenter,
  rectContains,
  resample,
  rotateAround,
  scale,
  sub,
  turnAngle,
  vlen,
} from '../../src/geometry';

describe('vec', () => {
  it('adds, subtracts, scales', () => {
    expect(add({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: 4, y: 6 });
    expect(sub({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: -2, y: -2 });
    expect(scale({ x: 1, y: -2 }, 3)).toEqual({ x: 3, y: -6 });
    expect(dot({ x: 1, y: 2 }, { x: 3, y: 4 })).toBe(11);
  });

  it('measures length and distance', () => {
    expect(vlen({ x: 3, y: 4 })).toBe(5);
    expect(distance({ x: 1, y: 1 }, { x: 4, y: 5 })).toBe(5);
  });

  it('normalizes, with zero vector staying zero', () => {
    const n = normalize({ x: 10, y: 0 });
    expect(n).toEqual({ x: 1, y: 0 });
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('interpolates', () => {
    expect(lerp({ x: 0, y: 0 }, { x: 10, y: 20 }, 0.25)).toEqual({ x: 2.5, y: 5 });
  });

  it('computes angles', () => {
    expect(angleOf({ x: 0, y: 1 })).toBeCloseTo(Math.PI / 2);
    // right then down (screen coords) is a +90° turn
    expect(turnAngle({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(Math.PI / 2);
    expect(turnAngle({ x: 1, y: 0 }, { x: -1, y: 0.0001 })).toBeCloseTo(Math.PI, 3);
    expect(turnAngle({ x: 1, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(0);
  });

  it('rotates around a center', () => {
    const r = rotateAround({ x: 2, y: 1 }, { x: 1, y: 1 }, Math.PI / 2);
    expect(r.x).toBeCloseTo(1);
    expect(r.y).toBeCloseTo(2);
  });
});

describe('rect', () => {
  it('computes the bounding box', () => {
    expect(
      boundingBox([
        { x: 3, y: 4 },
        { x: -1, y: 10 },
        { x: 5, y: 2 },
      ]),
    ).toEqual({ x: -1, y: 2, width: 6, height: 8 });
  });

  it('returns an empty rect for no points', () => {
    expect(boundingBox([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it('finds center and containment', () => {
    const r = { x: 0, y: 0, width: 10, height: 20 };
    expect(rectCenter(r)).toEqual({ x: 5, y: 10 });
    expect(rectContains(r, { x: 5, y: 5 })).toBe(true);
    expect(rectContains(r, { x: 11, y: 5 })).toBe(false);
  });
});

describe('path', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];

  it('measures path length', () => {
    expect(pathLength(square)).toBe(30);
    expect(pathLength([])).toBe(0);
    expect(pathLength([{ x: 1, y: 1 }])).toBe(0);
  });

  it('resamples to N equidistant points', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 10, y: 0 },
    ];
    const r = resample(line, 11);
    expect(r).toHaveLength(11);
    r.forEach((p, i) => {
      expect(p.x).toBeCloseTo(i);
      expect(p.y).toBeCloseTo(0);
    });
  });

  it('resamples degenerate input', () => {
    expect(resample([], 5)).toEqual([]);
    expect(resample([{ x: 2, y: 3 }], 3)).toEqual([
      { x: 2, y: 3 },
      { x: 2, y: 3 },
      { x: 2, y: 3 },
    ]);
  });

  it('computes the centroid', () => {
    expect(centroid(square)).toEqual({ x: 5, y: 5 });
  });

  it('measures distance from a point to a segment', () => {
    expect(pointToSegmentDistance({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(pointToSegmentDistance({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(pointToSegmentDistance({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBeCloseTo(
      Math.SQRT2,
    );
    expect(closestPointOnSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toEqual({
      x: 5,
      y: 0,
    });
  });

  it('measures distance to an open or closed polyline', () => {
    expect(distanceToPolyline({ x: -2, y: 5 }, square, false)).toBeCloseTo(Math.hypot(2, 5));
    expect(distanceToPolyline({ x: -2, y: 5 }, square, true)).toBeCloseTo(2);
  });
});
