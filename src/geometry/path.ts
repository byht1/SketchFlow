import type { Vec } from './types.ts';
import { distance, lerp } from './vec.ts';

export function pathLength(points: readonly Vec[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1]!, points[i]!);
  return total;
}

/** Resample a polyline to `n` points spaced equally along its length. */
export function resample(points: readonly Vec[], n: number): Vec[] {
  if (points.length === 0 || n <= 0) return [];
  const first = points[0]!;
  if (n === 1) return [{ x: first.x, y: first.y }];
  const total = pathLength(points);
  if (total === 0) return Array.from({ length: n }, () => ({ x: first.x, y: first.y }));

  const step = total / (n - 1);
  const out: Vec[] = [{ x: first.x, y: first.y }];
  let target = step;
  let walked = 0;
  for (let i = 1; i < points.length && out.length < n - 1; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const seg = distance(a, b);
    while (seg > 0 && walked + seg >= target && out.length < n - 1) {
      out.push(lerp(a, b, (target - walked) / seg));
      target += step;
    }
    walked += seg;
  }
  const last = points[points.length - 1]!;
  while (out.length < n) out.push({ x: last.x, y: last.y });
  return out;
}

export function centroid(points: readonly Vec[]): Vec {
  if (points.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

export function closestPointOnSegment(p: Vec, a: Vec, b: Vec): Vec {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { x: a.x, y: a.y };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

export const pointToSegmentDistance = (p: Vec, a: Vec, b: Vec): number =>
  distance(p, closestPointOnSegment(p, a, b));

/** Shortest distance from `p` to a polyline; `closed` adds the last → first segment. */
export function distanceToPolyline(p: Vec, poly: readonly Vec[], closed: boolean): number {
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return distance(p, poly[0]!);
  let best = Infinity;
  const segs = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < segs; i++) {
    const d = pointToSegmentDistance(p, poly[i]!, poly[(i + 1) % poly.length]!);
    if (d < best) best = d;
  }
  return best;
}

/** The point halfway along a polyline (by length). */
export function pointAtHalfLength(points: readonly Vec[]): Vec {
  const first = points[0];
  if (!first) return { x: 0, y: 0 };
  const half = pathLength(points) / 2;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const seg = distance(a, b);
    if (seg > 0 && walked + seg >= half) return lerp(a, b, (half - walked) / seg);
    walked += seg;
  }
  return { x: first.x, y: first.y };
}

const cross3 = (a: Vec, b: Vec, c: Vec): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** True if segments ab and cd cross or touch. */
export function segmentsIntersect(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const d1 = cross3(c, d, a);
  const d2 = cross3(c, d, b);
  const d3 = cross3(a, b, c);
  const d4 = cross3(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0)))
    return true;
  return (
    (d1 === 0 && pointToSegmentDistance(a, c, d) === 0) ||
    (d2 === 0 && pointToSegmentDistance(b, c, d) === 0) ||
    (d3 === 0 && pointToSegmentDistance(c, a, b) === 0) ||
    (d4 === 0 && pointToSegmentDistance(d, a, b) === 0)
  );
}

/** Shortest distance between segments ab and cd (0 if they cross). */
export function segmentDistance(a: Vec, b: Vec, c: Vec, d: Vec): number {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.min(
    pointToSegmentDistance(a, c, d),
    pointToSegmentDistance(b, c, d),
    pointToSegmentDistance(c, a, b),
    pointToSegmentDistance(d, a, b),
  );
}

/** Segments of a polyline; a single point gives one zero-length segment. */
function segmentsOf(poly: readonly Vec[], closed: boolean): [Vec, Vec][] {
  if (poly.length === 1) return [[poly[0]!, poly[0]!]];
  const out: [Vec, Vec][] = [];
  const n = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < n; i++) out.push([poly[i]!, poly[(i + 1) % poly.length]!]);
  return out;
}

/** Shortest distance between two polylines (`closedB` closes the second one). */
export function polylineDistance(a: readonly Vec[], b: readonly Vec[], closedB = false): number {
  if (a.length === 0 || b.length === 0) return Infinity;
  let best = Infinity;
  for (const [p, q] of segmentsOf(a, false))
    for (const [r, s] of segmentsOf(b, closedB)) {
      best = Math.min(best, segmentDistance(p, q, r, s));
      if (best === 0) return 0;
    }
  return best;
}
