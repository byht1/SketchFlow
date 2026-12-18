/**
 * Port dots shown while an edge end is being placed (Pencil stroke, Arrow tool,
 * dragging an edge end): the four ports of every node near the pointer, with the
 * port the end will snap to highlighted. Pure.
 */
import type { Vec } from '../geometry/types.ts';
import { BIND_DISTANCE, findBindTarget } from '../model/binding.ts';
import { PORTS, choosePort, nearestPort, portPoint } from '../model/ports.ts';
import type { Port } from '../model/ports.ts';
import { containsPoint, distanceToOutline } from '../model/shapeGeometry.ts';
import type { Diagram } from '../model/types.ts';

/** Nodes within this distance (px) of the pointer show their ports. */
export const PORT_HINT_REACH = BIND_DISTANCE * 2;

export interface PortSnap {
  nodeId: string;
  port: Port;
}

export interface PortHint extends PortSnap {
  at: Vec;
  /** The port the end will snap to. */
  active: boolean;
}

/**
 * Where an end placed at `p` snaps: the binding node (never `excludeNodeId`) and
 * its port. `other` is the other end's point (null: always the nearest port).
 */
export function snapAt(
  d: Diagram,
  p: Vec,
  other: Vec | null,
  excludeNodeId: string | null = null,
): PortSnap | null {
  const nodeId = findBindTarget(d, p, excludeNodeId);
  const node = nodeId === null ? undefined : d.nodes[nodeId];
  if (!node) return null;
  return { nodeId: node.id, port: other ? choosePort(node, p, other) : nearestPort(node, p) };
}

/** Port dots for the pointer at `p`; `snap` is highlighted (its node always shows). */
export function portHints(d: Diagram, p: Vec | null, snap: PortSnap | null): PortHint[] {
  if (!p) return [];
  const out: PortHint[] = [];
  for (const node of Object.values(d.nodes)) {
    const near =
      node.id === snap?.nodeId ||
      containsPoint(node, p) ||
      distanceToOutline(node, p) <= PORT_HINT_REACH;
    if (!near) continue;
    for (const port of PORTS)
      out.push({
        nodeId: node.id,
        port,
        at: portPoint(node, port),
        active: snap?.nodeId === node.id && snap.port === port,
      });
  }
  return out;
}
