/**
 * Fixed connection points ("ports"). Every node has four: the top, right, bottom
 * and left points of its shape (`N`, `E`, `S`, `W`). An edge end bound to a node is
 * always attached at one of them. Pure.
 *
 * - rectangle, rounded, ellipse, cylinder: the midpoints of the bounding box sides
 *   (the extreme points of the shape; cylinder N/S are the tops of its caps).
 * - diamond: its four vertices (the same points).
 * - parallelogram: N and S are the midpoints of the top and bottom edges, E and W
 *   the midpoints of the slanted sides.
 *
 * Snapping rule (see `choosePort`): the port nearest to the end's point; but when
 * the point lies inside the node, the port facing the other end of the edge (the
 * port nearest to it), because a stroke that ends deep inside a shape says "this
 * shape", not "this side".
 */
import type { Vec } from '../geometry/types.ts';
import { distance } from '../geometry/vec.ts';
import { parallelogramSlant } from './shapeOutline.ts';
import { containsPoint } from './shapeGeometry.ts';
import type { DiagramNode } from './types.ts';

export const PORTS = ['N', 'E', 'S', 'W'] as const;

export type Port = (typeof PORTS)[number];

export const isPort = (v: unknown): v is Port =>
  typeof v === 'string' && (PORTS as readonly string[]).includes(v);

/** Where `port` sits on `node`. */
export function portPoint(node: Pick<DiagramNode, 'shape' | 'bounds'>, port: Port): Vec {
  const { x, y, width: w, height: h } = node.bounds;
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (node.shape === 'parallelogram') {
    const s = parallelogramSlant(node.bounds);
    switch (port) {
      case 'N':
        return { x: x + (w + s) / 2, y };
      case 'E':
        return { x: x + w - s / 2, y: cy };
      case 'S':
        return { x: x + (w - s) / 2, y: y + h };
      case 'W':
        return { x: x + s / 2, y: cy };
    }
  }
  switch (port) {
    case 'N':
      return { x: cx, y };
    case 'E':
      return { x: x + w, y: cy };
    case 'S':
      return { x: cx, y: y + h };
    case 'W':
      return { x, y: cy };
  }
}

const DIRECTIONS: Record<Port, Vec> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

/** Outward direction of `port` (unit vector, axis-aligned; y grows downward). */
export const portDirection = (port: Port): Vec => DIRECTIONS[port];

/** The port nearest to `p` (ties in N, E, S, W order). */
export function nearestPort(node: DiagramNode, p: Vec): Port {
  let best: Port = 'N';
  let bestDist = Infinity;
  for (const port of PORTS) {
    const dist = distance(portPoint(node, port), p);
    if (dist < bestDist - 1e-9) {
      best = port;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * The port an edge end binds to on `node`. `point` is where the end was drawn,
 * `other` where the other end is (its point, or its node's center). Outside the
 * node: the port nearest to `point`. Inside: the port nearest to `other` (it faces
 * the other end).
 */
export function choosePort(node: DiagramNode, point: Vec, other: Vec | null): Port {
  if (other && containsPoint(node, point)) return nearestPort(node, other);
  return nearestPort(node, point);
}

/** Distance (px) within which an end drawn by the Arrow tool counts as dropped on a port dot. */
export const PORT_HIT = 12;
