/**
 * Standalone SVG export: one string with inline presentation attributes (no
 * external CSS), a white background and a viewBox fitted to the content. Labels
 * are laid out exactly like on the canvas (see render/labels.ts). Explicit
 * element colours are used as they are; auto colours use the light SVG_COLORS.
 * A semi-transparent colour is written as `#rrggbb` plus `fill-opacity` /
 * `stroke-opacity` (not `#rrggbbaa`), which every SVG reader understands.
 */
import { boundingBox } from '../geometry/rect.ts';
import type { Rect, Vec } from '../geometry/types.ts';
import { FREE_TEXT_FONT_SIZE, freeTextBox, freeTextLines } from '../model/freeText.ts';
import type { Diagram, DiagramNode, FreeText } from '../model/types.ts';
import { edgePolyline } from '../render/edgeGeometry.ts';
import { edgeLabelBox, nodeLabelLayout } from '../render/labels.ts';
import { arrowColors, markerId, nodePaint, paintParts } from '../render/paint.ts';
import { smoothPath } from '../render/paths.ts';
import { shapeSvg } from '../render/shapeSvg.ts';
import type { SvgElement } from '../render/shapeSvg.ts';
import { EDGE_FONT_SIZE, FONT_FAMILY, FONT_SIZE, LINE_HEIGHT } from '../shared/text.ts';
import { escapeXml, fmt } from './xml.ts';

export const SVG_COLORS = {
  background: '#ffffff',
  ink: '#1f2933',
  inkSoft: '#52606d',
  nodeFill: '#ffffff',
} as const;

/** Space (px) around the content. */
export const SVG_PADDING = 24;

const ARROW_ID = 'sf-arrow';

const polylinePath = (pts: readonly Vec[]): string =>
  pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p.x)} ${fmt(p.y)}`).join(' ');

const union = (rects: readonly Rect[]): Rect | null => {
  if (rects.length === 0) return null;
  const x1 = Math.min(...rects.map((r) => r.x));
  const y1 = Math.min(...rects.map((r) => r.y));
  const x2 = Math.max(...rects.map((r) => r.x + r.width));
  const y2 = Math.max(...rects.map((r) => r.y + r.height));
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
};

/** Bounding box of everything drawn (nodes, edges, labels, free strokes, free texts); null if empty. */
export function contentBounds(d: Diagram): Rect | null {
  const rects: Rect[] = Object.values(d.nodes).map((n) => n.bounds);
  for (const e of Object.values(d.edges)) {
    rects.push(boundingBox(edgePolyline(d, e)));
    const box = edgeLabelBox(d, e);
    if (box) rects.push(box);
  }
  for (const s of Object.values(d.freeStrokes))
    if (s.points.length > 0) rects.push(boundingBox(s.points));
  for (const t of Object.values(d.texts)) rects.push(freeTextBox(t));
  return union(rects);
}

/** `fill="…"` or `stroke="…"`, plus its opacity attribute for a semi-transparent colour. */
function paintAttr(attr: 'fill' | 'stroke', color: string): string {
  const p = paintParts(color);
  return `${attr}="${p.color}"${p.opacity ? ` ${attr}-opacity="${p.opacity}"` : ''}`;
}

const element = (el: SvgElement, paint: string): string =>
  `<${el.tag} ${Object.entries(el.attrs)
    .map(([k, v]) => `${k}="${escapeXml(v)}"`)
    .join(' ')} ${paint}/>`;

function nodeShape(n: DiagramNode): string {
  const { body, detail } = shapeSvg(n.shape, n.bounds);
  const paint = nodePaint(n);
  const stroke = `${paintAttr('stroke', paint.stroke ?? SVG_COLORS.ink)} stroke-width="2"`;
  const out = element(body, `${paintAttr('fill', paint.fill ?? SVG_COLORS.nodeFill)} ${stroke}`);
  return detail ? `${out}\n${element(detail, `fill="none" ${stroke}`)}` : out;
}

const textAttrs = (size: number, color: string = SVG_COLORS.ink) =>
  `font-family="${escapeXml(FONT_FAMILY)}" font-size="${size}" ${paintAttr('fill', color)} text-anchor="middle"`;

const marker = (id: string, color: string) =>
  `<marker id="${id}" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1.5 L10.5 6 L1 10.5 Z" ${paintAttr('fill', color)}/></marker>`;

