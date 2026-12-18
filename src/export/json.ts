/**
 * SketchFlow's own file format: `{ format: 'sketchflow', version: 5, diagram }`.
 *
 * Version 2 added free text (`diagram.texts`) and colours (`style` on nodes,
 * edges, free strokes and free texts; each colour `#rrggbb`). Version 3 added
 * connection points: a bound edge end must have `port` (`N`, `E`, `S` or `W`) and
 * may have `portLocked` (boolean). Version 1 and 2 files are still read: `migrate`
 * brings them to version 3, and `assignPorts` gives every bound end the port the
 * binding rule picks from its stored point (see `choosePort`); a layout route that
 * does not start and end at those ports is dropped (Align draws a new one).
 * Version 4 added transparency: a colour may also be `#rrggbbaa` (stored in lower
 * case, and only when the alpha is below `ff`). Files of versions 1 to 3 may only
 * hold `#rrggbb`; their colours migrate unchanged.
 * Version 5 added pending strokes: a free stroke may have `pending: true` (a raw
 * stroke that waits for formatting). Older files have none and migrate unchanged.
 *
 * `deserialize` never trusts its input: it checks every field, copies only known
 * fields into fresh objects, and throws a descriptive Error on anything invalid.
 * Policy for dangling references: an edge end bound to a node that does not exist
 * is unbound (it keeps its stored point) instead of rejecting the whole file.
 */
import type { Vec } from '../geometry/types.ts';
import { emptyDiagram } from '../model/diagram.ts';
import { MAX_LABEL_LENGTH } from '../model/label.ts';
import { PORTS, choosePort, isPort, portPoint } from '../model/ports.ts';
import { parseHexColor } from '../model/color.ts';
import { STYLE_PROPS } from '../model/style.ts';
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
export const FILE_VERSION = 5;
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

/** What a file version allows in colours. */
interface ParseOptions {
  /** Version 3 and later: a bound edge end must have a port. */
  requirePort: boolean;
  /** Version 4 and later: colours may be `#rrggbbaa`. */
  alpha: boolean;
  /** Version 5 and later: free strokes may be `pending`. */
  pending: boolean;
}

const OPAQUE_HEX = /^#[0-9a-f]{6}$/i;

/**
 * An element's `style`: only the properties its type supports are read, each must
 * be a `#rrggbb` colour, or `#rrggbbaa` from version 4 (stored in lower case,
 * `#rrggbbff` as `#rrggbb`). Anything else (names, `rgba(...)`, `url(...)`, CSS
 * fragments) is rejected. Undefined or empty → no style.
 */
