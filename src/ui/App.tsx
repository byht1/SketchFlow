import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { Rect, Vec } from '../geometry/types.ts';
import type { Stroke } from '../input/types.ts';
import { clearDiagram, isDiagramEmpty } from '../model/diagram.ts';
import { deleteElements, moveElements } from '../model/edit.ts';
import { canRedo, canUndo, redo, setSettings, undo } from '../model/history.ts';
import { labelOfElement } from '../model/label.ts';
import {
  emptySelection,
  isSelectionEmpty,
  selectOnly,
  selectionAfterClick,
} from '../model/selection.ts';
import type { ElementIds, ElementRef } from '../model/selection.ts';
import type { Diagram } from '../model/types.ts';
import { deserialize, FILE_EXTENSION, serialize } from '../export/json.ts';
import { toDrawio } from '../export/drawio.ts';
import { toMermaid } from '../export/mermaid.ts';
import { toPng } from '../export/png.ts';
import { toSvg } from '../export/svg.ts';
import { layoutDiagram } from '../layout/index.ts';
import { HeuristicRecognizer } from '../recognition/heuristic.ts';
import { labelOf } from '../recognition/label.ts';
import type { RecognitionLabel, Recognizer } from '../recognition/types.ts';
import { DiagramDefs, DiagramView } from '../render/DiagramView.tsx';
import { edgeLabelBox, edgeLabelCenter } from '../render/labels.ts';
import { SelectionOverlay } from '../render/SelectionOverlay.tsx';
import { DotGrid, Ghosts, LiveStroke } from '../render/StrokeLayers.tsx';
import type { Ghost } from '../render/StrokeLayers.tsx';
import { animatedFrame } from '../render/tween.ts';
import { useDiagramTween } from '../render/useDiagramTween.ts';
import {
  applyEdit,
  applyLabel,
  applyLayout,
  applyStroke,
  createEditorState,
  replaceDiagram,
  travel,
} from './editorState.ts';
import type { EditorState } from './editorState.ts';
import {
  classifyPress,
  dragTargets,
  hitTest,
  isDoubleTap,
  labelTargetAt,
  pendingArrowEnds,
} from './gesture.ts';
import type { Tap } from './gesture.ts';
import { useT } from './i18nContext.ts';
import { I18nProvider } from './I18nProvider.tsx';
import { errorText, openErrorNotice } from './notice.ts';
import type { Notice } from './notice.ts';
import { AUTO_LAYOUT_DELAY_MS, hasNodes, layoutOutcome } from './layoutRun.ts';
import { LabelEditor } from './LabelEditor.tsx';
import { RecordPanel } from './RecordPanel.tsx';
import { buildFixture, downloadFixture, isRecordShortcut, recordModeFromUrl } from './record.ts';
import { isEditableTarget, isFileShortcut, shortcutFor } from './shortcuts.ts';
import { Toolbar } from './Toolbar.tsx';
import type { ExportKind } from './Toolbar.tsx';
import { useCanvasGestures } from './useCanvasGestures.ts';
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

/** Field placement for editing the label of `ref`: over the node, or centered on the edge label. */
function labelEditorView(
  d: Diagram,
  ref: ElementRef,
): { ref: ElementRef; rect: Rect; initial: string } | null {
  const initial = labelOfElement(d, ref);
  if (initial === null) return null;
  if (ref.type === 'node') return { ref, rect: d.nodes[ref.id]!.bounds, initial };
  const edge = d.edges[ref.id]!;
  const center = edgeLabelBox(d, edge)?.center ?? edgeLabelCenter(d, edge);
  const width = Math.max(160, (edgeLabelBox(d, edge)?.width ?? 0) + 24);
  const height = 28;
  return {
    ref,
    rect: { x: center.x - width / 2, y: center.y - height / 2, width, height },
    initial,
  };
}

