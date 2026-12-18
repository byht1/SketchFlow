import { describe, expect, it } from 'vitest';
import type { Rect, Vec } from '../../src/geometry';
import { PORT_STUB, routeBetweenPorts } from '../../src/model/portRoute';
import { portDirection, portPoint } from '../../src/model/ports';
import type { Port } from '../../src/model/ports';

const box = (x: number, y: number, width = 100, height = 60): Rect => ({ x, y, width, height });
const at = (r: Rect, p: Port) => portPoint({ shape: 'rectangle', bounds: r }, p);

const route = (ra: Rect, pa: Port, rb: Rect, pb: Port) =>
  routeBetweenPorts(at(ra, pa), portDirection(pa), at(rb, pb), portDirection(pb), [ra, rb]);

const orthogonal = (pts: Vec[]) =>
  pts.slice(1).every((p, i) => p.x === pts[i]!.x || p.y === pts[i]!.y);

const segLen = (a: Vec, b: Vec) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Does any segment pass through the open inside of `r`? */
function cuts(pts: Vec[], r: Rect): boolean {
  return pts.slice(1).some((q, i) => {
    const p = pts[i]!;
    return (
      Math.min(p.x, q.x) < r.x + r.width - 1e-6 &&
      Math.max(p.x, q.x) > r.x + 1e-6 &&
      Math.min(p.y, q.y) < r.y + r.height - 1e-6 &&
      Math.max(p.y, q.y) > r.y + 1e-6
    );
  });
}

function check(ra: Rect, pa: Port, rb: Rect, pb: Port): Vec[] {
  const pts = route(ra, pa, rb, pb);
  expect(pts[0]).toEqual(at(ra, pa));
  expect(pts.at(-1)).toEqual(at(rb, pb));
  expect(orthogonal(pts), JSON.stringify(pts)).toBe(true);
  expect(cuts(pts, ra), 'source node').toBe(false);
  expect(cuts(pts, rb), 'target node').toBe(false);
  // Leaves along the source port's direction, enters against the target's.
  const d0 = { x: Math.sign(pts[1]!.x - pts[0]!.x), y: Math.sign(pts[1]!.y - pts[0]!.y) };
  expect(d0).toEqual({ x: portDirection(pa).x || 0, y: portDirection(pa).y || 0 });
  const n = pts.length;
  const d1 = {
    x: Math.sign(pts[n - 2]!.x - pts[n - 1]!.x),
    y: Math.sign(pts[n - 2]!.y - pts[n - 1]!.y),
  };
  expect(d1).toEqual({ x: portDirection(pb).x || 0, y: portDirection(pb).y || 0 });
  if (n > 2) {
    expect(segLen(pts[0]!, pts[1]!)).toBeGreaterThanOrEqual(PORT_STUB);
    expect(segLen(pts[n - 2]!, pts[n - 1]!)).toBeGreaterThanOrEqual(PORT_STUB);
  }
  return pts;
}

describe('routeBetweenPorts', () => {
  it('is straight when the ports face each other on one line', () => {
    expect(check(box(0, 0), 'S', box(0, 200), 'N')).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 200 },
    ]);
    expect(check(box(0, 0), 'E', box(300, 0), 'W')).toHaveLength(2);
  });

  it('makes a Z when facing ports are offset', () => {
    const pts = check(box(0, 0), 'S', box(200, 200), 'N');
    expect(pts).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 130 },
      { x: 250, y: 130 },
      { x: 250, y: 200 },
    ]);
  });

  it('makes an L between perpendicular ports', () => {
    const pts = check(box(0, 0), 'E', box(300, 200), 'N');
    expect(pts).toEqual([
      { x: 100, y: 30 },
      { x: 350, y: 30 },
      { x: 350, y: 200 },
    ]);
  });

  it('makes a U between ports on the same side', () => {
    const pts = check(box(0, 0), 'S', box(300, 0), 'S');
    expect(pts).toHaveLength(4);
    expect(pts[1]!.y).toBe(60 + PORT_STUB);
    expect(pts[2]!.y).toBe(60 + PORT_STUB);
  });

  it('routes around when the ports face away from each other', () => {
    // E port of a to the W port of b, but b is to the left of a.
    check(box(400, 0), 'E', box(0, 0), 'W');
    // S port of a to the N port of b, but b is above a.
    check(box(0, 300), 'S', box(0, 0), 'N');
    check(box(0, 300), 'S', box(150, 0), 'N');
  });

  it('works for every pair of ports and many relative positions', () => {
    const ports: Port[] = ['N', 'E', 'S', 'W'];
    const a = box(0, 0);
    for (const [x, y] of [
      [300, 0],
      [-300, 0],
      [0, 250],
      [0, -250],
      [260, 220],
      [-260, -220],
      [180, -40],
    ] as const)
      for (const pa of ports) for (const pb of ports) check(a, pa, box(x, y), pb);
  });

  it('leaves a port on a slanted parallelogram side (inside its bounding box)', () => {
    const para = { shape: 'parallelogram' as const, bounds: box(120, 240, 180, 64) };
    const db = box(440, 330, 110, 90);
    const a = portPoint(para, 'E');
    expect(a.x).toBeLessThan(300);
    const pts = routeBetweenPorts(a, portDirection('E'), at(db, 'W'), portDirection('W'), [
      para.bounds,
      db,
    ]);
    expect(pts.length).toBeGreaterThan(2);
    expect(orthogonal(pts)).toBe(true);
    expect(pts[1]!.y).toBe(a.y);
    expect(pts[1]!.x).toBeGreaterThanOrEqual(300 + PORT_STUB / 2);
  });

  it('is deterministic', () => {
    const r1 = route(box(0, 0), 'E', box(-300, 120), 'N');
    const r2 = route(box(0, 0), 'E', box(-300, 120), 'N');
    expect(r1).toEqual(r2);
  });

  it('always returns both ends, even for coincident ports', () => {
    const p = { x: 0, y: 0 };
    const pts = routeBetweenPorts(p, portDirection('S'), p, portDirection('N'));
    expect(pts.length).toBeGreaterThanOrEqual(2);
    expect(pts[0]).toEqual(p);
    expect(pts.at(-1)).toEqual(p);
  });
});
