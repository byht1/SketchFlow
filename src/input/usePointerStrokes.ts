import { useCallback, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { appendPoint, createStrokeId, isDrawingPointer, toCanvasPoint } from './helpers.ts';
import type { Stroke, StrokePoint } from './types.ts';

export interface PointerStrokeCallbacks {
  /** Live points of the stroke in progress; `null` when no stroke is active. */
  onStrokeChange: (points: StrokePoint[] | null) => void;
  /** A finished stroke (pointer released). Cancelled strokes are not reported. */
  onStrokeEnd: (stroke: Stroke) => void;
}

export interface PointerStrokeHandlers {
  onPointerDown: (e: ReactPointerEvent<Element>) => void;
  onPointerMove: (e: ReactPointerEvent<Element>) => void;
  onPointerUp: (e: ReactPointerEvent<Element>) => void;
  onPointerCancel: (e: ReactPointerEvent<Element>) => void;
}

interface ActiveStroke {
  pointerId: number;
  origin: { left: number; top: number };
  points: StrokePoint[];
}

/**
 * Collects strokes from mouse, touch and pen via Pointer Events.
 * The target element must have `touch-action: none` so touch input does not scroll.
 * Only the primary pointer draws; extra fingers are ignored.
 */
export function usePointerStrokes(callbacks: PointerStrokeCallbacks): PointerStrokeHandlers {
  const callbacksRef = useRef(callbacks);
  useLayoutEffect(() => {
    callbacksRef.current = callbacks;
  });
  const active = useRef<ActiveStroke | null>(null);

  const onPointerDown = useCallback((e: ReactPointerEvent<Element>) => {
    if (!isDrawingPointer(e) || active.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const origin = { left: rect.left, top: rect.top };
    const first = toCanvasPoint(e, origin, e.timeStamp);
    active.current = { pointerId: e.pointerId, origin, points: [first] };
    callbacksRef.current.onStrokeChange(active.current.points);
  }, []);

  const onPointerMove = useCallback((e: ReactPointerEvent<Element>) => {
    const stroke = active.current;
    if (!stroke || e.pointerId !== stroke.pointerId) return;
    const native = e.nativeEvent;
    const events =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const samples = events.length > 0 ? events : [native];
    let points = stroke.points;
    for (const s of samples)
      points = appendPoint(points, toCanvasPoint(s, stroke.origin, s.timeStamp));
    if (points !== stroke.points) {
      stroke.points = points;
      callbacksRef.current.onStrokeChange(points);
    }
  }, []);

  const onPointerUp = useCallback((e: ReactPointerEvent<Element>) => {
    const stroke = active.current;
    if (!stroke || e.pointerId !== stroke.pointerId) return;
    active.current = null;
    const points = appendPoint(stroke.points, toCanvasPoint(e, stroke.origin, e.timeStamp));
    callbacksRef.current.onStrokeChange(null);
    callbacksRef.current.onStrokeEnd({ id: createStrokeId(), points });
  }, []);

  const onPointerCancel = useCallback((e: ReactPointerEvent<Element>) => {
    if (!active.current || e.pointerId !== active.current.pointerId) return;
    active.current = null;
    callbacksRef.current.onStrokeChange(null);
  }, []);

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
