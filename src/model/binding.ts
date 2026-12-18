/**
 * Binding rule: an edge end binds to a node if it is inside the node or within
 * BIND_DISTANCE px of its outline; the nearest node wins. The second end never
 * binds to the node of the first end (no self-loops in v1). A bound end is then
 * attached to one of the node's four ports (see `choosePort` in ports.ts).
 */
import type { Vec } from '../geometry/types.ts';
import { distance } from '../geometry/vec.ts';
import { PORT_HIT, choosePort, nearestPort, portPoint } from './ports.ts';
import type { Port } from './ports.ts';
import { containsPoint, distanceToOutline, nodeCenter } from './shapeGeometry.ts';
import type { Diagram, DiagramEdge, DiagramNode, EdgeEnd } from './types.ts';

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

export interface BindOptions {
  /**
   * Lock a port when the end was drawn within PORT_HIT of its dot (the Arrow tool:
   * the user aimed at that port). Otherwise ports are auto-picked (not locked).
   */
  lockOnDot?: boolean;
}

/** `end` bound to `node` (or unbound when `node` is undefined), `other` = the other end's point. */
export function attachEnd(
  end: EdgeEnd,
  node: DiagramNode | undefined,
  other: Vec | null,
  opts: BindOptions & { port?: Port; locked?: boolean } = {},
): EdgeEnd {
  const out: EdgeEnd = { nodeId: node ? node.id : null, point: { ...end.point } };
  if (!node) return out;
  const port = opts.port ?? choosePort(node, end.point, other);
  out.port = port;
  const locked =
    opts.locked ??
    (opts.lockOnDot === true && distance(end.point, portPoint(node, port)) <= PORT_HIT);
  if (locked) out.portLocked = true;
  return out;
}

/**
 * Recompute both end bindings (node and port) from the ends' stored points; the
 * source binds first.
 */
export function bindEdge(d: Diagram, edge: DiagramEdge, opts: BindOptions = {}): DiagramEdge {
  const sourceId = findBindTarget(d, edge.source.point);
  const targetId = findBindTarget(d, edge.target.point, sourceId);
  return {
    ...edge,
    source: attachEnd(
      edge.source,
      sourceId ? d.nodes[sourceId] : undefined,
      edge.target.point,
      opts,
    ),
    target: attachEnd(
      edge.target,
      targetId ? d.nodes[targetId] : undefined,
      edge.source.point,
      opts,
    ),
  };
}

/** Where an end "is" for the other end: its node's center, else its stored point. */
export function endAnchor(d: Diagram, end: EdgeEnd): Vec {
  const node = end.nodeId === null ? undefined : d.nodes[end.nodeId];
  return node ? nodeCenter(node) : end.point;
}

/**
 * The port of a bound end: its stored port, or (for hand-built data without one)
 * the port facing the other end. Null for an unbound end or a missing node.
 */
export function endPort(d: Diagram, edge: DiagramEdge, which: 'source' | 'target'): Port | null {
  const end = edge[which];
  const node = end.nodeId === null ? undefined : d.nodes[end.nodeId];
  if (!node) return null;
  if (end.port) return end.port;
  const other = which === 'source' ? edge.target : edge.source;
  return nearestPort(node, endAnchor(d, other));
}

/** `bindEdge` for an edge already in the diagram; returns `d` if the edge is missing. */
export function rebindEdge(d: Diagram, edgeId: string): Diagram {
  const edge = d.edges[edgeId];
  if (!edge) return d;
  return { ...d, edges: { ...d.edges, [edgeId]: bindEdge(d, edge) } };
}

/**
 * Move one end of edge `edgeId` to `p` (dragging an end handle with Select). On a
 * node (by the usual binding rule, never the other end's node): bound to the port
 * nearest to `p`, locked, as the user chose it. In empty space: unbound at `p`.
 * The layout route no longer fits, so waypoints and label position are dropped.
 * Returns `d` for a missing edge or when nothing changes.
 */
export function reconnectEnd(
  d: Diagram,
  edgeId: string,
  which: 'source' | 'target',
  p: Vec,
): Diagram {
  const edge = d.edges[edgeId];
  if (!edge) return d;
  const other = which === 'source' ? edge.target : edge.source;
  const nodeId = findBindTarget(d, p, other.nodeId);
  const node = nodeId === null ? undefined : d.nodes[nodeId];
  const end: EdgeEnd = node
    ? { nodeId: node.id, point: { ...p }, port: nearestPort(node, p), portLocked: true }
    : { nodeId: null, point: { ...p } };
  const old = edge[which];
  const unchanged = node
    ? old.nodeId === end.nodeId && old.port === end.port && old.portLocked === true
    : old.nodeId === null && old.point.x === p.x && old.point.y === p.y;
  if (unchanged && edge.waypoints.length === 0) return d;
  const next: DiagramEdge = { ...edge, [which]: end, waypoints: [] };
  delete next.labelPos;
  return { ...d, edges: { ...d.edges, [edgeId]: next } };
}
