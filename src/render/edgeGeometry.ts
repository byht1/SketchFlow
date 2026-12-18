import type { Vec } from '../geometry/types.ts';
import { nodeCenter, outlinePointAxisAligned, outlinePointToward } from '../model/shapeGeometry.ts';
import type { Diagram, DiagramEdge, DiagramNode, EdgeEnd } from '../model/types.ts';

const nodeOf = (d: Diagram, end: EdgeEnd): DiagramNode | undefined =>
  end.nodeId === null ? undefined : d.nodes[end.nodeId];

/** Where an end "is" before clipping: the bound node's center, else the stored point. */
const anchorOf = (d: Diagram, end: EdgeEnd): Vec => {
  const node = nodeOf(d, end);
  return node ? nodeCenter(node) : end.point;
};

/** Points closer than this (px) are merged, so no segment has zero length. */
const SAME_POINT = 1e-6;

const samePoint = (a: Vec, b: Vec) =>
  Math.abs(a.x - b.x) < SAME_POINT && Math.abs(a.y - b.y) < SAME_POINT;

/**
 * Polyline of an edge: source end, layout waypoints, target end.
 *
 * A bound end is drawn on the node outline:
 * - with waypoints, if the nearest waypoint lies straight above/below or left/right
 *   of the node, along that axis (so orthogonal layout routes stay orthogonal);
 * - otherwise where the segment (neighbour point → node center) crosses the outline.
 * The neighbour is the first/last waypoint, or the other end's anchor when there are
 * no waypoints. Unbound ends use their stored `point`. Edges therefore follow their
 * nodes as they move. Consecutive duplicate points are dropped, so the last segment
 * always has a direction (the arrowhead marker needs it).
 */
export function edgePolyline(d: Diagram, edge: DiagramEdge): Vec[] {
  const { waypoints } = edge;
  const sourceNode = nodeOf(d, edge.source);
  const targetNode = nodeOf(d, edge.target);
  const first = waypoints[0];
  const last = waypoints[waypoints.length - 1];
  const clip = (node: DiagramNode, neighbour: Vec, viaWaypoint: boolean): Vec =>
    (viaWaypoint ? outlinePointAxisAligned(node, neighbour) : null) ??
    outlinePointToward(node, neighbour);
  const start = sourceNode
    ? clip(sourceNode, first ?? anchorOf(d, edge.target), first !== undefined)
    : edge.source.point;
  const end = targetNode
    ? clip(targetNode, last ?? anchorOf(d, edge.source), last !== undefined)
    : edge.target.point;
  const out: Vec[] = [];
  for (const p of [start, ...waypoints, end]) {
    const prev = out[out.length - 1];
    if (!prev || !samePoint(prev, p)) out.push(p);
  }
  // Degenerate edge (every point equal): keep two points so it still renders.
  if (out.length === 1) out.push(end);
  return out;
}
