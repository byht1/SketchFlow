import { describe, expect, it } from 'vitest';
import type { ElkNode } from 'elkjs/lib/elk-api.js';
import {
  fromElkResult,
  isGraphEdge,
  labelId,
  modelOrder,
  nodeSizes,
  ownWidth,
  STANDARD_SIZE,
  toElkGraph,
} from '../../src/layout';
import { elkPortPosition, layoutPorts, pinToPorts, simplifyRoute } from '../../src/layout/elkGraph';
import { edgePolyline } from '../../src/render/edgeGeometry';
import { diagram, edge, node, sixBySeven } from './fixtures';

describe('nodeSizes', () => {
  it('gives every node of one kind the standard size of that kind', () => {
    const sizes = nodeSizes(sixBySeven());
    expect(sizes.input).toEqual(STANDARD_SIZE.rectangle);
    expect(sizes.save).toEqual(STANDARD_SIZE.rectangle);
    expect(sizes.start).toEqual(STANDARD_SIZE.ellipse);
    expect(sizes.check).toEqual(STANDARD_SIZE.diamond);
  });

  it('widens for a label in 16 px steps and shares the width within a kind', () => {
    // 22 chars × 7.5 + 32 = 197 → 208.
    expect(ownWidth('rectangle', 'Validate the user data')).toBe(208);
    const d = diagram([
      node('a', 'rectangle', 0, 0, 100, 50, 'Validate the user data'),
      node('b', 'rectangle', 0, 100, 100, 50, 'OK'),
      node('c', 'ellipse', 0, 200, 100, 50, 'OK'),
    ]);
    const sizes = nodeSizes(d);
    expect(sizes.a).toEqual({ width: 208, height: 64 });
    expect(sizes.b).toEqual({ width: 208, height: 64 });
    expect(sizes.c).toEqual(STANDARD_SIZE.ellipse);
  });

  it('makes a node taller when its wrapped label needs more lines', () => {
    const long = 'word '.repeat(80).trim();
    const d = diagram([node('a', 'rectangle', 0, 0, 100, 50, long)]);
    const size = nodeSizes(d).a!;
    expect(size.width).toBe(400);
    expect(size.height).toBeGreaterThan(64);
    expect(size.height % 8).toBe(0);
  });

  it('sizes a multi-line label by its widest line', () => {
    expect(ownWidth('rectangle', 'Short\nA much longer second line')).toBe(
      ownWidth('rectangle', 'A much longer second line'),
    );
  });

  it('lets only an unusually long label widen its own node', () => {
    const long = 'A very long label that would make every box huge';
    const d = diagram([
      node('a', 'rectangle', 0, 0, 100, 50, long),
      node('b', 'rectangle', 0, 100, 100, 50, ''),
    ]);
    const sizes = nodeSizes(d);
    expect(sizes.a!.width).toBeGreaterThan(240);
    expect(sizes.a!.width % 16).toBe(0);
    expect(sizes.b).toEqual(STANDARD_SIZE.rectangle);
  });
});

