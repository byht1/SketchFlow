/**
 * Explicit colours of elements for drawing, shared by the canvas and the
 * exports. `undefined` means auto: the canvas then uses theme tokens (CSS), the
 * exports their fixed light palette. Pure.
 */
import { readableTextOn } from '../model/style.ts';
import type { Diagram, DiagramNode } from '../model/types.ts';

export interface NodePaint {
  stroke?: string;
  fill?: string;
  text?: string;
}

/**
 * A node's colours. Auto text on an explicit fill becomes the more readable of a
 * dark and a light ink, so a pale fill stays readable in the dark theme.
 */
export function nodePaint(n: DiagramNode): NodePaint {
  const s = n.style;
  if (!s) return {};
  const text = s.text ?? (s.fill ? readableTextOn(s.fill) : undefined);
  return { stroke: s.stroke, fill: s.fill, text };
}

/** Id of the arrowhead marker for an edge colour (`base` for auto). */
export const markerId = (base: string, color?: string): string =>
  color ? `${base}-${color.slice(1)}` : base;

/** Distinct explicit colours of directed edges, sorted: one arrowhead marker each. */
export function arrowColors(d: Diagram): string[] {
  const set = new Set<string>();
  for (const e of Object.values(d.edges))
    if (e.directed && e.style?.stroke) set.add(e.style.stroke);
  return [...set].sort();
}

/** Only the defined entries of `o`, for inline styles and attributes. */
export function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}
