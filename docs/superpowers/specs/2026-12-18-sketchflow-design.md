# SketchFlow — design

Source request: `promt.md` (Ukrainian). This document fixes the decisions and the
cross-module contracts so that each implementation stage stays consistent.

## Intent

A browser diagram editor where the user sketches freehand (mouse, touchpad, pen).
Each stroke is recognized into a shape or a connector. The "Align" button re-lays
out the *whole* graph (elkjs), unifies node sizes, routes edges, and animates the
transition. Success: draw 6 boxes + 7 arrows in 30 s, press Align, get a diagram
fit for documentation.

## Goals / non-goals

- Goals: one pencil tool, local recognition, graph model, undo/redo, auto-layout
  with animation, labels by double-click, export SVG/PNG/drawio/Mermaid, own JSON,
  offline static site, MIT open source with CI + GitHub Pages.
- Non-goals (v1): handwriting recognition, collaboration, backend, pressure-based
  rendering, mandatory AI.
- Anti-goals: a shape palette; recognition that needs a server; layout that only
  straightens shapes one by one.

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Render | SVG (React components) | hit-testing, easy animation, near-free SVG export; object count is small |
| Recognition | geometric heuristics behind a `Recognizer` interface | $1/$P handle arrow length/direction poorly; interface allows an ML recognizer later |
| Layout | elkjs `layered`, direction `DOWN` (default) or `RIGHT`, orthogonal edge routing | per request; ELK minimizes crossings but cannot guarantee zero |
| State | immutable `Diagram` snapshots + `History` (past/future stacks) | trivial undo/redo, easy tests |
| Package manager | npm, Node >= 20 (dev box has Node 26) | simplest for contributors |
| Lint | ESLint (flat config, typescript-eslint, react-hooks) + Prettier | standard |
| UI language | small `t()` dictionary, `uk` and `en`, picked from `navigator.language`, default `en` | open source audience + the author's language |
| Arrows | one-stroke arrow (shaft + head without lifting) AND two-stroke arrow (line, then a "V" head near one end within 1500 ms) | both are common ways to draw |

## Architecture

```
input ──Stroke──▶ recognition ──Recognition──▶ model (Diagram, History)
                                                 │  ▲
                                         render ◀┘  └── layout (elkjs)
                                                 └──▶ export
```

Modules `input`, `recognition`, `model`, `layout`, `export`, `storage` are plain
TypeScript with no React imports and are unit-tested in Vitest (node env).
`render` and `ui` are React.

## Repository layout

```
src/
  geometry/      Vec, Rect, helpers (distance, bbox, resample, path length)
  input/         pointer capture → Stroke  (usePointerStrokes hook + pure helpers)
  recognition/   types.ts, HeuristicRecognizer, arrow-combine logic
  model/         types.ts, diagram ops (pure), binding, History
  layout/        elk wrapper: Diagram → laid-out Diagram
  render/        SVG components, tween animation
  export/        svg, png, drawio, mermaid, json
  storage/       localStorage autosave, file open/save
  ui/            App, Toolbar, LabelEditor, i18n
tests/fixtures/strokes/   *.json recorded + synthetic strokes
```

## Cross-module contracts (all stages MUST use these names)