describe('toElkGraph', () => {
  it('maps nodes with uniform sizes and ids, and sets the direction', () => {
    const g = toElkGraph(sixBySeven('RIGHT'));
    expect(g.layoutOptions?.['elk.direction']).toBe('RIGHT');
    expect(g.layoutOptions?.['elk.algorithm']).toBe('layered');
    expect(g.layoutOptions?.['elk.edgeRouting']).toBe('ORTHOGONAL');
    expect(g.children).toHaveLength(6);
    const input = g.children!.find((c) => c.id === 'input')!;
    expect([input.width, input.height]).toEqual([160, 64]);
    expect(g.edges!.map((e) => e.id).sort()).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7']);
    // Auto-picked ends use the direction's ports: out of E, into W for RIGHT.
    expect(g.edges!.find((e) => e.id === 'e3')).toMatchObject({
      sources: ['check#E'],
      targets: ['fix#W'],
    });
  });

  it('emits fixed-position ELK ports at the port points of the resized nodes', () => {
    const g = toElkGraph(sixBySeven('DOWN'));
    const check = g.children!.find((c) => c.id === 'check')!;
    expect(check.layoutOptions).toMatchObject({ 'elk.portConstraints': 'FIXED_POS' });
    // check has an incoming (N) and two outgoing edges sharing one port (S).
    expect(check.ports).toEqual([
      {
        id: 'check#N',
        x: check.width! / 2,
        y: 0,
        width: 0,
        height: 0,
        layoutOptions: { 'elk.port.side': 'NORTH' },
      },
      {
        id: 'check#S',
        x: check.width! / 2,
        y: check.height,
        width: 0,
        height: 0,
        layoutOptions: { 'elk.port.side': 'SOUTH' },
      },
    ]);
    const e3 = g.edges!.find((e) => e.id === 'e3')!;
    const e4 = g.edges!.find((e) => e.id === 'e4')!;
    expect(e3.sources).toEqual(['check#S']);
    expect(e4.sources).toEqual(['check#S']);
  });

  it('keeps locked ports and re-picks auto ports for the direction', () => {
    const d = sixBySeven('DOWN');
    const e3 = d.edges.e3!;
    d.edges.e3 = {
      ...e3,
      source: { ...e3.source, port: 'E', portLocked: true },
      target: { ...e3.target, port: 'E' }, // auto-picked: re-picked to N
    };
    const g = toElkGraph(d);
    expect(g.edges!.find((e) => e.id === 'e3')).toMatchObject({
      sources: ['check#E'],
      targets: ['fix#N'],
    });
    expect(layoutPorts(d.edges.e3!, 'DOWN')).toEqual({ source: 'E', target: 'N' });
    expect(layoutPorts(d.edges.e3!, 'RIGHT')).toEqual({ source: 'E', target: 'W' });
    const check = g.children!.find((c) => c.id === 'check')!;
    expect(check.ports!.find((p) => p.id === 'check#E')).toMatchObject({
      x: check.width,
      y: check.height! / 2,
      layoutOptions: { 'elk.port.side': 'EAST' },
    });
  });

  it('puts a parallelogram port on the side of its bounding box for ELK', () => {
    expect(elkPortPosition('parallelogram', { width: 160, height: 64 }, 'E')).toEqual({
      x: 160,
      y: 32,
    });
    const n = elkPortPosition('parallelogram', { width: 160, height: 64 }, 'N');
    expect(n.y).toBe(0);
    expect(n.x).toBeGreaterThan(80);
  });

  it('sends edge labels with a size, and no labels for unlabelled edges', () => {
    const d = sixBySeven();
    d.edges.e3 = { ...d.edges.e3!, label: 'no' };
    const g = toElkGraph(d);
    const e3 = g.edges!.find((e) => e.id === 'e3')!;
    expect(e3.labels).toHaveLength(1);
    expect(e3.labels![0]).toMatchObject({ id: labelId('e3'), text: 'no', height: 20 });
    expect(e3.labels![0]!.width).toBeGreaterThan(12);
    expect(g.edges!.find((e) => e.id === 'e1')!.labels).toBeUndefined();
  });

  it('an explicit direction overrides the settings', () => {
    expect(toElkGraph(sixBySeven('DOWN'), { direction: 'RIGHT' }).layoutOptions).toMatchObject({
      'elk.direction': 'RIGHT',
    });
  });

  it('includes only edges bound at both ends to two existing nodes', () => {
    const d = diagram(
      [
        node('a', 'rectangle', 0, 0),
        node('b', 'rectangle', 0, 200),
        node('lonely', 'diamond', 300, 0),
      ],
      [
        edge('ok', 'a', 'b'),
        edge('dangling', 'a', null),
        edge('free', null, null),
        edge('self', 'a', 'a'),
        edge('gone', 'a', 'missing'),
      ],
    );
    expect(toElkGraph(d).edges!.map((e) => e.id)).toEqual(['ok']);
    expect(isGraphEdge(d, d.edges.dangling!)).toBe(false);
    // Isolated nodes take part in layout.
    expect(toElkGraph(d).children!.map((c) => c.id)).toContain('lonely');
  });

  it('orders children by the drawing (across the layer flow) for model order', () => {
    const d = diagram([
      node('right', 'rectangle', 400, 0),
      node('left', 'rectangle', 0, 50),
      node('mid', 'rectangle', 200, 300),
    ]);
    expect(modelOrder(d, 'DOWN').map((n) => n.id)).toEqual(['left', 'mid', 'right']);
    expect(modelOrder(d, 'RIGHT').map((n) => n.id)).toEqual(['right', 'left', 'mid']);
    expect(toElkGraph(d).children!.map((c) => c.id)).toEqual(['left', 'mid', 'right']);
  });
});

