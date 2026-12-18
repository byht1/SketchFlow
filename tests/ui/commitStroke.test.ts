import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/input/types';
import { emptyDiagram } from '../../src/model';
import type { Recognition } from '../../src/recognition';
import { commitStroke, initialCommitState } from '../../src/ui/commitStroke';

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
});
