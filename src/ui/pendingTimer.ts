/**
 * When pending strokes get formatted (pure: events and times in, decisions out).
 *
 * - Sketch mode: strokes stay pending until the user presses Format.
 * - Instant mode, recognition delay 0: every stroke is recognized at once (the
 *   original path, `applyStroke`).
 * - Instant mode, delay > 0: strokes stay pending; once the user has not drawn
 *   for the delay, all pending strokes are formatted together. Starting a new
 *   stroke resets the timer; it fires once per pause.
 */
export type DrawMode = 'instant' | 'sketch';

/** What a finished pencil stroke becomes. */
export type StrokeRoute = 'recognize' | 'pending' | 'pending-timed';

export function strokeRoute(mode: DrawMode, recognizeDelayMs: number): StrokeRoute {
  if (mode === 'sketch') return 'pending';
  return recognizeDelayMs > 0 ? 'pending-timed' : 'recognize';
}

export interface PendingTimer {
  /** Time (ms) at which pending strokes get formatted, or null (not armed). */
  deadline: number | null;
}

export const idleTimer: PendingTimer = { deadline: null };

export type PendingTimerEvent =
  /** A pencil stroke starts: wait until it ends. */
  | { type: 'stroke-start' }
  /** A stroke ended and was kept pending at `now`: format after `delayMs`. */
  | { type: 'stroke-end'; now: number; delayMs: number }
  /** Undo, redo, a mode change, Format: forget the pause. */
  | { type: 'cancel' }
  /** The timer fired and the strokes were formatted. */
  | { type: 'fired' };

export function pendingTimerReducer(s: PendingTimer, e: PendingTimerEvent): PendingTimer {
  switch (e.type) {
    case 'stroke-end':
      return { deadline: e.now + Math.max(0, e.delayMs) };
    case 'stroke-start':
    case 'cancel':
    case 'fired':
      return s.deadline === null ? s : idleTimer;
  }
}

/** Is the timer due at `now`? Never while a stroke or a drag is in progress. */
export const isDue = (s: PendingTimer, now: number, busy = false): boolean =>
  s.deadline !== null && !busy && now >= s.deadline;

/** Milliseconds until the deadline (0 when past), or null when not armed. */
export const msUntilDue = (s: PendingTimer, now: number): number | null =>
  s.deadline === null ? null : Math.max(0, s.deadline - now);
