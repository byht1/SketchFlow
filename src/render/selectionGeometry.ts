/** Where the selection frame and the resize handles of a node are drawn. Pure. */
import type { Rect, Vec } from '../geometry/types.ts';
import { RESIZE_HANDLES, handlePosition } from '../model/resize.ts';
import type { ResizeHandle } from '../model/resize.ts';

/** Gap (px) between a selected node and its selection frame. */
export const FRAME_GAP = 6;
/** Side of a resize handle square (px). */
export const HANDLE_SIZE = 8;
/** Radius of an edge end handle (px). */
export const END_HANDLE_RADIUS = 5;

/** The selection frame around `b`. */
export const frameRect = (b: Rect): Rect => ({
  x: b.x - FRAME_GAP,
  y: b.y - FRAME_GAP,
  width: b.width + 2 * FRAME_GAP,
  height: b.height + 2 * FRAME_GAP,
});

/** Centers of the eight resize handles: corners and side midpoints of the frame. */
export const handleCenters = (b: Rect): { handle: ResizeHandle; at: Vec }[] =>
  RESIZE_HANDLES.map((handle) => ({ handle, at: handlePosition(frameRect(b), handle) }));
