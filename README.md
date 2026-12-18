# SketchFlow

**Sketch a diagram freehand. Press Align. Get a clean diagram.**

**Try it:** [byht1.github.io/SketchFlow](https://byht1.github.io/SketchFlow/)
(landing page) · [open the editor](https://byht1.github.io/SketchFlow/app/)

SketchFlow is a small, open-source diagram editor that runs in the browser. You
draw boxes, circles, diamonds and arrows with a mouse, a touchpad or a pen. Each
stroke turns into a clean shape or connector. One click on **Align** re-lays out
the _whole_ graph: equal node sizes, a tidy grid, layered placement and
orthogonal arrows, with a smooth animation.

![SketchFlow demo](docs/demo.gif)

> `docs/demo.gif` is a placeholder slot: the demo has not been recorded yet.

## Why

- **draw.io, yEd** and similar tools make you pick blocks from a palette and drag
  them into place, one by one.
- **Miro, Microsoft Whiteboard** and others straighten a single shape you drew,
  but the diagram as a whole stays as messy as your sketch.
- **SketchFlow** straightens the whole graph: you sketch at the speed of a
  whiteboard and get a layout fit for documentation. Target: 6 boxes and
  7 arrows in 30 seconds, then one click.

## Features

- **Pencil** (the default tool). Strokes are recognized locally (no server, no
  AI): rectangle, ellipse, diamond, line, arrow drawn in one stroke, or a line
  plus a "V" head. Connectors may bend: an elbow, "Z", "U" or curved stroke from
  one shape to another becomes an arrow (with a head) or a line (without),
  drawn port to port (see [Bent connectors](#bent-connectors)). Anything else
  stays as a free stroke.
- **Sketch mode** (_Instant | Sketch_ in the toolbar): draw the whole diagram
  first; strokes stay raw (a softer colour) and nothing jumps while you draw.
  **Format** (Shift+F) then recognizes all raw strokes together and aligns the
  result, as one undo step (Ctrl+Z brings the raw sketch back exactly). Formatting
  a batch understands more than single strokes: a box drawn as two "L"s or four
  lines, an ellipse as two arcs, a diamond as two "V"s, an arrow with its head
  drawn separately (matched by distance, at any time), and connectors bound to
  shapes from the same batch. Strokes it cannot read stay free strokes. Raw
  strokes can be moved, erased and recoloured like free strokes; their colour
  carries over. See [Formatting timing](#formatting-timing).
- **Tool panel** on the left (a bottom bar on narrow screens): Pencil, Select
  (click, Shift+click, marquee, move, 8 resize handles; Shift keeps the aspect
  ratio), Eraser (removes every element the path touches; one undo step),
  Arrow (a straight arrow from point to point that binds to shapes; Shift draws
  a plain line) and Text (free text on the canvas, or the label of a shape or
  arrow).
- **Shape library**: rectangle, rounded rectangle (pill), ellipse, diamond,
  parallelogram (input/output) and cylinder (database). Drag a shape onto the
  canvas, or click it and then click (standard size) or drag (any size) on the
  canvas. The tool returns to Select after one shape; hold Shift to place more.
- **Colours**: select elements and set the line, fill and text colour. Each has
  _Auto_ (follows the theme), 8 presets that read well in both themes, and a
  colour picker (the swatch at the end of the row). The picker has a
  saturation/brightness area, hue and **opacity** sliders, hex input (`#rgb`,
  `#rgba`, `#rrggbb` or `#rrggbbaa`, with or without `#`; Enter applies), an
  opacity field in percent and, in Chromium browsers, an eyedropper. Every
  control works with the keyboard (arrow keys; Shift for steps of 10). Changes
  preview live; closing the picker (Done, a click outside, the swatch again)
  makes one undo step, Escape discards them. On a phone the picker is a bottom
  sheet. **My colors** keeps the last 16 colours you made in the picker, in
  every diagram (right-click, Delete or × removes one). A fill preset keeps the
  opacity of a semi-transparent fill; other presets are opaque. Every export
  keeps the colours and their opacity.
- **Fixed connection points**: every shape has four ports, at the top, right,
  bottom and left (see [Connection points](#connection-points)). Arrows bind to
  the shapes they start or end on, snap to a port, and stay on it when you move
  or resize the shape. While you draw, nearby shapes show their ports and the
  one the arrow will snap to is highlighted. With Select, a selected arrow shows
  handles at both ends: drag one to another port or shape, or into empty space
  to detach it.
- **Smart alignment guides**: when you move, resize or place a shape by hand,
  it snaps to the edges and centers of the other shapes and free texts (within
  6 px), to equal gaps between its neighbours in a row or a column, and (when
  resizing) to the width or height of another shape. Thin guide lines, gap
  lengths and "same size" marks show what it snapped to. Hold **Alt** to move
  freely; the switch in the settings popover (⚙) turns snapping off
  (remembered in the browser).
- **Align** (Shift+A): layout with [elkjs](https://github.com/kieler/elkjs)
  (`layered`, top-down or left-right), uniform sizes, grid snap, orthogonal
  routes, room for edge labels, animated transition. **Auto** aligns after each
  new shape, arrow or label; one undo reverts the stroke and its layout.
- Labels: double-click (or double-tap) a shape or an arrow. Long labels wrap.
- Undo/redo, select, drag, delete. One gesture is one undo step.
- Save and open `*.sketchflow.json`; autosave in the browser (`localStorage`).
- Export: SVG, PNG, draw.io (`.drawio`), Mermaid (`.mmd`, or copy to clipboard).
- Works offline (service worker), no CDN.
- Light and dark themes (or follow the system), UI in English, German and
  Ukrainian. See [Languages and themes](#languages-and-themes).

## Run it

Requires Node.js 20 or newer.

```sh
npm ci           # install exact dependencies
npm run dev      # dev server: landing at http://localhost:5173/, editor at /app/
npm test         # unit tests (Vitest)
npm run build    # production build in dist/ (works from any sub-path)
npm run preview  # serve dist/ locally
```

Other scripts: `npm run check:dist` (verify the built site), `npm run og`
(regenerate `public/og.png`).

More: `npm run lint`, `npm run typecheck`, `npm run format`,
`npm run fixtures` (regenerate synthetic stroke fixtures).

## Keyboard shortcuts

| Action                     | Keys                                   |
| -------------------------- | -------------------------------------- |
| Undo                       | Ctrl+Z (Cmd+Z)                         |
| Redo                       | Ctrl+Shift+Z or Ctrl+Y                 |
| Align the whole diagram    | Shift+A                                |
| Format the raw strokes     | Shift+F                                |
| Delete the selection       | Delete or Backspace                    |
| Pencil / Select / Eraser   | P / V / E                              |
| Arrow / Text               | A / T                                  |
| Cancel the current gesture | Escape (also an arrow end drag)        |
| Move or resize freely      | Hold Alt (no alignment guides)         |
| Leave the shape tool       | Escape                                 |
| Clear the selection        | Escape (when nothing else is going on) |
| Save                       | Ctrl+S                                 |
| Open                       | Ctrl+O                                 |
| Edit a label               | Double-click or double-tap the element |
| Commit / new line / cancel | Enter / Shift+Enter / Escape           |
| Toggle the stroke recorder | Alt+R                                  |

Shortcuts use the physical key, so they also work on non-Latin layouts (for
example Ukrainian). They are off while you type a label.

## Formatting timing

The settings popover (⚙ in the toolbar) holds the formatting **timing**
settings. They are personal preferences in the browser, not part of the diagram.
(They are not layout spacing settings: those do not exist yet.)

- **Recognize after pause** (Instant mode): _At once_ (default), 0.5, 1, 2 or
  3 s. At once, each stroke is recognized as soon as you lift the pen. With a
  pause, strokes stay raw and pulse gently; once you have not drawn for that
  long, all raw strokes are formatted together with the same batch rules as
  Sketch mode (so a shape may take several strokes). A new stroke restarts the
  pause. Auto aligns afterwards only when it is on. Undo after the pause brings
  the raw strokes back (one step); each further undo removes one raw stroke.
  Undo also stops the pause: the strokes wait for the next stroke or Format.
- **Auto-align after pause**: 0.6 s (default), 1, 2, 3 or 5 s between the last
  change and the automatic layout when **Auto** is on.
- **Snap to alignment guides**: on or off.

The draw mode (Instant or Sketch) is remembered too. Switching to Instant with
raw strokes left keeps them raw and keeps **Format** in the toolbar until they
are formatted.

## Connection points

Each shape has four ports: `N` (top), `E` (right), `S` (bottom), `W` (left). They
are the midpoints of the shape's sides: the vertices of a diamond, the extreme
points of an ellipse, the midpoints of a parallelogram's edges (`E`/`W` on its
slanted sides), the top of a cylinder's top cap and the bottom of its bottom cap.
A bound arrow end always sits exactly on a port.

- **Snapping**: the shape is chosen by the usual rule (the arrow end is inside
  the shape or within 24 px of its outline). Then the port nearest to the end
  wins, unless the end is inside the shape: then the port facing the other end
  of the arrow wins (a stroke ending deep inside a shape means "this shape", not
  "this side").
- **Drawing**: an arrow between two shapes is drawn as an orthogonal route that
  leaves each port straight out for at least 16 px (straight when the ports face
  each other on one line). An arrow with a free end is a straight line.
- **Changing a port**: select the arrow with Select and drag an end handle to
  another port of the same shape, to another shape, or into empty space. Escape
  cancels the drag; the change is one undo step.
- **Locked and automatic ports**: a port is _locked_ when you chose it: you
  dragged an end onto it, or drew with the Arrow tool onto its dot. Ports picked
  by the Pencil (recognition) are _automatic_. **Align** keeps locked ports, so
  an arrow you attached to the bottom still leaves from the bottom (ELK routes
  around if that fights the direction). It re-picks automatic ports for the
  layout direction: bottom to top for top-down, right to left for left-right.
  Several arrows at one port meet at that point, as in draw.io.

## Languages and themes

- **Theme**: the toolbar button cycles **System → Light → Dark**. System follows
  `prefers-color-scheme`, also when it changes while the app is open. The
  choice is stored in `localStorage` (`sketchflow:theme`). A tiny inline script
  in each page's HTML applies it before the page renders, so it does not flash.
  The landing page and the editor share the theme and language choice.
- Colours are CSS variables (`--sf-*` in `src/ui/tokens.css`); the dark palette
  overrides them under `:root[data-theme='dark']`. A test checks WCAG AA
  contrast of the main pairs in both themes.
- **Exports stay light**: SVG, PNG and draw.io always use the light palette on
  white (`SVG_COLORS` in `src/export/svg.ts`), whatever the UI theme.
- **Language**: the toolbar select switches between English, Deutsch and
  Українська at once, without a reload. The first start uses the browser
  languages (`de-AT` → German, `uk-UA` → Ukrainian), else English. The choice is
  stored in `localStorage` (`sketchflow:language`).

### Add a language

1. Copy `src/ui/locales/en.ts` to `src/ui/locales/<code>.ts`, type it as
   `Dictionary` and translate every value. Keep `{placeholders}` as they are.
2. Register it in `src/ui/i18n.ts`: add the code to `LANGUAGES`, its native name
   to `LANGUAGE_NAMES` and the dictionary to `dictionaries`.
3. Run `npm test`: the parity tests fail on a missing, extra or empty key and on
   a changed placeholder.

## Architecture

```mermaid
flowchart LR
  input["input<br>pointer events → Stroke"] --> recognition["recognition<br>Recognizer → Recognition"]
  recognition --> model["model<br>Diagram, History, binding"]
  model --> render["render<br>SVG view, tween"]
  model --> layout["layout<br>elkjs (Web Worker)"]
  layout --> model
  model --> export["export<br>SVG, PNG, draw.io, Mermaid, JSON"]
  model --> storage["storage<br>autosave, files"]
  ui["ui<br>App, Toolbar, LabelEditor"] --> input
  ui --> model
```

| Module        | What it does                                                         |
| ------------- | -------------------------------------------------------------------- |
| `geometry`    | `Vec`, `Rect`, path helpers                                          |
| `input`       | pointer capture → `Stroke`                                           |
| `recognition` | `Recognizer` interface, heuristic recognizer, two-stroke arrows      |
| `model`       | immutable `Diagram`, pure edit ops, binding, labels, undo `History`  |
| `layout`      | `layoutDiagram(d)`: Diagram ⇄ ELK graph, node sizing, edge labels    |
| `render`      | React SVG components, label placement, layout animation              |
| `export`      | `toSvg`, `toPng`, `toDrawio`, `toMermaid`, `serialize`/`deserialize` |
| `storage`     | debounced `localStorage` autosave, file download / open              |
| `ui`          | App wiring, toolbar, gestures, shortcuts, i18n, theme                |
| `landing`     | the landing page (plain TS, no React or ELK), its strings and sample |

### Site layout

The build has two pages: the landing page at the site root (`index.html`,
`src/landing/`) and the editor at `app/` (`app/index.html`, `src/main.tsx`).

```text
dist/
  index.html            landing page (rendered in English at build time)
  app/index.html        editor
  assets/               hashed JS/CSS; ELK only for the editor
  sw.js                 service worker, scope = site root (both pages)
  manifest.webmanifest  installable app, start_url ./app/
  og.png, icons
```

- The landing page loads no React and no ELK. Its before/after picture is a
  sample diagram laid out by the editor's own `layoutDiagram` in Node at build
  time (`scripts/vite-plugin-landing.ts`), then drawn as inline SVG. The plugin
  also renders the English page into `index.html`; `src/landing/main.ts`
  re-renders it in the visitor's language.
- Landing strings live in `src/landing/locales/`; features and steps are data
  in `src/landing/content.ts`, so a new feature is one entry plus its strings.
- Both pages register the same `sw.js` with the site root as scope. Offline,
  a navigation falls back to the cached page of its own path.

Everything except `render` and `ui` is plain TypeScript without React and is
unit-tested in Node. The design and the module contracts are in
[`docs/superpowers/specs/2026-12-18-sketchflow-design.md`](docs/superpowers/specs/2026-12-18-sketchflow-design.md).

### Bent connectors

A stroke does not need a straight shaft to connect two shapes. The recognizer
reports an open stroke with a bent, curved or wobbly shaft as a `path`; the
editor then decides with the shapes on the canvas:

1. The start binds to shape A and the end to a different shape B (inside the
   shape or within 24 px of its outline): one edge A → B. The hand-drawn path
   is dropped; the edge runs port to port like any other. An end drawn inside a
   shape takes the port on the side where the stroke enters it.
2. A head at either end makes it an arrow pointing to that end; without a head
   it is a line, and a "V" drawn at one of its ends within 1.5 s adds the head.
   One clear barb counts as a head only in case 1.
3. Both ends on the same shape: no connector (no self-loops).
4. Not between two shapes: a nearly straight stroke stays a straight arrow or
   line; a bent one stays a free stroke, so a curved doodle never turns into a
   misleading straight arrow.

The head is found from the direction of the last part of the shaft (up to
60 px before the tip), so the shaft may bend right before it. Heads may be drawn
tip-first or barb-first, with uneven barbs, at either end. Scribbles, zig-zags,
waves, spirals and loops stay free strokes even when they touch shapes: the
shaft may turn at most 250° in total, with no corner sharper than 140°, at most
two bends of opposite direction ("Z", "S") and no self-crossing.

### Plug in a different recognizer

The app depends only on this interface (`src/recognition/types.ts`):

```ts
export interface Recognizer {
  recognize(stroke: Stroke): Recognition; // confidence in [0, 1]
}
```

Write your own (for example an ML model) and pass it to the app:

```tsx
// src/main.tsx
import { App } from './ui/App.tsx';
import { MyRecognizer } from './recognition/my.ts';

createRoot(root).render(<App recognizer={new MyRecognizer()} />);
```

Results below `MIN_CONFIDENCE` (0.6) count as `unknown` and become free
strokes. Run the fixture tests to compare accuracy with the heuristic.

### Record stroke fixtures

Open the app with `?record` in the URL (or press Alt+R). A panel appears: pick
the expected kind, draw some strokes, and download them as JSON. Put the file in
`tests/fixtures/strokes/`; `npm test` then checks the recognizer against your
real handwriting and prints per-kind accuracy.

### File formats

- `*.sketchflow.json`: `{ "format": "sketchflow", "version": 5, "diagram": … }`.
  Version 2 adds free text (`diagram.texts`) and an optional `style` per
  element (`stroke`, `fill`, `text` as `#rrggbb`; no value means Auto). Version 3
  adds connection points: an arrow end bound to a shape has `port` (`N`, `E`,
  `S` or `W`, required) and may have `portLocked: true`. Version 1 and 2 files
  still open: each bound end gets the port the snapping rule picks from its
  stored point, and an old layout route that does not run port to port is
  dropped (press Align again). Version 4 adds opacity: a colour may also be
  `#rrggbbaa` (lower case; a fully opaque colour is always `#rrggbb`). Files of
  versions 1 to 3 open with their colours as they are; older apps refuse
  version 4 files. Version 5 adds raw strokes: a free stroke may have
  `pending: true` (it waits for Format; its `points` are the raw pointer
  samples, and the key order of `freeStrokes` is the drawing order). Older
  files open unchanged. Opening validates every field; an arrow end bound
  to a missing shape is unbound instead of failing.
- SVG and PNG: explicit colours as set; Auto colours use the light palette. A
  semi-transparent colour is `#rrggbb` plus `fill-opacity`/`stroke-opacity`, and
  arrowheads match their arrow's colour and opacity.
- draw.io: uncompressed XML. Arrow ends are pinned to their ports
  (`exitX`/`exitY`, `entryX`/`entryY` with `exitPerimeter=0`/`entryPerimeter=0`);
  arrows between two shapes are orthogonal and keep their bends. Free strokes become unconnected curved lines; free text becomes text
  cells. New shapes use native draw.io styles (`rounded=1;arcSize=50`,
  `shape=parallelogram`, `shape=cylinder3`); colours map to `strokeColor`,
  `fillColor` and `fontColor`, opacity to `strokeOpacity`, `fillOpacity` and
  `textOpacity` (0–100).
- Mermaid: `flowchart TD`/`LR`; ellipses become stadium nodes `(["…"])`,
  rounded rectangles `("…")`, parallelograms `[/"…"/]` and cylinders `[("…")]`.
  Colours become `style` and `linkStyle` lines; opacity becomes
  `stroke-opacity`/`fill-opacity` (Mermaid rejects `rgba(…)`), text colour
  stays `#rrggbbaa`. Arrows not connected at both
  ends, free strokes and free text are skipped, with a `%%` comment. Mermaid
  cannot express connection points; it picks its own.

## Limitations

- No handwriting recognition: type labels.
- ELK minimizes edge crossings but cannot always avoid them.
- No self-loops, groups or zoom/pan yet.
- Four connection points per shape only (no custom points). Arrows that share a
  port share its first segment; two parallel arrows between the same ports
  overlap.
- Only rectangles, ellipses and diamonds are recognized from strokes; take the
  other shapes from the library.
- A bent connector is kept only between two shapes, and it is redrawn port to
  port (the hand-drawn route is not kept). A head at both ends, a spiral or a
  loop in the shaft, or more than two opposite bends make the stroke a free
  stroke. A small "L" (both legs under ~120 px) reads as a big arrowhead; between
  two shapes it still becomes a line.
- Format joins a shape from 2 to 4 strokes only when their ends meet (within
  28 px) and the strokes close the outline; a shape drawn with overlapping or
  scribbled strokes stays free strokes. A lone head joins the nearest headless
  line of the batch whose end is within 30 px of its tip.
- Text width in the browser is measured; elsewhere (tests) it is estimated, so
  exported files may wrap labels a little differently in other tools.
- PNG export renders through the browser; fonts follow the system font.
- Alignment guides use bounding boxes (the top of an ellipse is the top of its
  box). Free strokes move with a selection but are not snap targets; there is
  no grid snapping by hand.

## Українською

SketchFlow — редактор схем у браузері: малюєте від руки прямокутники, кола,
ромби і стрілки (миттєво або в режимі **«Ескіз»**: спершу малюєте всю схему,
потім **«Форматувати»** розпізнає все разом, зокрема фігури з кількох штрихів),
а кнопка **«Вирівняти»** перекладає всю схему: однакові
розміри, сітка, охайні ортогональні стрілки, плавна анімація. Підпис додає
подвійний клік. Панель інструментів (олівець, виділення, гумка, стрілка,
текст), бібліотека фігур (зокрема заокруглений блок, паралелограм і циліндр) та
кольори ліній, заливки й тексту. Кожна фігура має чотири фіксовані точки
зʼєднання (зверху, справа, знизу, зліва): стрілки до них прилипають і
лишаються на них. Розумні напрямні допомагають вирівняти фігури вручну: фігура
прилипає до країв і центрів інших, до рівних відступів і однакових розмірів (Alt
вимикає прилипання). Є збереження у файл, автозбереження в браузері, експорт у SVG,
PNG, draw.io і Mermaid, робота офлайн. Світла і темна теми (або як у системі),
інтерфейс англійською, німецькою та українською.

Сайт: [byht1.github.io/SketchFlow](https://byht1.github.io/SketchFlow/),
редактор — [byht1.github.io/SketchFlow/app/](https://byht1.github.io/SketchFlow/app/).

Запуск: `npm ci`, потім `npm run dev` (лендінг на `/`, редактор на `/app/`).
Тести: `npm test`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
