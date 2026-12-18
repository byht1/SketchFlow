import { freeTextBox } from '../model/freeText.ts';
import type { ElementIds } from '../model/selection.ts';
import type { Diagram } from '../model/types.ts';
import { edgePolyline } from './edgeGeometry.ts';
import { smoothPath } from './paths.ts';
import { FRAME_GAP, HANDLE_SIZE, handleCenters } from './selectionGeometry.ts';

const polylinePath = (pts: readonly { x: number; y: number }[]) =>
  pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');

/** Selection highlights, drawn above the diagram; never receives pointer events. */
export function SelectionOverlay({
  diagram,
  selection,
  handlesFor = null,
}: {
  diagram: Diagram;
  selection: ElementIds;
  /** Node whose eight resize handles are shown (Select tool, one node selected). */
  handlesFor?: string | null;
}) {
  const resizable = handlesFor !== null ? diagram.nodes[handlesFor] : undefined;
  return (
    <g className="sf-selection" pointerEvents="none">
      {selection.edgeIds.map((id) => {
        const e = diagram.edges[id];
        return e ? (
          <path key={id} className="sf-selected-line" d={polylinePath(edgePolyline(diagram, e))} />
        ) : null;
      })}
      {selection.strokeIds.map((id) => {
        const s = diagram.freeStrokes[id];
        return s ? <path key={id} className="sf-selected-line" d={smoothPath(s.points)} /> : null;
      })}
      {selection.textIds.map((id) => {
        const t = diagram.texts[id];
        if (!t) return null;
        const b = freeTextBox(t);
        return (
          <rect
            key={id}
            className="sf-selected-frame"
            x={b.x - FRAME_GAP}
            y={b.y - FRAME_GAP}
            width={b.width + FRAME_GAP * 2}
            height={b.height + FRAME_GAP * 2}
            rx={4}
          />
        );
      })}
      {selection.nodeIds.map((id) => {
        const n = diagram.nodes[id];
        if (!n) return null;
        const { x, y, width, height } = n.bounds;
        return (
          <rect
            key={id}
            className="sf-selected-frame"
            x={x - FRAME_GAP}
            y={y - FRAME_GAP}
            width={width + FRAME_GAP * 2}
            height={height + FRAME_GAP * 2}
            rx={8}
          />
        );
      })}
      {resizable &&
        handleCenters(resizable.bounds).map(({ handle, at }) => (
          <rect
            key={handle}
            className="sf-handle"
            x={at.x - HANDLE_SIZE / 2}
            y={at.y - HANDLE_SIZE / 2}
            width={HANDLE_SIZE}
            height={HANDLE_SIZE}
            rx={2}
          />
        ))}
    </g>
  );
}
