/**
 * SketchFlow's own file format: `{ format: 'sketchflow', version: 2, diagram }`.
 *
 * Version 2 added free text (`diagram.texts`) and colours (`style` on nodes,
 * edges, free strokes and free texts; each colour `#rrggbb`). Version 1 files are
 * still read: `migrate` turns them into version 2 (no texts, no colours).
 *
 * `deserialize` never trusts its input: it checks every field, copies only known
 * fields into fresh objects, and throws a descriptive Error on anything invalid.
 * Policy for dangling references: an edge end bound to a node that does not exist
 * is unbound (it keeps its stored point) instead of rejecting the whole file.
 */
import type { Vec } from '../geometry/types.ts';
import { emptyDiagram } from '../model/diagram.ts';
import { MAX_LABEL_LENGTH } from '../model/label.ts';
import { STYLE_PROPS, parseHexColor } from '../model/style.ts';
import type { StyleProp } from '../model/style.ts';
import type {
  Diagram,
  DiagramEdge,
  DiagramNode,
  EdgeEnd,
  FreeStroke,
  FreeText,
  LayoutDirection,
} from '../model/types.ts';
import { SHAPE_KINDS } from '../model/shapeKinds.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';

export const FILE_FORMAT = 'sketchflow';
export const FILE_VERSION = 2;
/** Oldest version `deserialize` still reads (and migrates). */
export const OLDEST_FILE_VERSION = 1;
export const FILE_EXTENSION = '.sketchflow.json';

/** Upper bounds that keep a hostile file from exhausting memory or the renderer. */
export const LIMITS = {
  /** Characters of JSON text. */
  jsonLength: 20_000_000,
  /** Nodes, edges, free strokes and free texts, each. */
  elements: 10_000,
  /** Points of one free stroke or waypoints of one edge. */
  points: 20_000,
  idLength: 100,
  /** Absolute value of any coordinate or size (px). */
  coordinate: 10_000_000,
} as const;

export interface SketchFlowFile {
  format: typeof FILE_FORMAT;
  version: typeof FILE_VERSION;
  diagram: Diagram;
}

/** The file text for `d` (pretty-printed JSON). */
export function serialize(d: Diagram): string {
  const file: SketchFlowFile = { format: FILE_FORMAT, version: FILE_VERSION, diagram: d };
  return `${JSON.stringify(file, null, 2)}\n`;
}

const SHAPES: readonly ShapeKind[] = SHAPE_KINDS;
const DIRECTIONS: readonly LayoutDirection[] = ['DOWN', 'RIGHT'];
const ID_PATTERN = /^[A-Za-z0-9_.:-]+$/;
const RESERVED_IDS = new Set(['__proto__', 'constructor', 'prototype']);

/** What kind of problem a file has; the UI shows a translated message per code. */
export type FileErrorCode =
  'not-json' | 'not-sketchflow' | 'newer-version' | 'too-large' | 'invalid';

/** A file that cannot be opened. `message` is technical English detail; `code` is the category. */
export class SketchFlowFileError extends Error {
  readonly code: FileErrorCode;
  constructor(code: FileErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SketchFlowFileError';
    this.code = code;
  }
}

const fail = (path: string, problem: string, code: FileErrorCode = 'invalid'): never => {
  throw new SketchFlowFileError(code, `Invalid SketchFlow file: ${path} ${problem}.`);
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function obj(v: unknown, path: string): Record<string, unknown> {
  return isObject(v) ? v : fail(path, 'must be an object');
}

function num(v: unknown, path: string, min = -LIMITS.coordinate): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fail(path, 'must be a finite number');
  if (v < min || v > LIMITS.coordinate)
    return fail(path, `must be between ${min} and ${LIMITS.coordinate}`);
  return v;
}

function str(v: unknown, path: string, max: number): string {
  if (typeof v !== 'string') return fail(path, 'must be a string');
  if (v.length > max) return fail(path, `must be at most ${max} characters`);
  return v;
}

function bool(v: unknown, path: string): boolean {
  return typeof v === 'boolean' ? v : fail(path, 'must be true or false');
}

