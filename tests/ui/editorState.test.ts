import { describe, expect, it } from 'vitest';
import type { Stroke } from '../../src/input/types';
import { canRedo, canUndo, redo, undo } from '../../src/model';
import type { Diagram } from '../../src/model';
import type { Recognition } from '../../src/recognition';
import {
  applyAutoEdit,
  applyEdit,
  applyLabel,
  applyLayout,
  applyStroke,
  createEditorState,
  replaceDiagram,
  travel,
} from '../../src/ui/editorState';
import { diagram, edge, node } from '../layout/fixtures';

const stroke: Stroke = {
  id: 's1',
  points: [
    { x: 0, y: 0, t: 0 },
    { x: 100, y: 50, t: 10 },
  ],
};
const box: Recognition = {
  kind: 'shape',
  shape: 'rectangle',
  bounds: { x: 0, y: 0, width: 100, height: 50 },
  confidence: 0.9,
};

/** A fake layout: move every node by 8 px. */
const fakeLayout = (d: Diagram): Diagram => ({
  ...d,
  nodes: Object.fromEntries(
    Object.entries(d.nodes).map(([id, n]) => [
      id,
      { ...n, bounds: { ...n.bounds, x: n.bounds.x + 8 } },
    ]),
  ),
});

describe('auto layout folds into the stroke entry', () => {
  it('one undo reverts both the stroke and its auto layout', () => {
    const s0 = createEditorState();
    const s1 = applyStroke(s0, stroke, box);
    const started = s1.history.present;
    const s2 = applyLayout(s1, started, fakeLayout(started), true);
    expect(s2.history.past).toHaveLength(1);
    expect(Object.values(s2.history.present.nodes)[0]!.bounds.x).toBe(8);
    const back = travel(s2, undo);
    expect(back.history.present).toBe(s0.history.present);
    expect(canUndo(back.history)).toBe(false);
  });

  it('does not fold a manual Align: it is its own entry', () => {
    const s1 = applyStroke(createEditorState(), stroke, box);
    const started = s1.history.present;
    const s2 = applyLayout(s1, started, fakeLayout(started), false);
    expect(s2.history.past).toHaveLength(2);
  });

  it('does not fold when something else changed after the stroke', () => {
    const s1 = applyStroke(createEditorState(), stroke, box);
    const started = s1.history.present;
    const moved = applyEdit(s1, fakeLayout(started));
    expect(applyLayout(moved, started, fakeLayout(started), true)).toBe(moved);
  });

  it('does not fold after undo/redo returned to the same diagram', () => {
    const s1 = applyStroke(createEditorState(), stroke, box);
    const started = s1.history.present;
    const s2 = travel(travel(s1, undo), redo);
    expect(s2.history.present).toBe(started);
    const s3 = applyLayout(s2, started, fakeLayout(started), true);
    expect(s3.history.past).toHaveLength(2);
  });

  it('folds an auto layout into a label edit', () => {
    const d = diagram([node('a', 'rectangle', 0, 0)]);
    const s1 = applyLabel(createEditorState(d), { type: 'node', id: 'a' }, 'Start');
    expect(s1.history.past).toHaveLength(1);
    const started = s1.history.present;
    const s2 = applyLayout(s1, started, fakeLayout(started), true);
    expect(s2.history.past).toHaveLength(1);
    expect(travel(s2, undo).history.present).toBe(d);
  });

  it('folds an auto layout into a placed shape (applyAutoEdit)', () => {
    const d = diagram([node('a', 'rectangle', 0, 0)]);
    const s0 = createEditorState(d);
    expect(applyAutoEdit(s0, d)).toBe(s0);
    const s1 = applyAutoEdit(
      s0,
      diagram([node('a', 'rectangle', 0, 0), node('b', 'cylinder', 0, 200)]),
    );
    expect(s1.history.past).toHaveLength(1);
    const started = s1.history.present;
    const s2 = applyLayout(s1, started, fakeLayout(started), true);
    expect(s2.history.past).toHaveLength(1);
    expect(travel(s2, undo).history.present).toBe(d);
  });

  it('ignores a result equal to its input', () => {
    const s1 = applyStroke(createEditorState(), stroke, box);
    expect(applyLayout(s1, s1.history.present, s1.history.present, true)).toBe(s1);
  });
});

describe('applyLabel', () => {
  it('adds one entry per edit and none for an unchanged label', () => {
    const d = diagram([node('a', 'rectangle', 0, 0)], [edge('e', 'a', null)]);
    const s0 = createEditorState(d);
    const s1 = applyLabel(s0, { type: 'edge', id: 'e' }, 'yes');
    expect(s1.history.present.edges.e!.label).toBe('yes');
    expect(applyLabel(s1, { type: 'edge', id: 'e' }, 'yes')).toBe(s1);
    expect(applyLabel(s0, { type: 'node', id: 'a' }, '')).toBe(s0);
  });
});

describe('replaceDiagram', () => {
  it('is one undoable entry and takes the file settings for every snapshot', () => {
    const d = diagram([node('a', 'rectangle', 0, 0)]);
    const loaded: Diagram = {
      ...diagram([node('b', 'ellipse', 10, 10)]),
      settings: { direction: 'RIGHT', autoLayout: true },
    };
    const s1 = replaceDiagram(createEditorState(d), loaded);
    expect(Object.keys(s1.history.present.nodes)).toEqual(['b']);
    expect(s1.history.present.settings).toEqual(loaded.settings);
    const back = travel(s1, undo);
    expect(Object.keys(back.history.present.nodes)).toEqual(['a']);
    expect(back.history.present.settings).toEqual(loaded.settings);
    expect(canRedo(back.history)).toBe(true);
  });
});
