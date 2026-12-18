import { describe, expect, it } from 'vitest';
import { addEdge, addFreeStroke, addNode, createEdge, emptyDiagram } from '../../src/model';
import type { Diagram, DiagramNode } from '../../src/model';
import {
  CORE_RATIO,
  DRAG_THRESHOLD,
  classifyPress,
  dragTargets,
  exceedsDragThreshold,
  DOUBLE_TAP_MS,
  hitTest,
  isClickStroke,
  isDoubleTap,
  labelTargetAt,
  pendingArrowEnds,
} from '../../src/ui/gesture';

const box = (id: string, x: number, y: number, shape: DiagramNode['shape'] = 'rectangle') => ({
  id,
  shape,
  bounds: { x, y, width: 100, height: 100 },
  label: '',
});

function sample(): Diagram {
  let d = emptyDiagram();
  d = addNode(d, box('a', 0, 0));
  d = addNode(d, box('d', 300, 0, 'diamond'));
  d = addEdge(d, { ...createEdge({ x: 0, y: 300 }, { x: 200, y: 300 }, true), id: 'e' });
  d = addFreeStroke(d, {
    id: 'f',
    points: [
      { x: 0, y: 500 },
      { x: 100, y: 500 },
    ],
  });
  return d;
}

describe('classifyPress (drag vs draw)', () => {
  const d = sample();

  it('drags when pressed in the inner core of a node', () => {
    expect(CORE_RATIO).toBe(0.6);
    expect(classifyPress(d, { x: 50, y: 50 })).toEqual({ kind: 'drag', nodeId: 'a' });
    expect(classifyPress(d, { x: 22, y: 78 })).toEqual({ kind: 'drag', nodeId: 'a' });
  });

  it('draws when pressed in the outline band, near a node or on empty canvas', () => {
    expect(classifyPress(d, { x: 10, y: 50 })).toEqual({ kind: 'draw' }); // band inside
    expect(classifyPress(d, { x: 110, y: 50 })).toEqual({ kind: 'draw' }); // just outside
    expect(classifyPress(d, { x: 600, y: 600 })).toEqual({ kind: 'draw' });
  });

  it('uses the shape, not the bounding box, for the core', () => {
    // inside the core rect of the diamond bounds, but outside the scaled diamond
    expect(classifyPress(d, { x: 325, y: 25 })).toEqual({ kind: 'draw' });
    expect(classifyPress(d, { x: 350, y: 50 })).toEqual({ kind: 'drag', nodeId: 'd' });
  });

  it('draws near a pending line end so a two-stroke arrow head can be drawn in a node', () => {
    expect(classifyPress(d, { x: 50, y: 50 }, [{ x: 60, y: 45 }])).toEqual({ kind: 'draw' });
    expect(classifyPress(d, { x: 50, y: 50 }, [{ x: 400, y: 400 }])).toEqual({
      kind: 'drag',
      nodeId: 'a',
    });
  });

  it('prefers the topmost node when nodes overlap', () => {
    const d2 = addNode(sample(), box('top', 20, 20));
    expect(classifyPress(d2, { x: 60, y: 60 })).toEqual({ kind: 'drag', nodeId: 'top' });
  });
});

describe('pendingArrowEnds', () => {
  const lastLine = { from: { x: 0, y: 0 }, to: { x: 9, y: 9 }, time: 1000, edgeId: 'e' };
  it('returns the line ends inside the combine window', () => {
    expect(pendingArrowEnds({ lastLine }, 2000)).toEqual([lastLine.from, lastLine.to]);
  });
  it('returns nothing after the window or without a line', () => {
    expect(pendingArrowEnds({ lastLine }, 4000)).toEqual([]);
    expect(pendingArrowEnds({ lastLine: null }, 1000)).toEqual([]);
  });
});

describe('thresholds', () => {
  it('starts a drag only after the pointer moves more than DRAG_THRESHOLD', () => {
    expect(DRAG_THRESHOLD).toBe(4);
    expect(exceedsDragThreshold({ x: 0, y: 0 }, { x: 3, y: 2 })).toBe(false);
    expect(exceedsDragThreshold({ x: 0, y: 0 }, { x: 5, y: 0 })).toBe(true);
  });

  it('treats a stroke that never left the start as a click', () => {
    expect(isClickStroke([{ x: 0, y: 0 }])).toBe(true);
    expect(
      isClickStroke([
        { x: 0, y: 0 },
        { x: 2, y: 3 },
        { x: 0, y: 1 },
      ]),
    ).toBe(true);
    expect(
      isClickStroke([
        { x: 0, y: 0 },
        { x: 8, y: 0 },
        { x: 0, y: 0 },
      ]),
    ).toBe(false);
  });
});

describe('hitTest', () => {
  const d = sample();
  it('hits nodes (interior and outline), edges and free strokes', () => {
    expect(hitTest(d, { x: 5, y: 5 })).toEqual({ type: 'node', id: 'a' });
    expect(hitTest(d, { x: 104, y: 50 })).toEqual({ type: 'node', id: 'a' });
    expect(hitTest(d, { x: 100, y: 304 })).toEqual({ type: 'edge', id: 'e' });
    expect(hitTest(d, { x: 50, y: 497 })).toEqual({ type: 'free', id: 'f' });
  });
  it('misses empty canvas', () => {
    expect(hitTest(d, { x: 200, y: 200 })).toBeNull();
  });
});

describe('dragTargets', () => {
  const sel = { nodeIds: ['a', 'b'], edgeIds: ['e'], strokeIds: ['f'], textIds: [] };
  it('drags the whole selection when the node is part of it', () => {
    expect(dragTargets(sel, 'a')).toBe(sel);
  });
  it('drags only the node otherwise', () => {
    expect(dragTargets(sel, 'z')).toEqual({
      nodeIds: ['z'],
      edgeIds: [],
      strokeIds: [],
      textIds: [],
    });
  });
});

describe('double-tap and label target', () => {
  it('detects a double-tap by time and distance', () => {
    const a = { p: { x: 0, y: 0 }, time: 1000 };
    expect(isDoubleTap(null, a)).toBe(false);
    expect(isDoubleTap(a, { p: { x: 5, y: 5 }, time: 1200 })).toBe(true);
    expect(isDoubleTap(a, { p: { x: 5, y: 5 }, time: 1000 + DOUBLE_TAP_MS + 1 })).toBe(false);
    expect(isDoubleTap(a, { p: { x: 40, y: 0 }, time: 1100 })).toBe(false);
    expect(isDoubleTap(a, { p: { x: 0, y: 0 }, time: 900 })).toBe(false);
  });

  it('targets nodes and edges, not free strokes or empty canvas', () => {
    const d = sample();
    expect(labelTargetAt(d, { x: 50, y: 50 })).toEqual({ type: 'node', id: 'a' });
    expect(labelTargetAt(d, { x: 100, y: 300 })).toEqual({ type: 'edge', id: 'e' });
    expect(labelTargetAt(d, { x: 0, y: 500 })).toBeNull();
    expect(labelTargetAt(d, { x: 900, y: 900 })).toBeNull();
  });
});
