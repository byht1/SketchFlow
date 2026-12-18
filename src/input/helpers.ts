import type { StrokePoint } from './types.ts';
import { createId } from '../shared/id.ts';

/** Points closer than this (px) to the previous point are dropped. */
export const MIN_POINT_DISTANCE = 1;

export interface PointerLike {
  clientX: number;
  clientY: number;
  pressure: number;
}

export interface PointerFilterLike {
  isPrimary: boolean;
  button: number;
  pointerType: string;
}

export interface CanvasOrigin {
  left: number;
  top: number;
}

export function toCanvasPoint(e: PointerLike, origin: CanvasOrigin, t: number): StrokePoint {
  const p: StrokePoint = { x: e.clientX - origin.left, y: e.clientY - origin.top, t };
  // Mice report 0.5 while pressed and 0 otherwise; only keep real pressure readings.
  if (e.pressure > 0) p.pressure = e.pressure;
  return p;
}

/**
 * Only the primary pointer draws: a second finger (pinch) or a right/middle
 * mouse button must not start a stroke.
 */
export function isDrawingPointer(e: PointerFilterLike): boolean {
  return e.isPrimary && e.button === 0;
}

/** Returns a new array with `p` appended, or the same array if `p` is a near-duplicate. */
export function appendPoint(
  points: StrokePoint[],
  p: StrokePoint,
  minDistance = MIN_POINT_DISTANCE,
): StrokePoint[] {
  const last = points[points.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < minDistance) return points;
  return [...points, p];
}

/** Light moving-average smoothing (window 3, weights 1-2-1). Endpoints are kept. */
export function smoothPoints<T extends { x: number; y: number }>(points: readonly T[]): T[] {
  if (points.length < 3) return points.slice();
  const out: T[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const c = points[i + 1]!;
    out.push({ ...b, x: (a.x + 2 * b.x + c.x) / 4, y: (a.y + 2 * b.y + c.y) / 4 });
  }
  out.push(points[points.length - 1]!);
  return out;
}

export const createStrokeId = (): string => createId('s');