function id(v: unknown, path: string): string {
  const s = str(v, path, LIMITS.idLength);
  if (s === '' || !ID_PATTERN.test(s) || RESERVED_IDS.has(s))
    return fail(path, 'must be a non-empty id of letters, digits, "_", ".", ":" or "-"');
  return s;
}

function vec(v: unknown, path: string): Vec {
  const o = obj(v, path);
  return { x: num(o.x, `${path}.x`), y: num(o.y, `${path}.y`) };
}

function vecs(v: unknown, path: string, minLength: number): Vec[] {
  if (!Array.isArray(v)) return fail(path, 'must be an array');
  if (v.length < minLength) return fail(path, `must have at least ${minLength} point(s)`);
  if (v.length > LIMITS.points) return fail(path, `must have at most ${LIMITS.points} points`);
  return v.map((p, i) => vec(p, `${path}[${i}]`));
}

const label = (v: unknown, path: string): string =>
  v === undefined ? '' : str(v, path, MAX_LABEL_LENGTH);

/** Validate a record of elements keyed by their id. */
function record<T>(
  v: unknown,
  path: string,
  parse: (item: Record<string, unknown>, itemPath: string, key: string) => T,
): Record<string, T> {
  if (v === undefined) return {};
  const o = obj(v, path);
  const keys = Object.keys(o);
  if (keys.length > LIMITS.elements) fail(path, `must have at most ${LIMITS.elements} entries`);
  const out: Record<string, T> = {};
  for (const key of keys) {
    const itemPath = `${path}[${JSON.stringify(key)}]`;
    const item = obj(o[key], itemPath);
    const itemId = id(item.id, `${itemPath}.id`);
    if (itemId !== key) fail(`${itemPath}.id`, 'must equal its key');
    out[itemId] = parse(item, itemPath, itemId);
  }
  return out;
}

/**
 * An element's `style`: only the properties its type supports are read, each must
 * be a `#rrggbb` colour (stored in lower case). Anything else (names, `url(...)`,
 * CSS fragments) is rejected. Undefined or empty → no style.
 */
