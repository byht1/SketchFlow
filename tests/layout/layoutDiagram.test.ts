import { describe, expect, it } from 'vitest';
import { distanceToPolyline } from '../../src/geometry';
import type { Vec } from '../../src/geometry';
import { layoutDiagram } from '../../src/layout';
import { distanceToOutline, emptyDiagram, portPoint } from '../../src/model';
import { distance } from '../../src/geometry/vec';
import type { Diagram, LayoutDirection } from '../../src/model';
import { edgePolyline } from '../../src/render/edgeGeometry';
import { diagram, edge, node, sixBySeven } from './fixtures';

const TOL = 0.5;

const overlaps = (a: Diagram['nodes'][string], b: Diagram['nodes'][string]) =>
  a.bounds.x < b.bounds.x + b.bounds.width &&
  b.bounds.x < a.bounds.x + a.bounds.width &&
  a.bounds.y < b.bounds.y + b.bounds.height &&
  b.bounds.y < a.bounds.y + a.bounds.height;

/** Does a polyline pass through the open inside of `r`? */
const cutsNode = (pts: Vec[], r: { x: number; y: number; width: number; height: number }) =>
  pts.slice(1).some((q, i) => {
    const p = pts[i]!;
    return (
      Math.min(p.x, q.x) < r.x + r.width - TOL &&
      Math.max(p.x, q.x) > r.x + TOL &&
      Math.min(p.y, q.y) < r.y + r.height - TOL &&
      Math.max(p.y, q.y) > r.y + TOL
    );
  });

const isOrthogonal = (pts: Vec[]) =>
  pts
    .slice(1)
    .every((p, i) => Math.abs(p.x - pts[i]!.x) <= TOL || Math.abs(p.y - pts[i]!.y) <= TOL);

type Seg = [Vec, Vec];
const segments = (pts: Vec[]): Seg[] => pts.slice(1).map((p, i) => [pts[i]!, p]);
const between = (v: number, a: number, b: number) =>
  v > Math.min(a, b) + TOL && v < Math.max(a, b) - TOL;
const horizontal = ([a, b]: Seg) => Math.abs(a.y - b.y) <= TOL;

/** Proper crossings of orthogonal segments (touching at an end does not count). */
function crosses(s: Seg, t: Seg): boolean {
  if (horizontal(s) === horizontal(t)) {
    // Collinear overlap = two edges sharing a track: count it as a crossing.
    const [a, b] = s;
    const [c, d] = t;
    if (horizontal(s))
      return (
        Math.abs(a.y - c.y) <= TOL &&
        Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) -
          Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) >
          TOL
      );
    return (
      Math.abs(a.x - c.x) <= TOL &&
      Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) -
        Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) >
        TOL
    );
  }
  const [h, v] = horizontal(s) ? [s, t] : [t, s];
  return between(v[0].x, h[0].x, h[1].x) && between(h[0].y, v[0].y, v[1].y);
}

const samePt = (a: Vec, b: Vec) => a.x === b.x && a.y === b.y;

/**
 * Crossings between edges. Edges that share a port meet there: their end segments
 * at that common port may run on one track (they merge), which is not a crossing.
 */
function countCrossings(d: Diagram): number {
  const lines = Object.values(d.edges).map((e) => segments(edgePolyline(d, e)));
  /** The port end of `s` if it is the first or last segment of `line`. */
  const portEnd = (line: Seg[], s: Seg): Vec | null =>
    s === line[0] ? s[0] : s === line[line.length - 1] ? s[1] : null;
  const merge = (li: Seg[], s: Seg, lj: Seg[], t: Seg) => {
    const a = portEnd(li, s);
    const b = portEnd(lj, t);
    return a !== null && b !== null && samePt(a, b);
  };
  let n = 0;
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++)
      for (const s of lines[i]!)
        for (const t of lines[j]!) if (crosses(s, t) && !merge(lines[i]!, s, lines[j]!, t)) n++;
  return n;
}

