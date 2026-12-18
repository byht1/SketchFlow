import type { Rect, Vec } from '../geometry/types.ts';
import type { Stroke } from '../input/types.ts';

/**
 * Shapes the recognizer can produce. The model has more kinds (`ShapeKind` in
 * model/shapeKinds.ts) that come only from the shape library.
 */
export type RecognizedShapeKind = 'rectangle' | 'ellipse' | 'diamond';

export type Recognition =
  | { kind: 'shape'; shape: RecognizedShapeKind; bounds: Rect; confidence: number }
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
export type RecognitionLabel = RecognizedShapeKind | 'line' | 'arrow' | 'arrowhead' | 'unknown';
