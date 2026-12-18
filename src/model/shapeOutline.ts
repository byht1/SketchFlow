/**
 * Outline polygons of every shape kind, from a bounding rectangle. Pure. The
 * curved kinds are approximated by short segments; containment and outline
 * crossings of the library shapes are computed on these polygons (all convex).
 */
import type { Rect, Vec } from '../geometry/types.ts';
import type { ShapeKind } from './shapeKinds.ts';

/** Segments used to approximate an ellipse outline. */
export const ELLIPSE_SEGMENTS = 64;
/** Segments per quarter circle of a rounded rectangle. */
const CORNER_SEGMENTS = 12;
/** Segments per half ellipse of a cylinder cap. */
const CAP_SEGMENTS = 24;
/** Slant of a parallelogram's sides from the vertical. */
export const PARALLELOGRAM_ANGLE = (15 * Math.PI) / 180;

/** Corner radius of a rounded rectangle: half the short side (a pill / terminator). */
export const roundedRadius = (r: Rect): number => Math.max(0, Math.min(r.width, r.height) / 2);

/** Horizontal offset of a parallelogram's top edge: about 15°, at most a third of the width. */
export const parallelogramSlant = (r: Rect): number =>
  Math.max(0, Math.min(r.height * Math.tan(PARALLELOGRAM_ANGLE), r.width / 3));

/** Vertical radius of a cylinder's elliptic caps. */
export const cylinderCap = (r: Rect): number =>
  Math.max(0, Math.min(r.height * 0.15, r.width * 0.25));

const arc = (c: Vec, rx: number, ry: number, from: number, to: number, segments: number): Vec[] =>
  Array.from({ length: segments + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / segments;
    return { x: c.x + rx * Math.cos(a), y: c.y + ry * Math.sin(a) };
  });

/** Closed outline polygon (first point not repeated) of `shape` filling `r`. */
export function shapePolygon(shape: ShapeKind, r: Rect): Vec[] {
  const { x, y, width: w, height: h } = r;
  const cx = x + w / 2;
  const cy = y + h / 2;
  switch (shape) {
    case 'rectangle':
      return [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'diamond':
      return [
        { x: cx, y },
        { x: x + w, y: cy },
        { x: cx, y: y + h },
        { x, y: cy },
      ];
    case 'ellipse':
      return Array.from({ length: ELLIPSE_SEGMENTS }, (_, i) => {
        const a = (i / ELLIPSE_SEGMENTS) * Math.PI * 2;
        return { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) };
      });
    case 'rounded': {
      const k = roundedRadius(r);
      const q = Math.PI / 2;
      return [
        ...arc({ x: x + k, y: y + k }, k, k, 2 * q, 3 * q, CORNER_SEGMENTS),
        ...arc({ x: x + w - k, y: y + k }, k, k, 3 * q, 4 * q, CORNER_SEGMENTS),
        ...arc({ x: x + w - k, y: y + h - k }, k, k, 0, q, CORNER_SEGMENTS),
        ...arc({ x: x + k, y: y + h - k }, k, k, q, 2 * q, CORNER_SEGMENTS),
      ];
    }
    case 'parallelogram': {
      const s = parallelogramSlant(r);
      return [
        { x: x + s, y },
        { x: x + w, y },
        { x: x + w - s, y: y + h },
        { x, y: y + h },
      ];
    }
    case 'cylinder': {
      const ry = cylinderCap(r);
      return [
        ...arc({ x: cx, y: y + ry }, w / 2, ry, Math.PI, 2 * Math.PI, CAP_SEGMENTS),
        ...arc({ x: cx, y: y + h - ry }, w / 2, ry, 0, Math.PI, CAP_SEGMENTS),
      ];
    }
  }
}

/** True if `p` is inside the convex polygon `poly` or on its border (within `eps`). */
export function insideConvex(poly: readonly Vec[], p: Vec, eps = 1e-9): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    const c = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len;
    if (Math.abs(c) <= eps) continue;
    const s = Math.sign(c);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/**
 * Smallest t > 0 where the ray `origin + t·dir` crosses the polygon, or null.
 * For a convex polygon around `origin` it is the single exit point.
 */
export function rayExit(poly: readonly Vec[], origin: Vec, dir: Vec): number | null {
  let best: number | null = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = dir.x * ey - dir.y * ex;
    if (Math.abs(den) < 1e-12) continue;
    const ax = a.x - origin.x;
    const ay = a.y - origin.y;
    const t = (ax * ey - ay * ex) / den;
    const u = (ax * dir.y - ay * dir.x) / den;
    if (t > 1e-12 && u >= -1e-9 && u <= 1 + 1e-9 && (best === null || t < best)) best = t;
  }
  return best;
}

/**
 * Where the axis-aligned line through `value` (x = value for 'x', y = value for
 * 'y') crosses the polygon: the coordinates along the other axis.
 */
export function axisCrossings(poly: readonly Vec[], axis: 'x' | 'y', value: number): number[] {
  const other = axis === 'x' ? 'y' : 'x';
  const out: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const lo = Math.min(a[axis], b[axis]);
    const hi = Math.max(a[axis], b[axis]);
    if (value < lo || value > hi || hi === lo) continue;
    const t = (value - a[axis]) / (b[axis] - a[axis]);
    out.push(a[other] + (b[other] - a[other]) * t);
  }
  return out;
}
