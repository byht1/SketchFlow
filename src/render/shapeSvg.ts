/**
 * SVG elements for every shape kind, shared by the canvas (React), the SVG
 * export and the landing illustration, so all three draw shapes the same way.
 * Pure.
 */
import type { Rect } from '../geometry/types.ts';
import { cylinderCap, parallelogramSlant, roundedRadius } from '../model/shapeOutline.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';

export interface SvgElement {
  tag: 'rect' | 'ellipse' | 'polygon' | 'path';
  attrs: Record<string, string>;
}

export interface ShapeSvg {
  /** The filled, outlined body. */
  body: SvgElement;
  /** An extra line drawn over the body (the front edge of a cylinder's top), or null. */
  detail: SvgElement | null;
}

/** Corner radius of a plain rectangle (px). */
export const RECT_RADIUS = 6;

const n = (v: number): string => String(Math.round(v * 100) / 100 || 0);

const points = (pts: readonly [number, number][]): string =>
  pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' ');

/** The SVG elements that draw `shape` filling `r`. */
export function shapeSvg(shape: ShapeKind, r: Rect): ShapeSvg {
  const { x, y, width: w, height: h } = r;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rect = (radius: number): SvgElement => ({
    tag: 'rect',
    attrs: { x: n(x), y: n(y), width: n(w), height: n(h), rx: n(radius) },
  });
  switch (shape) {
    case 'rectangle':
      return { body: rect(RECT_RADIUS), detail: null };
    case 'rounded':
      return { body: rect(roundedRadius(r)), detail: null };
    case 'ellipse':
      return {
        body: { tag: 'ellipse', attrs: { cx: n(cx), cy: n(cy), rx: n(w / 2), ry: n(h / 2) } },
        detail: null,
      };
    case 'diamond':
      return {
        body: {
          tag: 'polygon',
          attrs: {
            points: points([
              [cx, y],
              [x + w, cy],
              [cx, y + h],
              [x, cy],
            ]),
          },
        },
        detail: null,
      };
    case 'parallelogram': {
      const s = parallelogramSlant(r);
      return {
        body: {
          tag: 'polygon',
          attrs: {
            points: points([
              [x + s, y],
              [x + w, y],
              [x + w - s, y + h],
              [x, y + h],
            ]),
          },
        },
        detail: null,
      };
    }
    case 'cylinder': {
      const ry = cylinderCap(r);
      const a = `${n(w / 2)} ${n(ry)} 0 0`;
      const left = `${n(x)} ${n(y + ry)}`;
      const right = `${n(x + w)} ${n(y + ry)}`;
      return {
        body: {
          tag: 'path',
          attrs: {
            d: `M${left} A${a} 1 ${right} L${n(x + w)} ${n(y + h - ry)} A${a} 1 ${n(x)} ${n(y + h - ry)} Z`,
          },
        },
        detail: { tag: 'path', attrs: { d: `M${left} A${a} 0 ${right}` } },
      };
    }
  }
}
