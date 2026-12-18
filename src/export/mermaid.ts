/**
 * Mermaid flowchart export.
 *
 * - `flowchart TD` for top-down layouts, `flowchart LR` for left-right.
 * - Ids are short and stable: n1, n2, … in reading order (top to bottom, then
 *   left to right by node center).
 * - Shapes: rectangle `n1["…"]`, rounded (pill) `n1("…")`, diamond `n1{"…"}`,
 *   parallelogram `n1[/"…"/]`, cylinder (database) `n1[("…")]`, ellipse as a
 *   stadium `n1(["…"])` — it reads like a wide ellipse; Mermaid's circle would
 *   force a round node. Mermaid's rounded box is the closest match for the pill,
 *   so every kind keeps a distinct syntax.
 * - Edges: `-->` for arrows, `---` for lines, labels as `-->|"…"|`.
 * - Edges not bound to two nodes, free strokes and free texts cannot be
 *   expressed; they are skipped and counted in a `%%` comment.
 * - Connection points (ports) cannot be expressed either: Mermaid chooses where
 *   an edge meets a node, so ports are left out.
 * - Explicit colours: `style n1 stroke:…,fill:…,color:…` per node and
 *   `linkStyle <index> stroke:…,color:…` per edge (index in output order). A
 *   semi-transparent stroke or fill is `#rrggbb` plus `stroke-opacity:…` /
 *   `fill-opacity:…`: Mermaid splits styles on commas, so it rejects `rgba(…)`.
 *   Text keeps `color:#rrggbbaa` (CSS reads 8-digit hex; there is no
 *   `color-opacity`).
 * - Text is always quoted; `"`, `#`, `&`, `<`, `>`, `|` become Mermaid entity codes and
 *   line breaks become `<br>`.
 */
import { nodeCenter } from '../model/shapeGeometry.ts';
import type { Diagram, DiagramNode, EdgeStyle } from '../model/types.ts';
import { nodePaint, paintParts } from '../render/paint.ts';

/** `prop:#rrggbb`, plus `prop-opacity:…` for a semi-transparent stroke or fill. */
function cssPaint(prop: 'stroke' | 'fill', color: string | undefined): string | undefined {
  if (!color) return undefined;
  const p = paintParts(color);
  return p.opacity ? `${prop}:${p.color},${prop}-opacity:${p.opacity}` : `${prop}:${p.color}`;
}

/** Text inside a quoted Mermaid label. Empty labels become a single space. */
export function mermaidText(label: string): string {
  const text = label
    .trim()
    .replace(/#/g, '#35;')
    .replace(/&/g, '#amp;')
    .replace(/"/g, '#quot;')
    .replace(/</g, '#lt;')
    .replace(/>/g, '#gt;')
    .replace(/\|/g, '#124;')
    .replace(/\r?\n/g, '<br>');
  return text === '' ? ' ' : text;
}

/** Nodes in reading order: by center y, then x, then id (stable). */
export function readingOrder(d: Diagram): DiagramNode[] {
  return Object.values(d.nodes).sort((a, b) => {
    const ca = nodeCenter(a);
    const cb = nodeCenter(b);
    return ca.y - cb.y || ca.x - cb.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}

export function nodeLine(id: string, n: DiagramNode): string {
  const text = `"${mermaidText(n.label)}"`;
  switch (n.shape) {
    case 'rectangle':
      return `  ${id}[${text}]`;
    case 'ellipse':
      return `  ${id}([${text}])`;
    case 'diamond':
      return `  ${id}{${text}}`;
    case 'rounded':
      return `  ${id}(${text})`;
    case 'parallelogram':
      return `  ${id}[/${text}/]`;
    case 'cylinder':
      return `  ${id}[(${text})]`;
  }
}

export function toMermaid(d: Diagram): string {
  const ordered = readingOrder(d);
  const ids = new Map(ordered.map((n, i) => [n.id, `n${i + 1}`]));
  const lines = [`flowchart ${d.settings.direction === 'RIGHT' ? 'LR' : 'TD'}`];
  for (const n of ordered) lines.push(nodeLine(ids.get(n.id)!, n));

  let skippedEdges = 0;
  const edgeLines: { key: [number, number]; text: string; style?: EdgeStyle }[] = [];
  for (const e of Object.values(d.edges)) {
    const s = e.source.nodeId === null ? undefined : ids.get(e.source.nodeId);
    const t = e.target.nodeId === null ? undefined : ids.get(e.target.nodeId);
    if (!s || !t) {
      skippedEdges++;
      continue;
    }
    const arrow = e.directed ? '-->' : '---';
    const label = e.label.trim() === '' ? '' : `|"${mermaidText(e.label)}"|`;
    edgeLines.push({
      key: [Number(s.slice(1)), Number(t.slice(1))],
      text: `  ${s} ${arrow}${label} ${t}`,
      style: e.style,
    });
  }
  edgeLines.sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1]);
  lines.push(...edgeLines.map((l) => l.text));

  // Colours: `style` per node, `linkStyle` by the edge's index in the output order.
  for (const n of ordered) {
    const p = nodePaint(n);
    const parts = [
      cssPaint('stroke', p.stroke),
      cssPaint('fill', p.fill),
      p.text && `color:${p.text}`,
    ].filter(Boolean);
    if (parts.length > 0) lines.push(`  style ${ids.get(n.id)!} ${parts.join(',')}`);
  }
  edgeLines.forEach(({ style }, i) => {
    const parts = [cssPaint('stroke', style?.stroke), style?.text && `color:${style.text}`];
    const css = parts.filter(Boolean).join(',');
    if (css) lines.push(`  linkStyle ${i} ${css}`);
  });

  const skippedStrokes = Object.keys(d.freeStrokes).length;
  const skippedTexts = Object.keys(d.texts).length;
  if (skippedEdges + skippedStrokes + skippedTexts > 0) {
    const texts = skippedTexts > 0 ? `, ${skippedTexts} free text(s)` : '';
    lines.push(
      `  %% skipped: ${skippedEdges} unconnected edge(s), ${skippedStrokes} free stroke(s)${texts}`,
    );
  }
  return `${lines.join('\n')}\n`;
}
