/** Line icons for the tool panel (20×20, drawn with currentColor). Decorative. */
import { createElement } from 'react';
import type { ShapeKind } from '../model/shapeKinds.ts';
import { shapeSvg } from '../render/shapeSvg.ts';
import type { BasicTool } from './tools.ts';

const PATHS: Record<BasicTool | 'shapes', string> = {
  pencil: 'M4 16l1-4L13.5 3.5l3 3L8 15z M11.5 5.5l3 3',
  select: 'M5 3l10 6.5-4.5 1L13 16l-2 1-2.5-5.5L5 15z',
  eraser: 'M8 16h9 M3.5 12.5l7-7a1.5 1.5 0 0 1 2 0l3 3a1.5 1.5 0 0 1 0 2L11 15H6z M7 9l5 5',
  arrow: 'M3 17L16 4 M9 4h7v7',
  text: 'M4 5V3.5h12V5 M10 3.5V17 M7.5 17h5',
  shapes:
    'M3 3h6v6H3z M14 3.2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z M6 11.5l3.5 3.5L6 18.5 2.5 15z M12 12h6v5h-6z',
};

export function ToolIcon({ name }: { name: BasicTool | 'shapes' }) {
  return (
    <svg className="sf-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** A small picture of a shape kind, drawn with the same geometry as the canvas. */
export function ShapeIcon({ shape }: { shape: ShapeKind }) {
  // Drawn at twice the size, so the plain rectangle's small corner radius stays small.
  const r =
    shape === 'cylinder'
      ? { x: 14, y: 4, width: 28, height: 40 }
      : shape === 'diamond'
        ? { x: 6, y: 6, width: 44, height: 36 }
        : { x: 4, y: 10, width: 48, height: 28 };
  const { body, detail } = shapeSvg(shape, r);
  return (
    <svg className="sf-icon sf-shape-icon" viewBox="0 0 56 48" aria-hidden="true" focusable="false">
      {createElement(body.tag, body.attrs)}
      {detail && createElement(detail.tag, detail.attrs)}
    </svg>
  );
}
