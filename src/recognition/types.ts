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
  /**
   * An open stroke with a bent, curved or wobbly shaft (elbow, Z, U, arc): a
   * connector candidate. The recognizer does not know the nodes, so the caller
   * decides (see `resolvePath` in ui/commitStroke.ts): it is an edge only when its
   * ends bind to two different nodes. `from`/`to` are the shaft ends; when
   * `barbs > 0` the head is at `to` (a head drawn at the stroke start is turned
   * around). `barbs`: 2 = a full head, 1 = one clear barb (weaker evidence),
   * 0 = no head. `straightness` = shaft chord / shaft length. `points` = the
   * simplified shaft from `from` to `to` (used to see from which side it enters a node).
   */
  | {
      kind: 'path';
      from: Vec;
      to: Vec;
      barbs: 0 | 1 | 2;
      straightness: number;
      points: Vec[];
      confidence: number;
    }
  | { kind: 'unknown'; confidence: number };

/** Any stroke → recognition engine. The app depends only on this interface. */
export interface Recognizer {
  recognize(stroke: Stroke): Recognition;
}

/** Recognitions below this confidence are treated as 'unknown' by callers. */
export const MIN_CONFIDENCE = 0.6;

/** Flat label used by fixtures and tests: shape kinds are spelled out. */
export type RecognitionLabel =
  RecognizedShapeKind | 'line' | 'arrow' | 'arrowhead' | 'path' | 'unknown';
