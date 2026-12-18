/**
 * draw.io / diagrams.net export: an uncompressed `.drawio` XML file.
 *
 * - Nodes become vertices with native styles: rectangle (slightly rounded), pill
 *   (`rounded=1;arcSize=50`), ellipse, rhombus, `shape=parallelogram`,
 *   `shape=cylinder3`.
 * - Edges become edge cells: `source`/`target` for bound ends, `sourcePoint` /
 *   `targetPoint` for unbound ends. A bound end pins its connection point to the
 *   port (`exitX/exitY`, `entryX/entryY`, fractions of the node's bounding box,
 *   with `exitPerimeter=0`/`entryPerimeter=0` so draw.io uses the exact point, not
 *   its projection on the shape; this also holds for the parallelogram's slanted
 *   sides). An edge bound at both ends is orthogonal
 *   (`edgeStyle=orthogonalEdgeStyle`) and keeps SketchFlow's route: its bends
 *   (layout waypoints or the port router's) go to `<Array as="points">`.
 * - Free strokes become unconnected, curved line cells (no arrow): draw.io has no
 *   freehand shape, and an edge cell with points is how it stores polylines.
 * - Free texts become `text` cells (no border, no fill).
 * - Explicit colours become `strokeColor`, `fillColor` and `fontColor`; auto
 *   colours are left to draw.io's defaults (dark on white). A semi-transparent
 *   colour adds `strokeOpacity`, `fillOpacity` or `textOpacity` (0–100).
 * - Labels use `html=1`, so they are HTML-escaped first (line breaks → `<br>`),
 *   then XML-escaped.
 */
import { pathLength, resample } from '../geometry/path.ts';
import type { Vec } from '../geometry/types.ts';
import { endPort } from '../model/binding.ts';
import { portPoint } from '../model/ports.ts';
import type { Port } from '../model/ports.ts';
import { cylinderCap, parallelogramSlant } from '../model/shapeOutline.ts';
import { edgePolyline } from '../render/edgeGeometry.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import { freeTextBox } from '../model/freeText.ts';
import type { Diagram, DiagramEdge, DiagramNode, FreeText } from '../model/types.ts';
import { alphaToPercent, splitAlpha } from '../model/color.ts';
import { nodePaint } from '../render/paint.ts';
import { escapeXml, fmt } from './xml.ts';

/** Native draw.io style per shape kind (size-dependent parts are added in `vertexStyle`). */
export const VERTEX_STYLE: Record<ShapeKind, string> = {
  rectangle: 'rounded=1;whiteSpace=wrap;html=1;',
  rounded: 'rounded=1;arcSize=50;whiteSpace=wrap;html=1;',
  ellipse: 'ellipse;whiteSpace=wrap;html=1;',
  diamond: 'rhombus;whiteSpace=wrap;html=1;',
  parallelogram:
    'shape=parallelogram;perimeter=parallelogramPerimeter;fixedSize=1;whiteSpace=wrap;html=1;',
  cylinder: 'shape=cylinder3;boundedLbl=1;backgroundOutline=1;whiteSpace=wrap;html=1;',
};

/** Style of a vertex: the kind's style plus the slant or cap size, so draw.io draws it like SketchFlow. */
export function vertexStyle(n: DiagramNode): string {
  const base = VERTEX_STYLE[n.shape];
  switch (n.shape) {
    case 'parallelogram':
      return `${base}size=${fmt(parallelogramSlant(n.bounds))};`;
    case 'cylinder':
      return `${base}size=${fmt(cylinderCap(n.bounds))};`;
    default:
      return base;
  }
}

/** Max points kept from a free stroke. */
const MAX_STROKE_POINTS = 60;
/** HTML for a label in an `html=1` cell. */
export const htmlLabel = (label: string): string =>
  label
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br>');

const cellId = (type: 'node' | 'edge' | 'stroke' | 'text', id: string) =>
  escapeXml(`${type}-${id}`);

const point = (p: Vec, as?: string): string =>
  `<mxPoint x="${fmt(p.x)}" y="${fmt(p.y)}"${as ? ` as="${as}"` : ''}/>`;

/**
 * draw.io's relative connection point (0..1 of the bounding box) for `port`:
 * N (0.5, 0), E (1, 0.5), S (0.5, 1), W (0, 0.5) for symmetric shapes; the
 * parallelogram's ports are off the box's midpoints (rounded to 0.001).
 */
export function portFraction(n: DiagramNode, port: Port): { x: number; y: number } {
  const { x, y, width, height } = n.bounds;
  const p = portPoint(n, port);
  const frac = (v: number, size: number) =>
    size > 0 ? Math.round(Math.min(1, Math.max(0, v / size)) * 1000) / 1000 : 0.5;
  return { x: frac(p.x - x, width), y: frac(p.y - y, height) };
}

/** `colorKey=#rrggbb;` plus `opacityKey=NN;` (0–100) when `color` is semi-transparent. */
function colorKeys(colorKey: string, opacityKey: string, color: string | undefined): string {
  if (!color) return '';
  const { hex, alpha } = splitAlpha(color);
  return `${colorKey}=${hex};${alpha < 1 ? `${opacityKey}=${alphaToPercent(alpha)};` : ''}`;
}

