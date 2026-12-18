import { describe, expect, it } from 'vitest';
import { polylineDistance, segmentDistance } from '../../src/geometry/path';
import { BIND_DISTANCE, emptySelection, MIN_NODE_SIZE } from '../../src/model';
import type { Diagram, ElementIds } from '../../src/model';
import { STANDARD_SIZE } from '../../src/layout/sizing';
import { FRAME_GAP } from '../../src/render/selectionGeometry';
import {
  arrowEdge,
  classifyToolPress,
  cursorFor,
  elementsAlongPath,
  elementsInRect,
  handleAt,
  marqueeSelection,
  moveSelection,
  placedBounds,
  rectFrom,
  resizableNode,
} from '../../src/ui/toolGestures';
import { diagram, edge, node } from '../layout/fixtures';

const sel = (ids: Partial<ElementIds>): ElementIds => ({ ...emptySelection, ...ids });

/** a (0,0 100×100), b (300,0 100×100), edge a→b, a free stroke and a free text below. */
function sample(): Diagram {
  const d = diagram(
    [node('a', 'rectangle', 0, 0, 100, 100), node('b', 'ellipse', 300, 0, 100, 100)],
    [edge('e', 'a', 'b')],
  );
  d.freeStrokes.f = {
    id: 'f',
    points: [
      { x: 0, y: 300 },
      { x: 100, y: 300 },
    ],
  };
  d.texts.t = { id: 't', position: { x: 200, y: 400 }, text: 'note' };
  return d;
}

