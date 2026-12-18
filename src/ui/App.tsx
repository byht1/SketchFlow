import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { Rect, Vec } from '../geometry/types.ts';
import type { Stroke } from '../input/types.ts';
import { clearDiagram, isDiagramEmpty, pendingStrokes } from '../model/diagram.ts';
import { deleteElements } from '../model/edit.ts';
import { addFreeText, createFreeText, freeTextBox } from '../model/freeText.ts';
import { canRedo, canUndo, redo, setSettings, undo } from '../model/history.ts';
import { labelOfElement, normalizeLabel } from '../model/label.ts';
import {
  emptySelection,
  isSelectionEmpty,
  selectOnly,
  selectionAfterClick,
} from '../model/selection.ts';
import type { ElementIds, ElementRef } from '../model/selection.ts';
import { AUTO, MIXED, setStyle, styleSummary } from '../model/style.ts';
import type { StyleProp } from '../model/style.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import type { Diagram } from '../model/types.ts';
import { deserialize, FILE_EXTENSION, serialize } from '../export/json.ts';
import { toDrawio } from '../export/drawio.ts';
import { toMermaid } from '../export/mermaid.ts';
import { toPng } from '../export/png.ts';
import { toSvg } from '../export/svg.ts';
import { layoutDiagram } from '../layout/index.ts';
import { HeuristicRecognizer } from '../recognition/heuristic.ts';
import { labelOf } from '../recognition/label.ts';
import { becomesElement } from './commitStroke.ts';
import type { RecognitionLabel, Recognizer } from '../recognition/types.ts';
import { DiagramDefs, DiagramView } from '../render/DiagramView.tsx';
import { GuidesOverlay } from '../render/GuidesOverlay.tsx';
import { edgeLabelBox, edgeLabelCenter } from '../render/labels.ts';
import { SelectionOverlay } from '../render/SelectionOverlay.tsx';
import { DotGrid, Ghosts, LiveStroke } from '../render/StrokeLayers.tsx';
import type { Ghost } from '../render/StrokeLayers.tsx';
import { ToolOverlay } from '../render/ToolOverlay.tsx';
import { animatedFrame } from '../render/tween.ts';
import { useDiagramTween } from '../render/useDiagramTween.ts';
import {
  applyAutoEdit,
  applyEdit,
  applyFormat,
  applyLabel,
  applyLayout,
  applyPendingStroke,
  applyStroke,
  createEditorState,
  replaceDiagram,
  travel,
} from './editorState.ts';
import type { EditorState } from './editorState.ts';
import { dragTargets, hitTest, isDoubleTap, labelTargetAt, pendingArrowEnds } from './gesture.ts';
import type { Tap } from './gesture.ts';
import { useT } from './i18nContext.ts';
import { I18nProvider } from './I18nProvider.tsx';
import { errorText, openErrorNotice } from './notice.ts';
import type { Notice } from './notice.ts';
import { hasNodes, layoutOutcome } from './layoutRun.ts';
import { useFormatPreferences } from './formatPreferences.ts';
import { idleTimer, isDue, msUntilDue, pendingTimerReducer, strokeRoute } from './pendingTimer.ts';
import type { DrawMode, PendingTimer, PendingTimerEvent } from './pendingTimer.ts';
import { LabelEditor } from './LabelEditor.tsx';
import { RecordPanel } from './RecordPanel.tsx';
import { buildFixture, downloadFixture, isRecordShortcut, recordModeFromUrl } from './record.ts';
import { isEditableTarget, isFileShortcut, shortcutFor } from './shortcuts.ts';
import { StylePanel } from './StylePanel.tsx';
import {
  endSession,
  openSession,
  presetColor,
  previewPatch,
  sessionColor,
  updateDraft,
} from './colorSession.ts';
import type { ColorSession } from './colorSession.ts';
import type { CloseHow } from './ColorPopover.tsx';
import { PICKER_START } from './palette.ts';
import { useMyColors } from './useMyColors.ts';
import { Toolbar } from './Toolbar.tsx';
import type { ExportKind } from './Toolbar.tsx';
import {
  classifyToolPress,
  cursorFor,
  endHandlesEdge,
  moveSelection,
  rectFrom,
  resizableNode,
} from './toolGestures.ts';
import type { PressTarget } from './toolGestures.ts';
import { ToolPanel } from './ToolPanel.tsx';
import {
  gestureGhost,
  gestureGuides,
  gesturePortSnap,
  gestureResult,
  gestureSelection,
  gestureView,
  snapGesture,
} from './toolPreview.ts';
import { portHints, snapAt } from '../render/portHints.ts';
import { findBindTarget } from '../model/binding.ts';
import type { Gesture } from './toolPreview.ts';
import {
  afterPlace,
  applyEscape,
  chooseTool,
  escapeStep,
  initialToolState,
  toolForKey,
} from './tools.ts';
import type { Tool, ToolState } from './tools.ts';
import { useCanvasGestures } from './useCanvasGestures.ts';
import { THEME_COLORS } from './theme.ts';
import { useSnapPreference } from './snapPreference.ts';
import { useTheme } from './useTheme.ts';
import {
  browserStorage,
  createAutosaver,
  downloadBlob,
  downloadText,
  fileName,
  loadAutosave,
  pickFile,
  readFileText,
} from '../storage/index.ts';

