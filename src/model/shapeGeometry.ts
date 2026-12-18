/**
 * Pure geometry of node shapes: containment, outline distance and the point where
 * a line toward the node center crosses the outline. Used by binding, hit testing
 * and edge rendering.
 */
import type { Vec } from '../geometry/types.ts';
import { distanceToPolyline } from '../geometry/path.ts';
import { rectCenter } from '../geometry/rect.ts';
import type { Rect } from '../geometry/types.ts';
import { axisCrossings, insideConvex, rayExit, shapePolygon } from './shapeOutline.ts';
import type { DiagramNode } from './types.ts';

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
    case 'rounded': {
      // Distance from the inner straight segment is at most the radius.
      const k = Math.min(hw, hh);
      const qx = Math.max(0, dx - (hw - k));
      const qy = Math.max(0, dy - (hh - k));
      return qx * qx + qy * qy <= k * k + 1e-9;
    }
    case 'parallelogram':
    case 'cylinder':
      return insideConvex(shapePolygon(node.shape, scaledBounds(node.bounds, scale)), p);
  }
}

/** `r` scaled by `k` around its center. */
function scaledBounds(r: Rect, k: number): Rect {
  if (k === 1) return r;
  const c = rectCenter(r);
  return {
    x: c.x - (r.width * k) / 2,
    y: c.y - (r.height * k) / 2,
    width: r.width * k,
    height: r.height * k,
  };
}

/** Closed outline polygon (curves approximated by many segments). */
export const outlinePolygon = (node: DiagramNode): Vec[] => shapePolygon(node.shape, node.bounds);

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
    case 'rounded':
    case 'parallelogram':
    case 'cylinder':
      t = rayExit(outlinePolygon(node), c, { x: dx, y: dy }) ?? 0;
      break;
  }
  return { x: c.x + dx * t, y: c.y + dy * t };
}

/** Below this distance (px) a coordinate counts as on a node's corner or side. */
const AXIS_EPS = 1e-6;

/**
 * Orthogonal approach: if `from` lies straight above/below the node (its x strictly
 * inside the node's horizontal extent) or straight left/right of it, return where the
 * axis-aligned line from `from` meets the outline on the facing side. Otherwise null.
 * Keeps the last segment of a laid-out (orthogonal) edge axis-aligned even when the
 * route enters off-center, and for ellipses and diamonds too.
 */
export function outlinePointAxisAligned(node: DiagramNode, from: Vec): Vec | null {
  const { x, y, width, height } = node.bounds;
  const c = nodeCenter(node);
  const hw = width / 2;
  const hh = height / 2;
  if (hw <= 0 || hh <= 0) return null;
  const insideX = from.x > x + AXIS_EPS && from.x < x + width - AXIS_EPS;
  const insideY = from.y > y + AXIS_EPS && from.y < y + height - AXIS_EPS;
  if (insideX === insideY) return null;
  // Half-extent of the outline at offset `t` along the other axis, as a fraction (0..1).
  const extent = (t: number): number | null => {
    switch (node.shape) {
      case 'rectangle':
        return 1;
      case 'ellipse':
        return Math.sqrt(Math.max(0, 1 - t * t));
      case 'diamond':
        return Math.max(0, 1 - Math.abs(t));
      default:
        return null; // not symmetric or not simple: cross the outline polygon
    }
  };
  if (insideX) {
    const e = extent((from.x - c.x) / hw);
    if (e !== null) {
      const dy = hh * e;
      return { x: from.x, y: from.y < c.y ? c.y - dy : c.y + dy };
    }
    const ys = axisCrossings(outlinePolygon(node), 'x', from.x);
    return { x: from.x, y: from.y < c.y ? Math.min(...ys) : Math.max(...ys) };
  }
  const e = extent((from.y - c.y) / hh);
  if (e !== null) {
    const dx = hw * e;
    return { x: from.x < c.x ? c.x - dx : c.x + dx, y: from.y };
  }
  const xs = axisCrossings(outlinePolygon(node), 'y', from.y);
  return { x: from.x < c.x ? Math.min(...xs) : Math.max(...xs), y: from.y };
}
