import { memo } from 'react';
import type { Diagram, DiagramEdge, DiagramNode, FreeStroke } from '../model/types.ts';
import { edgePolyline } from './edgeGeometry.ts';
import { diamondPoints, smoothPath } from './paths.ts';

export const ARROW_MARKER_ID = 'sf-arrowhead';

/** Shared <defs>: the arrowhead marker used by directed edges. */
export function DiagramDefs() {
  return (
    <defs>
      <marker
        id={ARROW_MARKER_ID}
        viewBox="0 0 12 12"
        refX="10"
        refY="6"
        markerWidth="12"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M1 1.5 L10.5 6 L1 10.5 Z" className="sf-arrowhead" />
      </marker>
    </defs>
  );
}

function NodeShape({ node }: { node: DiagramNode }) {
  const { x, y, width, height } = node.bounds;
  switch (node.shape) {
    case 'rectangle':
      return (
        <rect className="sf-node sf-appear" x={x} y={y} width={width} height={height} rx={6} />
      );
    case 'ellipse':
      return (
        <ellipse
          className="sf-node sf-appear"
          cx={x + width / 2}
          cy={y + height / 2}
          rx={width / 2}
          ry={height / 2}
        />
      );
    case 'diamond':
      return <polygon className="sf-node sf-appear" points={diamondPoints(node.bounds)} />;
  }
}

function EdgePath({ diagram, edge }: { diagram: Diagram; edge: DiagramEdge }) {
  const pts = edgePolyline(diagram, edge);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  return (
    <path
      className="sf-edge sf-appear"
      d={d}
      markerEnd={edge.directed ? `url(#${ARROW_MARKER_ID})` : undefined}
    />
  );
}

function FreeStrokePath({ stroke }: { stroke: FreeStroke }) {
  return <path className="sf-free sf-appear" d={smoothPath(stroke.points)} />;
}

/** Renders the whole diagram: free strokes below, then edges, then nodes. */
export const DiagramView = memo(function DiagramView({ diagram }: { diagram: Diagram }) {
  return (
    <g>
      <g>
        {Object.values(diagram.freeStrokes).map((s) => (
          <FreeStrokePath key={s.id} stroke={s} />
        ))}
      </g>
      <g>
        {Object.values(diagram.edges).map((e) => (
          <EdgePath key={e.id} diagram={diagram} edge={e} />
        ))}
      </g>
      <g>
        {Object.values(diagram.nodes).map((n) => (
          <NodeShape key={n.id} node={n} />
        ))}
      </g>
    </g>
  );
});
