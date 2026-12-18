/**
 * Element colours. A style property is either an explicit `#rrggbb` colour or
 * missing ("auto": the theme decides). Pure; every op returns the same diagram
 * object when nothing changes, so History skips it.
 */
import type { ElementIds, ElementType } from './selection.ts';
import type { Diagram } from './types.ts';

export type StyleProp = 'stroke' | 'fill' | 'text';

/** A colour to set, or null to go back to auto. Missing properties stay as they are. */
export type StylePatch = Partial<Record<StyleProp, string | null>>;

/** Properties each element type supports. */
export const STYLE_PROPS: Record<ElementType, readonly StyleProp[]> = {
  node: ['stroke', 'fill', 'text'],
  edge: ['stroke', 'text'],
  free: ['stroke'],
  text: ['text'],
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** `v` as a lower-case `#rrggbb` colour, or null if it is anything else. */
export const parseHexColor = (v: unknown): string | null =>
  typeof v === 'string' && HEX_COLOR.test(v) ? v.toLowerCase() : null;

type Styled = { style?: Partial<Record<StyleProp, string>> };

/** `el` with `patch` applied to the properties in `props`; `el` itself if nothing changes. */
function restyle<T extends Styled>(el: T, props: readonly StyleProp[], patch: StylePatch): T {
  const next: Partial<Record<StyleProp, string>> = { ...el.style };
  let changed = false;
  for (const prop of props) {
    const value = patch[prop];
    if (value === undefined) continue;
    const color = value === null ? undefined : parseHexColor(value);
    if (color === null) continue; // invalid colours are ignored
    if (next[prop] === color) continue;
    changed = true;
    if (color === undefined) delete next[prop];
    else next[prop] = color;
  }
  if (!changed) return el;
  const out = { ...el };
  if (Object.keys(next).length === 0) delete out.style;
  else out.style = next;
  return out;
}

function restyleAll<T extends Styled>(
  rec: Record<string, T>,
  ids: readonly string[] | undefined,
  props: readonly StyleProp[],
  patch: StylePatch,
): Record<string, T> {
  let out: Record<string, T> | null = null;
  for (const id of ids ?? []) {
    const el = rec[id];
    if (!el) continue;
    const next = restyle(el, props, patch);
    if (next === el) continue;
    out ??= { ...rec };
    out[id] = next;
  }
  return out ?? rec;
}

/**
 * Apply `patch` to the elements in `ids`. Each property only touches elements that
 * support it (a fill never lands on an edge). Invalid colours are ignored.
 */
export function setStyle(d: Diagram, ids: Partial<ElementIds>, patch: StylePatch): Diagram {
  const nodes = restyleAll(d.nodes, ids.nodeIds, STYLE_PROPS.node, patch);
  const edges = restyleAll(d.edges, ids.edgeIds, STYLE_PROPS.edge, patch);
  const freeStrokes = restyleAll(d.freeStrokes, ids.strokeIds, STYLE_PROPS.free, patch);
  const texts = restyleAll(d.texts, ids.textIds, STYLE_PROPS.text, patch);
  if (nodes === d.nodes && edges === d.edges && freeStrokes === d.freeStrokes && texts === d.texts)
    return d;
  return { ...d, nodes, edges, freeStrokes, texts };
}

/** Current value of one property over a selection: a colour, 'auto', or 'mixed'. */
export type StyleValue = string;
export const AUTO = 'auto';
export const MIXED = 'mixed';

/**
 * The properties the selected elements support (the union over their types), each
 * with its shared value, or MIXED if the elements disagree. Properties no selected
 * element supports are absent.
 */
export function styleSummary(d: Diagram, ids: ElementIds): Partial<Record<StyleProp, StyleValue>> {
  const values: Partial<Record<StyleProp, Set<string>>> = {};
  const add = (el: Styled | undefined, props: readonly StyleProp[]) => {
    if (!el) return;
    for (const p of props) (values[p] ??= new Set()).add(el.style?.[p] ?? AUTO);
  };
  for (const id of ids.nodeIds) add(d.nodes[id], STYLE_PROPS.node);
  for (const id of ids.edgeIds) add(d.edges[id], STYLE_PROPS.edge);
  for (const id of ids.strokeIds) add(d.freeStrokes[id], STYLE_PROPS.free);
  for (const id of ids.textIds) add(d.texts[id], STYLE_PROPS.text);
  const out: Partial<Record<StyleProp, StyleValue>> = {};
  for (const [p, set] of Object.entries(values) as [StyleProp, Set<string>][])
    out[p] = set.size === 1 ? [...set][0]! : MIXED;
  return out;
}

/** Text colours used on an explicit fill when the text colour is auto. */
export const DARK_TEXT = '#1f2933';
export const LIGHT_TEXT = '#f5f7fa';

const channel = (hex: string, i: number): number => {
  const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance of a `#rrggbb` colour. */
export const luminance = (hex: string): number =>
  0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);

/** WCAG contrast ratio of two `#rrggbb` colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** The more readable of DARK_TEXT and LIGHT_TEXT on `fill`. */
export const readableTextOn = (fill: string): string =>
  contrastRatio(DARK_TEXT, fill) >= contrastRatio(LIGHT_TEXT, fill) ? DARK_TEXT : LIGHT_TEXT;
