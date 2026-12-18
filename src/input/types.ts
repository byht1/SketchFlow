import type { Vec } from '../geometry/types.ts';

export interface StrokePoint extends Vec {
  /** Milliseconds (performance.now() or event timeStamp). */
  t: number;
  pressure?: number;
}

export interface Stroke {
  id: string;
  points: StrokePoint[];
}