const defaultRecognizer: Recognizer = new HeuristicRecognizer();

/** What the label field edits: an element's label, or a new free text at a point. */
type EditTarget = { kind: 'element'; ref: ElementRef } | { kind: 'new-text'; at: Vec };

interface EditorView {
  key: string;
  rect: Rect;
  initial: string;
  multiline: boolean;
  isText: boolean;
}

const NEW_TEXT_SIZE = { width: 160, height: 28 };

/** Field placement: over the node, around the free text, or centered on the edge label. */
function labelEditorView(d: Diagram, target: EditTarget): EditorView | null {
  if (target.kind === 'new-text') {
    const { width, height } = NEW_TEXT_SIZE;
    const { x, y } = target.at;
    return {
      key: `new:${x},${y}`,
      rect: { x: x - width / 2, y: y - height / 2, width, height },
      initial: '',
      multiline: true,
      isText: true,
    };
  }
  const { ref } = target;
  const initial = labelOfElement(d, ref);
  if (initial === null) return null;
  const key = `${ref.type}:${ref.id}`;
  if (ref.type === 'node')
    return { key, rect: d.nodes[ref.id]!.bounds, initial, multiline: true, isText: false };
  if (ref.type === 'text') {
    const text = d.texts[ref.id]!;
    const b = freeTextBox(text);
    const width = Math.max(NEW_TEXT_SIZE.width, b.width + 24);
    const height = Math.max(NEW_TEXT_SIZE.height, b.height + 10);
    const c = text.position;
    return {
      key,
      rect: { x: c.x - width / 2, y: c.y - height / 2, width, height },
      initial,
      multiline: true,
      isText: true,
    };
  }
  const edge = d.edges[ref.id]!;
  const center = edgeLabelBox(d, edge)?.center ?? edgeLabelCenter(d, edge);
  const width = Math.max(160, (edgeLabelBox(d, edge)?.width ?? 0) + 24);
  const height = 28;
  return {
    key,
    rect: { x: center.x - width / 2, y: center.y - height / 2, width, height },
    initial,
    multiline: false,
    isText: false,
  };
}

/** The shape library starts open on wide screens and closed on phones. */
const wideScreen = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(min-width: 700px)').matches;

/** Default cursor of a tool before the pointer hovers anything. */
const toolCursor = (tool: Tool): string =>
  tool.kind === 'text' ? 'text' : tool.kind === 'select' ? 'default' : 'crosshair';

interface AppProps {
  /** Injectable so another engine (e.g. an ML model) can replace the heuristic one. */
  recognizer?: Recognizer;
}

/** The whole app: UI language provider around the editor. */
export function App(props: AppProps) {
  return (
    <I18nProvider>
      <Editor {...props} />
    </I18nProvider>
  );
}

