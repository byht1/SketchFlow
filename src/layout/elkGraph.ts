/**
 * Pure mapping Diagram ⇄ ELK graph. `toElkGraph` builds the ELK input (uniform
 * node sizes, layout options); `fromElkResult` maps ELK's positions and edge routes
 * back onto the diagram (grid snap, placement at the old top-left). No ELK runtime
 * is needed here, so both are unit-tested with hand-made ELK output.
 */
import type { ElkExtendedEdge, ElkNode, ElkPoint, LayoutOptions } from 'elkjs/lib/elk-api.js';
import type { Rect, Vec } from '../geometry/types.ts';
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

export interface ElkGraphOptions {
  /** Defaults to `d.settings.direction`. */
  direction?: LayoutDirection;
}

/** ELK input graph: every node (standard size) and every edge bound at both ends. */
export function toElkGraph(d: Diagram, opts: ElkGraphOptions = {}): ElkNode {
  const direction = opts.direction ?? d.settings.direction;
  const sizes = nodeSizes(d);
  const ordered = modelOrder(d, direction);
  const rank = new Map(ordered.map((n, i) => [n.id, i]));
  const edges: ElkExtendedEdge[] = Object.values(d.edges)
    .filter((e) => isGraphEdge(d, e))
    .sort(
      (a, b) =>
        rank.get(a.source.nodeId!)! - rank.get(b.source.nodeId!)! ||
        rank.get(a.target.nodeId!)! - rank.get(b.target.nodeId!)!,
    )
    .map((e) => {
      const elkEdge: ElkExtendedEdge = {
        id: e.id,
        sources: [e.source.nodeId!],
        targets: [e.target.nodeId!],
      };
      const text = e.label.trim();
      if (text !== '') elkEdge.labels = [{ id: labelId(e.id), text, ...edgeLabelSize(text) }];
      return elkEdge;
    });
  return {
    id: ROOT_ID,
    layoutOptions: layoutOptions(direction),
    children: ordered.map((n) => ({ id: n.id, ...sizes[n.id]! })),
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

type Side = 'top' | 'bottom' | 'left' | 'right';

/** The side of `r` that `p` lies on (nearest side). */
function sideOf(r: Rect, p: Vec): Side {
  const dist: [Side, number][] = [
    ['top', Math.abs(p.y - r.y)],
    ['bottom', Math.abs(p.y - (r.y + r.height))],
    ['left', Math.abs(p.x - r.x)],
    ['right', Math.abs(p.x - (r.x + r.width))],
  ];
  return dist.reduce((best, cur) => (cur[1] < best[1] ? cur : best))[0];
}

/** Put `p` exactly on `side` of `r` (moves only the coordinate across the side). */
function onSide(r: Rect, side: Side, p: Vec): Vec {
  switch (side) {
    case 'top':
      return { x: p.x, y: r.y };
    case 'bottom':
      return { x: p.x, y: r.y + r.height };
    case 'left':
      return { x: r.x, y: p.y };
    case 'right':
      return { x: r.x + r.width, y: p.y };
  }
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
 *   was before layout (snapped to the grid), then every coordinate is snapped to the
 *   GRID. Sizes are grid multiples, so a side and an edge end on it stay together.
 * - Graph edges get ELK's route as waypoints: [start, ...bends, end]. The first and
 *   last points sit exactly on the node's side, so `edgePolyline` draws axis-aligned
 *   end segments (see `outlinePointAxisAligned`).
 * - A labelled graph edge gets `labelPos`: the center of ELK's label box.
 * - An edge bound at one end keeps its free end's offset from that node's center;
 *   its waypoints are cleared. Unbound edges and free strokes are untouched.
 */
export function fromElkResult(d: Diagram, elk: ElkNode): Diagram {
  const children = (elk.children ?? []).filter((c) => c.id in d.nodes);
  const before = topLeft(children.map((c) => d.nodes[c.id]!.bounds));
  const after = topLeft(children.map((c) => ({ x: c.x ?? 0, y: c.y ?? 0, width: 0, height: 0 })));
  if (!before || !after) return d;
  const target = { x: snapTo(before.x, GRID), y: snapTo(before.y, GRID) };
  const dx = target.x - after.x;
  const dy = target.y - after.y;
  const snap = (p: ElkPoint): Vec => ({ x: snapTo(p.x + dx, GRID), y: snapTo(p.y + dy, GRID) });

  const nodes: Record<string, DiagramNode> = { ...d.nodes };
  const rawRect: Record<string, Rect> = {};
  for (const c of children) {
    const raw = { x: c.x ?? 0, y: c.y ?? 0, width: c.width ?? 0, height: c.height ?? 0 };
    rawRect[c.id] = raw;
    const pos = snap(raw);
    nodes[c.id] = {
      ...d.nodes[c.id]!,
      bounds: { x: pos.x, y: pos.y, width: raw.width, height: raw.height },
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
      const pts = route.map(snap);
      const sId = e.source.nodeId!;
      const tId = e.target.nodeId!;
      pts[0] = onSide(nodes[sId]!.bounds, sideOf(rawRect[sId]!, route[0]!), pts[0]!);
      const last = pts.length - 1;
      pts[last] = onSide(nodes[tId]!.bounds, sideOf(rawRect[tId]!, route[last]!), pts[last]!);
      const waypoints = simplifyRoute(pts);
      const next: DiagramEdge = withoutLabelPos({
        ...e,
        source: { ...e.source, point: waypoints[0]! },
        target: { ...e.target, point: waypoints[waypoints.length - 1]! },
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
