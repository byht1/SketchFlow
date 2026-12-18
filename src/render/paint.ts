/**
 * Explicit colours of elements for drawing, shared by the canvas and the
 * exports. `undefined` means auto: the canvas then uses theme tokens (CSS), the
 * exports their fixed light palette. Pure.
 */
import { opacityValue, splitAlpha } from '../model/color.ts';
import { readableTextOn } from '../model/style.ts';
import type { Diagram, DiagramNode } from '../model/types.ts';

export interface NodePaint {
  stroke?: string;
  fill?: string;
  text?: string;
}

/**
 * A node's colours. Auto text on an explicit fill becomes the more readable of a
 * dark and a light ink, so a pale fill stays readable in the dark theme. A
 * semi-transparent fill is judged over `under` (the canvas background; white in
 * the exports).
 */
export function nodePaint(n: DiagramNode, under?: string): NodePaint {
  const s = n.style;
  if (!s) return {};
  const text = s.text ?? (s.fill ? readableTextOn(s.fill, under) : undefined);
  return { stroke: s.stroke, fill: s.fill, text };
}

/**
 * A colour split for SVG painting: the opaque `#rrggbb` and, when the colour is
 * semi-transparent, the opacity as a string (`fill-opacity` / `stroke-opacity`).
 * Separate attributes work in every browser and in tools that read exported SVG.
 */
export function paintParts(color: string): { color: string; opacity?: string } {
  const { hex, alpha } = splitAlpha(color);
  return alpha < 1 ? { color: hex, opacity: opacityValue(alpha) } : { color: hex };
}

/** Inline style for an optional fill and stroke colour (undefined = auto, left to CSS). */
export function paintStyle(c: { fill?: string; stroke?: string }): Record<string, string> {
  const out: Record<string, string> = {};
  if (c.fill) {
    const p = paintParts(c.fill);
    out.fill = p.color;
    if (p.opacity) out.fillOpacity = p.opacity;
  }
  if (c.stroke) {
    const p = paintParts(c.stroke);
    out.stroke = p.color;
    if (p.opacity) out.strokeOpacity = p.opacity;
  }
  return out;
}

/**
 * Id of the arrowhead marker for an edge colour (`base` for auto). The id holds
 * every hex digit, alpha included, so each colour and opacity gets its own marker.
 */
export const markerId = (base: string, color?: string): string =>
  color ? `${base}-${color.slice(1)}` : base;

/** Distinct explicit colours of directed edges, sorted: one arrowhead marker each. */
export function arrowColors(d: Diagram): string[] {
  const set = new Set<string>();
  for (const e of Object.values(d.edges))
    if (e.directed && e.style?.stroke) set.add(e.style.stroke);
  return [...set].sort();
}