function Editor({ recognizer = defaultRecognizer }: AppProps) {
  const t = useT();
  const theme = useTheme();
  const myColors = useMyColors();
  // The open colour picker: its draft is previewed on `shown`, history is untouched until it closes.
  const [colorSession, setColorSession] = useState<ColorSession | null>(null);
  // Restore the autosaved diagram (a corrupted one is ignored: start empty).
  const [editor, setEditor] = useState<EditorState>(() =>
    createEditorState(loadAutosave(browserStorage()) ?? undefined),
  );
  const [tools, setTools] = useState<ToolState>(initialToolState);
  const [libraryOpen, setLibraryOpen] = useState(wideScreen);
  // The tool gesture in progress (move, resize, marquee, eraser, arrow, placement).
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [cursor, setCursor] = useState('crosshair');
  const [live, setLive] = useState<Vec[] | null>(null);
  // Pointer position while hovering with the Arrow tool (for the port dots).
  const [hover, setHover] = useState<Vec | null>(null);
  const hoverRef = useRef<Vec | null>(null);
  useLayoutEffect(() => {
    hoverRef.current = hover;
  });
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  // The label (or free text) being edited.
  const [editing, setEditing] = useState<EditTarget | null>(null);
  // Last touch/pen tap, for double-tap detection.
  const lastTap = useRef<Tap | null>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Latest state for pointer callbacks that must read it synchronously.
  const editorRef = useRef(editor);
  const toolsRef = useRef(tools);
  useLayoutEffect(() => {
    editorRef.current = editor;
    toolsRef.current = tools;
  });
  // The gesture in progress; set synchronously so release never misses it. Null
  // also when Escape cancelled it: later moves and the release are ignored.
  const gestureRef = useRef<Gesture | null>(null);
  // Escape cancelled a library drag that is still held: ignore it until release.
  const dropCancelled = useRef(false);
  // Smart alignment guides: the stored preference; Alt held turns them off for now.
  const [snapOn, toggleSnap] = useSnapPreference();
  const snapOnRef = useRef(snapOn);
  useLayoutEffect(() => {
    snapOnRef.current = snapOn;
  });
  // Draw mode and formatting delays (personal preferences, not in the diagram).
  const prefs = useFormatPreferences();
  const prefsRef = useRef(prefs);
  useLayoutEffect(() => {
    prefsRef.current = prefs;
  });
  const altRef = useRef(false);
  // Repeats the latest drag move, so pressing or releasing Alt re-snaps at once.
  const resnap = useRef<(() => void) | null>(null);
  // A pencil stroke is in progress.
  const drawingRef = useRef(false);
  // Save/Open for the keyboard handler (set after render, see below).
  const fileActions = useRef<{ save: () => void; open: () => Promise<void> }>({
    save: () => {},
    open: async () => {},
  });

  const { tween, now, start: startTween, finish: finishTween } = useDiagramTween();
  // Number of layouts in flight (busy state).
  const [layoutsRunning, setLayoutsRunning] = useState(0);
  // The latest error or confirmation shown in the toolbar.
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (notice?.kind !== 'info') return;
    const timer = setTimeout(() => setNotice((n) => (n === notice ? null : n)), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (autoTimer.current) clearTimeout(autoTimer.current);
    },
    [],
  );

  // Panels sit below the toolbar, which wraps to more rows on narrow screens.
  useLayoutEffect(() => {
    const app = appRef.current;
    const bar = app?.querySelector('.sf-toolbar');
    if (!app || !bar || typeof ResizeObserver === 'undefined') return;
    const update = () =>
      app.style.setProperty('--sf-top', `${Math.ceil(bar.getBoundingClientRect().bottom)}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  // Dev "record stroke" mode: `?record` in the URL or Alt+R (see record.ts).
  const [recording, setRecording] = useState(() => recordModeFromUrl(window.location.search));
  const [recordKind, setRecordKind] = useState<RecognitionLabel>('rectangle');
  const [recorded, setRecorded] = useState<Partial<Record<RecognitionLabel, Stroke[]>>>({});
  const [lastResult, setLastResult] = useState<{
    label: RecognitionLabel;
    confidence: number;
  } | null>(null);

  // Undo/redo are ignored mid-gesture: the preview belongs to the current present.
  // Undo/redo also forget a pending pause: Ctrl+Z after formatting keeps the raw sketch.
  const cancelPause = useRef(() => {});
  const doUndo = useCallback(() => {
    if (gestureRef.current !== null) return;
    cancelPause.current();
    setEditor((s) => travel(s, undo));
  }, []);
  const doRedo = useCallback(() => {
    if (gestureRef.current !== null) return;
    cancelPause.current();
    setEditor((s) => travel(s, redo));
  }, []);

  const showGesture = useCallback((g: Gesture | null) => {
    gestureRef.current = g;
    setGesture(g);
    if (g === null) resnap.current = null;
  }, []);

  // Alt, from keys and from every pointer event (also library drags), toggles snapping.
  useEffect(() => {
    const track = (e: KeyboardEvent | PointerEvent) => {
      if (altRef.current === e.altKey) return;
      altRef.current = e.altKey;
      if (gestureRef.current !== null) resnap.current?.();
    };
    const onKey = (e: KeyboardEvent) => {
      // Mid-gesture Alt only toggles snapping (no browser menu on release).
      if (e.key === 'Alt' && gestureRef.current !== null) e.preventDefault();
      track(e);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('pointerdown', track, true);
    window.addEventListener('pointermove', track, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('pointerdown', track, true);
      window.removeEventListener('pointermove', track, true);
    };
  }, []);

  const cancelGesture = useCallback(() => {
    if (gestureRef.current?.kind === 'drop') dropCancelled.current = true;
    showGesture(null);
    setCursor(toolCursor(toolsRef.current.tool));
  }, [showGesture]);

  /**
   * Lay out `started` with ELK. The result becomes one history entry (undo reverts
   * the whole layout) and the view tweens to it; a result for a diagram that has
   * changed meanwhile, or that arrives mid-stroke/gesture, is dropped. An automatic
   * layout (`auto`) folds into the entry of the edit that triggered it.
   */
  const runLayout = useCallback(
    (started: Diagram, auto = false) => {
      if (!hasNodes(started)) return;
      finishTween();
      setNotice((n) => (n?.key === 'layoutError' ? null : n));
      setLayoutsRunning((n) => n + 1);
      layoutDiagram(started)
        .then((result) => {
          const current = editorRef.current.history.present;
          const outcome = layoutOutcome(
            started,
            current,
            result,
            drawingRef.current || gestureRef.current !== null,
          );
          if (outcome !== 'apply') return;
          setEditor((s) => applyLayout(s, started, result, auto));
          startTween(started, result);
        })
        .catch((err: unknown) => {
          console.error('Layout failed', err);
          setNotice({ kind: 'error', key: 'layoutError', detail: errorText(err) });
        })
        .finally(() => setLayoutsRunning((n) => n - 1));
    },
    [finishTween, startTween],
  );

  const align = useCallback(() => {
    if (gestureRef.current !== null) return;
    runLayout(editorRef.current.history.present);
  }, [runLayout]);

  /**
   * Change settings without a history entry (see setSettings), then re-align if
   * asked and there is something to lay out.
   */
  const changeSettings = (patch: Partial<Diagram['settings']>, relayout: boolean) => {
    const before = editorRef.current;
    const history = setSettings(before.history, patch);
    if (history === before.history) return;
    const next = { ...before, history };
    editorRef.current = next; // the layout below must start from the new present
    setEditor((s) => (s === before ? next : { ...s, history: setSettings(s.history, patch) }));
    if (relayout) runLayout(history.present);
  };

  /** Auto mode: align once the user pauses; retry later while they still draw or drag. */
  const scheduleAutoLayout = () => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    const fire = () => {
      const present = editorRef.current.history.present;
      if (!present.settings.autoLayout) return;
      if (drawingRef.current || gestureRef.current !== null) {
        autoTimer.current = setTimeout(fire, prefsRef.current.autoLayoutDelay);
        return;
      }
      autoTimer.current = null;
      runLayout(present, true);
    };
    autoTimer.current = setTimeout(fire, prefsRef.current.autoLayoutDelay);
  };

  // --- Pending strokes: Sketch mode and the recognition delay ----------------------

  const pendingTimer = useRef<PendingTimer>(idleTimer);
  const pendingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Pending strokes wait for the pause (a subtle pulse shows it).
  const [waiting, setWaiting] = useState(false);
  useEffect(
    () => () => {
      if (pendingTimeout.current) clearTimeout(pendingTimeout.current);
    },
    [],
  );

  /**
   * Format all pending strokes as one history entry. With `align`, the layout that
   * follows folds into it (Sketch mode's Format); else Auto mode aligns as usual.
   */
  const formatNow = (align: boolean) => {
    dispatchTimer({ type: 'cancel' });
    if (gestureRef.current !== null || drawingRef.current) return;
    const before = editorRef.current;
    const { state, units } = applyFormat(before, recognizer);
    if (state === before) return;
    finishTween();
    editorRef.current = state;
    setEditor((s) => (s === before ? state : s));
    const raw = before.history.present.freeStrokes;
    const formed = units
      .filter((u) => u.created.type !== 'free')
      .flatMap((u) => u.strokeIds.map((id) => ({ id, points: raw[id]?.points ?? [] })));
    if (formed.length > 0) setGhosts((g) => [...g, ...formed]);
    if (align) runLayout(state.history.present, true);
    else if (state.history.present.settings.autoLayout && formed.length > 0) scheduleAutoLayout();
  };

  /** The pause timer: update its state and (re)arm the browser timeout. */
  const dispatchTimer = (event: PendingTimerEvent) => {
    const next = pendingTimerReducer(pendingTimer.current, event);
    pendingTimer.current = next;
    if (pendingTimeout.current) clearTimeout(pendingTimeout.current);
    pendingTimeout.current = null;
    setWaiting(next.deadline !== null);
    const wait = msUntilDue(next, Date.now());
    if (wait === null) return;
    const check = () => {
      pendingTimeout.current = null;
      const busy = drawingRef.current || gestureRef.current !== null;
      if (isDue(pendingTimer.current, Date.now(), busy)) {
        formatTimed.current();
        return;
      }
      // Mid-drag (or early): look again shortly.
      if (pendingTimer.current.deadline !== null) pendingTimeout.current = setTimeout(check, 250);
    };
    pendingTimeout.current = setTimeout(check, wait);
  };
  // The timer runs the latest closure (it reads refs, but stay on the safe side).
  const formatTimed = useRef(() => {});
  const formatKey = useRef(() => {});
  useLayoutEffect(() => {
    formatTimed.current = () => formatNow(false);
    formatKey.current = () => formatNow(true);
    cancelPause.current = () => dispatchTimer({ type: 'cancel' });
  });

  const changeMode = (mode: DrawMode) => {
    if (mode === prefsRef.current.mode) return;
    dispatchTimer({ type: 'cancel' });
    prefs.setMode(mode);
  };

  const selectTool = useCallback((tool: Tool) => {
    setTools((s) => chooseTool(s, tool));
    setCursor(toolCursor(tool));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isRecordShortcut(e)) {
        e.preventDefault();
        setRecording((r) => !r);
        return;
      }
      const action = shortcutFor(e);
      if (isEditableTarget(e.target instanceof HTMLElement ? e.target : null)) {
        // While typing only the browser's own Save/Open dialogs are blocked.
        if (isFileShortcut(action)) e.preventDefault();
        return;
      }
      const toolKey = toolForKey(e);
      if (toolKey) {
        e.preventDefault();
        if (gestureRef.current === null && !drawingRef.current) selectTool({ kind: toolKey });
        return;
      }
      if (!action) return;
      e.preventDefault();
      // Mid-gesture only Escape acts: it cancels the gesture (nothing changes).
      if (gestureRef.current !== null) {
        if (action === 'escape') cancelGesture();
        return;
      }
      switch (action) {
        case 'undo':
          doUndo();
          break;
        case 'redo':
          doRedo();
          break;
        case 'delete':
          setEditor((s) =>
            isSelectionEmpty(s.selection)
              ? s
              : applyEdit(s, deleteElements(s.history.present, s.selection)),
          );
          break;
        case 'escape': {
          const step = escapeStep(toolsRef.current, {
            gestureActive: false,
            selectionEmpty: isSelectionEmpty(editorRef.current.selection),
          });
          if (step === 'leave-shape-tool') {
            const next = applyEscape(toolsRef.current, step);
            setTools(next);
            setCursor(toolCursor(next.tool));
          }
          if (step === 'clear-selection')
            setEditor((s) =>
              isSelectionEmpty(s.selection) ? s : { ...s, selection: emptySelection },
            );
          break;
        }
        case 'align':
          align();
          break;
        case 'format':
          formatKey.current();
          break;
        case 'save':
          fileActions.current.save();
          break;
        case 'open':
          void fileActions.current.open();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doUndo, doRedo, cancelGesture, align, selectTool]);

  const onStroke = (stroke: Stroke) => {
    const route = strokeRoute(prefsRef.current.mode, prefsRef.current.recognizeDelay);
    if (route !== 'recognize') {
      // Kept raw until Format or the pause (one history entry per stroke).
      setEditor((s) => applyPendingStroke(s, stroke));
      if (route === 'pending-timed')
        dispatchTimer({
          type: 'stroke-end',
          now: Date.now(),
          delayMs: prefsRef.current.recognizeDelay,
        });
      if (recording) {
        const recognition = recognizer.recognize(stroke);
        setRecorded((r) => ({ ...r, [recordKind]: [...(r[recordKind] ?? []), stroke] }));
        setLastResult({ label: labelOf(recognition), confidence: recognition.confidence });
      }
      return;
    }
    const recognition = recognizer.recognize(stroke);
    const label = labelOf(recognition);
    // A bent connector becomes an element only between two nodes (see resolvePath).
    const recognized = becomesElement(editorRef.current.history.present, recognition);
    // One recognized stroke (incl. a two-stroke arrow conversion) = one history entry.
    setEditor((s) => applyStroke(s, stroke, recognition));
    if (recognized) {
      setGhosts((g) => [...g, { id: stroke.id, points: stroke.points }]);
      if (editorRef.current.history.present.settings.autoLayout) scheduleAutoLayout();
    }
    if (recording) {
      setRecorded((r) => ({ ...r, [recordKind]: [...(r[recordKind] ?? []), stroke] }));
      setLastResult({ label, confidence: recognition.confidence });
    }
  };

  /** Open the label field on the element at `p`; with `newText`, a new free text on empty canvas. */
  const startEditing = (p: Vec, newText = false) => {
    if (gestureRef.current !== null) return;
    finishTween();
    const ref = labelTargetAt(editorRef.current.history.present, p);
    if (!ref) {
      if (newText) {
        setEditor((s) => ({ ...s, selection: emptySelection }));
        setEditing({ kind: 'new-text', at: p });
      }
      return;
    }
    setEditor((s) => ({ ...s, selection: selectOnly(ref) }));
    setEditing({ kind: 'element', ref });
  };

  const commitLabel = (target: EditTarget, text: string) => {
    setEditing(null);
    const before = editorRef.current;
    let next: EditorState;
    if (target.kind === 'new-text') {
      const value = normalizeLabel(text, true);
      if (value === '') return;
      const created = createFreeText(target.at, value);
      next = applyEdit(before, addFreeText(before.history.present, created));
      next = { ...next, selection: selectOnly({ type: 'text', id: created.id }) };
    } else {
      next = applyLabel(before, target.ref, text);
    }
    if (next === before) return;
    editorRef.current = next;
    setEditor((s) => (s === before ? next : s));
    // Labels change node widths: re-align in Auto mode (free text is not laid out).
    const relayout = target.kind === 'element' && target.ref.type !== 'text';
    if (relayout && next.history.present.settings.autoLayout) scheduleAutoLayout();
  };

  const onDoubleClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    const kind = toolsRef.current.tool.kind;
    if (kind !== 'pencil' && kind !== 'select') return;
    const r = e.currentTarget.getBoundingClientRect();
    startEditing({ x: e.clientX - r.left, y: e.clientY - r.top });
  };

  const pressTarget = (p: Vec, time: number): PressTarget => {
    // A new press ends a running layout animation, so hit tests match what is shown.
    finishTween();
    const s = editorRef.current;
    return classifyToolPress(
      s.history.present,
      toolsRef.current.tool,
      s.selection,
      p,
      pendingArrowEnds(s.commit, time),
    );
  };

  /**
   * Commit a finished gesture as one history entry. A new node or edge re-aligns
   * in Auto mode; a placed shape hands over to Select unless Shift is held.
   */
  const finishGesture = (g: Gesture, shift: boolean) => {
    const before = editorRef.current;
    const r = gestureResult(before.history.present, g);
    let next = r.created ? applyAutoEdit(before, r.diagram) : applyEdit(before, r.diagram);
    if (r.selection) next = { ...next, selection: r.selection };
    if (next !== before) {
      editorRef.current = next;
      setEditor((s) => (s === before ? next : s));
    }
    if (r.created && next.history.present.settings.autoLayout) scheduleAutoLayout();
    if (g.kind === 'place') {
      const tools2 = afterPlace(toolsRef.current, shift);
      setTools(tools2);
      setCursor(toolCursor(tools2.tool));
    }
  };

  /** Selection click and double-tap (Pencil and Select). */
  const clickSelect = (p: Vec, shift: boolean, pointerType: string, time: number) => {
    setEditor((s) => ({
      ...s,
      selection: selectionAfterClick(s.selection, hitTest(s.history.present, p), shift),
    }));
    // Mouse double-clicks arrive as `dblclick`; touch and pen use a double-tap.
    if (pointerType === 'mouse') return;
    const tap = { p, time };
    if (isDoubleTap(lastTap.current, tap)) {
      lastTap.current = null;
      startEditing(p);
    } else lastTap.current = tap;
  };

  /** `g` snapped to the alignment guides, unless they are off or Alt is held. */
  const snapped = (g: Gesture): Gesture =>
    snapGesture(editorRef.current.history.present, g, {
      enabled: snapOnRef.current && !altRef.current,
    });

  /** `g` updated with the pointer at `p` (offset from the press point `start`), snapped. */
  const advance = (g: Gesture, start: Vec, p: Vec, shift: boolean): Gesture =>
    snapped(follow(g, start, p, shift));

  /** `g` updated with the pointer at `p` (offset from the press point `start`). */
  const follow = (g: Gesture, start: Vec, p: Vec, shift: boolean): Gesture => {
    const dx = p.x - start.x;
    const dy = p.y - start.y;
    switch (g.kind) {
      case 'move':
        return { ...g, dx, dy };
      case 'resize':
        return { ...g, dx, dy, keepAspect: shift };
      case 'marquee':
        return { ...g, end: p };
      case 'place':
        return { ...g, start, end: p };
      case 'erase':
        return { ...g, path: [...g.path, p] };
      case 'arrow':
        return { ...g, to: p, directed: !shift };
      case 'edge-end':
        return { ...g, to: p };
      case 'drop':
        return g;
    }
  };

  const handlers = useCanvasGestures({
    classifyPress: pressTarget,
    onStrokeChange: (points) => {
      // A new stroke restarts the pause before recognition.
      if (points !== null && !drawingRef.current && pendingTimer.current.deadline !== null)
        dispatchTimer({ type: 'stroke-start' });
      drawingRef.current = points !== null;
      setLive(points);
    },
    onStroke,
    onClick: (p, shift, info, target) => {
      switch (target.kind) {
        case 'draw':
        case 'drag':
        case 'move':
        case 'edge-end':
        case 'marquee':
          clickSelect(p, shift, info.pointerType, info.time);
          break;
        case 'erase':
          finishGesture({ kind: 'erase', path: [p] }, shift);
          break;
        case 'place':
          finishGesture(snapped({ kind: 'place', shape: target.shape, start: p, end: p }), shift);
          break;
        case 'text':
          startEditing(p, true);
          break;
        default:
          break;
      }
    },
    onDragStart: (target, start, shift) => {
      const s = editorRef.current;
      const select = (sel: ElementIds) => {
        if (sel !== s.selection) setEditor((e) => ({ ...e, selection: sel }));
      };
      switch (target.kind) {
        case 'drag': {
          const targets = dragTargets(s.selection, target.nodeId);
          if (targets !== s.selection) select(selectOnly({ type: 'node', id: target.nodeId }));
          showGesture({ kind: 'move', targets, dx: 0, dy: 0 });
          setCursor('grabbing');
          break;
        }
        case 'move': {
          const targets = moveSelection(s.selection, target.hit, shift);
          select(targets);
          showGesture({ kind: 'move', targets, dx: 0, dy: 0 });
          setCursor('grabbing');
          break;
        }
        case 'resize':
          showGesture({
            kind: 'resize',
            nodeId: target.nodeId,
            handle: target.handle,
            dx: 0,
            dy: 0,
            keepAspect: shift,
          });
          break;
        case 'edge-end':
          showGesture({ kind: 'edge-end', edgeId: target.edgeId, end: target.end, to: start });
          break;
        case 'marquee':
          showGesture({ kind: 'marquee', base: s.selection, start, end: start, shift });
          break;
        case 'erase':
          showGesture({ kind: 'erase', path: [start] });
          break;
        case 'arrow':
          showGesture({ kind: 'arrow', from: start, to: start, directed: !shift });
          break;
        case 'place':
          showGesture({ kind: 'place', shape: target.shape, start, end: start });
          break;
        default:
          break;
      }
    },
    onDragMove: (_target, start, p, shift) => {
      const g = gestureRef.current;
      if (!g || g.kind === 'drop') return;
      showGesture(advance(g, start, p, shift));
      resnap.current = () => {
        const now = gestureRef.current;
        if (now && now.kind !== 'drop') showGesture(advance(now, start, p, shift));
      };
    },
    // The whole gesture is one history entry, pushed on release.
    onDragEnd: (target, start, p, shift) => {
      const g = gestureRef.current;
      if (!g || g.kind === 'drop') return; // cancelled by Escape
      showGesture(null);
      setCursor(cursorFor(target));
      finishGesture(advance(g, start, p, shift), shift);
    },
    onDragCancel: cancelGesture,
    onHover: (p) => {
      // The Arrow tool shows the connection points near the pointer before a press.
      if (toolsRef.current.tool.kind === 'arrow') setHover(p);
      else if (hoverRef.current) setHover(null);
      const s = editorRef.current;
      const target = classifyToolPress(s.history.present, toolsRef.current.tool, s.selection, p);
      setCursor(cursorFor(target));
    },
  });

  // --- Shape library drag ----------------------------------------------------------

  /** Canvas point under client (x, y), or null when a panel (or nothing) is there. */
  const canvasPointAt = (x: number, y: number): Vec | null => {
    const svg = svgRef.current;
    const el =
      typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
    if (!svg || !el || !svg.contains(el)) return null;
    const r = svg.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  };

  const onDragShape = (shape: ShapeKind, x: number, y: number) => {
    if (dropCancelled.current || drawingRef.current) return;
    const g = gestureRef.current;
    if (g && g.kind !== 'drop') return;
    if (!g) finishTween();
    showGesture(snapped({ kind: 'drop', shape, center: canvasPointAt(x, y) }));
    resnap.current = () => {
      if (gestureRef.current?.kind === 'drop')
        showGesture(snapped({ kind: 'drop', shape, center: canvasPointAt(x, y) }));
    };
  };

  const onDropShape = (shape: ShapeKind, x: number, y: number) => {
    const g = gestureRef.current;
    const cancelled = dropCancelled.current;
    dropCancelled.current = false;
    if (cancelled || g?.kind !== 'drop') return;
    showGesture(null);
    finishGesture(snapped({ kind: 'drop', shape, center: canvasPointAt(x, y) }), false);
  };

  const onCancelDrag = () => {
    dropCancelled.current = false;
    if (gestureRef.current?.kind === 'drop') showGesture(null);
  };

  const removeGhost = useCallback((id: string) => {
    setGhosts((g) => g.filter((x) => x.id !== id));
  }, []);

  // --- Files, export, autosave ---------------------------------------------------

  const [autosaver] = useState(() => createAutosaver(browserStorage()));
  useEffect(() => autosaver.schedule(editor.history.present), [autosaver, editor.history.present]);
  useEffect(() => {
    const saver = autosaver;
    const flush = () => saver.flush();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [autosaver]);

  const save = () => {
    const d = editorRef.current.history.present;
    downloadText(serialize(d), fileName(FILE_EXTENSION), 'application/json');
  };

  const open = async () => {
    try {
      const file = await pickFile('.json,application/json');
      if (!file) return;
      const loaded = deserialize(await readFileText(file));
      finishTween();
      setEditing(null);
      setGhosts([]);
      dispatchTimer({ type: 'cancel' });
      setEditor((s) => replaceDiagram(s, loaded));
      setNotice(null);
    } catch (err) {
      console.warn('Open failed', err);
      setNotice(openErrorNotice(err));
    }
  };

  useLayoutEffect(() => {
    fileActions.current = { save, open };
  });

  const exportAs = async (kind: ExportKind) => {
    const d = editorRef.current.history.present;
    try {
      switch (kind) {
        case 'svg':
          downloadText(toSvg(d), fileName('.svg'), 'image/svg+xml');
          break;
        case 'png':
          downloadBlob(await toPng(d), fileName('.png'));
          break;
        case 'drawio':
          downloadText(toDrawio(d), fileName('.drawio'), 'application/vnd.jgraph.mxfile');
          break;
        case 'mermaid':
          downloadText(toMermaid(d), fileName('.mmd'), 'text/plain');
          break;
        case 'copyMermaid':
          try {
            await navigator.clipboard.writeText(toMermaid(d));
            setNotice({ kind: 'info', key: 'copied' });
          } catch (err) {
            setNotice({ kind: 'error', key: 'copyFailed', detail: errorText(err) });
          }
          break;
      }
    } catch (err) {
      console.error('Export failed', err);
      setNotice({ kind: 'error', key: 'exportError', detail: errorText(err) });
    }
  };

  const clear = () => {
    dispatchTimer({ type: 'cancel' });
    setEditor((s) => ({
      ...applyEdit(s, clearDiagram(s.history.present)),
      selection: emptySelection,
    }));
    setGhosts([]);
  };

  const present = editor.history.present;
  // During a gesture the result is a preview only; history is untouched until release.
  // After a layout the view tweens from the old diagram to `present`.
  // An open colour picker previews its draft on top (see colorSession.ts).
  const shown = useMemo(() => {
    const base = gesture ? gestureView(present, gesture) : animatedFrame(present, tween, now);
    const patch = previewPatch(colorSession);
    return patch && colorSession ? setStyle(base, colorSession.ids, patch) : base;
  }, [present, gesture, tween, now, colorSession]);
  const selection = useMemo(
    () => gestureSelection(present, gesture, editor.selection),
    [present, gesture, editor.selection],
  );
  const summary = useMemo(() => styleSummary(present, selection), [present, selection]);

  /**
   * One colour change of the selection = one history entry. A preset keeps the
   * alpha of a semi-transparent fill (see presetColor).
   */
  const changeStyle = (prop: StyleProp, color: string | null) => {
    const value = color === null ? null : presetColor(prop, color, summary[prop] ?? AUTO);
    setEditor((s) => applyEdit(s, setStyle(s.history.present, s.selection, { [prop]: value })));
  };

  const openPicker = (prop: StyleProp) => {
    const value = summary[prop];
    const initial =
      value && value !== AUTO && value !== MIXED ? value : PICKER_START[theme.resolved][prop];
    setColorSession(openSession(prop, editor.selection, initial));
  };

  /** Close the picker: one history entry for the whole session, or none (Escape, no change). */
  const closePicker = (how: CloseHow) => {
    if (!colorSession) return;
    const color = endSession(colorSession, how);
    setColorSession(null);
    if (color === null) return;
    const { ids, prop } = colorSession;
    setEditor((s) => applyEdit(s, setStyle(s.history.present, ids, { [prop]: color })));
    myColors.add(color);
  };

  const editingView = editing ? labelEditorView(shown, editing) : null;
  const handlesFor =
    tools.tool.kind === 'select' && (!gesture || gesture.kind === 'resize')
      ? resizableNode(shown, selection)
      : null;
  const endHandlesFor =
    tools.tool.kind === 'select' && (!gesture || gesture.kind === 'edge-end')
      ? endHandlesEdge(shown, selection)
      : null;
  // Connection points near the pointer while an edge end is being placed.
  const portDots = useMemo(() => {
    const placing = gesturePortSnap(shown, gesture);
    if (placing) return portHints(shown, placing.pointer, placing.snap);
    const first = live?.[0];
    const last = live?.[live.length - 1];
    if (first && last) {
      const from = findBindTarget(shown, first);
      return portHints(shown, last, snapAt(shown, last, first, from));
    }
    if (hover && !gesture && tools.tool.kind === 'arrow')
      return portHints(shown, hover, snapAt(shown, hover, null));
    return [];
  }, [shown, gesture, live, hover, tools.tool.kind]);

  const recordedForKind = recorded[recordKind] ?? [];
  const pendingCount = useMemo(() => pendingStrokes(present).length, [present]);

  return (
    <div className="sf-app" ref={appRef}>
      <Toolbar
        onUndo={doUndo}
        onRedo={doRedo}
        onClear={clear}
        canUndo={canUndo(editor.history)}
        canRedo={canRedo(editor.history)}
        canClear={!isDiagramEmpty(present)}
        onAlign={align}
        canAlign={hasNodes(present)}
        aligning={layoutsRunning > 0}
        direction={present.settings.direction}
        onToggleDirection={() =>
          changeSettings(
            { direction: present.settings.direction === 'DOWN' ? 'RIGHT' : 'DOWN' },
            hasNodes(present),
          )
        }
        autoLayout={present.settings.autoLayout}
        onToggleAutoLayout={() =>
          changeSettings({ autoLayout: !present.settings.autoLayout }, !present.settings.autoLayout)
        }
        onOpen={() => void open()}
        onSave={save}
        onExport={(kind) => void exportAs(kind)}
        canExport={!isDiagramEmpty(present)}
        notice={notice}
        onDismissNotice={() => setNotice(null)}
        themeMode={theme.mode}
        onThemeModeChange={theme.setMode}
        mode={prefs.mode}
        onModeChange={changeMode}
        pendingCount={pendingCount}
        onFormat={() => formatNow(true)}
        settings={{
          recognizeDelay: prefs.recognizeDelay,
          onRecognizeDelay: prefs.setRecognizeDelay,
          autoLayoutDelay: prefs.autoLayoutDelay,
          onAutoLayoutDelay: prefs.setAutoLayoutDelay,
          snapToGuides: snapOn,
          onToggleSnap: toggleSnap,
        }}
      />
      <svg
        ref={svgRef}
        className={`sf-canvas${waiting ? ' sf-waiting' : ''}`}
        style={{ cursor }}
        role="img"
        aria-label={t('canvasLabel')}
        {...handlers}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={onDoubleClick}
        onPointerDownCapture={() => {
          // Pressing the canvas ends label editing (the field commits on blur).
          if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
        }}
      >
        <DotGrid />
        <DiagramDefs />
        <DiagramView diagram={shown} under={THEME_COLORS[theme.resolved]} />
        <SelectionOverlay
          diagram={shown}
          selection={selection}
          handlesFor={handlesFor}
          endHandlesFor={endHandlesFor}
        />
        <ToolOverlay
          marquee={gesture?.kind === 'marquee' ? rectFrom(gesture.start, gesture.end) : null}
          eraser={gesture?.kind === 'erase' ? gesture.path : null}
          ghost={gestureGhost(gesture)}
          ports={portDots}
        />
        <GuidesOverlay guides={gestureGuides(gesture)} />
        <Ghosts ghosts={ghosts} onDone={removeGhost} />
        <LiveStroke points={live} />
      </svg>
      <ToolPanel
        tool={tools.tool}
        onTool={selectTool}
        libraryOpen={libraryOpen}
        onToggleLibrary={() => setLibraryOpen((o) => !o)}
        onDragShape={onDragShape}
        onDropShape={onDropShape}
        onCancelDrag={onCancelDrag}
      />
      {!isSelectionEmpty(selection) && !gesture && (
        <StylePanel
          summary={summary}
          onChange={changeStyle}
          picker={
            colorSession
              ? {
                  prop: colorSession.prop,
                  color: sessionColor(colorSession),
                  initial: colorSession.initial,
                }
              : null
          }
          onOpenPicker={openPicker}
          onPickerChange={(c) => setColorSession((s) => s && updateDraft(s, c))}
          onClosePicker={closePicker}
          myColors={myColors.colors}
          onRemoveMyColor={myColors.remove}
        />
      )}
      <div
        className={`sf-empty-hint${isDiagramEmpty(present) && !live ? '' : ' sf-hidden'}`}
        aria-hidden="true"
      >
        <p>{t('emptyHint')}</p>
        <p className="sf-empty-hint-more">{t('emptyHintMore')}</p>
      </div>
      {editing && editingView && (
        <LabelEditor
          key={editingView.key}
          rect={editingView.rect}
          initial={editingView.initial}
          multiline={editingView.multiline}
          placeholder={editingView.isText ? t('textPlaceholder') : undefined}
          onCommit={(text) => commitLabel(editing, text)}
          onCancel={() => setEditing(null)}
        />
      )}
      {recording && (
        <RecordPanel
          kind={recordKind}
          count={recordedForKind.length}
          last={lastResult}
          onKindChange={setRecordKind}
          onDownload={() => downloadFixture(buildFixture(recordKind, recordedForKind))}
          onReset={() => setRecorded((r) => ({ ...r, [recordKind]: [] }))}
        />
      )}
    </div>
  );
}
