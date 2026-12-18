/**
 * Inline SVG for the landing page's before → after illustration (pure strings,
 * no DOM, so it renders at build time too). Colours come from CSS classes and
 * the theme tokens, so both pictures follow the light and dark themes.
 *
 * - `alignedSvg`: a laid-out diagram, drawn with the editor's own geometry
 *   (edge polylines, label placement), like the SVG export.
 * - `sketchSvg`: the same kind of diagram drawn "by hand": wobbly outlines with
 *   an overshoot, curved arrows with a V head. Seeded, so it is deterministic.
 */
import { contentBounds } from '../export/svg.ts';
import { escapeXml, fmt } from '../export/xml.ts';
import type { Rect, Vec } from '../geometry/types.ts';
import { outlinePolygon } from '../model/shapeGeometry.ts';
import type { Diagram, DiagramNode } from '../model/types.ts';
import { edgePolyline } from '../render/edgeGeometry.ts';
import { edgeLabelBox, nodeLabelLayout } from '../render/labels.ts';
import { smoothPath } from '../render/paths.ts';
import { EDGE_FONT_SIZE, FONT_SIZE } from '../shared/text.ts';

export interface IllustrationOptions {
  /** Accessible name (an SVG <title>). */
  title: string;
  /** Prefix for element ids, unique on the page. */
  id: string;
}

const PADDING = 16;

/** Small seeded PRNG (mulberry32): the same seed always draws the same sketch. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const viewBox = (r: Rect): string =>
  [r.x - PADDING, r.y - PADDING, r.width + 2 * PADDING, r.height + 2 * PADDING]
    .map((v) => fmt(Math.round(v)))
    .join(' ');

const open = (kind: string, bounds: Rect, o: IllustrationOptions): string =>
  `<svg class="sf-ill sf-ill--${kind}" viewBox="${viewBox(bounds)}" role="img" aria-labelledby="${o.id}-title" xmlns="http://www.w3.org/2000/svg"><title id="${o.id}-title">${escapeXml(o.title)}</title>`;

const polylinePath = (pts: readonly Vec[]): string =>
  pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p.x)} ${fmt(p.y)}`).join(' ');

/** Animation order, read by the CSS (`--i`). */
const order = (i: number): string => ` style="--i:${i}"`;

function nodeShape(n: DiagramNode, i: number): string {
  const { x, y, width, height } = n.bounds;
  const attrs = `class="sf-ill-node"${order(i)}`;
  switch (n.shape) {
    case 'rectangle':
      return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" rx="6" ${attrs}/>`;
    case 'ellipse':
      return `<ellipse cx="${fmt(x + width / 2)}" cy="${fmt(y + height / 2)}" rx="${fmt(width / 2)}" ry="${fmt(height / 2)}" ${attrs}/>`;
    case 'diamond': {
      const pts = outlinePolygon(n)
        .map((p) => `${fmt(p.x)},${fmt(p.y)}`)
        .join(' ');
      return `<polygon points="${pts}" ${attrs}/>`;
    }
  }
}

const text = (cls: string, size: number, inner: string, extra = ''): string =>
  `<text class="${cls}" font-size="${size}" text-anchor="middle"${extra}>${inner}</text>`;

const tspan = (x: number, y: number, s: string): string =>
  `<tspan x="${fmt(x)}" y="${fmt(y)}" dy="0.35em">${escapeXml(s)}</tspan>`;

/** The laid-out diagram, drawn like the editor draws it. */
export function alignedSvg(d: Diagram, o: IllustrationOptions): string {
  const bounds = contentBounds(d) ?? { x: 0, y: 0, width: 0, height: 0 };
  const nodes = Object.values(d.nodes);
  const edges = Object.values(d.edges);
  const marker = `${o.id}-arrow`;
  const out = [open('aligned', bounds, o)];
  out.push(
    `<defs><marker id="${marker}" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path class="sf-ill-head" d="M1 1.5 L10.5 6 L1 10.5 Z"/></marker></defs>`,
  );
  edges.forEach((e, i) =>
    out.push(
      `<path class="sf-ill-edge" d="${polylinePath(edgePolyline(d, e))}" marker-end="url(#${marker})"${order(nodes.length + i)}/>`,
    ),
  );
  nodes.forEach((n, i) => out.push(nodeShape(n, i)));
  for (const n of nodes) {
    const l = nodeLabelLayout(n);
    if (l)
      out.push(
        text(
          'sf-ill-text',
          FONT_SIZE,
          l.lines.map((line, k) => tspan(l.x, l.firstY + k * l.lineHeight, line)).join(''),
        ),
      );
  }
  for (const e of edges) {
    const box = edgeLabelBox(d, e);
    if (!box) continue;
    out.push(
      `<rect class="sf-ill-label-bg" x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.width)}" height="${fmt(box.height)}" rx="4"/>`,
    );
    out.push(
      text(
        'sf-ill-text sf-ill-text--edge',
        EDGE_FONT_SIZE,
        tspan(box.center.x, box.center.y, e.label),
      ),
    );
  }
  out.push('</svg>');
  return out.join('');
}

// --- Hand-drawn look -------------------------------------------------------

type Rng = () => number;
const jitter = (rng: Rng, amount: number): number => (rng() * 2 - 1) * amount;

