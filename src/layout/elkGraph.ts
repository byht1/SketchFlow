/**
 * Pure mapping Diagram ⇄ ELK graph. `toElkGraph` builds the ELK input (uniform
 * node sizes, layout options); `fromElkResult` maps ELK's positions and edge routes
 * back onto the diagram (grid snap, placement at the old top-left). No ELK runtime
 * is needed here, so both are unit-tested with hand-made ELK output.
 */
import type {
  ElkExtendedEdge,
  ElkNode,
  ElkPoint,
  ElkPort,
  LayoutOptions,
} from 'elkjs/lib/elk-api.js';
import type { Rect, Vec } from '../geometry/types.ts';
import { portPoint } from '../model/ports.ts';
import type { Port } from '../model/ports.ts';
import { nodeCenter } from '../model/shapeGeometry.ts';
import type {
  Diagram,
  DiagramEdge,
  DiagramNode,
  EdgeEnd,
  LayoutDirection,
} from '../model/types.ts';
import { edgeLabelSize } from '../shared/text.ts';
import { GRID, nodeSizes, snapTo } from './sizing.ts';

export const ROOT_ID = 'root';

/** ELK id of an edge's label. */
export const labelId = (edgeId: string): string => `${edgeId}#label`;

/** ELK options; spacing values are multiples of GRID so most output is on the grid. */
export function layoutOptions(direction: LayoutDirection): LayoutOptions {
  return {
    'elk.algorithm': 'layered',
    'elk.direction': direction,
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.padding': '[top=0,left=0,bottom=0,right=0]',
    'elk.spacing.nodeNode': '48',
    'elk.layered.spacing.nodeNodeBetweenLayers': '72',
    'elk.spacing.edgeNode': '24',
    'elk.layered.spacing.edgeNodeBetweenLayers': '24',
    // At least 2 grid steps apart, so grid snapping never merges two parallel segments.
    'elk.spacing.edgeEdge': '16',
    'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
    'elk.spacing.portPort': '16',
    'elk.spacing.componentComponent': '72',
    'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
    // Brandes-Köpf (balanced) aligns long chains on one line: the straightest edges.
    'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
    'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
    // Children and edges are sorted by the user's drawing; keep that order if possible.
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.layered.unnecessaryBendpoints': 'false',
    // Edge labels sit on the middle of their edge; layered reserves room for them.
    'elk.edgeLabels.placement': 'CENTER',
    'elk.spacing.edgeLabel': '4',
  };
}

/** Both ends bound to two different existing nodes: the edge takes part in layout. */
export const isGraphEdge = (d: Diagram, e: DiagramEdge): boolean =>
  e.source.nodeId !== null &&
  e.target.nodeId !== null &&
  e.source.nodeId !== e.target.nodeId &&
  e.source.nodeId in d.nodes &&
  e.target.nodeId in d.nodes;

/**
 * Nodes in reading order across the layers' flow: for top-to-bottom layouts left to
 * right (then top to bottom), for left-to-right layouts top to bottom. ELK's model
 * order then keeps the user's rough arrangement inside each layer.
 */
