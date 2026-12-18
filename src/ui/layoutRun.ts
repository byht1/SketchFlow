/** Pure rules for running a layout from the UI. */
import type { Diagram } from '../model/types.ts';

/**
 * Default debounce (ms) between the last recognized stroke and an automatic
 * layout. The user can choose a longer one ("Auto-align after pause", see
 * formatPreferences.ts).
 */
export const AUTO_LAYOUT_DELAY_MS = 600;

export type LayoutOutcome = 'apply' | 'stale' | 'noop';

/**
 * What to do with a layout result. It is stale if the diagram changed while ELK
 * ran (a stroke, a move, undo, a setting) or the user is mid-drag/stroke now: the
 * result was computed for a diagram that is no longer shown. A result equal to
 * its input changes nothing.
 */
export function layoutOutcome(
  started: Diagram,
  current: Diagram,
  result: Diagram,
  interacting = false,
): LayoutOutcome {
  if (current !== started || interacting) return 'stale';
  if (result === started) return 'noop';
  return 'apply';
}

export const hasNodes = (d: Diagram): boolean => Object.keys(d.nodes).length > 0;
