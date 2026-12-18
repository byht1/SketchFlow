import { describe, expect, it } from 'vitest';
import {
  addFreeText,
  clearDiagram,
  createFreeText,
  deleteElements,
  emptyDiagram,
  freeTextBox,
  isDiagramEmpty,
  labelOfElement,
  moveElements,
  pruneSelection,
  setLabel,
} from '../../src/model';
import { CHAR_WIDTH, LINE_HEIGHT } from '../../src/shared/text';

describe('free text', () => {
  const t = { ...createFreeText({ x: 100, y: 50 }, 'abcd\nab'), id: 't' };
  const d = addFreeText(emptyDiagram(), t);

  it('is added without mutating the diagram', () => {
    expect(d.texts.t).toEqual({ id: 't', position: { x: 100, y: 50 }, text: 'abcd\nab' });
    expect(isDiagramEmpty(d)).toBe(false);
    expect(clearDiagram(d).texts).toEqual({});
  });

  it('has a box centered on its position', () => {
    expect(freeTextBox(t)).toEqual({
      x: 100 - 2 * CHAR_WIDTH,
      y: 50 - LINE_HEIGHT,
      width: 4 * CHAR_WIDTH,
      height: 2 * LINE_HEIGHT,
    });
  });

  it('moves and deletes like other elements', () => {
    expect(moveElements(d, { textIds: ['t'] }, 5, -5).texts.t!.position).toEqual({ x: 105, y: 45 });
    expect(deleteElements(d, { textIds: ['t'] }).texts).toEqual({});
    expect(deleteElements(d, { textIds: ['zz'] })).toBe(d);
  });

  it('edits its text through setLabel; clearing it deletes it', () => {
    const ref = { type: 'text' as const, id: 't' };
    expect(labelOfElement(d, ref)).toBe('abcd\nab');
    expect(setLabel(d, ref, '  new  ').texts.t!.text).toBe('new');
    expect(setLabel(d, ref, 'abcd\nab')).toBe(d);
    expect(setLabel(d, ref, '   ').texts).toEqual({});
    expect(setLabel(d, { type: 'text', id: 'zz' }, 'x')).toBe(d);
  });

  it('is pruned from a selection when deleted', () => {
    const s = { nodeIds: [], edgeIds: [], strokeIds: [], textIds: ['t', 'gone'] };
    expect(pruneSelection(d, s).textIds).toEqual(['t']);
  });
});
