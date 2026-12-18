import { describe, expect, it } from 'vitest';
import { addNode, createEdge, emptyDiagram } from '../../src/model';
import type { Diagram, DiagramNode } from '../../src/model';
import { BIND_DISTANCE, bindEdge, findBindTarget } from '../../src/model/binding';

const rect = (id: string, x: number, y: number, width = 100, height = 60): DiagramNode => ({
  id,
  shape: 'rectangle',
  bounds: { x, y, width, height },
  label: '',
});

function diagram(...nodes: DiagramNode[]): Diagram {
  return nodes.reduce(addNode, emptyDiagram());
}

describe('findBindTarget', () => {
  const d = diagram(rect('a', 0, 0), rect('b', 300, 0));

  it('binds a point inside a node', () => {
    expect(findBindTarget(d, { x: 50, y: 30 })).toBe('a');
  });

  it('binds a point near the outline within BIND_DISTANCE', () => {
    expect(BIND_DISTANCE).toBe(24);
    expect(findBindTarget(d, { x: 120, y: 30 })).toBe('a');
    expect(findBindTarget(d, { x: 50, y: 60 + 23 })).toBe('a');
  });

  it('does not bind a point beyond BIND_DISTANCE', () => {
    expect(findBindTarget(d, { x: 125, y: 30 })).toBeNull();
    expect(findBindTarget(d, { x: 200, y: 30 })).toBeNull();
  });

  it('picks the nearest of two nodes', () => {
    const close = diagram(rect('a', 0, 0), rect('b', 140, 0));
    expect(findBindTarget(close, { x: 115, y: 30 })).toBe('a'); // 15 from a, 25 from b
    expect(findBindTarget(close, { x: 125, y: 30 })).toBe('b'); // 25 from a, 15 from b
  });

  it('prefers the node the point is inside', () => {
    const near = diagram(rect('a', 0, 0), rect('b', 110, 0));
    expect(findBindTarget(near, { x: 112, y: 30 })).toBe('b');
  });

  it('skips the excluded node', () => {
    expect(findBindTarget(d, { x: 50, y: 30 }, 'a')).toBeNull();
  });

  it('returns null on an empty diagram', () => {
    expect(findBindTarget(emptyDiagram(), { x: 0, y: 0 })).toBeNull();
  });
});

describe('bindEdge', () => {
  const d = diagram(rect('a', 0, 0), rect('b', 300, 0));

  it('binds both ends of an edge drawn between two nodes', () => {
    const e = bindEdge(d, createEdge({ x: 110, y: 30 }, { x: 290, y: 30 }, true));
    expect(e.source.nodeId).toBe('a');
    expect(e.target.nodeId).toBe('b');
    expect(e.source.point).toEqual({ x: 110, y: 30 });
  });

  it('leaves an end far from any node unbound', () => {
    const e = bindEdge(d, createEdge({ x: 110, y: 30 }, { x: 200, y: 300 }, true));
    expect(e.source.nodeId).toBe('a');
    expect(e.target.nodeId).toBeNull();
  });

  it('leaves the second end unbound when both ends are on the same node', () => {
    const e = bindEdge(d, createEdge({ x: 10, y: 10 }, { x: 90, y: 50 }, false));
    expect(e.source.nodeId).toBe('a');
    expect(e.target.nodeId).toBeNull();
  });

  it('clears a stale binding when the end is no longer near a node', () => {
    const edge = createEdge({ x: 500, y: 500 }, { x: 600, y: 600 }, true);
    const stale = { ...edge, source: { ...edge.source, nodeId: 'a' } };
    expect(bindEdge(d, stale).source.nodeId).toBeNull();
  });
});