function parseStyle<P extends StyleProp>(
  v: unknown,
  path: string,
  props: readonly P[],
): Partial<Record<P, string>> | undefined {
  if (v === undefined) return undefined;
  const o = obj(v, path);
  const out: Partial<Record<P, string>> = {};
  for (const p of props) {
    if (o[p] === undefined) continue;
    const color = parseHexColor(o[p]);
    if (color === null) fail(`${path}.${p}`, 'must be a colour like #1a2b3c');
    out[p] = color!;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Set `el.style` when the parsed style is not empty. */
function withStyle<T extends { style?: object }>(el: T, style: T['style'] | undefined): T {
  if (style) el.style = style;
  return el;
}

function parseNode(o: Record<string, unknown>, path: string, nodeId: string): DiagramNode {
  if (!SHAPES.includes(o.shape as ShapeKind))
    fail(`${path}.shape`, `must be one of ${SHAPES.join(', ')}`);
  const b = obj(o.bounds, `${path}.bounds`);
  return withStyle<DiagramNode>(
    {
      id: nodeId,
      shape: o.shape as ShapeKind,
      bounds: {
        x: num(b.x, `${path}.bounds.x`),
        y: num(b.y, `${path}.bounds.y`),
        width: num(b.width, `${path}.bounds.width`, 0),
        height: num(b.height, `${path}.bounds.height`, 0),
      },
      label: label(o.label, `${path}.label`),
    },
    parseStyle(o.style, `${path}.style`, STYLE_PROPS.node),
  );
}

function parseEnd(v: unknown, path: string): EdgeEnd {
  const o = obj(v, path);
  const nodeId =
    o.nodeId === null || o.nodeId === undefined ? null : id(o.nodeId, `${path}.nodeId`);
  return { nodeId, point: vec(o.point, `${path}.point`) };
}

function parseEdge(o: Record<string, unknown>, path: string, edgeId: string): DiagramEdge {
  const edge: DiagramEdge = {
    id: edgeId,
    source: parseEnd(o.source, `${path}.source`),
    target: parseEnd(o.target, `${path}.target`),
    directed: bool(o.directed, `${path}.directed`),
    waypoints: o.waypoints === undefined ? [] : vecs(o.waypoints, `${path}.waypoints`, 0),
    label: label(o.label, `${path}.label`),
  };
  if (o.labelPos !== undefined) edge.labelPos = vec(o.labelPos, `${path}.labelPos`);
  return withStyle(edge, parseStyle(o.style, `${path}.style`, STYLE_PROPS.edge));
}

function parseStroke(o: Record<string, unknown>, path: string, strokeId: string): FreeStroke {
  return withStyle<FreeStroke>(
    { id: strokeId, points: vecs(o.points, `${path}.points`, 1) },
    parseStyle(o.style, `${path}.style`, STYLE_PROPS.free),
  );
}

function parseText(o: Record<string, unknown>, path: string, textId: string): FreeText {
  const text = str(o.text, `${path}.text`, MAX_LABEL_LENGTH);
  if (text.trim() === '') fail(`${path}.text`, 'must not be empty');
  return withStyle<FreeText>(
    { id: textId, position: vec(o.position, `${path}.position`), text },
    parseStyle(o.style, `${path}.style`, STYLE_PROPS.text),
  );
}

/**
 * Bring an older file up to FILE_VERSION. Version 1 had no free texts and no
 * colours, so its diagram is used as is with `texts: {}`.
 */
export function migrate(file: Record<string, unknown>): Record<string, unknown> {
  if (file.version !== 1) return file;
  const diagram = isObject(file.diagram) ? { ...file.diagram, texts: {} } : file.diagram;
  return { ...file, version: 2, diagram };
}

function parseSettings(v: unknown): Diagram['settings'] {
  const defaults = emptyDiagram().settings;
  if (v === undefined) return defaults;
  const o = obj(v, 'diagram.settings');
  const direction = o.direction ?? defaults.direction;
  if (!DIRECTIONS.includes(direction as LayoutDirection))
    fail('diagram.settings.direction', `must be one of ${DIRECTIONS.join(', ')}`);
  return {
    direction: direction as LayoutDirection,
    autoLayout:
      o.autoLayout === undefined
        ? defaults.autoLayout
        : bool(o.autoLayout, 'diagram.settings.autoLayout'),
  };
}

/** Parse and validate a SketchFlow file. Throws an Error that says what is wrong. */
export function deserialize(json: string): Diagram {
  if (typeof json !== 'string') fail('input', 'must be text');
  if (json.length > LIMITS.jsonLength)
    fail('file', `is larger than ${LIMITS.jsonLength} characters`, 'too-large');
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (err) {
    throw new SketchFlowFileError(
      'not-json',
      `Invalid SketchFlow file: not valid JSON (${err instanceof Error ? err.message : String(err)}).`,
      { cause: err },
    );
  }
  const raw = obj(data, 'file');
  if (raw.format !== FILE_FORMAT)
    fail('format', `must be "${FILE_FORMAT}" (not a SketchFlow file)`, 'not-sketchflow');
  if (typeof raw.version === 'number' && raw.version > FILE_VERSION)
    throw new SketchFlowFileError(
      'newer-version',
      `Unsupported SketchFlow file version ${raw.version}: this app reads versions ${OLDEST_FILE_VERSION} to ${FILE_VERSION}. Update SketchFlow.`,
    );
  if (!Number.isInteger(raw.version) || (raw.version as number) < OLDEST_FILE_VERSION)
    fail('version', `must be ${OLDEST_FILE_VERSION} to ${FILE_VERSION}`);
  const file = migrate(raw);
  const d = obj(file.diagram, 'diagram');
  const nodes = record(d.nodes, 'diagram.nodes', parseNode);
  const edges = record(d.edges, 'diagram.edges', parseEdge);
  const freeStrokes = record(d.freeStrokes, 'diagram.freeStrokes', parseStroke);
  const texts = record(d.texts, 'diagram.texts', parseText);
  // Unbind ends that point at missing nodes.
  for (const e of Object.values(edges)) {
    for (const end of [e.source, e.target])
      if (end.nodeId !== null && !Object.hasOwn(nodes, end.nodeId)) end.nodeId = null;
  }
  return { nodes, edges, freeStrokes, texts, settings: parseSettings(d.settings) };
}