function parseStyle<P extends StyleProp>(
  v: unknown,
  path: string,
  props: readonly P[],
  opts: ParseOptions,
): Partial<Record<P, string>> | undefined {
  if (v === undefined) return undefined;
  const o = obj(v, path);
  const out: Partial<Record<P, string>> = {};
  for (const p of props) {
    if (o[p] === undefined) continue;
    const raw = o[p];
    const color =
      opts.alpha || (typeof raw === 'string' && OPAQUE_HEX.test(raw)) ? parseHexColor(raw) : null;
    if (color === null)
      fail(
        `${path}.${p}`,
        opts.alpha ? 'must be a colour like #1a2b3c or #1a2b3c80' : 'must be a colour like #1a2b3c',
      );
    out[p] = color!;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Set `el.style` when the parsed style is not empty. */
function withStyle<T extends { style?: object }>(el: T, style: T['style'] | undefined): T {
  if (style) el.style = style;
  return el;
}

function parseNode(
  o: Record<string, unknown>,
  path: string,
  nodeId: string,
  opts: ParseOptions,
): DiagramNode {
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
    parseStyle(o.style, `${path}.style`, STYLE_PROPS.node, opts),
  );
}

/**
 * An edge end. `port` and `portLocked` are checked whenever present; they are kept
 * only on a bound end. With `requirePort` (version 3) a bound end must have a port.
 */
function parseEnd(v: unknown, path: string, requirePort: boolean): EdgeEnd {
  const o = obj(v, path);
  const nodeId =
    o.nodeId === null || o.nodeId === undefined ? null : id(o.nodeId, `${path}.nodeId`);
  const end: EdgeEnd = { nodeId, point: vec(o.point, `${path}.point`) };
  if (o.port !== undefined && !isPort(o.port))
    fail(`${path}.port`, `must be one of ${PORTS.join(', ')}`);
  const locked = o.portLocked === undefined ? false : bool(o.portLocked, `${path}.portLocked`);
  if (nodeId === null) return end;
  if (isPort(o.port)) end.port = o.port;
  else if (requirePort) fail(`${path}.port`, 'is required for an end bound to a node');
  if (locked && end.port) end.portLocked = true;
  return end;
}

function parseEdge(
  o: Record<string, unknown>,
  path: string,
  edgeId: string,
  opts: ParseOptions,
): DiagramEdge {
  const edge: DiagramEdge = {
    id: edgeId,
    source: parseEnd(o.source, `${path}.source`, opts.requirePort),
    target: parseEnd(o.target, `${path}.target`, opts.requirePort),
    directed: bool(o.directed, `${path}.directed`),
    waypoints: o.waypoints === undefined ? [] : vecs(o.waypoints, `${path}.waypoints`, 0),
    label: label(o.label, `${path}.label`),
  };
  if (o.labelPos !== undefined) edge.labelPos = vec(o.labelPos, `${path}.labelPos`);
  return withStyle(edge, parseStyle(o.style, `${path}.style`, STYLE_PROPS.edge, opts));
}

function parseStroke(
  o: Record<string, unknown>,
  path: string,
  strokeId: string,
  opts: ParseOptions,
): FreeStroke {
  const stroke = withStyle<FreeStroke>(
    { id: strokeId, points: vecs(o.points, `${path}.points`, 1) },
    parseStyle(o.style, `${path}.style`, STYLE_PROPS.free, opts),
  );
  if (o.pending === undefined || o.pending === false) return stroke;
  if (!opts.pending) fail(`${path}.pending`, 'is not allowed before file version 5');
  if (o.pending !== true) fail(`${path}.pending`, 'must be true or absent');
  return { ...stroke, pending: true };
}

function parseText(
  o: Record<string, unknown>,
  path: string,
  textId: string,
  opts: ParseOptions,
): FreeText {
  const text = str(o.text, `${path}.text`, MAX_LABEL_LENGTH);
  if (text.trim() === '') fail(`${path}.text`, 'must not be empty');
  return withStyle<FreeText>(
    { id: textId, position: vec(o.position, `${path}.position`), text },
    parseStyle(o.style, `${path}.style`, STYLE_PROPS.text, opts),
  );
}

/**
 * Bring an older file up to FILE_VERSION. Version 1 had no free texts and no
 * colours, so its diagram gets `texts: {}`. Versions 1 and 2 had no ports: the
 * parser accepts bound ends without one, and `assignPorts` fills them in.
 * Versions 1 to 3 had only opaque colours, which version 4 keeps as they are.
 * Versions 1 to 4 had no pending strokes, which version 5 allows.
 */
export function migrate(file: Record<string, unknown>): Record<string, unknown> {
  if (file.version === FILE_VERSION) return file;
  if (![1, 2, 3, 4].includes(file.version as number)) return file;
  const diagram =
    file.version === 1 && isObject(file.diagram) ? { ...file.diagram, texts: {} } : file.diagram;
  return { ...file, version: FILE_VERSION, diagram };
}

const samePoint = (a: Vec, b: Vec) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

/**
 * Give every bound end without a port the port the binding rule picks: nearest to
 * the end's stored point, or facing the other end when the point is inside the
 * node. A layout route whose first or last waypoint is not on the new port is
 * dropped with its label position (it no longer fits). Mutates `edges` (fresh
 * objects from the parser).
 */
export function assignPorts(
  nodes: Record<string, DiagramNode>,
  edges: Record<string, DiagramEdge>,
): void {
  for (const e of Object.values(edges)) {
    let changed = false;
    for (const [end, other] of [
      [e.source, e.target],
      [e.target, e.source],
    ] as const) {
      const node = end.nodeId === null ? undefined : nodes[end.nodeId];
      if (!node || end.port) continue;
      end.port = choosePort(node, end.point, other.point);
      changed = true;
    }
    if (!changed || e.waypoints.length === 0) continue;
    const fits = (end: EdgeEnd, p: Vec) => {
      const node = end.nodeId === null ? undefined : nodes[end.nodeId];
      return !node || !end.port || samePoint(portPoint(node, end.port), p);
    };
    if (!fits(e.source, e.waypoints[0]!) || !fits(e.target, e.waypoints.at(-1)!)) {
      e.waypoints = [];
      delete e.labelPos;
    }
  }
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
  const version = raw.version as number;
  const opts: ParseOptions = {
    requirePort: version >= 3,
    alpha: version >= 4,
    pending: version >= 5,
  };
  const file = migrate(raw);
  const d = obj(file.diagram, 'diagram');
  const nodes = record(d.nodes, 'diagram.nodes', (o, path, key) => parseNode(o, path, key, opts));
  const edges = record(d.edges, 'diagram.edges', (o, path, key) => parseEdge(o, path, key, opts));
  const freeStrokes = record(d.freeStrokes, 'diagram.freeStrokes', (o, path, key) =>
    parseStroke(o, path, key, opts),
  );
  const texts = record(d.texts, 'diagram.texts', (o, path, key) => parseText(o, path, key, opts));
  // Unbind ends that point at missing nodes (they lose their port too).
  for (const e of Object.values(edges)) {
    for (const end of [e.source, e.target])
      if (end.nodeId !== null && !Object.hasOwn(nodes, end.nodeId)) {
        end.nodeId = null;
        delete end.port;
        delete end.portLocked;
      }
  }
  assignPorts(nodes, edges);
  return { nodes, edges, freeStrokes, texts, settings: parseSettings(d.settings) };
}
