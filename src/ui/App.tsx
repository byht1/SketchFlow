import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Vec } from '../geometry/types.ts';
import type { Stroke } from '../input/types.ts';
import { clearDiagram, emptyDiagram, isDiagramEmpty } from '../model/diagram.ts';
import { deleteElements, moveElements } from '../model/edit.ts';
import {
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  setSettings,
  undo,
} from '../model/history.ts';
import type { History } from '../model/history.ts';
import {
  emptySelection,
  isSelectionEmpty,
  pruneSelection,
  selectOnly,
  selectionAfterClick,
} from '../model/selection.ts';
import type { ElementIds } from '../model/selection.ts';
import type { Diagram } from '../model/types.ts';
import { layoutDiagram } from '../layout/index.ts';
import { HeuristicRecognizer } from '../recognition/heuristic.ts';
import { labelOf } from '../recognition/label.ts';
import type { RecognitionLabel, Recognizer } from '../recognition/types.ts';
import { DiagramDefs, DiagramView } from '../render/DiagramView.tsx';
import { SelectionOverlay } from '../render/SelectionOverlay.tsx';
import { DotGrid, Ghosts, LiveStroke } from '../render/StrokeLayers.tsx';
import type { Ghost } from '../render/StrokeLayers.tsx';
import { animatedFrame } from '../render/tween.ts';
import { useDiagramTween } from '../render/useDiagramTween.ts';
import { commitStroke, initialCommitState } from './commitStroke.ts';
import type { CommitState } from './commitStroke.ts';
import { classifyPress, dragTargets, hitTest, pendingArrowEnds } from './gesture.ts';
import { t } from './i18n.ts';
import { AUTO_LAYOUT_DELAY_MS, hasNodes, layoutOutcome } from './layoutRun.ts';
import { RecordPanel } from './RecordPanel.tsx';
import { buildFixture, downloadFixture, isRecordShortcut, recordModeFromUrl } from './record.ts';
import { isEditableTarget, shortcutFor } from './shortcuts.ts';
import { Toolbar } from './Toolbar.tsx';
import { useCanvasGestures } from './useCanvasGestures.ts';

const defaultRecognizer: Recognizer = new HeuristicRecognizer();

interface EditorState {
  history: History;
  /** Two-stroke-arrow state; reset by every change that is not a recognized stroke. */
  commit: CommitState;
  selection: ElementIds;
}

const initialState: EditorState = {
  history: createHistory(emptyDiagram()),
  commit: initialCommitState,
  selection: emptySelection,
};

/** Apply a non-stroke edit as one history entry (no entry if `next` is unchanged). */
function applyEdit(s: EditorState, next: EditorState['history']['present']): EditorState {
  const history = push(s.history, next);
  if (history === s.history) return s;
  return { history, commit: initialCommitState, selection: pruneSelection(next, s.selection) };
}

/** Undo/redo: move through history, drop the pending arrow line, prune the selection. */
function travel(s: EditorState, step: (h: History) => History): EditorState {
  const history = step(s.history);
  if (history === s.history) return s;
  return {
    history,
    commit: initialCommitState,
    selection: pruneSelection(history.present, s.selection),
  };
}

interface Drag {
  targets: ElementIds;
  dx: number;
  dy: number;
}

/** The recognizer is injectable so another engine (e.g. an ML model) can replace it. */
export function App({ recognizer = defaultRecognizer }: { recognizer?: Recognizer }) {
  const [editor, setEditor] = useState<EditorState>(initialState);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [overNode, setOverNode] = useState(false);
  const [live, setLive] = useState<Vec[] | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);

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

  const { tween, now, start: startTween, finish: finishTween } = useDiagramTween();
  // Number of layouts in flight (busy state) and the last layout error.
  const [layoutsRunning, setLayoutsRunning] = useState(0);
  const [layoutError, setLayoutError] = useState<string | null>(null);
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
   * changed meanwhile, or that arrives mid-stroke/drag, is dropped.
   */
  const runLayout = useCallback(
    (started: Diagram) => {
      if (!hasNodes(started)) return;
      finishTween();
      setLayoutError(null);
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
          setEditor((s) => (s.history.present === started ? applyEdit(s, result) : s));
          startTween(started, result);
        })
        .catch((err: unknown) => {
          console.error('Layout failed', err);
          setLayoutError(err instanceof Error ? err.message : String(err));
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
      runLayout(present);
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
      if (isEditableTarget(e.target instanceof HTMLElement ? e.target : null)) return;
      const action = shortcutFor(e);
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
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doUndo, doRedo, cancelDrag, align]);

  const onStroke = (stroke: Stroke) => {
    const recognition = recognizer.recognize(stroke);
    const label = labelOf(recognition);
    // One recognized stroke (incl. a two-stroke arrow conversion) = one history entry.
    setEditor((s) => {
      const r = commitStroke(s.history.present, s.commit, stroke, recognition);
      return { ...s, history: push(s.history, r.diagram), commit: r.state };
    });
    if (label !== 'unknown') {
      setGhosts((g) => [...g, { id: stroke.id, points: stroke.points }]);
      if (editorRef.current.history.present.settings.autoLayout) scheduleAutoLayout();
    }
    if (recording) {
      setRecorded((r) => ({ ...r, [recordKind]: [...(r[recordKind] ?? []), stroke] }));
      setLastResult({ label, confidence: recognition.confidence });
    }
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
    onClick: (p, shift) =>
      setEditor((s) => ({
        ...s,
        selection: selectionAfterClick(s.selection, hitTest(s.history.present, p), shift),
      })),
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
        layoutError={layoutError}
      />
      <svg className={canvasClass} role="img" aria-label={t('canvasLabel')} {...handlers}>
        <DotGrid />
        <DiagramDefs />
        <DiagramView diagram={shown} />
        <SelectionOverlay diagram={shown} selection={editor.selection} />
        <Ghosts ghosts={ghosts} onDone={removeGhost} />
        <LiveStroke points={live} />
      </svg>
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
