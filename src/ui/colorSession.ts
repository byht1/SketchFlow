/**
 * One colour picker session (pure). The picker previews its draft on the
 * selection without touching history; closing it commits ONE history entry
 * (click outside, Done, the trigger again) or reverts (Escape). The session
 * keeps the element ids it was opened for, so a selection change meanwhile
 * cannot move the colour to other elements.
 */
import { splitAlpha } from '../model/color.ts';
import type { ElementIds } from '../model/selection.ts';
import type { StylePatch, StyleProp } from '../model/style.ts';

export interface ColorSession {
  prop: StyleProp;
  ids: ElementIds;
  /** The colour the picker starts from (the current one, or a theme default). */
  initial: string;
  /** The colour chosen so far; null until the user changes something. */
  draft: string | null;
}

export const openSession = (prop: StyleProp, ids: ElementIds, initial: string): ColorSession => ({
  prop,
  ids,
  initial,
  draft: null,
});

/** The session with a new draft colour (the same object if nothing changes). */
export const updateDraft = (s: ColorSession, color: string): ColorSession =>
  s.draft === color ? s : { ...s, draft: color };

/** The colour the picker shows. */
export const sessionColor = (s: ColorSession): string => s.draft ?? s.initial;

/** The style patch to preview on the canvas, or null while nothing has changed. */
export const previewPatch = (s: ColorSession | null): StylePatch | null =>
  s?.draft ? { [s.prop]: s.draft } : null;

/**
 * The colour to commit when the session ends: the draft on 'commit' if the
 * user changed something, else null (nothing to write; 'cancel' reverts).
 */
export function endSession(s: ColorSession, how: 'commit' | 'cancel'): string | null {
  if (how === 'cancel' || s.draft === null) return null;
  return s.draft;
}

/**
 * The colour a preset swatch sets. Presets are opaque, except on a fill that is
 * already semi-transparent: there the preset keeps that alpha, so swapping
 * tints does not make a see-through shape solid again.
 */
export function presetColor(prop: StyleProp, preset: string, current: string): string {
  if (prop !== 'fill' || !current.startsWith('#')) return preset;
  const { alpha } = splitAlpha(current);
  if (alpha >= 1) return preset;
  return splitAlpha(preset).hex + current.slice(7, 9);
}
