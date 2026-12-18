import { useCallback, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Vec } from '../geometry/types.ts';
import { isDrawingPointer, toCanvasPoint } from '../input/helpers.ts';
import type { Stroke, StrokePoint } from '../input/types.ts';
import { usePointerStrokes } from '../input/usePointerStrokes.ts';
import type { PointerStrokeHandlers } from '../input/usePointerStrokes.ts';
import { exceedsDragThreshold, isClickStroke } from './gesture.ts';
import type { PressTarget } from './gesture.ts';

export interface CanvasGestureCallbacks {
  /** Decides what a primary press starts (see gesture.ts for the rule). */
  classifyPress: (p: Vec, time: number) => PressTarget;
  onStrokeChange: (points: StrokePoint[] | null) => void;
  /** A finished stroke that moved; tiny strokes are reported as clicks instead. */
  onStroke: (stroke: Stroke) => void;
  /** A press released without moving. `pointerType` and `time` allow double-tap detection. */
  onClick: (p: Vec, shift: boolean, info: ClickInfo) => void;
  onDragStart: (nodeId: string) => void;
  /** Offset from the press point; a preview only. */
  onDragMove: (dx: number, dy: number) => void;
  onDragEnd: (dx: number, dy: number) => void;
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
  nodeId: string;
  dragging: boolean;
}

const originOf = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top };
};

/**
 * Pointer gestures on the canvas: a press either grabs a node (drag or click) or
 * starts a pencil stroke (stroke or click). Right and middle buttons do nothing.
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
        cb.current.onClick({ x: first.x, y: first.y }, shift.current, lastDown.current);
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
      press.current = {
        pointerId: e.pointerId,
        origin,
        start: { x, y },
        nodeId: target.nodeId,
        dragging: false,
      };
    },
    [strokeDown],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<Element>) => {
      const pr = press.current;
      if (pr) {
        if (e.pointerId !== pr.pointerId) return;
        const p = toCanvasPoint(e, pr.origin, e.timeStamp);
        if (!pr.dragging && exceedsDragThreshold(pr.start, p)) {
          pr.dragging = true;
          cb.current.onDragStart(pr.nodeId);
        }
        if (pr.dragging) cb.current.onDragMove(p.x - pr.start.x, p.y - pr.start.y);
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
        cb.current.onDragEnd(p.x - pr.start.x, p.y - pr.start.y);
      } else {
        cb.current.onClick(pr.start, shift.current, lastDown.current);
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
