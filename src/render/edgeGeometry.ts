import type { Vec } from '../geometry/types.ts';
import type { Diagram, DiagramEdge } from '../model/types.ts';

/**
 * Polyline of an edge: source point, layout waypoints, target point.
 * Stage 1 edges are unbound, so the stored points are used as is; node-bound ends
 * (outline intersection) are resolved here once binding exists.
 */
export function edgePolyline(_diagram: Diagram, edge: DiagramEdge): Vec[] {
  return [edge.source.point, ...edge.waypoints, edge.target.point];
}
