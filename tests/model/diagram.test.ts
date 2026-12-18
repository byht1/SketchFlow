import { describe, expect, it } from 'vitest';
import {
  addEdge,
  addFreeStroke,
  addNode,
  clearDiagram,
  convertLineToArrow,
  createEdge,
  createFreeStroke,
  createNode,
  emptyDiagram,
} from '../../src/model';

const bounds = { x: 10, y: 20, width: 100, height: 60 };

describe('diagram ops', () => {
  it('creates an empty diagram with default settings', () => {
    const d = emptyDiagram();
    expect(d).toEqual({
      nodes: {},
      edges: {},
      freeStrokes: {},
      texts: {},
      settings: { direction: 'DOWN', autoLayout: false },
    });
  });

  it('adds a node without mutating the input', () => {
    const d0 = emptyDiagram();
    const node = createNode('ellipse', bounds);
    const d1 = addNode(d0, node);
    expect(d0.nodes).toEqual({});
    expect(d1.nodes[node.id]).toEqual({ id: node.id, shape: 'ellipse', bounds, label: '' });
    expect(d1.edges).toBe(d0.edges);
  });

  it('copies bounds so later edits of the source rect do not leak in', () => {
    const b = { ...bounds };
    const node = createNode('rectangle', b);
    b.x = 999;
    expect(node.bounds.x).toBe(10);
  });

  it('adds an unbound edge', () => {
    const edge = createEdge({ x: 0, y: 0 }, { x: 50, y: 10 }, true);
    const d = addEdge(emptyDiagram(), edge);
    expect(d.edges[edge.id]).toEqual({
      id: edge.id,
      source: { nodeId: null, point: { x: 0, y: 0 } },
      target: { nodeId: null, point: { x: 50, y: 10 } },
      directed: true,
      waypoints: [],
      label: '',
    });
  });

  it('adds a free stroke', () => {
    const fs = createFreeStroke([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
    const d = addFreeStroke(emptyDiagram(), fs);
    expect(d.freeStrokes[fs.id]?.points).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
  });

  it('turns a line edge into an arrow pointing at the given end', () => {
    const line = createEdge({ x: 0, y: 0 }, { x: 100, y: 0 }, false);
    const d0 = addEdge(emptyDiagram(), line);
    const d1 = convertLineToArrow(d0, line.id, { x: 100, y: 0 }, { x: 0, y: 0 });
    const e = d1.edges[line.id]!;
    expect(e.directed).toBe(true);
    expect(e.source.point).toEqual({ x: 100, y: 0 });
    expect(e.target.point).toEqual({ x: 0, y: 0 });
    expect(d0.edges[line.id]!.directed).toBe(false);
  });

  it('ignores convertLineToArrow for a missing edge', () => {
    const d = emptyDiagram();
    expect(convertLineToArrow(d, 'nope', { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(d);
  });

  it('clears content but keeps settings', () => {
    let d = emptyDiagram();
    d = { ...d, settings: { direction: 'RIGHT', autoLayout: true } };
    d = addNode(d, createNode('diamond', bounds));
    const c = clearDiagram(d);
    expect(c.nodes).toEqual({});
    expect(c.settings).toEqual({ direction: 'RIGHT', autoLayout: true });
    expect(clearDiagram(c)).toBe(c);
  });

  it('generates unique ids', () => {
    const ids = new Set(Array.from({ length: 100 }, () => createNode('rectangle', bounds).id));
    expect(ids.size).toBe(100);
  });
});

describe('convertLineToArrow with bound ends', () => {
  it('keeps node bindings with their ends when the direction flips', () => {
    const line = createEdge({ x: 0, y: 0 }, { x: 100, y: 0 }, false);
    const bound = { ...line, source: { nodeId: 'a', point: { x: 0, y: 0 } } };
    const d = convertLineToArrow(
      addEdge(emptyDiagram(), bound),
      line.id,
      { x: 100, y: 0 },
      { x: 0, y: 0 },
    );
    expect(d.edges[line.id]!.target.nodeId).toBe('a');
    expect(d.edges[line.id]!.source.nodeId).toBeNull();
  });
});