interface Drag {
  targets: ElementIds;
  dx: number;
  dy: number;
}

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
  // Restore the autosaved diagram (a corrupted one is ignored: start empty).
  const [editor, setEditor] = useState<EditorState>(() =>
    createEditorState(loadAutosave(browserStorage()) ?? undefined),
  );
  const [drag, setDrag] = useState<Drag | null>(null);
  const [overNode, setOverNode] = useState(false);
  const [live, setLive] = useState<Vec[] | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  // The node or edge whose label is being edited.
  const [editing, setEditing] = useState<ElementRef | null>(null);
  // Last touch/pen tap, for double-tap detection.
  const lastTap = useRef<Tap | null>(null);

  // Latest state for pointer callbacks that must read it synchronously.
  const editorRef = useRef(editor);
  useLayoutEffect(() => {
    editorRef.current = editor;
  });
  // What the current drag moves; set synchronously so release never misses it.
  // Null also when Escape cancelled the drag: later moves and the release are ignored.
  const dragTargetsRef = useRef<ElementIds | null>(null);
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

  // Dev "record stroke" mode: `?record` in the URL or Alt+R (see record.ts).
  const [recording, setRecording] = useState(() => recordModeFromUrl(window.location.search));
  const [recordKind, setRecordKind] = useState<RecognitionLabel>('rectangle');
  const [recorded, setRecorded] = useState<Partial<Record<RecognitionLabel, Stroke[]>>>({});
  const [lastResult, setLastResult] = useState<{
    label: RecognitionLabel;
    confidence: number;
  } | null>(null);

  // Undo/redo are ignored mid-drag: the drag preview belongs to the current present.
  const doUndo = useCallback(() => {
    if (dragTargetsRef.current === null) setEditor((s) => travel(s, undo));
  }, []);
  const doRedo = useCallback(() => {
    if (dragTargetsRef.current === null) setEditor((s) => travel(s, redo));
  }, []);

  const cancelDrag = useCallback(() => {
    dragTargetsRef.current = null;
    setDrag(null);
  }, []);

  /**
   * Lay out `started` with ELK. The result becomes one history entry (undo reverts
   * the whole layout) and the view tweens to it; a result for a diagram that has
   * changed meanwhile, or that arrives mid-stroke/drag, is dropped. An automatic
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
            drawingRef.current || dragTargetsRef.current !== null,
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
    if (dragTargetsRef.current !== null) return;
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
      if (drawingRef.current || dragTargetsRef.current !== null) {
        autoTimer.current = setTimeout(fire, AUTO_LAYOUT_DELAY_MS);
        return;
      }
      autoTimer.current = null;
      runLayout(present, true);
    };
    autoTimer.current = setTimeout(fire, AUTO_LAYOUT_DELAY_MS);
  };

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
      if (!action) return;
      e.preventDefault();
      // Mid-drag only Escape acts: it cancels the drag (the node snaps back).
      if (dragTargetsRef.current !== null) {
        if (action === 'escape') cancelDrag();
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
        case 'escape':
          setEditor((s) =>
            isSelectionEmpty(s.selection) ? s : { ...s, selection: emptySelection },
          );
          break;
        case 'align':
          align();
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
  }, [doUndo, doRedo, cancelDrag, align]);

  const onStroke = (stroke: Stroke) => {
    const recognition = recognizer.recognize(stroke);
    const label = labelOf(recognition);
    // One recognized stroke (incl. a two-stroke arrow conversion) = one history entry.
    setEditor((s) => applyStroke(s, stroke, recognition));
    if (label !== 'unknown') {
      setGhosts((g) => [...g, { id: stroke.id, points: stroke.points }]);
      if (editorRef.current.history.present.settings.autoLayout) scheduleAutoLayout();
    }
    if (recording) {
      setRecorded((r) => ({ ...r, [recordKind]: [...(r[recordKind] ?? []), stroke] }));
      setLastResult({ label, confidence: recognition.confidence });
    }
  };

  /** Open the label field on the node or edge at `p` (nothing on empty canvas). */
  const startEditing = (p: Vec) => {
    if (dragTargetsRef.current !== null) return;
    finishTween();
    const ref = labelTargetAt(editorRef.current.history.present, p);
    if (!ref) return;
    setEditor((s) => ({ ...s, selection: selectOnly(ref) }));
    setEditing(ref);
  };

  const commitLabel = (ref: ElementRef, text: string) => {
    setEditing(null);
    const before = editorRef.current;
    const next = applyLabel(before, ref, text);
    if (next === before) return;
    editorRef.current = next;
    setEditor((s) => (s === before ? next : applyLabel(s, ref, text)));
    // Labels change node widths: re-align in Auto mode.
    if (next.history.present.settings.autoLayout) scheduleAutoLayout();
  };

  const onDoubleClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    startEditing({ x: e.clientX - r.left, y: e.clientY - r.top });
  };

  const pressTarget = (p: Vec, time: number) => {
    // A new press ends a running layout animation, so hit tests match what is shown.
    finishTween();
    const s = editorRef.current;
    return classifyPress(s.history.present, p, pendingArrowEnds(s.commit, time));
  };

  const handlers = useCanvasGestures({
    classifyPress: pressTarget,
    onStrokeChange: (points) => {
      drawingRef.current = points !== null;
      setLive(points);
    },
    onStroke,
    onClick: (p, shift, info) => {
      setEditor((s) => ({
        ...s,
        selection: selectionAfterClick(s.selection, hitTest(s.history.present, p), shift),
      }));
      // Mouse double-clicks arrive as `dblclick`; touch and pen use a double-tap.
      if (info.pointerType === 'mouse') return;
      const tap = { p, time: info.time };
      if (isDoubleTap(lastTap.current, tap)) {
        lastTap.current = null;
        startEditing(p);
      } else lastTap.current = tap;
    },
    onDragStart: (nodeId) => {
      const s = editorRef.current;
      const targets = dragTargets(s.selection, nodeId);
      if (targets !== s.selection)
        setEditor((e) => ({ ...e, selection: selectOnly({ type: 'node', id: nodeId }) }));
      dragTargetsRef.current = targets;
      setDrag({ targets, dx: 0, dy: 0 });
    },
    onDragMove: (dx, dy) => {
      if (dragTargetsRef.current !== null) setDrag((d) => (d ? { ...d, dx, dy } : d));
    },
    // The whole drag is one history entry, pushed on release.
    onDragEnd: (dx, dy) => {
      const targets = dragTargetsRef.current;
      dragTargetsRef.current = null;
      setDrag(null);
      if (targets) setEditor((s) => applyEdit(s, moveElements(s.history.present, targets, dx, dy)));
    },
    onDragCancel: cancelDrag,
    onHover: (p) =>
      setOverNode(classifyPress(editorRef.current.history.present, p).kind === 'drag'),
  });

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
    setEditor((s) => ({
      ...applyEdit(s, clearDiagram(s.history.present)),
      selection: emptySelection,
    }));
    setGhosts([]);
  };

  const present = editor.history.present;
  // During a drag the moved diagram is a preview only; history is untouched until release.
  // After a layout the view tweens from the old diagram to `present`.
  const shown = useMemo(
    () =>
      drag
        ? moveElements(present, drag.targets, drag.dx, drag.dy)
        : animatedFrame(present, tween, now),
    [present, drag, tween, now],
  );

  const editingView = editing ? labelEditorView(shown, editing) : null;

  const recordedForKind = recorded[recordKind] ?? [];
  const canvasClass = `sf-canvas${drag ? ' sf-dragging' : overNode ? ' sf-over-node' : ''}`;

  return (
    <div className="sf-app">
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
      />
      <svg
        className={canvasClass}
        role="img"
        aria-label={t('canvasLabel')}
        {...handlers}
        onDoubleClick={onDoubleClick}
        onPointerDownCapture={() => {
          // Pressing the canvas ends label editing (the field commits on blur).
          if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
        }}
      >
        <DotGrid />
        <DiagramDefs />
        <DiagramView diagram={shown} />
        <SelectionOverlay diagram={shown} selection={editor.selection} />
        <Ghosts ghosts={ghosts} onDone={removeGhost} />
        <LiveStroke points={live} />
      </svg>
      <div
        className={`sf-empty-hint${isDiagramEmpty(present) && !live ? '' : ' sf-hidden'}`}
        aria-hidden="true"
      >
        <p>{t('emptyHint')}</p>
        <p className="sf-empty-hint-more">{t('emptyHintMore')}</p>
      </div>
      {editingView && (
        <LabelEditor
          key={`${editingView.ref.type}:${editingView.ref.id}`}
          rect={editingView.rect}
          initial={editingView.initial}
          multiline={editingView.ref.type === 'node'}
          onCommit={(text) => commitLabel(editingView.ref, text)}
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
