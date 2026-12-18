/**
 * Pure label placement, shared by the SVG view and the SVG export so both draw
 * labels the same way.
 */
import { pointAtHalfLength } from '../geometry/path.ts';
import type { Rect, Vec } from '../geometry/types.ts';
import { labelInnerWidth, labelMaxLines } from '../layout/sizing.ts';
import type { Diagram, DiagramEdge, DiagramNode } from '../model/types.ts';
import { LINE_HEIGHT, clipLines, edgeLabelSize, wrapText } from '../shared/text.ts';
import { edgePolyline } from './edgeGeometry.ts';

export interface NodeLabelLayout {
  /** Lines to draw (wrapped, clipped with an ellipsis if too many). */
  lines: string[];
  /** Horizontal center of every line. */
  x: number;
  /** Baseline-independent center y of the first line (use dominant-baseline: central). */
  firstY: number;
  lineHeight: number;
}

/** Node label lines, centered in the node. Null when the node has no label. */
export function nodeLabelLayout(node: DiagramNode): NodeLabelLayout | null {
  const { x, y, width, height } = node.bounds;
  const inner = labelInnerWidth(node.shape, width);
  const wrapped = wrapText(node.label, inner);
  if (wrapped.length === 0) return null;
  const lines = clipLines(wrapped, labelMaxLines(node.shape, height), inner);
  return {
    lines,
    x: x + width / 2,
    firstY: y + height / 2 - ((lines.length - 1) * LINE_HEIGHT) / 2,
    lineHeight: LINE_HEIGHT,
  };
}

/**
 * Center of an edge's label: the layout position while the edge keeps its
 * layout route, else the point halfway along the drawn polyline.
 */
export function edgeLabelCenter(d: Diagram, edge: DiagramEdge): Vec {
  if (edge.labelPos && edge.waypoints.length > 0) return edge.labelPos;
  return pointAtHalfLength(edgePolyline(d, edge));
}

/** Halo box of an edge label (centered on `edgeLabelCenter`), or null without a label. */
export function edgeLabelBox(d: Diagram, edge: DiagramEdge): (Rect & { center: Vec }) | null {
  const text = edge.label.trim();
  if (text === '') return null;
  const center = edgeLabelCenter(d, edge);
  const { width, height } = edgeLabelSize(text);
  return { x: center.x - width / 2, y: center.y - height / 2, width, height, center };
}
