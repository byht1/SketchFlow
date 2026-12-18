import { useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { SHAPE_KINDS } from '../model/shapeKinds.ts';
import type { ShapeKind } from '../model/shapeKinds.ts';
import { DRAG_THRESHOLD } from './gesture.ts';
import type { MessageKey } from './i18n.ts';
import { useT } from './i18nContext.ts';
import { ShapeIcon, ToolIcon } from './ToolIcons.tsx';
import { BASIC_TOOLS, isShapeTool } from './tools.ts';
import type { BasicTool, Tool } from './tools.ts';

const TOOL_NAMES: Record<BasicTool, [MessageKey, MessageKey]> = {
  pencil: ['toolPencil', 'toolPencilTitle'],
  select: ['toolSelect', 'toolSelectTitle'],
  eraser: ['toolEraser', 'toolEraserTitle'],
  arrow: ['toolArrow', 'toolArrowTitle'],
  text: ['toolText', 'toolTextTitle'],
};

const SHAPE_NAMES: Record<ShapeKind, MessageKey> = {
  rectangle: 'shapeRectangle',
  rounded: 'shapeRounded',
  ellipse: 'shapeEllipse',
  diamond: 'shapeDiamond',
  parallelogram: 'shapeParallelogram',
  cylinder: 'shapeCylinder',
};

export interface LibraryDragCallbacks {
  /** A library shape is being dragged; the pointer is at client (x, y). */
  onDragShape: (shape: ShapeKind, x: number, y: number) => void;
  /** Released after a drag at client (x, y). */
  onDropShape: (shape: ShapeKind, x: number, y: number) => void;
  onCancelDrag: () => void;
}

export interface ToolPanelProps extends LibraryDragCallbacks {
  tool: Tool;
  onTool: (tool: Tool) => void;
  libraryOpen: boolean;
  onToggleLibrary: () => void;
}

interface LibraryPress {
  pointerId: number;
  shape: ShapeKind;
  x: number;
  y: number;
  dragging: boolean;
}

/**
 * The tool panel: the five tools and the shape library. A library shape is
 * picked by a click (it becomes the active tool) or dragged onto the canvas
 * with any pointer (Pointer Events, so touch and pen work too).
 */
export function ToolPanel(props: ToolPanelProps) {
  const t = useT();
  const { tool, onTool, libraryOpen, onToggleLibrary } = props;
  const cb = useRef<LibraryDragCallbacks>(props);
  useLayoutEffect(() => {
    cb.current = props;
  });
  const press = useRef<LibraryPress | null>(null);
  // A drag ends with a click on the same button; that click must not pick the shape.
  const suppressClick = useRef(false);

  const onPointerDown = (shape: ShapeKind) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { pointerId: e.pointerId, shape, x: e.clientX, y: e.clientY, dragging: false };
    suppressClick.current = false;
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.pointerId !== e.pointerId) return;
    if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_THRESHOLD)
      p.dragging = true;
    if (p.dragging) cb.current.onDragShape(p.shape, e.clientX, e.clientY);
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.pointerId !== e.pointerId) return;
    press.current = null;
    if (!p.dragging) return; // the click picks the shape
    suppressClick.current = true;
    cb.current.onDropShape(p.shape, e.clientX, e.clientY);
  };
  const onPointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.pointerId !== e.pointerId) return;
    press.current = null;
    if (p.dragging) cb.current.onCancelDrag();
  };

  return (
    <div className="sf-tools-wrap">
      <nav className="sf-tools" aria-label={t('groupTools')}>
        {BASIC_TOOLS.map((kind) => {
          const [name, title] = TOOL_NAMES[kind];
          return (
            <button
              key={kind}
              type="button"
              className="sf-tool"
              aria-pressed={tool.kind === kind}
              aria-label={t(name)}
              title={t(title)}
              onClick={() => onTool({ kind })}
            >
              <ToolIcon name={kind} />
            </button>
          );
        })}
        <span className="sf-tools-sep" aria-hidden="true" />
        <button
          type="button"
          className="sf-tool"
          aria-expanded={libraryOpen}
          aria-controls="sf-shape-library"
          aria-label={t('shapes')}
          title={t('shapesTitle')}
          onClick={onToggleLibrary}
        >
          <ToolIcon name="shapes" />
        </button>
      </nav>
      {libraryOpen && (
        <div
          id="sf-shape-library"
          className="sf-library"
          role="group"
          aria-label={t('shapeLibrary')}
        >
          {SHAPE_KINDS.map((shape) => {
            const name = t(SHAPE_NAMES[shape]);
            return (
              <button
                key={shape}
                type="button"
                className="sf-tool sf-library-item"
                aria-pressed={isShapeTool(tool) && tool.shape === shape}
                aria-label={name}
                title={t('shapeItemTitle', { shape: name })}
                onPointerDown={onPointerDown(shape)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                onClick={() => {
                  if (suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  onTool({ kind: 'shape', shape });
                }}
              >
                <ShapeIcon shape={shape} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