export function modelOrder(d: Diagram, direction: LayoutDirection): DiagramNode[] {
  const key = (n: DiagramNode): [number, number] => {
    const c = nodeCenter(n);
    return direction === 'DOWN' ? [c.x, c.y] : [c.y, c.x];
  };
  return Object.values(d.nodes).sort((a, b) => {
    const [a1, a2] = key(a);
    const [b1, b2] = key(b);
    return a1 - b1 || a2 - b2 || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}

/** ELK id of a node's port. Edges at one port share it (they meet at that point). */
export const portId = (nodeId: string, port: Port): string => `${nodeId}#${port}`;

const ELK_SIDE: Record<Port, string> = { N: 'NORTH', E: 'EAST', S: 'SOUTH', W: 'WEST' };

/**
 * The ports an edge uses in layout. A locked port (chosen by the user) stays; an
 * auto-picked one follows the layout direction: out of the bottom and into the
 * top for DOWN, out of the right and into the left for RIGHT.
 */
export function layoutPorts(
  e: DiagramEdge,
  direction: LayoutDirection,
): { source: Port; target: Port } {
  const pick = (end: EdgeEnd, auto: Port): Port =>
    end.portLocked === true && end.port ? end.port : auto;
  return {
    source: pick(e.source, direction === 'DOWN' ? 'S' : 'E'),
    target: pick(e.target, direction === 'DOWN' ? 'N' : 'W'),
  };
}

/**
 * Where ELK sees `port` on a node of `size` (relative to its top-left): the port
 * point moved straight out onto the side of the bounding box, so it lies on the
 * box as ELK expects (a parallelogram's slanted side is inside its box).
 * `fromElkResult` puts the route end back on the real port point.
 */
export function elkPortPosition(
  shape: DiagramNode['shape'],
  size: { width: number; height: number },
  port: Port,
): Vec {
  const p = portPoint({ shape, bounds: { x: 0, y: 0, ...size } }, port);
  switch (port) {
    case 'N':
      return { x: p.x, y: 0 };
    case 'S':
      return { x: p.x, y: size.height };
    case 'E':
      return { x: size.width, y: p.y };
    case 'W':
      return { x: 0, y: p.y };
  }
}

export interface ElkGraphOptions {
  /** Defaults to `d.settings.direction`. */
  direction?: LayoutDirection;
}

/**
 * ELK input graph: every node (standard size) and every edge bound at both ends.
 * Edge ends attach to ELK ports at the node's port positions with
 * `portConstraints: FIXED_POS`, so an edge bound to a side still leaves from that
 * side after layout (see `layoutPorts` for which ports are kept).
 */
export function toElkGraph(d: Diagram, opts: ElkGraphOptions = {}): ElkNode {
  const direction = opts.direction ?? d.settings.direction;
  const sizes = nodeSizes(d);
  const ordered = modelOrder(d, direction);
  const rank = new Map(ordered.map((n, i) => [n.id, i]));
  /** Ports in use per node, in N, E, S, W order. */
  const used = new Map<string, Set<Port>>();
  const use = (nodeId: string, port: Port) => {
    const set = used.get(nodeId) ?? new Set<Port>();
    set.add(port);
    used.set(nodeId, set);
    return portId(nodeId, port);
  };
  const edges: ElkExtendedEdge[] = Object.values(d.edges)
    .filter((e) => isGraphEdge(d, e))
    .sort(
      (a, b) =>
        rank.get(a.source.nodeId!)! - rank.get(b.source.nodeId!)! ||
        rank.get(a.target.nodeId!)! - rank.get(b.target.nodeId!)!,
    )
    .map((e) => {
      const ports = layoutPorts(e, direction);
      const elkEdge: ElkExtendedEdge = {
        id: e.id,
        sources: [use(e.source.nodeId!, ports.source)],
        targets: [use(e.target.nodeId!, ports.target)],
      };
      const text = e.label.trim();
      if (text !== '') elkEdge.labels = [{ id: labelId(e.id), text, ...edgeLabelSize(text) }];
      return elkEdge;
    });
  return {
    id: ROOT_ID,
    layoutOptions: layoutOptions(direction),
    children: ordered.map((n) => {
      const size = sizes[n.id]!;
      const child: ElkNode = { id: n.id, ...size };
      const nodePorts = used.get(n.id);
      if (nodePorts) {
        child.layoutOptions = { 'elk.portConstraints': 'FIXED_POS' };
        child.ports = (['N', 'E', 'S', 'W'] as const)
          .filter((p) => nodePorts.has(p))
          .map((p): ElkPort => ({
            id: portId(n.id, p),
            ...elkPortPosition(n.shape, size, p),
            width: 0,
            height: 0,
            layoutOptions: { 'elk.port.side': ELK_SIDE[p] },
          }));
      }
      return child;
    }),
    edges,
  };
}

/** Top-left corner of the nodes' bounding box, or null when there are no nodes. */
function topLeft(rects: readonly Rect[]): Vec | null {
  if (rects.length === 0) return null;
  return {
    x: Math.min(...rects.map((r) => r.x)),
    y: Math.min(...rects.map((r) => r.y)),
  };
}

const verticalPort = (p: Port) => p === 'N' || p === 'S';

/**
 * Pin a snapped orthogonal route to its exact port points: the ends become the
 * port points, and the neighbouring bend moves along its own segment so the first
 * and last segments stay on the ports' axes. A two-point route whose ports are no
 * longer on one line gets a Z in the middle.
 */
export function pinToPorts(pts: readonly Vec[], a: Vec, pa: Port, b: Vec, pb: Port): Vec[] {
  if (pts.length <= 2) {
    if (a.x === b.x || a.y === b.y) return [a, b];
    if (verticalPort(pa)) {
      const my = snapTo((a.y + b.y) / 2, GRID);
      return [a, { x: a.x, y: my }, { x: b.x, y: my }, b];
    }
    const mx = snapTo((a.x + b.x) / 2, GRID);
    return [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b];
  }
  const out = pts.map((p) => ({ ...p }));
  const n = out.length;
  out[0] = a;
  out[n - 1] = b;
  if (verticalPort(pa)) out[1]!.x = a.x;
  else out[1]!.y = a.y;
  if (verticalPort(pb)) out[n - 2]!.x = b.x;
  else out[n - 2]!.y = b.y;
  return out;
}

/**
 * Drop repeated points and middle points of straight runs, keeping both ends.
 * Grid snapping can create both; fewer points also tween more cleanly.
 */
export function simplifyRoute(pts: readonly Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (prev && prev.x === p.x && prev.y === p.y) continue;
    const prev2 = out[out.length - 2];
    if (
      prev &&
      prev2 &&
      ((prev2.x === prev.x && prev.x === p.x) || (prev2.y === prev.y && prev.y === p.y))
    )
      out[out.length - 1] = p;
    else out.push(p);
  }
  return out;
}

const routePoints = (e: ElkExtendedEdge): ElkPoint[] => {
  const pts: ElkPoint[] = [];
  for (const s of e.sections ?? []) pts.push(s.startPoint, ...(s.bendPoints ?? []), s.endPoint);
  return pts;
};

/**
 * Apply an ELK result to the diagram.
 *
 * - Nodes get ELK's size and position, shifted so the graph's top-left stays where it
 *   was before layout (snapped to the grid). Along the flow axis (y for DOWN, x for
 *   RIGHT) node centers and route bends then snap to the GRID; across it ELK's
 *   coordinates are kept as they are, so ports ELK lined up stay exactly lined up.
 * - Graph edges get ELK's route as waypoints: [start, ...bends, end], pinned to the
 *   exact port points (`pinToPorts`), and their ends get the ports used in layout
 *   (`layoutPorts`: locked ports kept, auto ports re-picked for the direction).
 * - A labelled graph edge gets `labelPos`: the center of ELK's label box.
 * - An edge bound at one end keeps its free end's offset from that node's center;
 *   its waypoints are cleared. Unbound edges and free strokes are untouched.
 */
export function fromElkResult(d: Diagram, elk: ElkNode, opts: ElkGraphOptions = {}): Diagram {
  const direction = opts.direction ?? d.settings.direction;
  const children = (elk.children ?? []).filter((c) => c.id in d.nodes);
  const before = topLeft(children.map((c) => d.nodes[c.id]!.bounds));
  const after = topLeft(children.map((c) => ({ x: c.x ?? 0, y: c.y ?? 0, width: 0, height: 0 })));
  if (!before || !after) return d;
  const target = { x: snapTo(before.x, GRID), y: snapTo(before.y, GRID) };
  const dx = target.x - after.x;
  const dy = target.y - after.y;
  // Only the flow axis (y for DOWN, x for RIGHT: layers, horizontal tracks) snaps to
  // the grid. Across the flow ELK lines ports up exactly (straight edges); snapping
  // each node (or rounding) would break that for ports off a node's center (the
  // parallelogram's top and bottom ports).
  const snap = (p: ElkPoint): Vec =>
    direction === 'DOWN'
      ? { x: p.x + dx, y: snapTo(p.y + dy, GRID) }
      : { x: snapTo(p.x + dx, GRID), y: p.y + dy };

  const nodes: Record<string, DiagramNode> = { ...d.nodes };
  const rawRect: Record<string, Rect> = {};
  for (const c of children) {
    const raw = { x: c.x ?? 0, y: c.y ?? 0, width: c.width ?? 0, height: c.height ?? 0 };
    rawRect[c.id] = raw;
    // The center snaps (on the flow axis): ports sit at side midpoints, so two
    // nodes whose ports ELK aligned keep them aligned (a straight edge stays straight).
    const center = snap({ x: raw.x + raw.width / 2, y: raw.y + raw.height / 2 });
    nodes[c.id] = {
      ...d.nodes[c.id]!,
      bounds: {
        x: center.x - raw.width / 2,
        y: center.y - raw.height / 2,
        width: raw.width,
        height: raw.height,
      },
    };
  }

  const routes = new Map((elk.edges ?? []).map((e) => [e.id, routePoints(e)]));
  /** Center of the edge's laid-out label, shifted like the nodes (not snapped). */
  const labelCenters = new Map<string, Vec>();
  for (const e of elk.edges ?? []) {
    const l = e.labels?.find((x) => x.id === labelId(e.id));
    if (l && l.x !== undefined && l.y !== undefined)
      labelCenters.set(e.id, {
        x: l.x + (l.width ?? 0) / 2 + dx,
        y: l.y + (l.height ?? 0) / 2 + dy,
      });
  }
  const withoutLabelPos = (e: DiagramEdge): DiagramEdge => {
    if (!e.labelPos) return e;
    const copy = { ...e };
    delete copy.labelPos;
    return copy;
  };
  const centerShift = (id: string): Vec => {
    const a = nodeCenter(d.nodes[id]!);
    const b = nodeCenter(nodes[id]!);
    return { x: b.x - a.x, y: b.y - a.y };
  };
  const laidOut = (end: EdgeEnd) => end.nodeId !== null && end.nodeId in rawRect;
  const shifted = (end: EdgeEnd, by: Vec): EdgeEnd => ({
    ...end,
    point: { x: end.point.x + by.x, y: end.point.y + by.y },
  });
  /** One end on a laid-out node: every end moves with that node (bound ends with their own). */
  const follow = (e: DiagramEdge, anchorId: string): DiagramEdge => {
    const anchor = centerShift(anchorId);
    const move = (end: EdgeEnd) => shifted(end, laidOut(end) ? centerShift(end.nodeId!) : anchor);
    return withoutLabelPos({
      ...e,
      source: move(e.source),
      target: move(e.target),
      waypoints: [],
    });
  };

  const edges: Record<string, DiagramEdge> = {};
  for (const [id, e] of Object.entries(d.edges)) {
    const route = routes.get(id);
    if (route && route.length >= 2 && isGraphEdge(d, e) && laidOut(e.source) && laidOut(e.target)) {
      const ports = layoutPorts(e, direction);
      const a = portPoint(nodes[e.source.nodeId!]!, ports.source);
      const b = portPoint(nodes[e.target.nodeId!]!, ports.target);
      const waypoints = simplifyRoute(
        pinToPorts(simplifyRoute(route.map(snap)), a, ports.source, b, ports.target),
      );
      const next: DiagramEdge = withoutLabelPos({
        ...e,
        source: { ...e.source, point: a, port: ports.source },
        target: { ...e.target, point: b, port: ports.target },
        waypoints,
      });
      const center = labelCenters.get(id);
      if (center && e.label.trim() !== '') next.labelPos = center;
      edges[id] = next;
    } else if (laidOut(e.source) || laidOut(e.target)) {
      edges[id] = follow(e, laidOut(e.source) ? e.source.nodeId! : e.target.nodeId!);
    } else {
      edges[id] = e;
    }
  }

  return { ...d, nodes, edges };
}