describe.each<LayoutDirection>(['DOWN', 'RIGHT'])('layoutDiagram end-to-end (%s)', (direction) => {
  const run = () => layoutDiagram(sixBySeven(direction));

  it('places no two nodes on top of each other', async () => {
    const r = await run();
    const nodes = Object.values(r.nodes);
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++)
        expect(overlaps(nodes[i]!, nodes[j]!), `${nodes[i]!.id}/${nodes[j]!.id}`).toBe(false);
  });

  it('gives all nodes of one kind the same size, layers on the 8 px grid', async () => {
    const r = await run();
    const byKind = new Map<string, Set<string>>();
    for (const n of Object.values(r.nodes)) {
      const set = byKind.get(n.shape) ?? new Set();
      set.add(`${n.bounds.width}x${n.bounds.height}`);
      byKind.set(n.shape, set);
      // Along the flow the center is on the grid (across it ELK's alignment is kept).
      const along =
        direction === 'DOWN' ? n.bounds.y + n.bounds.height / 2 : n.bounds.x + n.bounds.width / 2;
      expect(along % 8).toBe(0);
    }
    for (const sizes of byKind.values()) expect(sizes.size).toBe(1);
  });

  it('routes every edge orthogonally, with ends on the node outlines', async () => {
    const r = await run();
    for (const e of Object.values(r.edges)) {
      const pts = edgePolyline(r, e);
      expect(isOrthogonal(pts), `${e.id}: ${JSON.stringify(pts)}`).toBe(true);
      expect(distanceToOutline(r.nodes[e.source.nodeId!]!, pts[0]!)).toBeLessThan(TOL);
      expect(distanceToOutline(r.nodes[e.target.nodeId!]!, pts.at(-1)!)).toBeLessThan(TOL);
    }
  });

  it('ends every bound edge exactly on its port, leaving along the layout direction', async () => {
    const r = await run();
    const [out, into] = direction === 'DOWN' ? ['S', 'N'] : ['E', 'W'];
    for (const e of Object.values(r.edges)) {
      const pts = edgePolyline(r, e);
      expect(e.source.port, e.id).toBe(out);
      expect(e.target.port, e.id).toBe(into);
      const s = portPoint(r.nodes[e.source.nodeId!]!, e.source.port!);
      const t = portPoint(r.nodes[e.target.nodeId!]!, e.target.port!);
      expect(distance(pts[0]!, s), e.id).toBeLessThanOrEqual(TOL);
      expect(distance(pts.at(-1)!, t), e.id).toBeLessThanOrEqual(TOL);
    }
  });

  it('orders layers along the edges (source before target)', async () => {
    const r = await run();
    for (const e of Object.values(r.edges)) {
      const s = r.nodes[e.source.nodeId!]!.bounds;
      const t = r.nodes[e.target.nodeId!]!.bounds;
      if (direction === 'DOWN') expect(s.y + s.height, e.id).toBeLessThanOrEqual(t.y);
      else expect(s.x + s.width, e.id).toBeLessThanOrEqual(t.x);
    }
  });

  it('draws the planar sample without edge crossings', async () => {
    expect(countCrossings(await run())).toBe(0);
  });

  it('keeps the graph near its old top-left corner', async () => {
    const before = sixBySeven(direction);
    const r = await run();
    const minOf = (d: Diagram, k: 'x' | 'y') =>
      Math.min(...Object.values(d.nodes).map((n) => n.bounds[k]));
    expect(Math.abs(minOf(r, 'x') - minOf(before, 'x'))).toBeLessThanOrEqual(4);
    expect(Math.abs(minOf(r, 'y') - minOf(before, 'y'))).toBeLessThanOrEqual(4);
  });
});

