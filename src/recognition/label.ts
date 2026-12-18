import { MIN_CONFIDENCE } from './types.ts';
import type { Recognition, RecognitionLabel } from './types.ts';

/** Flat label of a recognition; anything below MIN_CONFIDENCE counts as 'unknown'. */
export function labelOf(r: Recognition): RecognitionLabel {
  if (r.kind === 'unknown' || r.confidence < MIN_CONFIDENCE) return 'unknown';
  return r.kind === 'shape' ? r.shape : r.kind;
}
