/**
 * Standalone SVG export: one string with inline presentation attributes (no
 * external CSS), a white background and a viewBox fitted to the content. Labels
 * are laid out exactly like on the canvas (see render/labels.ts).
 */
import { boundingBox } from '../geometry/rect.ts';
import type { Rect, Vec } from '../geometry/types.ts';
import type { Diagram, DiagramNode } from '../model/types.ts';
import { edgePolyline } from '../render/edgeGeometry.ts';
import { edgeLabelBox, nodeLabelLayout } from '../render/labels.ts';
import { smoothPath } from '../render/paths.ts';
import { EDGE_FONT_SIZE, FONT_FAMILY, FONT_SIZE } from '../shared/text.ts';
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

/** Bounding box of everything drawn (nodes, edges, labels, free strokes); null if empty. */
export function contentBounds(d: Diagram): Rect | null {
  const rects: Rect[] = Object.values(d.nodes).map((n) => n.bounds);
  for (const e of Object.values(d.edges)) {
    rects.push(boundingBox(edgePolyline(d, e)));
    const box = edgeLabelBox(d, e);
    if (box) rects.push(box);
  }
  for (const s of Object.values(d.freeStrokes))
    if (s.points.length > 0) rects.push(boundingBox(s.points));
  return union(rects);
}

function nodeShape(n: DiagramNode): string {
  const { x, y, width, height } = n.bounds;
  const paint = `fill="${SVG_COLORS.nodeFill}" stroke="${SVG_COLORS.ink}" stroke-width="2"`;
  switch (n.shape) {
    case 'rectangle':
      return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" rx="6" ${paint}/>`;
    case 'ellipse':
      return `<ellipse cx="${fmt(x + width / 2)}" cy="${fmt(y + height / 2)}" rx="${fmt(width / 2)}" ry="${fmt(height / 2)}" ${paint}/>`;
    case 'diamond': {
      const cx = x + width / 2;
      const cy = y + height / 2;
      const pts = [
        [cx, y],
        [x + width, cy],
        [cx, y + height],
        [x, cy],
      ]
        .map(([px, py]) => `${fmt(px!)},${fmt(py!)}`)
        .join(' ');
      return `<polygon points="${pts}" ${paint}/>`;
    }
  }
}

const textAttrs = (size: number) =>
  `font-family="${escapeXml(FONT_FAMILY)}" font-size="${size}" fill="${SVG_COLORS.ink}" text-anchor="middle"`;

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
  return `<text ${textAttrs(FONT_SIZE)} xml:space="preserve">${spans}</text>`;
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
  out.push(
    `<defs><marker id="${ARROW_ID}" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1.5 L10.5 6 L1 10.5 Z" fill="${SVG_COLORS.ink}"/></marker></defs>`,
  );
  out.push(
    `<rect x="${vb.x}" y="${vb.y}" width="${vb.width}" height="${vb.height}" fill="${SVG_COLORS.background}"/>`,
  );
  const line = 'fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  out.push('<g>');
  for (const s of Object.values(d.freeStrokes))
    out.push(`<path d="${smoothPath(s.points)}" ${line} stroke="${SVG_COLORS.inkSoft}"/>`);
  out.push('</g><g>');
  for (const e of Object.values(d.edges)) {
    const marker = e.directed ? ` marker-end="url(#${ARROW_ID})"` : '';
    out.push(
      `<path d="${polylinePath(edgePolyline(d, e))}" ${line} stroke="${SVG_COLORS.ink}"${marker}/>`,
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
      `<text x="${fmt(box.center.x)}" y="${fmt(box.center.y)}" dy="0.35em" ${textAttrs(EDGE_FONT_SIZE)} xml:space="preserve">${escapeXml(e.label.trim())}</text>`,
    );
  }
  out.push('</g>');
  out.push('</svg>');
  return { svg: `${out.filter((s) => s !== '').join('\n')}\n`, width: vb.width, height: vb.height };
}

/** Standalone SVG document for `d`. */
export const toSvg = (d: Diagram): string => svgDocument(d).svg;
