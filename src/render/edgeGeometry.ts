import type { Vec } from '../geometry/types.ts';
import { endPort } from '../model/binding.ts';
import { portDirection, portPoint } from '../model/ports.ts';
import type { Port } from '../model/ports.ts';
import { routeBetweenPorts } from '../model/portRoute.ts';
import type { Diagram, DiagramEdge, DiagramNode, EdgeEnd } from '../model/types.ts';

const nodeOf = (d: Diagram, end: EdgeEnd): DiagramNode | undefined =>
  end.nodeId === null ? undefined : d.nodes[end.nodeId];

/** Points closer than this (px) are merged, so no segment has zero length. */
const SAME_POINT = 1e-6;

const samePoint = (a: Vec, b: Vec) =>
  Math.abs(a.x - b.x) < SAME_POINT && Math.abs(a.y - b.y) < SAME_POINT;

const vertical = (port: Port) => port === 'N' || port === 'S';

/**
 * The corner between a port point and the next route point when they are not on
 * one axis (e.g. mid-animation): leave the port along its own axis first.
 */
function corner(at: Vec, port: Port, next: Vec): Vec | null {
  if (Math.abs(at.x - next.x) < SAME_POINT || Math.abs(at.y - next.y) < SAME_POINT) return null;
  return vertical(port) ? { x: at.x, y: next.y } : { x: next.x, y: at.y };
}

interface ResolvedEnd {
  at: Vec;
  node?: DiagramNode;
  port?: Port;
}

function resolve(d: Diagram, edge: DiagramEdge, which: 'source' | 'target'): ResolvedEnd {
  const end = edge[which];
  const node = nodeOf(d, end);
  const port = endPort(d, edge, which);
  return node && port ? { at: portPoint(node, port), node, port } : { at: end.point };
}

/**
 * Polyline of an edge, from source to target.
 *
 * A bound end is drawn exactly at its node's port (see ports.ts); an unbound end
 * at its stored `point`. Edges therefore follow their nodes as they move.
 * - With layout waypoints: port, waypoints, port. Layout puts the first and last
 *   waypoint on the port; if a waypoint is off the port's axis anyway (a tween
 *   frame, old data), a corner keeps the route orthogonal.
 * - Without waypoints, both ends bound: the orthogonal port-to-port route of
 *   `routeBetweenPorts` (straight when the ports face each other on one line).
 * - Otherwise (a free end): a straight line.
 * Consecutive duplicate points are dropped, so the last segment always has a
 * direction (the arrowhead marker needs it).
 */
export function edgePolyline(d: Diagram, edge: DiagramEdge): Vec[] {
  const { waypoints } = edge;
  const s = resolve(d, edge, 'source');
  const t = resolve(d, edge, 'target');
  let pts: Vec[];
  if (waypoints.length > 0) {
    const first = waypoints[0]!;
    const last = waypoints[waypoints.length - 1]!;
    const c1 = s.port ? corner(s.at, s.port, first) : null;
    const c2 = t.port ? corner(t.at, t.port, last) : null;
    pts = [s.at, ...(c1 ? [c1] : []), ...waypoints, ...(c2 ? [c2] : []), t.at];
  } else if (s.node && s.port && t.node && t.port) {
    const rects = s.node === t.node ? [s.node.bounds] : [s.node.bounds, t.node.bounds];
    pts = routeBetweenPorts(s.at, portDirection(s.port), t.at, portDirection(t.port), rects);
  } else {
    pts = [s.at, t.at];
  }
  const out: Vec[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (!prev || !samePoint(prev, p)) out.push(p);
  }
  // Degenerate edge (every point equal): keep two points so it still renders.
  if (out.length === 1) out.push(t.at);
  return out;
}
