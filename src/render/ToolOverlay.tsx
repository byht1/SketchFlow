import { createElement } from 'react';
import type { Rect, Vec } from '../geometry/types.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import { smoothPath } from './paths.ts';
import { shapeSvg } from './shapeSvg.ts';

/**
 * What a tool gesture draws over the diagram: the selection frame of a marquee,
 * the eraser trail, the outline of a shape about to be placed. Never receives
 * pointer events.
 */
export function ToolOverlay({
  marquee,
  eraser,
  ghost,
}: {
  marquee: Rect | null;
  eraser: readonly Vec[] | null;
  ghost: { shape: ShapeKind; bounds: Rect } | null;
}) {
  const g = ghost ? shapeSvg(ghost.shape, ghost.bounds) : null;
  return (
    <g pointerEvents="none">
      {marquee && (
        <rect
          className="sf-marquee"
          x={marquee.x}
          y={marquee.y}
          width={marquee.width}
          height={marquee.height}
        />
      )}
      {eraser && eraser.length > 0 && <path className="sf-eraser" d={smoothPath(eraser)} />}
      {g && (
        <g className="sf-ghost-shape">
          {createElement(g.body.tag, g.body.attrs)}
          {g.detail && createElement(g.detail.tag, g.detail.attrs)}
        </g>
      )}
    </g>
  );
}
