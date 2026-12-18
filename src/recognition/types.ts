import type { Rect, Vec } from '../geometry/types.ts';
import type { Stroke } from '../input/types.ts';

export type ShapeKind = 'rectangle' | 'ellipse' | 'diamond';

export type Recognition =
  | { kind: 'shape'; shape: ShapeKind; bounds: Rect; confidence: number }
  | { kind: 'line'; from: Vec; to: Vec; confidence: number }
  /** Head at `to`. */
  | { kind: 'arrow'; from: Vec; to: Vec; confidence: number }
  /** A lone "V" / ">" stroke; `tip` is the vertex. */
  | { kind: 'arrowhead'; tip: Vec; confidence: number }
  | { kind: 'unknown'; confidence: number };

/** Any stroke → recognition engine. The app depends only on this interface. */
export interface Recognizer {
  recognize(stroke: Stroke): Recognition;
}

/** Recognitions below this confidence are treated as 'unknown' by callers. */
export const MIN_CONFIDENCE = 0.6;

/** Flat label used by fixtures and tests: shape kinds are spelled out. */
export type RecognitionLabel = ShapeKind | 'line' | 'arrow' | 'arrowhead' | 'unknown';
