import { describe, expect, it } from 'vitest';
import { addFreeStroke, emptyDiagram } from '../../src/model';
import type { Diagram } from '../../src/model';
import {
  HISTORY_LIMIT,
  amend,
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  setSettings,
  undo,
} from '../../src/model/history';

const step = (d: Diagram, n: number): Diagram =>
  addFreeStroke(d, { id: `f${n}`, points: [{ x: n, y: n }] });

describe('History', () => {
  it('starts with nothing to undo or redo', () => {
    const h = createHistory(emptyDiagram());
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it('pushes, undoes and redoes', () => {
    const d0 = emptyDiagram();
    const d1 = step(d0, 1);
    const d2 = step(d1, 2);
    const h = push(push(createHistory(d0), d1), d2);
    expect(h.present).toBe(d2);
    const u1 = undo(h);
    expect(u1.present).toBe(d1);
    expect(canRedo(u1)).toBe(true);
    const u2 = undo(u1);
    expect(u2.present).toBe(d0);
    expect(canUndo(u2)).toBe(false);
    expect(redo(redo(u2)).present).toBe(d2);
  });

  it('drops the redo branch on push', () => {
    const d0 = emptyDiagram();
    const h = undo(push(createHistory(d0), step(d0, 1)));
    const h2 = push(h, step(d0, 2));
    expect(canRedo(h2)).toBe(false);
    expect(h2.past).toEqual([d0]);
  });

  it('ignores a no-op push', () => {
    const h = createHistory(emptyDiagram());
    expect(push(h, h.present)).toBe(h);
  });

  it('caps the past at HISTORY_LIMIT entries', () => {
    expect(HISTORY_LIMIT).toBe(200);
    let h = createHistory(emptyDiagram());
    const first = step(h.present, 0);
    h = push(h, first);
    for (let i = 1; i <= 250; i++) h = push(h, step(h.present, i));
    expect(h.past).toHaveLength(200);
    expect(h.past).not.toContain(first);
  });

  it('is immutable', () => {
    const h = createHistory(emptyDiagram());
    const h2 = push(h, step(h.present, 1));
    expect(h.past).toEqual([]);
    undo(h2);
    expect(h2.past).toHaveLength(1);
  });
});

describe('setSettings', () => {
  const d0 = emptyDiagram();
  const h = push(push(createHistory(d0), step(d0, 1)), step(step(d0, 1), 2));
  const withFuture = undo(h);

  it('changes the settings of every snapshot without a new entry', () => {
    const next = setSettings(withFuture, { direction: 'RIGHT' });
    expect(next.past).toHaveLength(withFuture.past.length);
    expect(next.future).toHaveLength(1);
    for (const d of [...next.past, next.present, ...next.future])
      expect(d.settings).toEqual({ direction: 'RIGHT', autoLayout: false });
    // Undo and redo keep the new setting.
    expect(undo(next).present.settings.direction).toBe('RIGHT');
    expect(redo(next).present.settings.direction).toBe('RIGHT');
    expect(next.present.freeStrokes).toBe(withFuture.present.freeStrokes);
  });

  it('returns the same history when nothing changes', () => {
    expect(setSettings(h, { direction: 'DOWN' })).toBe(h);
    expect(setSettings(h, {})).toBe(h);
  });
});

describe('amend', () => {
  it('replaces the present without a new undo step', () => {
    const d0 = emptyDiagram();
    const d1 = step(d0, 1);
    const d1b = step(d1, 9);
    const h = amend(push(createHistory(d0), d1), d1b);
    expect(h.present).toBe(d1b);
    expect(h.past).toEqual([d0]);
    expect(undo(h).present).toBe(d0);
    expect(amend(h, h.present)).toBe(h);
  });

  it('drops the redo stack', () => {
    const d0 = emptyDiagram();
    const h = undo(push(createHistory(d0), step(d0, 1)));
    expect(canRedo(amend(h, step(d0, 2)))).toBe(false);
  });
});
