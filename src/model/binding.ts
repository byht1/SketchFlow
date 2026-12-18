/**
 * Binding rule: an edge end binds to a node if it is inside the node or within
 * BIND_DISTANCE px of its outline; the nearest node wins. The second end never
 * binds to the node of the first end (no self-loops in v1).
 */
import type { Vec } from '../geometry/types.ts';
import { containsPoint, distanceToOutline } from './shapeGeometry.ts';
import type { Diagram, DiagramEdge } from './types.ts';

export const BIND_DISTANCE = 24;

/**
 * The node `point` binds to, or null. A point inside a node has distance 0;
 * among several such nodes the smallest (by area) wins, as it is the most specific.
 */
export function findBindTarget(
  d: Diagram,
  point: Vec,
  excludeNodeId?: string | null,
): string | null {
  let best: string | null = null;
  let bestDist = Infinity;
  let bestArea = Infinity;
  for (const node of Object.values(d.nodes)) {
    if (node.id === excludeNodeId) continue;
    const dist = containsPoint(node, point) ? 0 : distanceToOutline(node, point);
    if (dist > BIND_DISTANCE) continue;
    const area = node.bounds.width * node.bounds.height;
    if (dist < bestDist || (dist === bestDist && area < bestArea)) {
      best = node.id;
      bestDist = dist;
      bestArea = area;
    }
  }
  return best;
}

/** Recompute both end bindings from the ends' stored points; the source binds first. */
export function bindEdge(d: Diagram, edge: DiagramEdge): DiagramEdge {
  const sourceId = findBindTarget(d, edge.source.point);
  const targetId = findBindTarget(d, edge.target.point, sourceId);
  return {
    ...edge,
    source: { ...edge.source, nodeId: sourceId },
    target: { ...edge.target, nodeId: targetId },
  };
}

/** `bindEdge` for an edge already in the diagram; returns `d` if the edge is missing. */
export function rebindEdge(d: Diagram, edgeId: string): Diagram {
  const edge = d.edges[edgeId];
  if (!edge) return d;
  return { ...d, edges: { ...d.edges, [edgeId]: bindEdge(d, edge) } };
}
