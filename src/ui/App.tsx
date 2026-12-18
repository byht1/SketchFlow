import { useCallback, useEffect, useState } from 'react';
import type { Vec } from '../geometry/types.ts';
import type { Stroke } from '../input/types.ts';
import { usePointerStrokes } from '../input/usePointerStrokes.ts';
import { clearDiagram, emptyDiagram } from '../model/diagram.ts';
import type { Diagram } from '../model/types.ts';
import { HeuristicRecognizer } from '../recognition/heuristic.ts';
import { labelOf } from '../recognition/label.ts';
import type { RecognitionLabel, Recognizer } from '../recognition/types.ts';
import { DiagramDefs, DiagramView } from '../render/DiagramView.tsx';
import { DotGrid, Ghosts, LiveStroke } from '../render/StrokeLayers.tsx';
import type { Ghost } from '../render/StrokeLayers.tsx';
import { commitStroke, initialCommitState } from './commitStroke.ts';
import type { CommitState } from './commitStroke.ts';
import { t } from './i18n.ts';
import { RecordPanel } from './RecordPanel.tsx';
import { buildFixture, downloadFixture, isRecordShortcut, recordModeFromUrl } from './record.ts';
import { Toolbar } from './Toolbar.tsx';

const defaultRecognizer: Recognizer = new HeuristicRecognizer();

interface EditorState {
  diagram: Diagram;
  commit: CommitState;
}

const initialState: EditorState = { diagram: emptyDiagram(), commit: initialCommitState };

const isEmpty = (d: Diagram) =>
  Object.keys(d.nodes).length + Object.keys(d.edges).length + Object.keys(d.freeStrokes).length ===
  0;

/** The recognizer is injectable so another engine (e.g. an ML model) can replace it. */
export function App({ recognizer = defaultRecognizer }: { recognizer?: Recognizer }) {
  const [editor, setEditor] = useState<EditorState>(initialState);
  const [live, setLive] = useState<Vec[] | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);

  // Dev "record stroke" mode: `?record` in the URL or Alt+R (see record.ts).
  const [recording, setRecording] = useState(() => recordModeFromUrl(window.location.search));
  const [recordKind, setRecordKind] = useState<RecognitionLabel>('rectangle');
  const [recorded, setRecorded] = useState<Partial<Record<RecognitionLabel, Stroke[]>>>({});
  const [lastResult, setLastResult] = useState<{
    label: RecognitionLabel;
    confidence: number;
  } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isRecordShortcut(e)) {
        e.preventDefault();
        setRecording((r) => !r);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onStrokeEnd = useCallback(
    (stroke: Stroke) => {
      const recognition = recognizer.recognize(stroke);
      const label = labelOf(recognition);
      setEditor((s) => {
        const r = commitStroke(s.diagram, s.commit, stroke, recognition);
        return { diagram: r.diagram, commit: r.state };
      });
      if (label !== 'unknown') setGhosts((g) => [...g, { id: stroke.id, points: stroke.points }]);
      if (recording) {
        setRecorded((r) => ({ ...r, [recordKind]: [...(r[recordKind] ?? []), stroke] }));
        setLastResult({ label, confidence: recognition.confidence });
      }
    },
    [recognizer, recording, recordKind],
  );

  const handlers = usePointerStrokes({ onStrokeChange: setLive, onStrokeEnd });

  const removeGhost = useCallback((id: string) => {
    setGhosts((g) => g.filter((x) => x.id !== id));
  }, []);

  const clear = () => {
    setEditor((s) => ({ diagram: clearDiagram(s.diagram), commit: initialCommitState }));
    setGhosts([]);
  };

  const recordedForKind = recorded[recordKind] ?? [];

  return (
    <div className="sf-app">
      <Toolbar onClear={clear} canClear={!isEmpty(editor.diagram)} />
      <svg className="sf-canvas" role="img" aria-label={t('canvasLabel')} {...handlers}>
        <DotGrid />
        <DiagramDefs />
        <DiagramView diagram={editor.diagram} />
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
