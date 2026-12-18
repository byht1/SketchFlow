import { describe, expect, it } from 'vitest';
import { distanceToPolyline } from '../../src/geometry';
import type { Vec } from '../../src/geometry';
import { layoutDiagram } from '../../src/layout';
import { distanceToOutline, emptyDiagram } from '../../src/model';
import type { Diagram, LayoutDirection } from '../../src/model';
import { edgePolyline } from '../../src/render/edgeGeometry';
import { diagram, edge, node, sixBySeven } from './fixtures';

const TOL = 0.5;

const overlaps = (a: Diagram['nodes'][string], b: Diagram['nodes'][string]) =>
  a.bounds.x < b.bounds.x + b.bounds.width &&
  b.bounds.x < a.bounds.x + a.bounds.width &&
  a.bounds.y < b.bounds.y + b.bounds.height &&
  b.bounds.y < a.bounds.y + a.bounds.height;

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

function countCrossings(d: Diagram): number {
  const lines = Object.values(d.edges).map((e) => segments(edgePolyline(d, e)));
  let n = 0;
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++)
      for (const s of lines[i]!) for (const t of lines[j]!) if (crosses(s, t)) n++;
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

  it('gives all nodes of one kind the same size, on the 8 px grid', async () => {
    const r = await run();
    const byKind = new Map<string, Set<string>>();
    for (const n of Object.values(r.nodes)) {
      const set = byKind.get(n.shape) ?? new Set();
      set.add(`${n.bounds.width}x${n.bounds.height}`);
      byKind.set(n.shape, set);
      expect(n.bounds.x % 8).toBe(0);
      expect(n.bounds.y % 8).toBe(0);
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

  it('keeps parallel edges and opposite edges between one pair apart', async () => {
    const d = diagram(
      [node('a', 'rectangle', 0, 0), node('b', 'rectangle', 0, 200)],
      [edge('p1', 'a', 'b'), edge('p2', 'a', 'b'), edge('back', 'b', 'a')],
    );
    const r = await layoutDiagram(d);
    const lines = ['p1', 'p2', 'back'].map((id) => edgePolyline(r, r.edges[id]!));
    for (const pts of lines) expect(isOrthogonal(pts)).toBe(true);
    const keys = lines.map((pts) =>
      JSON.stringify([...pts].sort((p, q) => p.x - q.x || p.y - q.y).map((p) => [p.x, p.y])),
    );
    expect(new Set(keys).size).toBe(3);
    expect(countCrossings(r)).toBe(0);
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
