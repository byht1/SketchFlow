import { describe, expect, it } from 'vitest';
import {
  afterPlace,
  applyEscape,
  chooseTool,
  escapeStep,
  initialToolState,
  toolForKey,
  toolKeyLabel,
} from '../../src/ui/tools';
import type { ToolState } from '../../src/ui/tools';

const key = (
  code: string,
  mods: Partial<Record<'ctrl' | 'shift' | 'alt' | 'meta', boolean>> = {},
) => ({
  key: 'x',
  code,
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  shiftKey: !!mods.shift,
  altKey: !!mods.alt,
});

describe('tool state machine', () => {
  it('starts with the pencil', () => {
    expect(initialToolState.tool).toEqual({ kind: 'pencil' });
  });

  it('maps physical keys to tools, only without modifiers', () => {
    expect(toolForKey(key('KeyP'))).toBe('pencil');
    expect(toolForKey(key('KeyV'))).toBe('select');
    expect(toolForKey(key('KeyE'))).toBe('eraser');
    expect(toolForKey(key('KeyA'))).toBe('arrow');
    expect(toolForKey(key('KeyT'))).toBe('text');
    // Shift+A is Align; Ctrl/Cmd/Alt combinations belong to other shortcuts.
    expect(toolForKey(key('KeyA', { shift: true }))).toBeNull();
    expect(toolForKey(key('KeyV', { ctrl: true }))).toBeNull();
    expect(toolForKey(key('KeyE', { alt: true }))).toBeNull();
    expect(toolForKey(key('KeyT', { meta: true }))).toBeNull();
    expect(toolForKey(key('KeyZ'))).toBeNull();
    // The Ukrainian layout types "ф" on KeyA: the code still selects the arrow tool.
    expect(toolForKey({ ...key('KeyA'), key: 'ф' })).toBe('arrow');
    expect(toolKeyLabel('select')).toBe('V');
  });

  it('chooses tools; the same tool is a no-op', () => {
    const s = chooseTool(initialToolState, { kind: 'select' });
    expect(s).toEqual({ tool: { kind: 'select' }, previous: 'select' });
    expect(chooseTool(s, { kind: 'select' })).toBe(s);
  });

  it('a shape tool remembers the basic tool before it', () => {
    let s: ToolState = chooseTool(initialToolState, { kind: 'eraser' });
    s = chooseTool(s, { kind: 'shape', shape: 'cylinder' });
    expect(s).toEqual({ tool: { kind: 'shape', shape: 'cylinder' }, previous: 'eraser' });
    s = chooseTool(s, { kind: 'shape', shape: 'rounded' });
    expect(s.previous).toBe('eraser');
  });

  it('returns to Select after placing, unless Shift keeps the shape tool', () => {
    const s = chooseTool(initialToolState, { kind: 'shape', shape: 'diamond' });
    expect(afterPlace(s, false)).toEqual({ tool: { kind: 'select' }, previous: 'select' });
    expect(afterPlace(s, true)).toBe(s);
    const pencil = initialToolState;
    expect(afterPlace(pencil, false)).toBe(pencil);
  });

  it('Escape cancels a gesture, then leaves a shape tool, then clears the selection', () => {
    const shape = chooseTool(initialToolState, { kind: 'shape', shape: 'ellipse' });
    expect(escapeStep(shape, { gestureActive: true, selectionEmpty: false })).toBe(
      'cancel-gesture',
    );
    const step = escapeStep(shape, { gestureActive: false, selectionEmpty: false });
    expect(step).toBe('leave-shape-tool');
    const back = applyEscape(shape, step);
    expect(back.tool).toEqual({ kind: 'pencil' });
    expect(escapeStep(back, { gestureActive: false, selectionEmpty: false })).toBe(
      'clear-selection',
    );
    expect(escapeStep(back, { gestureActive: false, selectionEmpty: true })).toBe('none');
    expect(applyEscape(back, 'clear-selection')).toBe(back);
  });
});