/** draw.io colour keys for the explicit colours (auto colours are left to draw.io). */
export const colorStyle = (c: { stroke?: string; fill?: string; text?: string }): string =>
  colorKeys('strokeColor', 'strokeOpacity', c.stroke) +
  colorKeys('fillColor', 'fillOpacity', c.fill) +
  colorKeys('fontColor', 'textOpacity', c.text);

function vertex(n: DiagramNode): string {
  const { x, y, width, height } = n.bounds;
  return (
    `<mxCell id="${cellId('node', n.id)}" value="${escapeXml(htmlLabel(n.label))}" style="${vertexStyle(n)}${colorStyle(nodePaint(n))}" vertex="1" parent="1">` +
    `<mxGeometry x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" as="geometry"/></mxCell>`
  );
}

function edgeCell(d: Diagram, e: DiagramEdge): string {
  const source = e.source.nodeId !== null ? d.nodes[e.source.nodeId] : undefined;
  const target = e.target.nodeId !== null ? d.nodes[e.target.nodeId] : undefined;
  const sourcePort = source ? endPort(d, e, 'source') : null;
  const targetPort = target ? endPort(d, e, 'target') : null;
  let style = `html=1;endArrow=${e.directed ? 'classic' : 'none'};`;
  const polyline = edgePolyline(d, e);
  // Inner points of the drawn route: layout bends, or the port router's.
  const points = polyline.slice(1, -1);
  if (source && target) style += 'edgeStyle=orthogonalEdgeStyle;rounded=0;';
  if (source && sourcePort) {
    const exit = portFraction(source, sourcePort);
    style += `exitX=${exit.x};exitY=${exit.y};exitDx=0;exitDy=0;exitPerimeter=0;`;
  }
  if (target && targetPort) {
    const entry = portFraction(target, targetPort);
    style += `entryX=${entry.x};entryY=${entry.y};entryDx=0;entryDy=0;entryPerimeter=0;`;
  }
  if (e.label.trim() !== '') style += 'labelBackgroundColor=#ffffff;';
  style += colorStyle({ stroke: e.style?.stroke, text: e.style?.text });
  const attrs = [
    `id="${cellId('edge', e.id)}"`,
    `value="${escapeXml(htmlLabel(e.label))}"`,
    `style="${style}"`,
    'edge="1"',
    'parent="1"',
  ];
  if (source) attrs.push(`source="${cellId('node', source.id)}"`);
  if (target) attrs.push(`target="${cellId('node', target.id)}"`);
  const geo: string[] = [];
  if (!source) geo.push(point(e.source.point, 'sourcePoint'));
  if (!target) geo.push(point(e.target.point, 'targetPoint'));
  if (points.length > 0)
    geo.push(`<Array as="points">${points.map((p) => point(p)).join('')}</Array>`);
  return `<mxCell ${attrs.join(' ')}><mxGeometry relative="1" as="geometry">${geo.join('')}</mxGeometry></mxCell>`;
}

/** Padding (px) around a free text's box in its draw.io cell. */
const TEXT_PAD = 4;

function textCell(t: FreeText): string {
  const b = freeTextBox(t);
  const style = `text;html=1;align=center;verticalAlign=middle;whiteSpace=nowrap;${colorStyle({ text: t.style?.text })}`;
  return (
    `<mxCell id="${cellId('text', t.id)}" value="${escapeXml(htmlLabel(t.text))}" style="${style}" vertex="1" parent="1">` +
    `<mxGeometry x="${fmt(b.x - TEXT_PAD)}" y="${fmt(b.y - TEXT_PAD)}" width="${fmt(b.width + 2 * TEXT_PAD)}" height="${fmt(b.height + 2 * TEXT_PAD)}" as="geometry"/></mxCell>`
  );
}

function strokeCell(id: string, raw: readonly Vec[], color = '#52606d'): string {
  const count = Math.min(MAX_STROKE_POINTS, Math.max(2, Math.round(pathLength(raw) / 12)));
  const pts = raw.length > count ? resample(raw, count) : [...raw];
  const first = pts[0]!;
  const last = pts.length > 1 ? pts[pts.length - 1]! : first;
  const inner = pts.slice(1, -1);
  const arr =
    inner.length > 0 ? `<Array as="points">${inner.map((p) => point(p)).join('')}</Array>` : '';
  return (
    `<mxCell id="${cellId('stroke', id)}" value="" style="endArrow=none;html=1;curved=1;${colorStyle({ stroke: color })}" edge="1" parent="1">` +
    `<mxGeometry relative="1" as="geometry">${point(first, 'sourcePoint')}${point(last, 'targetPoint')}${arr}</mxGeometry></mxCell>`
  );
}

/** Uncompressed draw.io XML for `d`. */
export function toDrawio(d: Diagram): string {
  const cells: string[] = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  for (const n of Object.values(d.nodes)) cells.push(vertex(n));
  for (const e of Object.values(d.edges)) cells.push(edgeCell(d, e));
  for (const s of Object.values(d.freeStrokes))
    if (s.points.length > 0) cells.push(strokeCell(s.id, s.points, s.style?.stroke));
  for (const t of Object.values(d.texts)) cells.push(textCell(t));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<mxfile host="SketchFlow" type="device">',
    '<diagram id="sketchflow" name="Page-1">',
    '<mxGraphModel grid="1" gridSize="8" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" math="0" shadow="0">',
    '<root>',
    ...cells,
    '</root>',
    '</mxGraphModel>',
    '</diagram>',
    '</mxfile>',
    '',
  ].join('\n');
}
