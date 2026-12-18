import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/input/types';
import { addNode, emptyDiagram } from '../../src/model';
import type { Diagram } from '../../src/model';
import type { Recognition } from '../../src/recognition';
import { becomesElement, commitStroke, initialCommitState } from '../../src/ui/commitStroke';

function stroke(
  t: number,
  pts: Array<[number, number]> = [
    [0, 0],
    [5, 5],
    [10, 0],
  ],
): Stroke {
  return { id: `s${t}`, points: pts.map(([x, y], i) => ({ x, y, t: t + i })) };
}

const bounds = { x: 0, y: 0, width: 100, height: 50 };

describe('commitStroke', () => {
  it('turns a confident shape into a node', () => {
    const rec: Recognition = { kind: 'shape', shape: 'diamond', bounds, confidence: 0.9 };
    const r = commitStroke(emptyDiagram(), initialCommitState, stroke(0), rec);
    const nodes = Object.values(r.diagram.nodes);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toMatchObject({ shape: 'diamond', bounds });
    expect(r.created).toEqual({ type: 'node', id: nodes[0]!.id });
  });

  it('keeps a low-confidence shape as a free stroke', () => {
    const rec: Recognition = { kind: 'shape', shape: 'rectangle', bounds, confidence: 0.3 };
    const r = commitStroke(emptyDiagram(), initialCommitState, stroke(0), rec);
    expect(Object.keys(r.diagram.nodes)).toHaveLength(0);
    expect(Object.keys(r.diagram.freeStrokes)).toHaveLength(1);
    expect(r.created.type).toBe('free');
  });

  it('turns lines and arrows into unbound edges', () => {
    const line: Recognition = {
      kind: 'line',
      from: { x: 0, y: 0 },
      to: { x: 99, y: 0 },
      confidence: 0.9,
    };
    const r1 = commitStroke(emptyDiagram(), initialCommitState, stroke(0), line);
    const e1 = Object.values(r1.diagram.edges)[0]!;
    expect(e1.directed).toBe(false);
    expect(e1.source).toEqual({ nodeId: null, point: { x: 0, y: 0 } });
    expect(r1.state.lastLine?.edgeId).toBe(e1.id);

    const arrow: Recognition = {
      kind: 'arrow',
      from: { x: 0, y: 0 },
      to: { x: 0, y: 80 },
      confidence: 0.9,
    };
    const r2 = commitStroke(r1.diagram, r1.state, stroke(100), arrow);
    const e2 = r2.diagram.edges[r2.created.id]!;
    expect(e2.directed).toBe(true);
    expect(e2.target.point).toEqual({ x: 0, y: 80 });
    expect(r2.state.lastLine).toBeNull();
  });

  it('combines a line and a following arrowhead into an arrow', () => {
    const line: Recognition = {
      kind: 'line',
      from: { x: 0, y: 0 },
      to: { x: 200, y: 0 },
      confidence: 0.9,
    };
    const r1 = commitStroke(emptyDiagram(), initialCommitState, stroke(1000), line);
    const head: Recognition = { kind: 'arrowhead', tip: { x: 3, y: 2 }, confidence: 0.9 };
    const r2 = commitStroke(r1.diagram, r1.state, stroke(1800), head);
    const edges = Object.values(r2.diagram.edges);
    expect(edges).toHaveLength(1);
    expect(edges[0]!.directed).toBe(true);
    expect(edges[0]!.target.point).toEqual({ x: 0, y: 0 });
    expect(edges[0]!.source.point).toEqual({ x: 200, y: 0 });
    expect(Object.keys(r2.diagram.freeStrokes)).toHaveLength(0);
    expect(r2.created).toEqual({ type: 'edge', id: edges[0]!.id });
    expect(r2.state.lastLine).toBeNull();
  });

  it('keeps an arrowhead as a free stroke when it is too late or too far', () => {
    const line: Recognition = {
      kind: 'line',
      from: { x: 0, y: 0 },
      to: { x: 200, y: 0 },
      confidence: 0.9,
    };
    const r1 = commitStroke(emptyDiagram(), initialCommitState, stroke(1000), line);
    const head: Recognition = { kind: 'arrowhead', tip: { x: 200, y: 0 }, confidence: 0.9 };
    const late = commitStroke(r1.diagram, r1.state, stroke(5000), head);
    expect(Object.values(late.diagram.edges)[0]!.directed).toBe(false);
    expect(Object.keys(late.diagram.freeStrokes)).toHaveLength(1);
    const far: Recognition = { kind: 'arrowhead', tip: { x: 100, y: 80 }, confidence: 0.9 };
    const r3 = commitStroke(r1.diagram, r1.state, stroke(1200), far);
    expect(r3.created.type).toBe('free');
  });

  it('does not combine with a line that no longer exists', () => {
    const line: Recognition = {
      kind: 'line',
      from: { x: 0, y: 0 },
      to: { x: 200, y: 0 },
      confidence: 0.9,
    };
    const r1 = commitStroke(emptyDiagram(), initialCommitState, stroke(1000), line);
    const head: Recognition = { kind: 'arrowhead', tip: { x: 200, y: 0 }, confidence: 0.9 };
    const r2 = commitStroke(emptyDiagram(), r1.state, stroke(1200), head);
    expect(r2.created.type).toBe('free');
  });

  it('keeps unknown strokes as smoothed free strokes', () => {
    const s = stroke(0, [
      [0, 0],
      [10, 10],
      [20, 0],
      [30, 10],
    ]);
    const r = commitStroke(emptyDiagram(), initialCommitState, s, {
      kind: 'unknown',
      confidence: 1,
    });
    const fs = r.diagram.freeStrokes[r.created.id]!;
    expect(fs.points).toHaveLength(4);
    expect(fs.points[0]).toEqual({ x: 0, y: 0 });
    expect(fs.points[1]!.y).toBeLessThan(10);
    expect('t' in fs.points[0]!).toBe(false);
  });

  describe('binding', () => {
    // two boxes: a at x 0..100, b at x 300..400 (both y 0..60)
    const twoBoxes = (): Diagram =>
      [
        { id: 'a', x: 0 },
        { id: 'b', x: 300 },
      ].reduce(
        (d, n) =>
          addNode(d, {
            id: n.id,
            shape: 'rectangle',
            bounds: { x: n.x, y: 0, width: 100, height: 60 },
            label: '',
          }),
        emptyDiagram(),
      );

    it('binds an arrow drawn between two shapes', () => {
      const arrow: Recognition = {
        kind: 'arrow',
        from: { x: 105, y: 30 },
        to: { x: 290, y: 35 },
        confidence: 0.9,
      };
      const r = commitStroke(twoBoxes(), initialCommitState, stroke(0), arrow);
      const e = r.diagram.edges[r.created.id]!;
      expect(e.source.nodeId).toBe('a');
      expect(e.target.nodeId).toBe('b');
      // Snapped to the facing ports; recognition never locks a port.
      expect(e.source).toMatchObject({ port: 'E' });
      expect(e.target).toMatchObject({ port: 'W' });
      expect(e.source.portLocked).toBeUndefined();
      expect(e.target.portLocked).toBeUndefined();
    });

    it('snaps a pencil arrow ending deep inside a shape to the port facing its start', () => {
      // From a's bottom-right area (inside a) to inside b near its top-left corner.
      const arrow: Recognition = {
        kind: 'arrow',
        from: { x: 90, y: 55 },
        to: { x: 310, y: 5 },
        confidence: 0.9,
      };
      const r = commitStroke(twoBoxes(), initialCommitState, stroke(0), arrow);
      const e = r.diagram.edges[r.created.id]!;
      expect(e.source).toMatchObject({ nodeId: 'a', port: 'E' });
      expect(e.target).toMatchObject({ nodeId: 'b', port: 'W' });
    });

    it('snaps to the nearest port when an end stops outside the shape', () => {
      const arrow: Recognition = {
        kind: 'arrow',
        from: { x: 50, y: 70 },
        to: { x: 350, y: -10 },
        confidence: 0.9,
      };
      const r = commitStroke(twoBoxes(), initialCommitState, stroke(0), arrow);
      const e = r.diagram.edges[r.created.id]!;
      expect(e.source).toMatchObject({ nodeId: 'a', port: 'S' });
      expect(e.target).toMatchObject({ nodeId: 'b', port: 'N' });
    });

    it('leaves a line within one shape unbound at its second end', () => {
      const line: Recognition = {
        kind: 'line',
        from: { x: 10, y: 10 },
        to: { x: 90, y: 50 },
        confidence: 0.9,
      };
      const r = commitStroke(twoBoxes(), initialCommitState, stroke(0), line);
      const e = r.diagram.edges[r.created.id]!;
      expect(e.source.nodeId).toBe('a');
      expect(e.target.nodeId).toBeNull();
    });

    it('keeps bindings when a two-stroke arrow is formed', () => {
      const line: Recognition = {
        kind: 'line',
        from: { x: 110, y: 30 },
        to: { x: 290, y: 30 },
        confidence: 0.9,
      };
      const r1 = commitStroke(twoBoxes(), initialCommitState, stroke(1000), line);
      // head drawn at the `from` end: the arrow points from b to a
      const head: Recognition = { kind: 'arrowhead', tip: { x: 112, y: 31 }, confidence: 0.9 };
      const r2 = commitStroke(r1.diagram, r1.state, stroke(1500), head);
      const e = r2.diagram.edges[r1.created.id]!;
      expect(e.directed).toBe(true);
      expect(e.source.nodeId).toBe('b');
      expect(e.target.nodeId).toBe('a');
      expect(e.source.port).toBe('W');
      expect(e.target.port).toBe('E');
    });
  });
});

