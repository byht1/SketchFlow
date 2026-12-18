import type { Rect, Vec } from '../geometry/types.ts';

const n = (v: number) => String(Math.round(v * 100) / 100);

/** SVG path through the points, smoothed with quadratic curves through segment midpoints. */
export function smoothPath(points: readonly Vec[]): string {
  const first = points[0];
  if (!first) return '';
  if (points.length === 1) return `M${n(first.x)} ${n(first.y)} L${n(first.x)} ${n(first.y)}`;
  if (points.length === 2) {
    const b = points[1]!;
    return `M${n(first.x)} ${n(first.y)} L${n(b.x)} ${n(b.y)}`;
  }
  let d = `M${n(first.x)} ${n(first.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const q = points[i + 1]!;
    d += ` Q${n(p.x)} ${n(p.y)} ${n((p.x + q.x) / 2)} ${n((p.y + q.y) / 2)}`;
  }
  const last = points[points.length - 1]!;
  return `${d} L${n(last.x)} ${n(last.y)}`;
}

/** `points` attribute of an SVG polygon for a diamond inscribed in `r`. */
export function diamondPoints(r: Rect): string {
  const cx = r.x + r.width / 2;
  const cy = r.y + r.height / 2;
  return [
    [cx, r.y],
    [r.x + r.width, cy],
    [cx, r.y + r.height],
    [r.x, cy],
  ]
    .map(([x, y]) => `${n(x!)},${n(y!)}`)
    .join(' ');
}
