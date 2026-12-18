/**
 * Resizing a node with one of its eight handles. Pure.
 */
import type { Rect, Vec } from '../geometry/types.ts';
import type { Diagram } from './types.ts';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const RESIZE_HANDLES: readonly ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** Smallest width and height a resize leaves (px). */
export const MIN_NODE_SIZE = 16;

/** Where a handle sits on `b`. */
export function handlePosition(b: Rect, h: ResizeHandle): Vec {
  const x = h.includes('w') ? b.x : h.includes('e') ? b.x + b.width : b.x + b.width / 2;
  const y = h.includes('n') ? b.y : h.includes('s') ? b.y + b.height : b.y + b.height / 2;
  return { x, y };
}

/**
 * `b` after dragging handle `h` by (dx, dy). The opposite side (or corner) stays
 * put; sides never cross and never get closer than `min`. With `keepAspect` the
 * width-to-height ratio of `b` is kept: a corner scales by the larger change, a
 * side handle scales the other dimension around the center.
 */
export function resizeBounds(
  b: Rect,
  h: ResizeHandle,
  dx: number,
  dy: number,
  keepAspect = false,
  min = MIN_NODE_SIZE,
): Rect {
  let left = b.x;
  let right = b.x + b.width;
  let top = b.y;
  let bottom = b.y + b.height;
  const w = h.includes('w');
  const e = h.includes('e');
  const n = h.includes('n');
  const s = h.includes('s');
  if (w) left = Math.min(left + dx, right - min);
  if (e) right = Math.max(right + dx, left + min);
  if (n) top = Math.min(top + dy, bottom - min);
  if (s) bottom = Math.max(bottom + dy, top + min);
  if (!keepAspect || b.width <= 0 || b.height <= 0)
    return { x: left, y: top, width: right - left, height: bottom - top };

  const floor = Math.max(min / b.width, min / b.height);
  const horizontal = w || e;
  const vertical = n || s;
  let k: number;
  if (horizontal && vertical) k = Math.max((right - left) / b.width, (bottom - top) / b.height);
  else if (horizontal) k = (right - left) / b.width;
  else k = (bottom - top) / b.height;
  k = Math.max(k, floor);
  const nw = b.width * k;
  const nh = b.height * k;
  if (horizontal) {
    if (w) left = right - nw;
    else right = left + nw;
  } else {
    const cx = b.x + b.width / 2;
    left = cx - nw / 2;
    right = cx + nw / 2;
  }
  if (vertical) {
    if (n) top = bottom - nh;
    else bottom = top + nh;
  } else {
    const cy = b.y + b.height / 2;
    top = cy - nh / 2;
    bottom = cy + nh / 2;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Give node `id` new bounds. Bound edges follow on their own (see edgePolyline);
 * their layout route no longer fits, so it is dropped (like a partial move).
 * Returns `d` itself for a missing node or unchanged bounds.
 */
export function setNodeBounds(d: Diagram, id: string, bounds: Rect): Diagram {
  const node = d.nodes[id];
  if (!node) return d;
  const b = node.bounds;
  if (
    b.x === bounds.x &&
    b.y === bounds.y &&
    b.width === bounds.width &&
    b.height === bounds.height
  )
    return d;
  let edges = d.edges;
  for (const e of Object.values(d.edges)) {
    if (e.source.nodeId !== id && e.target.nodeId !== id) continue;
    if (e.waypoints.length === 0 && !e.labelPos) continue;
    if (edges === d.edges) edges = { ...d.edges };
    const next = { ...e, waypoints: [] };
    delete next.labelPos;
    edges[e.id] = next;
  }
  return { ...d, nodes: { ...d.nodes, [id]: { ...node, bounds: { ...bounds } } }, edges };
}
