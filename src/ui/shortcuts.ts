/** Pure keyboard shortcut mapping for the editor. */

export type ShortcutAction = 'undo' | 'redo' | 'delete' | 'escape' | 'align';

export interface KeyLike {
  key: string;
  /** Physical key; keeps Ctrl+Z working on non-Latin layouts (e.g. Ukrainian). */
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function shortcutFor(e: KeyLike): ShortcutAction | null {
  if (e.altKey) return null;
  const mod = e.ctrlKey || e.metaKey;
  const letter = e.key.toLowerCase();
  const isZ = letter === 'z' || e.code === 'KeyZ';
  const isY = letter === 'y' || e.code === 'KeyY';
  if (mod && isZ) return e.shiftKey ? 'redo' : 'undo';
  if (mod && isY && !e.shiftKey) return 'redo';
  if (mod) return null;
  // Shift+A = Align. `code` keeps it working on the Ukrainian layout (Shift+Ф).
  if (e.shiftKey && (letter === 'a' || e.code === 'KeyA')) return 'align';
  if (e.key === 'Delete' || e.key === 'Backspace') return 'delete';
  if (e.key === 'Escape') return 'escape';
  return null;
}

/** Shortcuts must not fire while the user types in a field. */
export function isEditableTarget(
  target: { tagName?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
