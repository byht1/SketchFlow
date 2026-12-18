/**
 * draw.io / diagrams.net export: an uncompressed `.drawio` XML file.
 *
 * - Nodes become vertices with native styles: rectangle (slightly rounded), pill
 *   (`rounded=1;arcSize=50`), ellipse, rhombus, `shape=parallelogram`,
 *   `shape=cylinder3`.
 * - Edges become edge cells: `source`/`target` for bound ends, `sourcePoint` /
 *   `targetPoint` for unbound ends. A laid-out edge keeps its route: inner
 *   waypoints go to `<Array as="points">`, and a route end that lies on a node's
 *   side pins the connection point (`exitX/exitY`, `entryX/entryY`), with
 *   `edgeStyle=orthogonalEdgeStyle`.
 * - Free strokes become unconnected, curved line cells (no arrow): draw.io has no
 *   freehand shape, and an edge cell with points is how it stores polylines.
 * - Free texts become `text` cells (no border, no fill).
 * - Explicit colours become `strokeColor`, `fillColor` and `fontColor`; auto
 *   colours are left to draw.io's defaults (dark on white).
 * - Labels use `html=1`, so they are HTML-escaped first (line breaks → `<br>`),
 *   then XML-escaped.
 */
import { pathLength, resample } from '../geometry/path.ts';
import type { Vec } from '../geometry/types.ts';
import { cylinderCap, parallelogramSlant } from '../model/shapeOutline.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import { freeTextBox } from '../model/freeText.ts';
import type { Diagram, DiagramEdge, DiagramNode, FreeText } from '../model/types.ts';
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
/** Distance (px) within which a route end counts as on a node side. */
const ON_SIDE = 0.5;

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
 * Relative position (0..1) of `p` on the outline of the node's bounds, or null if
 * `p` is not on a side.
 */
export function sideFraction(n: DiagramNode, p: Vec): { x: number; y: number } | null {
  const { x, y, width, height } = n.bounds;
  if (width <= 0 || height <= 0) return null;
  const inX = p.x >= x - ON_SIDE && p.x <= x + width + ON_SIDE;
  const inY = p.y >= y - ON_SIDE && p.y <= y + height + ON_SIDE;
  const onVertical = inY && (Math.abs(p.x - x) <= ON_SIDE || Math.abs(p.x - x - width) <= ON_SIDE);
  const onHorizontal =
    inX && (Math.abs(p.y - y) <= ON_SIDE || Math.abs(p.y - y - height) <= ON_SIDE);
  if (!onVertical && !onHorizontal) return null;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    x: Math.round(clamp((p.x - x) / width) * 1000) / 1000,
    y: Math.round(clamp((p.y - y) / height) * 1000) / 1000,
  };
}

/** draw.io colour keys for the explicit colours (auto colours are left to draw.io). */
const colorStyle = (c: { stroke?: string; fill?: string; text?: string }): string =>
  (c.stroke ? `strokeColor=${c.stroke};` : '') +
  (c.fill ? `fillColor=${c.fill};` : '') +
  (c.text ? `fontColor=${c.text};` : '');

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
  let style = `html=1;endArrow=${e.directed ? 'classic' : 'none'};`;
  let points = e.waypoints;
  if (points.length > 0) {
    style += 'edgeStyle=orthogonalEdgeStyle;rounded=0;';
    // Route ends on a node side pin the connection point instead of being bends.
    const exit = source ? sideFraction(source, points[0]!) : null;
    if (exit) {
      style += `exitX=${exit.x};exitY=${exit.y};exitDx=0;exitDy=0;`;
      points = points.slice(1);
    }
    const last = points[points.length - 1];
    const entry = target && last ? sideFraction(target, last) : null;
    if (entry) {
      style += `entryX=${entry.x};entryY=${entry.y};entryDx=0;entryDy=0;`;
      points = points.slice(0, -1);
    }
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
    `<mxCell id="${cellId('stroke', id)}" value="" style="endArrow=none;html=1;curved=1;strokeColor=${color};" edge="1" parent="1">` +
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