describe('commitStroke: bent connectors (path)', () => {
  // a at x 0..100, b at x 300..400 (y 0..60); a "U" under both connects a:S → b:S.
  const twoBoxes = (): Diagram =>
    [
      { id: 'a', x: 0 },
      { id: 'b', x: 300 },
    ].reduce(
      (d, n) =>
        addNode(d, {
          id: n.id,
          shape: 'rectangle',
          bounds: { x: n.x, y: 0, width: 100, height: 60 },
          label: '',
        }),
      emptyDiagram(),
    );
  const uPoints = [
    { x: 50, y: 50 },
    { x: 50, y: 150 },
    { x: 350, y: 150 },
    { x: 350, y: 50 },
  ];
  const path = (over: Partial<Extract<Recognition, { kind: 'path' }>> = {}): Recognition => ({
    kind: 'path',
    from: { x: 50, y: 50 },
    to: { x: 350, y: 50 },
    barbs: 2,
    straightness: 0.6,
    points: uPoints,
    confidence: 0.8,
    ...over,
  });

  it('becomes one directed edge between two nodes, entering ports from the stroke side', () => {
    // Both ends lie inside their nodes: the port is where the shaft comes in (S), not
    // the side facing the other node (E / W).
    const r = commitStroke(twoBoxes(), initialCommitState, stroke(0), path());
    const e = r.diagram.edges[r.created.id]!;
    expect(r.created.type).toBe('edge');
    expect(e.directed).toBe(true);
    expect(e.source).toMatchObject({ nodeId: 'a', port: 'S' });
    expect(e.target).toMatchObject({ nodeId: 'b', port: 'S' });
    expect(e.source.portLocked).toBeUndefined();
    expect(r.state.lastLine).toBeNull();
  });

  it('is a plain line without a head, and a one-barb head counts between nodes', () => {
    const r0 = commitStroke(twoBoxes(), initialCommitState, stroke(0), path({ barbs: 0 }));
    expect(r0.diagram.edges[r0.created.id]!.directed).toBe(false);
    expect(r0.state.lastLine).toMatchObject({ edgeId: r0.created.id, keepBinding: true });
    const r1 = commitStroke(twoBoxes(), initialCommitState, stroke(0), path({ barbs: 1 }));
    expect(r1.diagram.edges[r1.created.id]!.directed).toBe(true);
  });

  it('is not a connector when both ends are on the same node', () => {
    const r = commitStroke(
      twoBoxes(),
      initialCommitState,
      stroke(0),
      path({ from: { x: 20, y: 50 }, to: { x: 80, y: 50 } }),
    );
    expect(r.created.type).toBe('free');
    expect(Object.keys(r.diagram.edges)).toHaveLength(0);
  });

  it('stays a free stroke when it does not connect two nodes and is bent', () => {
    for (const barbs of [0, 1, 2] as const) {
      const r = commitStroke(emptyDiagram(), initialCommitState, stroke(0), path({ barbs }));
      expect(r.created.type).toBe('free');
    }
  });

  it('keeps a straight reading for a nearly straight unattached shaft', () => {
    const arrow = commitStroke(
      emptyDiagram(),
      initialCommitState,
      stroke(0),
      path({ straightness: 0.95 }),
    );
    expect(arrow.diagram.edges[arrow.created.id]).toMatchObject({ directed: true });
    const line = commitStroke(
      emptyDiagram(),
      initialCommitState,
      stroke(0),
      path({ barbs: 0, straightness: 0.95 }),
    );
    expect(line.diagram.edges[line.created.id]).toMatchObject({ directed: false });
    // One barb is too weak on its own.
    const weak = commitStroke(
      emptyDiagram(),
      initialCommitState,
      stroke(0),
      path({ barbs: 1, straightness: 0.95 }),
    );
    expect(weak.created.type).toBe('free');
  });

  it('takes a "V" drawn at either end of a headless connector as its head', () => {
    const r1 = commitStroke(twoBoxes(), initialCommitState, stroke(1000), path({ barbs: 0 }));
    // Head at the start: the arrow points into a.
    const head: Recognition = { kind: 'arrowhead', tip: { x: 52, y: 55 }, confidence: 0.9 };
    const r2 = commitStroke(r1.diagram, r1.state, stroke(1800), head);
    const edges = Object.values(r2.diagram.edges);
    expect(edges).toHaveLength(1);
    expect(edges[0]!.directed).toBe(true);
    expect(edges[0]!.source).toMatchObject({ nodeId: 'b', port: 'S' });
    expect(edges[0]!.target).toMatchObject({ nodeId: 'a', port: 'S' });
    expect(Object.keys(r2.diagram.freeStrokes)).toHaveLength(0);
  });

  it('reads a big "V" / "L" between two nodes (an arrowhead with no line) as a connector', () => {
    const s = stroke(0, [
      [95, 30],
      [200, 140],
      [305, 30],
    ]);
    const head: Recognition = { kind: 'arrowhead', tip: { x: 200, y: 140 }, confidence: 0.9 };
    const r = commitStroke(twoBoxes(), initialCommitState, s, head);
    const e = r.diagram.edges[r.created.id]!;
    expect(r.created.type).toBe('edge');
    expect(e).toMatchObject({ directed: false });
    expect(e.source.nodeId).toBe('a');
    expect(e.target.nodeId).toBe('b');
    // The same "V" in empty space stays a free stroke.
    expect(commitStroke(emptyDiagram(), initialCommitState, s, head).created.type).toBe('free');
  });

  it('tells the app whether the stroke becomes an element', () => {
    expect(becomesElement(twoBoxes(), path())).toBe(true);
    expect(becomesElement(emptyDiagram(), path())).toBe(false);
    expect(becomesElement(emptyDiagram(), { kind: 'unknown', confidence: 1 })).toBe(false);
  });
});
