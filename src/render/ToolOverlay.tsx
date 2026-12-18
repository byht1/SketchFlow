import { createElement } from 'react';
import type { Rect, Vec } from '../geometry/types.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import type { PortHint } from './portHints.ts';
import { smoothPath } from './paths.ts';
import { shapeSvg } from './shapeSvg.ts';

/**
 * What a tool gesture draws over the diagram: the selection frame of a marquee,
 * the eraser trail, the outline of a shape about to be placed. Never receives
 * pointer events. `ports` are the connection point dots shown while an edge end
 * is placed (the active one is the port it will snap to).
 */
export function ToolOverlay({
  marquee,
  eraser,
  ghost,
  ports = [],
}: {
  marquee: Rect | null;
  eraser: readonly Vec[] | null;
  ghost: { shape: ShapeKind; bounds: Rect } | null;
  ports?: readonly PortHint[];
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
      {ports.length > 0 && (
        <g className="sf-ports">
          {ports.map((h) => (
            <circle
              key={`${h.nodeId}:${h.port}`}
              className={h.active ? 'sf-port-active' : 'sf-port'}
              data-port={h.port}
              cx={h.at.x}
              cy={h.at.y}
              r={h.active ? 6 : 4}
            />
          ))}
        </g>
      )}
    </g>
  );
}
