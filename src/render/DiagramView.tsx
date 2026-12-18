import { createElement, memo } from 'react';
import { freeTextBox, freeTextLines } from '../model/freeText.ts';
import type { Diagram, DiagramEdge, DiagramNode, FreeStroke, FreeText } from '../model/types.ts';
import { LINE_HEIGHT } from '../shared/text.ts';
import { edgePolyline } from './edgeGeometry.ts';
import { edgeLabelBox, nodeLabelLayout } from './labels.ts';
import { arrowColors, markerId, nodePaint, paintStyle } from './paint.ts';
import { smoothPath } from './paths.ts';
import { shapeSvg } from './shapeSvg.ts';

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

/** Arrowhead markers for explicitly coloured edges (auto edges use ARROW_MARKER_ID). */
function ColoredMarkers({ diagram }: { diagram: Diagram }) {
  const colors = arrowColors(diagram);
  if (colors.length === 0) return null;
  return (
    <defs>
      {colors.map((c) => (
        <marker
          key={c}
          id={markerId(ARROW_MARKER_ID, c)}
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="12"
          markerHeight="12"
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d="M1 1.5 L10.5 6 L1 10.5 Z" style={paintStyle({ fill: c })} />
        </marker>
      ))}
    </defs>
  );
}

function NodeShape({ node }: { node: DiagramNode }) {
  const { body, detail } = shapeSvg(node.shape, node.bounds);
  const paint = nodePaint(node);
  const stroke = paintStyle({ stroke: paint.stroke });
  return (
    <>
      {createElement(body.tag, {
        ...body.attrs,
        className: 'sf-node sf-appear',
        style: paintStyle({ stroke: paint.stroke, fill: paint.fill }),
      })}
      {detail &&
        createElement(detail.tag, {
          ...detail.attrs,
          className: 'sf-node-detail sf-appear',
          style: stroke,
        })}
    </>
  );
}

function FreeTextView({ text }: { text: FreeText }) {
  const box = freeTextBox(text);
  return (
    <text
      className="sf-free-text sf-appear"
      textAnchor="middle"
      dominantBaseline="central"
      style={paintStyle({ fill: text.style?.text })}
    >
      {freeTextLines(text).map((line, i) => (
        <tspan key={i} x={text.position.x} y={box.y + (i + 0.5) * LINE_HEIGHT}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function NodeLabel({ node, under }: { node: DiagramNode; under: string }) {
  const layout = nodeLabelLayout(node);
  if (!layout) return null;
  return (
    <text
      className="sf-node-label"
      textAnchor="middle"
      dominantBaseline="central"
      style={paintStyle({ fill: nodePaint(node, under).text })}
    >
      {layout.lines.map((line, i) => (
        <tspan key={i} x={layout.x} y={layout.firstY + i * layout.lineHeight}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/** Edge label on a rounded background halo, so it stays readable over the line. */
function EdgeLabel({ diagram, edge }: { diagram: Diagram; edge: DiagramEdge }) {
  const box = edgeLabelBox(diagram, edge);
  if (!box) return null;
  return (
    <g className="sf-edge-label">
      <rect x={box.x} y={box.y} width={box.width} height={box.height} rx={4} />
      <text
        x={box.center.x}
        y={box.center.y}
        textAnchor="middle"
        dominantBaseline="central"
        style={paintStyle({ fill: edge.style?.text })}
      >
        {edge.label}
      </text>
    </g>
  );
}

function EdgePath({ diagram, edge }: { diagram: Diagram; edge: DiagramEdge }) {
  const pts = edgePolyline(diagram, edge);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  return (
    <path
      className="sf-edge sf-appear"
      d={d}
      style={paintStyle({ stroke: edge.style?.stroke })}
      markerEnd={
        edge.directed ? `url(#${markerId(ARROW_MARKER_ID, edge.style?.stroke)})` : undefined
      }
    />
  );
}

function FreeStrokePath({ stroke }: { stroke: FreeStroke }) {
  return (
    <path
      className={stroke.pending ? 'sf-free sf-pending sf-appear' : 'sf-free sf-appear'}
      d={smoothPath(stroke.points)}
      style={paintStyle({ stroke: stroke.style?.stroke })}
    />
  );
}

/**
 * Renders the whole diagram: free strokes below, then edges, nodes, labels and
 * free texts on top. Explicit colours are inline styles (a semi-transparent
 * colour as `#rrggbb` plus `fill-opacity` / `stroke-opacity`); auto colours come
 * from the theme tokens in CSS. `under` is the canvas background of the theme:
 * auto text on a semi-transparent fill is chosen for the fill painted over it.
 */
export const DiagramView = memo(function DiagramView({
  diagram,
  under = '#ffffff',
}: {
  diagram: Diagram;
  under?: string;
}) {
  return (
    <g>
      <ColoredMarkers diagram={diagram} />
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
      <g pointerEvents="none">
        {Object.values(diagram.nodes).map((n) => (
          <NodeLabel key={n.id} node={n} under={under} />
        ))}
        {Object.values(diagram.edges).map((e) => (
          <EdgeLabel key={e.id} diagram={diagram} edge={e} />
        ))}
        {Object.values(diagram.texts).map((t) => (
          <FreeTextView key={t.id} text={t} />
        ))}
      </g>
    </g>
  );
});
