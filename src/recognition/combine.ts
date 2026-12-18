import type { Vec } from '../geometry/types.ts';
import { distance } from '../geometry/index.ts';

/** Max distance (px) between a lone arrowhead's tip and a line end to merge them. */
export const COMBINE_DISTANCE = 30;
/** Max time (ms) between finishing the line and finishing the arrowhead. */
export const COMBINE_WINDOW_MS = 1500;

/** The most recent line the user drew, and when it was finished. */
export interface RecentLine {
  from: Vec;
  to: Vec;
  /** Finish time of the line stroke, ms. */
  time: number;
}

/**
 * Two-stroke arrow: a line, then a "V" head drawn near one of its ends.
 * Returns the arrow (head at `to`) or `null` if the head does not belong to the line.
 */
export function combineArrow(
  line: RecentLine | null,
  head: { tip: Vec },
  time: number,
): { from: Vec; to: Vec } | null {
  if (!line) return null;
  const elapsed = time - line.time;
  if (elapsed < 0 || elapsed > COMBINE_WINDOW_MS) return null;
  const toEnd = distance(head.tip, line.to);
  const toStart = distance(head.tip, line.from);
  if (Math.min(toEnd, toStart) > COMBINE_DISTANCE) return null;
  return toEnd <= toStart
    ? { from: { ...line.from }, to: { ...line.to } }
    : { from: { ...line.to }, to: { ...line.from } };
}