describe('fromElkResult', () => {
  const base = () =>
    diagram(
      [node('a', 'rectangle', 101, 203), node('b', 'ellipse', 400, 500)],
      [
        edge('ab', 'a', 'b'),
        edge('dangle', 'a', null, { x: 0, y: 0 }, { x: 600, y: 210 }),
        edge('free', null, null, { x: 1, y: 2 }, { x: 3, y: 4 }),
      ],
    );
  // Hand-made ELK output: a above b, graph top-left at (12, 12).
  const elk: ElkNode = {
    id: 'root',
    children: [
      { id: 'a', x: 12, y: 12, width: 160, height: 64 },
      { id: 'b', x: 20, y: 148, width: 144, height: 72 },
    ],
    edges: [
      {
        id: 'ab',
        sources: ['a'],
        targets: ['b'],
        sections: [
          {
            id: 's',
            startPoint: { x: 92, y: 76 },
            bendPoints: [
              { x: 92, y: 112 },
              { x: 92.3, y: 112 },
            ],
            endPoint: { x: 92.3, y: 148 },
          },
        ],
      },
    ],
  };

  it('moves the graph to the old top-left (snapped) and snaps everything to the grid', () => {
    const r = fromElkResult(base(), elk);
    // Old top-left (101, 203) snaps to (104, 200); ELK's is (12, 12).
    expect(r.nodes.a!.bounds).toEqual({ x: 104, y: 200, width: 160, height: 64 });
    // b's center (92, 184) moves to (184, 372) and snaps to (184, 376).
    expect(r.nodes.b!.bounds).toEqual({ x: 112, y: 340, width: 144, height: 72 });
    for (const n of Object.values(r.nodes)) {
      expect((n.bounds.x + n.bounds.width / 2) % 8).toBe(0);
      expect((n.bounds.y + n.bounds.height / 2) % 8).toBe(0);
    }
  });

  it('stores the route as waypoints pinned to the ports, and the ports on the ends', () => {
    const r = fromElkResult(base(), elk);
    // Straight run after snapping: the middle points collapse.
    expect(r.edges.ab!.waypoints).toEqual([
      { x: 184, y: 264 },
      { x: 184, y: 340 },
    ]);
    expect(edgePolyline(r, r.edges.ab!)).toEqual([
      { x: 184, y: 264 },
      { x: 184, y: 340 },
    ]);
    expect(r.edges.ab!.source).toMatchObject({ nodeId: 'a', port: 'S', point: { x: 184, y: 264 } });
    expect(r.edges.ab!.target).toMatchObject({ nodeId: 'b', port: 'N', point: { x: 184, y: 340 } });
  });

  it('pins routes to exact port points and keeps them orthogonal', () => {
    // A bend next to an off-grid port moves along its own segment.
    expect(
      pinToPorts(
        [
          { x: 96, y: 0 },
          { x: 96, y: 40 },
          { x: 200, y: 40 },
          { x: 200, y: 80 },
        ],
        { x: 98.5, y: 0 },
        'S',
        { x: 200, y: 80 },
        'N',
      ),
    ).toEqual([
      { x: 98.5, y: 0 },
      { x: 98.5, y: 40 },
      { x: 200, y: 40 },
      { x: 200, y: 80 },
    ]);
    // Two points no longer on one line: a Z in the middle.
    expect(
      pinToPorts(
        [
          { x: 0, y: 0 },
          { x: 0, y: 80 },
        ],
        { x: 0, y: 0 },
        'S',
        { x: 4, y: 80 },
        'N',
      ),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 40 },
      { x: 4, y: 40 },
      { x: 4, y: 80 },
    ]);
  });

  it('keeps a dangling end at its offset from the bound node', () => {
    const d = base();
    const r = fromElkResult(d, elk);
    const before = { x: 101 + 55, y: 203 + 35 }; // old center of a
    const after = { x: 104 + 80, y: 200 + 32 };
    expect(r.edges.dangle!.target.point).toEqual({
      x: 600 + after.x - before.x,
      y: 210 + after.y - before.y,
    });
    expect(r.edges.dangle!.waypoints).toEqual([]);
  });

  it('leaves unbound edges and free strokes untouched', () => {
    const d = {
      ...base(),
      freeStrokes: { f: { id: 'f', points: [{ x: 5, y: 5 }] } },
    };
    const r = fromElkResult(d, elk);
    expect(r.edges.free).toBe(d.edges.free);
    expect(r.freeStrokes).toBe(d.freeStrokes);
    expect(r.settings).toBe(d.settings);
  });

  it('returns the diagram unchanged for an empty result', () => {
    const d = base();
    expect(fromElkResult(d, { id: 'root', children: [] })).toBe(d);
  });
});

describe('simplifyRoute', () => {
  it('drops duplicates and middle points of straight runs, keeps the ends', () => {
    expect(
      simplifyRoute([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 8 },
        { x: 0, y: 16 },
        { x: 8, y: 16 },
        { x: 16, y: 16 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 16 },
      { x: 16, y: 16 },
    ]);
  });
});
