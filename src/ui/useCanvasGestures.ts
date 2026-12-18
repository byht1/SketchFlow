import { useCallback, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Vec } from '../geometry/types.ts';
import { isDrawingPointer, toCanvasPoint } from '../input/helpers.ts';
import type { Stroke, StrokePoint } from '../input/types.ts';
import { usePointerStrokes } from '../input/usePointerStrokes.ts';
import type { PointerStrokeHandlers } from '../input/usePointerStrokes.ts';
import { exceedsDragThreshold, isClickStroke } from './gesture.ts';
import type { PressTarget } from './toolGestures.ts';

export interface CanvasGestureCallbacks {
  /** Decides what a primary press starts (see gesture.ts and toolGestures.ts). */
  classifyPress: (p: Vec, time: number) => PressTarget;
  onStrokeChange: (points: StrokePoint[] | null) => void;
  /** A finished pencil stroke that moved; tiny strokes are reported as clicks instead. */
  onStroke: (stroke: Stroke) => void;
  /** A press released without moving. `pointerType` and `time` allow double-tap detection. */
  onClick: (p: Vec, shift: boolean, info: ClickInfo, target: PressTarget) => void;
  /** The pointer moved past DRAG_THRESHOLD: a drag of `target` starts at `start`. */
  onDragStart: (target: PressTarget, start: Vec, shift: boolean) => void;
  /** The pointer is at `p`; `shift` is the current Shift state. A preview only. */
  onDragMove: (target: PressTarget, start: Vec, p: Vec, shift: boolean) => void;
  onDragEnd: (target: PressTarget, start: Vec, p: Vec, shift: boolean) => void;
  onDragCancel: () => void;
  /** Pointer moved with no button pressed (for the cursor). */
  onHover: (p: Vec) => void;
}

export interface ClickInfo {
  pointerType: string;
  /** Event time of the press (ms). */
  time: number;
}

interface Press {
  pointerId: number;
  origin: { left: number; top: number };
  start: Vec;
  target: PressTarget;
  dragging: boolean;
}

const originOf = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top };
};

/**
 * Pointer gestures on the canvas. A `draw` press starts a pencil stroke (stroke
 * or click); any other press is a click, or a drag once it moves past
 * DRAG_THRESHOLD (move, resize, marquee, eraser, arrow, shape placement). Right
 * and middle buttons do nothing.
 */
export function useCanvasGestures(callbacks: CanvasGestureCallbacks): PointerStrokeHandlers {
  const cb = useRef(callbacks);
  useLayoutEffect(() => {
    cb.current = callbacks;
  });
  const shift = useRef(false);
  const lastDown = useRef<ClickInfo>({ pointerType: 'mouse', time: 0 });
  const press = useRef<Press | null>(null);

  // Its handlers are stable (useCallback with no deps), so they are safe hook deps.
  const {
    onPointerDown: strokeDown,
    onPointerMove: strokeMove,
    onPointerUp: strokeUp,
    onPointerCancel: strokeCancel,
  } = usePointerStrokes({
    onStrokeChange: (points) => cb.current.onStrokeChange(points),
    onStrokeEnd: (stroke) => {
      const first = stroke.points[0];
      if (first && isClickStroke(stroke.points))
        cb.current.onClick({ x: first.x, y: first.y }, shift.current, lastDown.current, {
          kind: 'draw',
        });
      else cb.current.onStroke(stroke);
    },
  });

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<Element>) => {
      if (!isDrawingPointer(e) || press.current) return;
      shift.current = e.shiftKey;
      lastDown.current = { pointerType: e.pointerType, time: e.timeStamp };
      const origin = originOf(e.currentTarget);
      const { x, y } = toCanvasPoint(e, origin, e.timeStamp);
      const target = cb.current.classifyPress({ x, y }, e.timeStamp);
      if (target.kind === 'draw') {
        strokeDown(e);
        return;
      }
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      press.current = { pointerId: e.pointerId, origin, start: { x, y }, target, dragging: false };
    },
    [strokeDown],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<Element>) => {
      const pr = press.current;
      if (pr) {
        if (e.pointerId !== pr.pointerId) return;
        const p = toCanvasPoint(e, pr.origin, e.timeStamp);
        const at = { x: p.x, y: p.y };
        if (!pr.dragging && exceedsDragThreshold(pr.start, p)) {
          pr.dragging = true;
          cb.current.onDragStart(pr.target, pr.start, e.shiftKey);
        }
        if (pr.dragging) cb.current.onDragMove(pr.target, pr.start, at, e.shiftKey);
        return;
      }
      if (e.buttons === 0) {
        const { x, y } = toCanvasPoint(e, originOf(e.currentTarget), e.timeStamp);
        cb.current.onHover({ x, y });
      }
      strokeMove(e);
    },
    [strokeMove],
  );

  const onPointerUp = useCallback(
    (e: ReactPointerEvent<Element>) => {
      const pr = press.current;
      if (!pr) {
        strokeUp(e);
        return;
      }
      if (e.pointerId !== pr.pointerId) return;
      press.current = null;
      if (pr.dragging) {
        const p = toCanvasPoint(e, pr.origin, e.timeStamp);
        cb.current.onDragEnd(pr.target, pr.start, { x: p.x, y: p.y }, e.shiftKey);
      } else {
        cb.current.onClick(pr.start, e.shiftKey || shift.current, lastDown.current, pr.target);
      }
    },
    [strokeUp],
  );

  const onPointerCancel = useCallback(
    (e: ReactPointerEvent<Element>) => {
      const pr = press.current;
      if (!pr) {
        strokeCancel(e);
        return;
      }
      if (e.pointerId !== pr.pointerId) return;
      press.current = null;
      if (pr.dragging) cb.current.onDragCancel();
    },
    [strokeCancel],
  );

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