```ts
// src/geometry/types.ts
export interface Vec { x: number; y: number }
export interface Rect { x: number; y: number; width: number; height: number }

// src/input/types.ts
export interface StrokePoint extends Vec { t: number; pressure?: number }
export interface Stroke { id: string; points: StrokePoint[] }

// src/recognition/types.ts
export type ShapeKind = 'rectangle' | 'ellipse' | 'diamond';
export type Recognition =
  | { kind: 'shape'; shape: ShapeKind; bounds: Rect; confidence: number }
  | { kind: 'line'; from: Vec; to: Vec; confidence: number }
  | { kind: 'arrow'; from: Vec; to: Vec; confidence: number } // head at `to`
  | { kind: 'arrowhead'; tip: Vec; confidence: number }      // lone "V"/">" stroke
  | { kind: 'path'; from: Vec; to: Vec; barbs: 0 | 1 | 2;     // bent/curved connector
      straightness: number; points: Vec[]; confidence: number } // candidate, head at `to`
  | { kind: 'unknown'; confidence: number };
export interface Recognizer { recognize(stroke: Stroke): Recognition }
// confidence in [0,1]; below MIN_CONFIDENCE (0.6) the caller treats it as 'unknown'.
// 'path' (added after stage 1): an open stroke whose shaft is bent, curved or wobbly
// (elbow, Z, U, arc). The recognizer does not know the nodes, so it reports the
// shaft ends, the head (barbs at `to`; a head drawn at the stroke start is turned
// around), the shaft straightness and its simplified points. The caller
// (`resolvePath` in ui/commitStroke.ts) makes it an edge only when the ends bind to
// two different nodes; otherwise a straight arrow/line if the shaft is nearly
// straight (barbs 2 / 0), else a free stroke. A recognizer may never emit 'path'.

// src/model/types.ts
export interface DiagramNode { id: string; shape: ShapeKind; bounds: Rect; label: string }
export interface EdgeEnd { nodeId: string | null; point: Vec } // point used when nodeId is null
export interface DiagramEdge {
  id: string; source: EdgeEnd; target: EdgeEnd;
  directed: boolean;           // arrow (true) vs plain line (false)
  waypoints: Vec[];            // bend points from layout; [] = straight
  label: string;
}
export interface FreeStroke { id: string; points: Vec[]; pending?: true }
// pending (file version 5): a raw stroke waiting for Format (Sketch mode or a
// recognition delay). `ui/formatPending.ts` recognizes all pending strokes as one
// batch: closed outlines from 2-4 strokes (`recognition/group.ts`), shapes first,
// then lines/connectors, then lone heads joined to the nearest line by distance.
export type LayoutDirection = 'DOWN' | 'RIGHT';
export interface Diagram {
  nodes: Record<string, DiagramNode>;
  edges: Record<string, DiagramEdge>;
  freeStrokes: Record<string, FreeStroke>;
  settings: { direction: LayoutDirection; autoLayout: boolean };
}

// src/model/history.ts
export interface History { past: Diagram[]; present: Diagram; future: Diagram[] }
// push(h, next), undo(h), redo(h), canUndo(h), canRedo(h) — pure functions.

// src/layout/index.ts
export function layoutDiagram(d: Diagram): Promise<Diagram>;

// src/export/*
export function toSvg(d: Diagram): string;
export function toPng(d: Diagram, scale?: number): Promise<Blob>;
export function toDrawio(d: Diagram): string;
export function toMermaid(d: Diagram): string;
export function serialize(d: Diagram): string;          // JSON, { format:'sketchflow', version:1, diagram }
export function deserialize(json: string): Diagram;     // throws on invalid input
```

Edge geometry rule (superseded by connection points, file version 3): a bound
end is drawn exactly at one of the node's four ports (`N`/`E`/`S`/`W`, see
`model/ports.ts`). Without waypoints, an edge bound at both ends follows the
orthogonal port router (`model/portRoute.ts`); an edge with a free end is
straight. Snapping: nearest port to the end point, or the port facing the other
end when the point is inside the node. Align keeps `portLocked` ports and
re-picks the others for the direction (ELK `FIXED_POS` ports).
Originally: the intersection of the line (other end → node center) with the
node outline, unless `waypoints` exist.

Binding rule: an arrow/line end binds to a node if it is inside the node or within
`BIND_DISTANCE = 24` px of its outline; nearest node wins. Both ends on the same node
→ no binding for the second end (self-loops out of scope in v1).

## Stages

1. Scaffold (Vite+React+TS, ESLint, Prettier, Vitest), SVG canvas, pencil,
   recognition of rectangle/ellipse/diamond/line/arrow (one- and two-stroke),
   unknown → free stroke, fixtures + tests, dev "record stroke" mode that downloads a
   fixture JSON.
2. Model + binding + move nodes (edges follow) + delete + undo/redo (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y).
3. elkjs layout, uniform node size, orthogonal routing, direction toggle, auto-layout
   toggle, animated transition (~400 ms ease), layout tests.
4. Labels (double-click node/edge), export SVG/PNG/drawio/Mermaid, JSON save/open,
   localStorage autosave, offline (no CDN; optional PWA service worker), i18n,
   README (idea, GIF slot, run instructions), CONTRIBUTING.md, LICENSE MIT,
   GitHub Actions: ci.yml (lint, typecheck, test, build) and pages.yml (deploy).

After every stage: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; one or more commits.

## Left to the builder

Exact heuristic thresholds, visual styling, tween implementation, file names inside
each module beyond the contracts above.