describe('layoutDiagram edge cases', () => {
  it('returns the same object for an empty diagram or one without nodes', async () => {
    const empty = emptyDiagram();
    expect(await layoutDiagram(empty)).toBe(empty);
    const onlyEdges = diagram([], [edge('x', null, null)]);
    expect(await layoutDiagram(onlyEdges)).toBe(onlyEdges);
  });

  it('lays out isolated nodes without overlap', async () => {
    const d = diagram([
      node('a', 'rectangle', 0, 0),
      node('b', 'ellipse', 20, 10),
      node('c', 'diamond', 40, 20),
    ]);
    const r = await layoutDiagram(d);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => r.nodes[id]!);
    expect(overlaps(a!, b!) || overlaps(a!, c!) || overlaps(b!, c!)).toBe(false);
  });

  it('routes an opposite edge between one pair around, through its own ports', async () => {
    const d = diagram(
      [node('a', 'rectangle', 0, 0), node('b', 'rectangle', 0, 200)],
      [edge('p1', 'a', 'b'), edge('p2', 'a', 'b'), edge('back', 'b', 'a')],
    );
    const r = await layoutDiagram(d);
    const lines = ['p1', 'p2', 'back'].map((id) => edgePolyline(r, r.edges[id]!));
    for (const pts of lines) expect(isOrthogonal(pts)).toBe(true);
    // Parallel edges at the same ports meet there (like draw.io); the back edge
    // leaves b at the bottom and enters a at the top, around the nodes.
    expect(lines[0]).toEqual(lines[1]);
    expect(lines[2]).not.toEqual(lines[0]);
    expect(lines[2]![0]).toEqual(portPoint(r.nodes.b!, 'S'));
    expect(lines[2]!.at(-1)).toEqual(portPoint(r.nodes.a!, 'N'));
    for (const n of Object.values(r.nodes)) expect(cutsNode(lines[2]!, n.bounds), n.id).toBe(false);
  });

  it('keeps a chain through a parallelogram straight (its ports are off-center)', async () => {
    const d = diagram(
      [
        node('a', 'rounded', 140, 110, 150, 60),
        node('b', 'parallelogram', 120, 240, 180, 64),
        node('c', 'diamond', 150, 380, 130, 100),
      ],
      [edge('e1', 'a', 'b'), edge('e2', 'b', 'c')],
    );
    const r = await layoutDiagram(d);
    for (const id of ['e1', 'e2']) expect(edgePolyline(r, r.edges[id]!), id).toHaveLength(2);
  });

  it('keeps a locked port that fights the layout direction', async () => {
    const base = sixBySeven('DOWN');
    const e1 = base.edges.e1!;
    const e2 = base.edges.e2!;
    base.edges.e1 = { ...e1, target: { ...e1.target, port: 'E', portLocked: true } };
    base.edges.e2 = { ...e2, source: { ...e2.source, port: 'W' } }; // auto → S
    for (const direction of ['DOWN', 'RIGHT'] as const) {
      const r = await layoutDiagram({ ...base, settings: { ...base.settings, direction } });
      expect(r.edges.e1!.target).toMatchObject({ port: 'E', portLocked: true });
      expect(r.edges.e2!.source.port).toBe(direction === 'DOWN' ? 'S' : 'E');
      for (const e of Object.values(r.edges)) {
        const pts = edgePolyline(r, e);
        expect(isOrthogonal(pts), `${direction} ${e.id}`).toBe(true);
        expect(distance(pts.at(-1)!, portPoint(r.nodes[e.target.nodeId!]!, e.target.port!))).toBe(
          0,
        );
      }
      const e1pts = edgePolyline(r, r.edges.e1!);
      // Enters input from the right, moving left.
      expect(e1pts.at(-2)!.x).toBeGreaterThan(e1pts.at(-1)!.x);
    }
  });

  it('lays out ellipses and diamonds with orthogonal ends', async () => {
    const d = diagram(
      [
        node('a', 'diamond', 0, 0),
        node('b', 'ellipse', -100, 200),
        node('c', 'ellipse', 100, 200),
        node('d', 'diamond', 0, 400),
      ],
      [edge('ab', 'a', 'b'), edge('ac', 'a', 'c'), edge('bd', 'b', 'd'), edge('cd', 'c', 'd')],
    );
    for (const direction of ['DOWN', 'RIGHT'] as const) {
      const r = await layoutDiagram({ ...d, settings: { ...d.settings, direction } });
      for (const e of Object.values(r.edges)) {
        const pts = edgePolyline(r, e);
        expect(isOrthogonal(pts), `${direction} ${e.id}: ${JSON.stringify(pts)}`).toBe(true);
        expect(distanceToOutline(r.nodes[e.target.nodeId!]!, pts.at(-1)!)).toBeLessThan(TOL);
      }
    }
  });
});

describe('edge labels through layout', () => {
  it('stores a label position near the route and away from nodes', async () => {
    const d = sixBySeven();
    d.edges.e3 = { ...d.edges.e3!, label: 'no' };
    d.edges.e4 = { ...d.edges.e4!, label: 'yes' };
    const out = await layoutDiagram(d);
    for (const id of ['e3', 'e4']) {
      const e = out.edges[id]!;
      expect(e.labelPos).toBeDefined();
      // The label sits on (or right next to) its own route.
      expect(distanceToPolyline(e.labelPos!, edgePolyline(out, e), false)).toBeLessThan(24);
      // The label center is not inside any node.
      for (const n of Object.values(out.nodes)) {
        const inside =
          e.labelPos!.x > n.bounds.x &&
          e.labelPos!.x < n.bounds.x + n.bounds.width &&
          e.labelPos!.y > n.bounds.y &&
          e.labelPos!.y < n.bounds.y + n.bounds.height;
        expect(inside).toBe(false);
      }
    }
    expect(out.edges.e1!.labelPos).toBeUndefined();
  });

  it('labels widen the gap so the label box does not cover a node', async () => {
    const d = diagram(
      [node('a', 'rectangle', 0, 0), node('b', 'rectangle', 0, 200)],
      [{ ...edge('e', 'a', 'b'), label: 'a fairly long label' }],
    );
    const out = await layoutDiagram(d);
    const pos = out.edges.e!.labelPos!;
    const a = out.nodes.a!.bounds;
    const b = out.nodes.b!.bounds;
    expect(pos.y).toBeGreaterThan(a.y + a.height);
    expect(pos.y).toBeLessThan(b.y);
    expect(Math.abs(pos.x - (a.x + a.width / 2))).toBeLessThan(200);
  });
});
