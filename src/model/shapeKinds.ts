/**
 * Every node shape. The recognizer draws only a subset (`RecognizedShapeKind` in
 * recognition/types.ts); the other kinds come from the shape library.
 */
import type { RecognizedShapeKind } from '../recognition/types.ts';

/** All shape kinds, in shape-library order. */
export const SHAPE_KINDS = [
  'rectangle',
  'rounded',
  'ellipse',
  'diamond',
  'parallelogram',
  'cylinder',
] as const;

export type ShapeKind = (typeof SHAPE_KINDS)[number];

// Compile-time check: every recognized kind is a shape kind.
const recognizedAreShapes: RecognizedShapeKind extends ShapeKind ? true : never = true;
void recognizedAreShapes;

export const isShapeKind = (v: unknown): v is ShapeKind =>
  typeof v === 'string' && (SHAPE_KINDS as readonly string[]).includes(v);
