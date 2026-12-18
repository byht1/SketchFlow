import { describe, expect, it } from 'vitest';
import { isEditableTarget, isFileShortcut, shortcutFor } from '../../src/ui/shortcuts';

const key = (
  k: string,
  mods: Partial<Record<'ctrl' | 'meta' | 'shift' | 'alt', boolean>> = {},
  code = '',
) => ({
  key: k,
  code,
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  shiftKey: !!mods.shift,
  altKey: !!mods.alt,
});

describe('shortcutFor', () => {
  it('maps undo and redo', () => {
    expect(shortcutFor(key('z', { ctrl: true }))).toBe('undo');
    expect(shortcutFor(key('z', { meta: true }))).toBe('undo');
    expect(shortcutFor(key('Z', { ctrl: true, shift: true }))).toBe('redo');
    expect(shortcutFor(key('z', { meta: true, shift: true }))).toBe('redo');
    expect(shortcutFor(key('y', { ctrl: true }))).toBe('redo');
  });

  it('uses the physical key on non-Latin layouts', () => {
    expect(shortcutFor(key('я', { ctrl: true }, 'KeyZ'))).toBe('undo');
    expect(shortcutFor(key('н', { ctrl: true }, 'KeyY'))).toBe('redo');
  });

  it('maps delete and escape', () => {
    expect(shortcutFor(key('Delete'))).toBe('delete');
    expect(shortcutFor(key('Backspace'))).toBe('delete');
    expect(shortcutFor(key('Escape'))).toBe('escape');
  });

  it('maps Shift+F to format, also on the Ukrainian layout', () => {
    expect(shortcutFor(key('F', { shift: true }, 'KeyF'))).toBe('format');
    expect(shortcutFor(key('А', { shift: true }, 'KeyF'))).toBe('format');
    expect(shortcutFor(key('f', {}, 'KeyF'))).toBeNull();
    expect(shortcutFor(key('f', { ctrl: true, shift: true }, 'KeyF'))).toBeNull();
  });

  it('maps Shift+A to align, also on the Ukrainian layout', () => {
    expect(shortcutFor(key('A', { shift: true }, 'KeyA'))).toBe('align');
    expect(shortcutFor(key('Ф', { shift: true }, 'KeyA'))).toBe('align');
    expect(shortcutFor(key('a'))).toBeNull();
    expect(shortcutFor(key('A', { shift: true, ctrl: true }, 'KeyA'))).toBeNull();
    expect(shortcutFor(key('A', { shift: true, alt: true }, 'KeyA'))).toBeNull();
  });

  it('ignores other keys and Alt combinations', () => {
    expect(shortcutFor(key('z'))).toBeNull();
    expect(shortcutFor(key('z', { ctrl: true, alt: true }))).toBeNull();
    expect(shortcutFor(key('Delete', { ctrl: true }))).toBeNull();
    expect(shortcutFor(key('a', { ctrl: true }))).toBeNull();
  });
});

describe('isEditableTarget', () => {
  it('detects text inputs', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });
  it('allows the canvas and buttons', () => {
    expect(isEditableTarget({ tagName: 'svg' })).toBe(false);
    expect(isEditableTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe('file shortcuts', () => {
  it('maps Ctrl+S and Ctrl+O, also on the Ukrainian layout', () => {
    expect(shortcutFor(key('s', { ctrl: true }))).toBe('save');
    expect(shortcutFor(key('s', { meta: true }))).toBe('save');
    expect(shortcutFor(key('і', { ctrl: true }, 'KeyS'))).toBe('save');
    expect(shortcutFor(key('o', { ctrl: true }))).toBe('open');
    expect(shortcutFor(key('щ', { ctrl: true }, 'KeyO'))).toBe('open');
  });

  it('ignores plain S/O and Ctrl+Shift+S', () => {
    expect(shortcutFor(key('s'))).toBeNull();
    expect(shortcutFor(key('o'))).toBeNull();
    expect(shortcutFor(key('S', { ctrl: true, shift: true }))).toBeNull();
  });

  it('marks file shortcuts', () => {
    expect(isFileShortcut('save')).toBe(true);
    expect(isFileShortcut('open')).toBe(true);
    expect(isFileShortcut('undo')).toBe(false);
    expect(isFileShortcut(null)).toBe(false);
  });
});
