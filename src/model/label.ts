/**
 * Pure label edits. Labels are plain text: surrounding whitespace is trimmed,
 * Windows line breaks are normalized, and an empty result means "no label".
 */
import type { ElementRef } from './selection.ts';
import type { Diagram } from './types.ts';

/** Longest label kept (characters); longer input is cut. */
export const MAX_LABEL_LENGTH = 1000;

/** Normalize user input into a stored label. Edge labels are single-line. */
export function normalizeLabel(text: string, multiline = true): string {
  let s = text.replace(/\r\n?/g, '\n');
  s = multiline ? s.replace(/[ \t]+\n/g, '\n') : s.replace(/\s*\n\s*/g, ' ');
  return s.trim().slice(0, MAX_LABEL_LENGTH);
}

/** Current label of a node or an edge (the text of a free text), or null if there is none. */
export function labelOfElement(d: Diagram, ref: ElementRef): string | null {
  if (ref.type === 'node') return d.nodes[ref.id]?.label ?? null;
  if (ref.type === 'edge') return d.edges[ref.id]?.label ?? null;
  if (ref.type === 'text') return d.texts[ref.id]?.text ?? null;
  return null;
}

/**
 * Set the label of a node or an edge, or the text of a free text. Returns `d`
 * itself when nothing changes (a missing element, a free stroke, or the same
 * text), so History records no step. Clearing an edge label also drops its layout
 * label position; clearing a free text deletes it.
 */
export function setLabel(d: Diagram, ref: ElementRef, text: string): Diagram {
  if (ref.type === 'node') {
    const node = d.nodes[ref.id];
    const label = normalizeLabel(text, true);
    if (!node || node.label === label) return d;
    return { ...d, nodes: { ...d.nodes, [ref.id]: { ...node, label } } };
  }
  if (ref.type === 'edge') {
    const edge = d.edges[ref.id];
    const label = normalizeLabel(text, false);
    if (!edge || edge.label === label) return d;
    const next = { ...edge, label };
    if (label === '') delete next.labelPos;
    return { ...d, edges: { ...d.edges, [ref.id]: next } };
  }
  if (ref.type === 'text') {
    const t = d.texts[ref.id];
    const value = normalizeLabel(text, true);
    if (!t || t.text === value) return d;
    if (value === '') {
      const texts = { ...d.texts };
      delete texts[ref.id];
      return { ...d, texts };
    }
    return { ...d, texts: { ...d.texts, [ref.id]: { ...t, text: value } } };
  }
  return d;
}
