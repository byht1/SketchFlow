import { describe, expect, it } from 'vitest';
import { addNode, emptyDiagram } from '../../src/model';
import {
  emptySelection,
  isSelected,
  isSelectionEmpty,
  pruneSelection,
  selectionAfterClick,
} from '../../src/model/selection';

describe('selection', () => {
  const a = { type: 'node', id: 'a' } as const;
  const e = { type: 'edge', id: 'e' } as const;

  it('starts empty', () => {
    expect(isSelectionEmpty(emptySelection)).toBe(true);
  });

  it('click selects only the hit element', () => {
    const s = selectionAfterClick({ ...emptySelection, edgeIds: ['x'] }, a, false);
    expect(s).toEqual({ nodeIds: ['a'], edgeIds: [], strokeIds: [], textIds: [] });
  });

  it('shift+click toggles the hit element', () => {
    const s1 = selectionAfterClick({ ...emptySelection, nodeIds: ['a'] }, e, true);
    expect(s1).toEqual({ nodeIds: ['a'], edgeIds: ['e'], strokeIds: [], textIds: [] });
    const s2 = selectionAfterClick(s1, a, true);
    expect(s2).toEqual({ nodeIds: [], edgeIds: ['e'], strokeIds: [], textIds: [] });
    expect(isSelected(s2, e)).toBe(true);
  });

  it('click on empty clears; shift+click on empty keeps', () => {
    const s = { ...emptySelection, nodeIds: ['a'] };
    expect(selectionAfterClick(s, null, false)).toEqual(emptySelection);
    expect(selectionAfterClick(s, null, true)).toBe(s);
  });

  it('prunes ids that no longer exist', () => {
    const d = addNode(emptyDiagram(), {
      id: 'a',
      shape: 'rectangle',
      bounds: { x: 0, y: 0, width: 1, height: 1 },
      label: '',
    });
    const s = { nodeIds: ['a', 'gone'], edgeIds: ['e'], strokeIds: [], textIds: [] };
    expect(pruneSelection(d, s)).toEqual({
      nodeIds: ['a'],
      edgeIds: [],
      strokeIds: [],
      textIds: [],
    });
    const ok = { nodeIds: ['a'], edgeIds: [], strokeIds: [], textIds: [] };
    expect(pruneSelection(d, ok)).toBe(ok);
  });
});