describe('geometry helpers', () => {
  it('measures segment and polyline distances', () => {
    const o = { x: 0, y: 0 };
    expect(segmentDistance(o, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(0);
    expect(segmentDistance(o, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(5);
    expect(polylineDistance([{ x: 5, y: 5 }], [o, { x: 10, y: 0 }])).toBe(5);
    expect(polylineDistance([], [o])).toBe(Infinity);
  });

  it('normalizes a rectangle from two corners', () => {
    expect(rectFrom({ x: 10, y: 20 }, { x: 0, y: 5 })).toEqual({
      x: 0,
      y: 5,
      width: 10,
      height: 15,
    });
  });
});

describe('classifyToolPress', () => {
  const d = sample();
  it('pencil keeps the core rule', () => {
    expect(classifyToolPress(d, { kind: 'pencil' }, emptySelection, { x: 50, y: 50 })).toEqual({
      kind: 'drag',
      nodeId: 'a',
    });
    expect(classifyToolPress(d, { kind: 'pencil' }, emptySelection, { x: 2, y: 50 }).kind).toBe(
      'draw',
    );
  });

  it('select: handle, then element, then empty canvas', () => {
    const one = sel({ nodeIds: ['a'] });
    expect(classifyToolPress(d, { kind: 'select' }, one, { x: -FRAME_GAP, y: -FRAME_GAP })).toEqual(
      { kind: 'resize', nodeId: 'a', handle: 'nw' },
    );
    expect(classifyToolPress(d, { kind: 'select' }, one, { x: 20, y: 50 })).toEqual({
      kind: 'move',
      hit: { type: 'node', id: 'a' },
    });
    expect(classifyToolPress(d, { kind: 'select' }, one, { x: 200, y: 400 })).toEqual({
      kind: 'move',
      hit: { type: 'text', id: 't' },
    });
    expect(classifyToolPress(d, { kind: 'select' }, one, { x: 600, y: 600 })).toEqual({
      kind: 'marquee',
    });
  });

  it('the other tools', () => {
    const p = { x: 50, y: 50 };
    expect(classifyToolPress(d, { kind: 'eraser' }, emptySelection, p).kind).toBe('erase');
    expect(classifyToolPress(d, { kind: 'arrow' }, emptySelection, p).kind).toBe('arrow');
    expect(classifyToolPress(d, { kind: 'text' }, emptySelection, p).kind).toBe('text');
    expect(classifyToolPress(d, { kind: 'shape', shape: 'cylinder' }, emptySelection, p)).toEqual({
      kind: 'place',
      shape: 'cylinder',
    });
  });
});

describe('resize handles', () => {
  const d = sample();
  it('shows handles only for a single selected node', () => {
    expect(resizableNode(d, sel({ nodeIds: ['a'] }))).toBe('a');
    expect(resizableNode(d, sel({ nodeIds: ['a', 'b'] }))).toBeNull();
    expect(resizableNode(d, sel({ nodeIds: ['a'], edgeIds: ['e'] }))).toBeNull();
    expect(resizableNode(d, sel({ nodeIds: ['gone'] }))).toBeNull();
  });

  it('finds the handle under the pointer', () => {
    const s = sel({ nodeIds: ['a'] });
    expect(handleAt(d, s, { x: 100 + FRAME_GAP, y: 50 })?.handle).toBe('e');
    expect(handleAt(d, s, { x: 50 + 3, y: 100 + FRAME_GAP - 3 })?.handle).toBe('s');
    expect(handleAt(d, s, { x: 50, y: 50 })).toBeNull();
  });
});

describe('moveSelection', () => {
  const a = { type: 'node' as const, id: 'a' };
  const t = { type: 'text' as const, id: 't' };
  it('moves the selection when the pressed element is in it', () => {
    const s = sel({ nodeIds: ['a', 'b'] });
    expect(moveSelection(s, a, false)).toBe(s);
  });
  it('selects an unselected element alone, or adds it with Shift', () => {
    const s = sel({ nodeIds: ['b'] });
    expect(moveSelection(s, a, false)).toEqual(sel({ nodeIds: ['a'] }));
    expect(moveSelection(s, t, true)).toEqual(sel({ nodeIds: ['b'], textIds: ['t'] }));
  });
});

describe('marquee', () => {
  const d = sample();
  it('selects elements completely inside the frame', () => {
    expect(elementsInRect(d, { x: -10, y: -10, width: 120, height: 120 })).toEqual(
      sel({ nodeIds: ['a'] }),
    );
    const all = elementsInRect(d, { x: -10, y: -10, width: 600, height: 600 });
    expect(all).toEqual(
      sel({ nodeIds: ['a', 'b'], edgeIds: ['e'], strokeIds: ['f'], textIds: ['t'] }),
    );
    // Partly inside is not enough.
    expect(elementsInRect(d, { x: 50, y: -10, width: 600, height: 600 }).nodeIds).toEqual(['b']);
  });

  it('Shift adds to the selection the drag started with', () => {
    const rect = { x: 290, y: -10, width: 120, height: 120 };
    expect(marqueeSelection(d, sel({ nodeIds: ['a'] }), rect, false)).toEqual(
      sel({ nodeIds: ['b'] }),
    );
    expect(marqueeSelection(d, sel({ nodeIds: ['a'] }), rect, true)).toEqual(
      sel({ nodeIds: ['a', 'b'] }),
    );
  });
});

describe('eraser', () => {
  const d = sample();
  it('erases everything the path touches, whole elements', () => {
    // A vertical swipe at x = 200 crosses the edge a→b and the free text.
    const hit = elementsAlongPath(d, [
      { x: 200, y: -50 },
      { x: 200, y: 450 },
    ]);
    expect(hit).toEqual(sel({ edgeIds: ['e'], textIds: ['t'] }));
  });

  it('touches a node through its inside or near its outline, a stroke near its line', () => {
    expect(elementsAlongPath(d, [{ x: 50, y: 50 }]).nodeIds).toEqual(['a']);
    expect(elementsAlongPath(d, [{ x: 104, y: 50 }]).nodeIds).toEqual(['a']);
    expect(elementsAlongPath(d, [{ x: 50, y: 305 }]).strokeIds).toEqual(['f']);
    expect(elementsAlongPath(d, [{ x: 50, y: 330 }])).toEqual(emptySelection);
    expect(elementsAlongPath(d, [])).toEqual(emptySelection);
  });
});

describe('arrow tool', () => {
  const d = sample();
  it('binds ends inside or near nodes, otherwise leaves them free', () => {
    const e = arrowEdge(d, { x: 50, y: 50 }, { x: 300 - BIND_DISTANCE + 1, y: 50 }, true);
    expect(e.source.nodeId).toBe('a');
    expect(e.target.nodeId).toBe('b');
    expect(e.directed).toBe(true);
    const free = arrowEdge(d, { x: 600, y: 600 }, { x: 700, y: 600 }, false, 'x');
    expect(free.id).toBe('x');
    expect(free.source.nodeId).toBeNull();
    expect(free.directed).toBe(false);
  });

  it('never binds both ends to the same node', () => {
    const e = arrowEdge(d, { x: 20, y: 50 }, { x: 80, y: 50 }, true);
    expect(e.source.nodeId).toBe('a');
    expect(e.target.nodeId).toBeNull();
  });
});

describe('placedBounds', () => {
  it('a click places the standard size centered on the point', () => {
    const { width, height } = STANDARD_SIZE.cylinder;
    expect(placedBounds('cylinder', { x: 100, y: 100 })).toEqual({
      x: 100 - width / 2,
      y: 100 - height / 2,
      width,
      height,
    });
  });

  it('a drag places the dragged rectangle, at least the minimum size', () => {
    expect(placedBounds('rounded', { x: 10, y: 10 }, { x: 110, y: 60 })).toEqual({
      x: 10,
      y: 10,
      width: 100,
      height: 50,
    });
    expect(placedBounds('rounded', { x: 100, y: 100 }, { x: 90, y: 50 })).toEqual({
      x: 100 - MIN_NODE_SIZE,
      y: 50,
      width: MIN_NODE_SIZE,
      height: 50,
    });
  });
});

describe('cursorFor', () => {
  it('reflects what a press would start', () => {
    expect(cursorFor({ kind: 'draw' })).toBe('crosshair');
    expect(cursorFor({ kind: 'drag', nodeId: 'a' })).toBe('move');
    expect(cursorFor({ kind: 'move', hit: { type: 'edge', id: 'e' } })).toBe('move');
    expect(cursorFor({ kind: 'resize', nodeId: 'a', handle: 'ne' })).toBe('nesw-resize');
    expect(cursorFor({ kind: 'resize', nodeId: 'a', handle: 'e' })).toBe('ew-resize');
    expect(cursorFor({ kind: 'marquee' })).toBe('default');
    expect(cursorFor({ kind: 'text' })).toBe('text');
    expect(cursorFor({ kind: 'erase' })).toBe('crosshair');
  });
});