function freeText(t: FreeText): string {
  const box = freeTextBox(t);
  const spans = freeTextLines(t)
    .map(
      (line, i) =>
        `<tspan x="${fmt(t.position.x)}" y="${fmt(box.y + (i + 0.5) * LINE_HEIGHT)}" dy="0.35em">${escapeXml(line)}</tspan>`,
    )
    .join('');
  return `<text ${textAttrs(FREE_TEXT_FONT_SIZE, t.style?.text)} xml:space="preserve">${spans}</text>`;
}

function nodeLabel(n: DiagramNode): string {
  const l = nodeLabelLayout(n);
  if (!l) return '';
  // dy=0.35em centers each line on its y in every renderer (dominant-baseline is not universal).
  const spans = l.lines
    .map(
      (line, i) =>
        `<tspan x="${fmt(l.x)}" y="${fmt(l.firstY + i * l.lineHeight)}" dy="0.35em">${escapeXml(line)}</tspan>`,
    )
    .join('');
  return `<text ${textAttrs(FONT_SIZE, nodePaint(n).text)} xml:space="preserve">${spans}</text>`;
}

export interface SvgDocument {
  svg: string;
  /** Size of the image in px (the viewBox size). */
  width: number;
  height: number;
}

/** The SVG text and its pixel size. */
export function svgDocument(d: Diagram, padding = SVG_PADDING): SvgDocument {
  const content = contentBounds(d) ?? { x: 0, y: 0, width: 0, height: 0 };
  const vb = {
    x: Math.floor(content.x - padding),
    y: Math.floor(content.y - padding),
    width: Math.ceil(content.width + 2 * padding),
    height: Math.ceil(content.height + 2 * padding),
  };
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${vb.width}" height="${vb.height}" viewBox="${vb.x} ${vb.y} ${vb.width} ${vb.height}">`,
  );
  // One arrowhead marker per edge colour: markers cannot inherit the line colour everywhere.
  const markers = [
    marker(ARROW_ID, SVG_COLORS.ink),
    ...arrowColors(d).map((c) => marker(markerId(ARROW_ID, c), c)),
  ];
  out.push(`<defs>${markers.join('')}</defs>`);
  out.push(
    `<rect x="${vb.x}" y="${vb.y}" width="${vb.width}" height="${vb.height}" fill="${SVG_COLORS.background}"/>`,
  );
  const line = 'fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  out.push('<g>');
  for (const s of Object.values(d.freeStrokes))
    out.push(
      `<path d="${smoothPath(s.points)}" ${line} ${paintAttr('stroke', s.style?.stroke ?? SVG_COLORS.inkSoft)}/>`,
    );
  out.push('</g><g>');
  for (const e of Object.values(d.edges)) {
    const color = e.style?.stroke;
    const end = e.directed ? ` marker-end="url(#${markerId(ARROW_ID, color)})"` : '';
    out.push(
      `<path d="${polylinePath(edgePolyline(d, e))}" ${line} ${paintAttr('stroke', color ?? SVG_COLORS.ink)}${end}/>`,
    );
  }
  out.push('</g><g>');
  for (const n of Object.values(d.nodes)) out.push(nodeShape(n));
  out.push('</g><g>');
  for (const n of Object.values(d.nodes)) out.push(nodeLabel(n));
  for (const e of Object.values(d.edges)) {
    const box = edgeLabelBox(d, e);
    if (!box) continue;
    out.push(
      `<rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.width)}" height="${fmt(box.height)}" rx="4" fill="${SVG_COLORS.background}" fill-opacity="0.92"/>`,
    );
    out.push(
      `<text x="${fmt(box.center.x)}" y="${fmt(box.center.y)}" dy="0.35em" ${textAttrs(EDGE_FONT_SIZE, e.style?.text)} xml:space="preserve">${escapeXml(e.label.trim())}</text>`,
    );
  }
  for (const t of Object.values(d.texts)) out.push(freeText(t));
  out.push('</g>');
  out.push('</svg>');
  return { svg: `${out.filter((s) => s !== '').join('\n')}\n`, width: vb.width, height: vb.height };
}

/** Standalone SVG document for `d`. */
export const toSvg = (d: Diagram): string => svgDocument(d).svg;
