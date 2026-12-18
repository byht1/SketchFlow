import { describe, expect, it } from 'vitest';
import { emptySelection } from '../../src/model';
import type { Diagram, ElementIds } from '../../src/model';
import { STANDARD_SIZE } from '../../src/layout/sizing';
import { PREVIEW_EDGE_ID } from '../../src/ui/toolGestures';
import {
  gestureGhost,
  gestureResult,
  gestureSelection,
  gestureView,
} from '../../src/ui/toolPreview';
import { diagram, edge, node } from '../layout/fixtures';

const sel = (ids: Partial<ElementIds>): ElementIds => ({ ...emptySelection, ...ids });

function sample(): Diagram {
  return diagram(
    [node('a', 'rectangle', 0, 0, 100, 100), node('b', 'rectangle', 300, 0, 100, 100)],
    [edge('e', 'a', 'b')],
  );
}

describe('tool gestures: preview and result', () => {
  it('no gesture shows the diagram itself', () => {
    const d = sample();
    expect(gestureView(d, null)).toBe(d);
    expect(gestureSelection(d, null, emptySelection)).toBe(emptySelection);
  });

  it('move previews and commits the same move', () => {
    const d = sample();
    const g = { kind: 'move' as const, targets: sel({ nodeIds: ['a'] }), dx: 10, dy: 5 };
    expect(gestureView(d, g).nodes.a!.bounds.x).toBe(10);
    const r = gestureResult(d, g);
    expect(r.diagram.nodes.a!.bounds).toMatchObject({ x: 10, y: 5 });
    expect(r.created).toBe(false);
  });

  it('resize changes only the node; Shift keeps the ratio', () => {
    const d = sample();
    const g = {
      kind: 'resize' as const,
      nodeId: 'a',
      handle: 'se' as const,
      dx: 100,
      dy: 0,
      keepAspect: true,
    };
    expect(gestureView(d, g).nodes.a!.bounds).toEqual({ x: 0, y: 0, width: 200, height: 200 });
    expect(gestureResult(d, { ...g, keepAspect: false }).diagram.nodes.a!.bounds).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 100,
    });
  });

  it('marquee selects live and on release, without changing the diagram', () => {
    const d = sample();
    const g = {
      kind: 'marquee' as const,
      base: sel({ nodeIds: ['b'] }),
      start: { x: -10, y: -10 },
      end: { x: 110, y: 110 },
      shift: true,
    };
    expect(gestureSelection(d, g, emptySelection)).toEqual(sel({ nodeIds: ['b', 'a'] }));
    const r = gestureResult(d, g);
    expect(r.diagram).toBe(d);
    expect(r.selection).toEqual(sel({ nodeIds: ['b', 'a'] }));
  });

  it('erase hides touched elements while dragging and deletes them on release', () => {
    const d = sample();
    const g = {
      kind: 'erase' as const,
      path: [
        { x: 200, y: -20 },
        { x: 200, y: 120 },
      ],
    };
    expect(Object.keys(gestureView(d, g).edges)).toEqual([]);
    expect(Object.keys(gestureResult(d, g).diagram.edges)).toEqual([]);
    const miss = { kind: 'erase' as const, path: [{ x: 900, y: 900 }] };
    expect(gestureResult(d, miss).diagram).toBe(d);
  });

  it('arrow previews a bound edge and commits a new one, selected', () => {
    const d = sample();
    const g = {
      kind: 'arrow' as const,
      from: { x: 50, y: 50 },
      to: { x: 350, y: 50 },
      directed: true,
    };
    expect(gestureView(d, g).edges[PREVIEW_EDGE_ID]!.target.nodeId).toBe('b');
    const r = gestureResult(d, g);
    const id = r.selection!.edgeIds[0]!;
    expect(r.diagram.edges[id]).toMatchObject({
      directed: true,
      source: { nodeId: 'a' },
      target: { nodeId: 'b' },
    });
    expect(r.created).toBe(true);
    const still = { ...g, to: g.from };
    expect(gestureResult(d, still).diagram).toBe(d);
    expect(gestureView(d, still)).toBe(d);
  });

  it('place and drop add one node at the ghost bounds, selected', () => {
    const d = sample();
    const place = {
      kind: 'place' as const,
      shape: 'parallelogram' as const,
      start: { x: 500, y: 500 },
      end: { x: 600, y: 560 },
    };
    expect(gestureGhost(place)).toEqual({
      shape: 'parallelogram',
      bounds: { x: 500, y: 500, width: 100, height: 60 },
    });
    const r = gestureResult(d, place);
    const id = r.selection!.nodeIds[0]!;
    expect(r.diagram.nodes[id]).toMatchObject({ shape: 'parallelogram', label: '' });
    expect(r.created).toBe(true);

    const drop = { kind: 'drop' as const, shape: 'cylinder' as const, center: { x: 0, y: 0 } };
    const { width, height } = STANDARD_SIZE.cylinder;
    expect(gestureGhost(drop)!.bounds).toEqual({ x: -width / 2, y: -height / 2, width, height });
    expect(Object.keys(gestureResult(d, drop).diagram.nodes)).toHaveLength(3);
    const off = { ...drop, center: null };
    expect(gestureGhost(off)).toBeNull();
    expect(gestureResult(d, off).diagram).toBe(d);
  });
});