/** Points along a closed polygon with straight sides, wobbled, with an overshoot at the end. */
function wobblyPolygon(corners: readonly Vec[], rng: Rng): Vec[] {
  const moved = corners.map((c) => ({ x: c.x + jitter(rng, 3), y: c.y + jitter(rng, 3) }));
  const out: Vec[] = [];
  const sides = moved.length;
  // One extra side's worth past the start: the pen overshoots where it began.
  for (let s = 0; s <= sides; s++) {
    const a = moved[s % sides]!;
    const b = moved[(s + 1) % sides]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(2, Math.round(len / 18));
    const last = s === sides ? Math.max(1, Math.round(steps * 0.18)) : steps;
    for (let k = 0; k < last; k++) {
      const t = k / steps;
      out.push({
        x: a.x + (b.x - a.x) * t + jitter(rng, 1.2),
        y: a.y + (b.y - a.y) * t + jitter(rng, 1.2),
      });
    }
  }
  return out;
}

/** A slightly lopsided ellipse that ends a little past its start. */
function wobblyEllipse(n: DiagramNode, rng: Rng): Vec[] {
  const { x, y, width, height } = n.bounds;
  const c = { x: x + width / 2, y: y + height / 2 };
  const start = rng() * Math.PI * 2;
  const phase = rng() * Math.PI * 2;
  const steps = 40;
  const sweep = Math.PI * 2.12;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = start + (i / steps) * sweep;
    const r = 1 + 0.04 * Math.sin(2 * a + phase) + (i / steps) * 0.05;
    return { x: c.x + (width / 2) * r * Math.cos(a), y: c.y + (height / 2) * r * Math.sin(a) };
  });
}

function sketchOutline(n: DiagramNode, rng: Rng): Vec[] {
  return n.shape === 'ellipse' ? wobblyEllipse(n, rng) : wobblyPolygon(outlinePolygon(n), rng);
}

interface SketchEdge {
  line: Vec[];
  head: [Vec[], Vec[]];
  /** Middle of the curve, and the unit normal on the side it bows to. */
  mid: Vec;
  normal: Vec;
}

/** A gently curved stroke from `a` to `b` with a two-stroke V head at `b`. */
function sketchArrow(a: Vec, b: Vec, rng: Rng): SketchEdge {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  // Start and stop a little short of the outlines, like a real pen.
  const p0 = { x: a.x + u.x * 4, y: a.y + u.y * 4 };
  const p2 = { x: b.x - u.x * 3, y: b.y - u.y * 3 };
  // Always bow to the same side of the direction, so A→B and B→A part ways.
  const bend = 12 + rng() * 8;
  const ctrl = { x: (p0.x + p2.x) / 2 - u.y * bend, y: (p0.y + p2.y) / 2 + u.x * bend };
  const at = (t: number): Vec => ({
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * ctrl.x + t * t * p2.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * ctrl.y + t * t * p2.y,
  });
  const line = Array.from({ length: 13 }, (_, i) => {
    const p = at(i / 12);
    return i === 0 || i === 12 ? p : { x: p.x + jitter(rng, 0.8), y: p.y + jitter(rng, 0.8) };
  });
  const tail = at(0.9);
  const dir = Math.atan2(p2.y - tail.y, p2.x - tail.x);
  const wing = (side: number): Vec[] => {
    const ang = dir + Math.PI + side * (0.45 + jitter(rng, 0.08));
    const l = 11 + jitter(rng, 2);
    return [p2, { x: p2.x + Math.cos(ang) * l, y: p2.y + Math.sin(ang) * l }];
  };
  return { line, head: [wing(1), wing(-1)], mid: at(0.5), normal: { x: -u.y, y: u.x } };
}

/** The diagram as a hand sketch. Pass the unaligned diagram for the "before" picture. */
export function sketchSvg(d: Diagram, o: IllustrationOptions & { seed?: number }): string {
  const rng = random(o.seed ?? 7);
  const bounds = contentBounds(d) ?? { x: 0, y: 0, width: 0, height: 0 };
  const nodes = Object.values(d.nodes);
  const edges = Object.values(d.edges);
  const out = [open('sketch', bounds, o)];
  const stroke = (pts: readonly Vec[], i: number) =>
    `<path class="sf-ill-pencil" d="${smoothPath(pts)}" pathLength="1"${order(i)}/>`;
  nodes.forEach((n, i) => out.push(stroke(sketchOutline(n, rng), i)));
  const labels: string[] = [];
  edges.forEach((e, i) => {
    const pts = edgePolyline(d, e);
    const arrow = sketchArrow(pts[0]!, pts[pts.length - 1]!, rng);
    const k = nodes.length + i;
    out.push(stroke(arrow.line, k), stroke(arrow.head[0], k), stroke(arrow.head[1], k));
    if (e.label)
      labels.push(
        text(
          'sf-ill-hand sf-ill-hand--edge',
          EDGE_FONT_SIZE,
          tspan(arrow.mid.x + arrow.normal.x * 14, arrow.mid.y + arrow.normal.y * 14, e.label),
          ` transform="rotate(${fmt(jitter(rng, 4))} ${fmt(arrow.mid.x)} ${fmt(arrow.mid.y)})"`,
        ),
      );
  });
  for (const n of nodes) {
    if (!n.label) continue;
    const cx = n.bounds.x + n.bounds.width / 2;
    const cy = n.bounds.y + n.bounds.height / 2;
    out.push(
      text(
        'sf-ill-hand',
        FONT_SIZE,
        tspan(cx + jitter(rng, 3), cy + jitter(rng, 2), n.label),
        ` transform="rotate(${fmt(jitter(rng, 3))} ${fmt(cx)} ${fmt(cy)})"`,
      ),
    );
  }
  out.push(...labels, '</svg>');
  return out.join('');
}
