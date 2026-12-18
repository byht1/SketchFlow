import type { Vec } from '../geometry/types.ts';
import { nodeCenter, outlinePointToward } from '../model/shapeGeometry.ts';
import type { Diagram, DiagramEdge, DiagramNode, EdgeEnd } from '../model/types.ts';

const nodeOf = (d: Diagram, end: EdgeEnd): DiagramNode | undefined =>
  end.nodeId === null ? undefined : d.nodes[end.nodeId];

/** Where an end "is" before clipping: the bound node's center, else the stored point. */
const anchorOf = (d: Diagram, end: EdgeEnd): Vec => {
  const node = nodeOf(d, end);
  return node ? nodeCenter(node) : end.point;
};

/**
 * Polyline of an edge: source end, layout waypoints, target end.
 * A bound end is drawn where the segment (neighbour point → node center) crosses
 * the node outline; the neighbour is the first/last waypoint, or the other end's
 * anchor when there are no waypoints. Unbound ends use their stored `point`.
 * Edges therefore follow their nodes as they move.
 */
export function edgePolyline(d: Diagram, edge: DiagramEdge): Vec[] {
  const { waypoints } = edge;
  const sourceNode = nodeOf(d, edge.source);
  const targetNode = nodeOf(d, edge.target);
  const sourceNeighbour = waypoints[0] ?? anchorOf(d, edge.target);
  const targetNeighbour = waypoints[waypoints.length - 1] ?? anchorOf(d, edge.source);
  const start = sourceNode ? outlinePointToward(sourceNode, sourceNeighbour) : edge.source.point;
  const end = targetNode ? outlinePointToward(targetNode, targetNeighbour) : edge.target.point;
  return [start, ...waypoints, end];
}
