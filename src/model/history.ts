/**
 * Undo/redo over immutable `Diagram` snapshots. Pure: every function returns a new
 * History (or the same one when nothing changes).
 */
import type { Diagram } from './types.ts';

export interface History {
  past: Diagram[];
  present: Diagram;
  future: Diagram[];
}

/** Max undo steps kept; the oldest entries are dropped first. */
export const HISTORY_LIMIT = 200;

export const createHistory = (present: Diagram): History => ({ past: [], present, future: [] });

/** Record `next` as a new step. A no-op (`next === present`) returns `h` unchanged. */
export function push(h: History, next: Diagram): History {
  if (next === h.present) return h;
  const past = [...h.past, h.present];
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
  return { past, present: next, future: [] };
}

export const canUndo = (h: History): boolean => h.past.length > 0;
export const canRedo = (h: History): boolean => h.future.length > 0;

export function undo(h: History): History {
  if (!canUndo(h)) return h;
  return {
    past: h.past.slice(0, -1),
    present: h.past[h.past.length - 1]!,
    future: [h.present, ...h.future],
  };
}

export function redo(h: History): History {
  if (!canRedo(h)) return h;
  return {
    past: [...h.past, h.present],
    present: h.future[0]!,
    future: h.future.slice(1),
  };
}
