/**
 * Pure geometry of node shapes: containment, outline distance and the point where
 * a line toward the node center crosses the outline. Used by binding, hit testing
 * and edge rendering.
 */
import type { Vec } from '../geometry/types.ts';
import { distanceToPolyline } from '../geometry/path.ts';
import { rectCenter } from '../geometry/rect.ts';
import type { DiagramNode } from './types.ts';

/** Number of segments used to approximate an ellipse outline. */
const ELLIPSE_SEGMENTS = 64;

export const nodeCenter = (node: DiagramNode): Vec => rectCenter(node.bounds);

/**
 * True if `p` is inside the node shape (outline included). `scale` shrinks or grows
 * the shape around its center first, e.g. 0.6 = the inner 60% "core".
 */
export function containsPoint(node: DiagramNode, p: Vec, scale = 1): boolean {
  const c = nodeCenter(node);
  const hw = (node.bounds.width / 2) * scale;
  const hh = (node.bounds.height / 2) * scale;
  const dx = Math.abs(p.x - c.x);
  const dy = Math.abs(p.y - c.y);
  if (hw <= 0 || hh <= 0) return dx <= hw && dy <= hh;
  switch (node.shape) {
    case 'rectangle':
      return dx <= hw && dy <= hh;
    case 'ellipse':
      return (dx / hw) ** 2 + (dy / hh) ** 2 <= 1;
    case 'diamond':
      return dx / hw + dy / hh <= 1;
  }
}

/** Closed outline polygon (ellipse approximated by many segments). */
export function outlinePolygon(node: DiagramNode): Vec[] {
  const { x, y, width, height } = node.bounds;
  const c = nodeCenter(node);
  switch (node.shape) {
    case 'rectangle':
      return [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
      ];
    case 'diamond':
      return [
        { x: c.x, y },
        { x: x + width, y: c.y },
        { x: c.x, y: y + height },
        { x, y: c.y },
      ];
    case 'ellipse':
      return Array.from({ length: ELLIPSE_SEGMENTS }, (_, i) => {
        const a = (i / ELLIPSE_SEGMENTS) * Math.PI * 2;
        return { x: c.x + (width / 2) * Math.cos(a), y: c.y + (height / 2) * Math.sin(a) };
      });
  }
}

/** Unsigned distance from `p` to the node outline (inside or outside). */
export const distanceToOutline = (node: DiagramNode, p: Vec): number =>
  distanceToPolyline(p, outlinePolygon(node), true);

/**
 * Where the segment from `toward` to the node center crosses the node outline.
 * Computed along the ray center → `toward`, so it also gives a boundary point when
 * `toward` lies inside the node. Returns the center if `toward` is the center.
 */
export function outlinePointToward(node: DiagramNode, toward: Vec): Vec {
  const c = nodeCenter(node);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  const hw = node.bounds.width / 2;
  const hh = node.bounds.height / 2;
  if ((dx === 0 && dy === 0) || hw <= 0 || hh <= 0) return { x: c.x, y: c.y };
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  let t: number;
  switch (node.shape) {
    case 'rectangle':
      t = Math.min(ax > 0 ? hw / ax : Infinity, ay > 0 ? hh / ay : Infinity);
      break;
    case 'ellipse':
      t = 1 / Math.sqrt((dx / hw) ** 2 + (dy / hh) ** 2);
      break;
    case 'diamond':
      t = 1 / (ax / hw + ay / hh);
      break;
  }
  return { x: c.x + dx * t, y: c.y + dy * t };
}
