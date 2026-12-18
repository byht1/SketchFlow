/**
 * Uniform node sizes for layout: one standard size per shape kind, widened to fit
 * the label. Pure; no ELK here.
 */
import type { ShapeKind } from '../model/shapeKinds.ts';
import type { Diagram } from '../model/types.ts';
import { CHAR_WIDTH, LINE_HEIGHT, textWidth, wrapText } from '../shared/text.ts';

export { CHAR_WIDTH };

export interface Size {
  width: number;
  height: number;
}

/** Layout grid (px). Node sizes and final positions are multiples of it. */
export const GRID = 8;
/** Node widths are rounded up to this step, so similar labels give equal widths. */
export const WIDTH_STEP = 16;
/** Widest node a label may produce (px). Longer labels wrap and make the node taller. */
export const MAX_NODE_WIDTH = 400;

/** Standard size per shape kind (all multiples of GRID; widths of WIDTH_STEP). */
export const STANDARD_SIZE: Record<ShapeKind, Size> = {
  rectangle: { width: 160, height: 64 },
  ellipse: { width: 144, height: 72 },
  diamond: { width: 128, height: 96 },
  rounded: { width: 160, height: 64 },
  parallelogram: { width: 176, height: 64 },
  cylinder: { width: 112, height: 80 },
};

/**
 * Width a label needs inside a shape: horizontal padding for a rectangle (more
 * for the pill ends and slanted sides, more vertical padding for the cylinder
 * caps); an ellipse or a diamond leaves less room at the text's height, so scale up.
 */
export const LABEL_FIT: Record<ShapeKind, { scale: number; padding: number; vpadding: number }> = {
  rectangle: { scale: 1, padding: 32, vpadding: 16 },
  ellipse: { scale: 1.42, padding: 24, vpadding: 12 },
  diamond: { scale: 1.8, padding: 24, vpadding: 12 },
  // The pill's round ends, the slanted sides and the caps take room from the text.
  rounded: { scale: 1, padding: 48, vpadding: 16 },
  parallelogram: { scale: 1, padding: 64, vpadding: 16 },
  cylinder: { scale: 1, padding: 24, vpadding: 36 },
};

/** Width available to label text inside a node of `shape` that is `width` wide. */
export function labelInnerWidth(shape: ShapeKind, width: number): number {
  const { scale, padding } = LABEL_FIT[shape];
  return Math.max(CHAR_WIDTH, (width - padding) / scale);
}

/** How many label lines fit inside a node of `shape` that is `height` tall (at least 1). */
export function labelMaxLines(shape: ShapeKind, height: number): number {
  const { scale, vpadding } = LABEL_FIT[shape];
  return Math.max(1, Math.floor((height - vpadding) / scale / LINE_HEIGHT));
}

/**
 * Nodes of one kind share one width while the widest of them needs at most this
 * factor of the standard width; a node with a longer label gets its own width.
 */
const SHARED_WIDTH_FACTOR = 1.5;

export const roundUpTo = (v: number, step: number): number => Math.ceil(v / step) * step;
export const snapTo = (v: number, step: number): number => Math.round(v / step) * step;

/** Width needed for `label` in a node of `shape` (not rounded, not capped). */
export function labelWidth(shape: ShapeKind, label: string): number {
  const text = label.trim();
  if (text === '') return 0;
  const { scale, padding } = LABEL_FIT[shape];
  const widest = Math.max(...text.split('\n').map((line) => textWidth(line.trim())));
  return widest * scale + padding;
}

/**
 * Height of a node of `shape` and `width` for `label`: the standard height, or
 * taller (in GRID steps) when the wrapped label needs more lines.
 */
export function ownHeight(shape: ShapeKind, label: string, width: number): number {
  const standard = STANDARD_SIZE[shape].height;
  const lines = wrapText(label.trim(), labelInnerWidth(shape, width)).length;
  if (lines <= labelMaxLines(shape, standard)) return standard;
  const { scale, vpadding } = LABEL_FIT[shape];
  return Math.max(standard, roundUpTo(lines * LINE_HEIGHT * scale + vpadding, GRID));
}

/** Width of one node on its own: standard or label-fit, rounded to WIDTH_STEP. */
export function ownWidth(shape: ShapeKind, label: string): number {
  const need = Math.max(STANDARD_SIZE[shape].width, labelWidth(shape, label));
  return Math.min(MAX_NODE_WIDTH, roundUpTo(need, WIDTH_STEP));
}

/**
 * Layout size of every node. Height is the standard height of its kind unless a
 * long label wraps to more lines than fit (see `ownHeight`). Width is
 * shared per kind (the widest need among nodes whose need is modest), so a row of
 * boxes looks uniform; an unusually long label widens only its own node.
 */
export function nodeSizes(d: Diagram): Record<string, Size> {
  const nodes = Object.values(d.nodes);
  const sharedLimit = (shape: ShapeKind) => STANDARD_SIZE[shape].width * SHARED_WIDTH_FACTOR;
  const shared: Partial<Record<ShapeKind, number>> = {};
  for (const n of nodes) {
    const w = ownWidth(n.shape, n.label);
    if (w <= sharedLimit(n.shape)) shared[n.shape] = Math.max(shared[n.shape] ?? 0, w);
  }
  const sizes: Record<string, Size> = {};
  for (const n of nodes) {
    const w = ownWidth(n.shape, n.label);
    const width = w <= sharedLimit(n.shape) ? (shared[n.shape] ?? w) : w;
    sizes[n.id] = { width, height: ownHeight(n.shape, n.label, width) };
  }
  return sizes;
}
