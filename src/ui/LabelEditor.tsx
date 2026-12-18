import { useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { Rect } from '../geometry/types.ts';
import { useT } from './i18nContext.ts';

export interface LabelEditorProps {
  /** Where to show the field, in canvas (= container) pixels. */
  rect: Rect;
  initial: string;
  /** Node labels and free text may have several lines (Shift+Enter); edge labels have one. */
  multiline: boolean;
  /** Placeholder text; defaults to the label placeholder. */
  placeholder?: string;
  onCommit: (text: string) => void;
  onCancel: () => void;
}

/**
 * Inline label field over a node or an edge. Enter commits, Shift+Enter adds a
 * line (nodes only), Escape cancels, leaving the field commits. Exactly one of
 * onCommit / onCancel is called.
 */
export function LabelEditor({
  rect,
  initial,
  multiline,
  placeholder,
  onCommit,
  onCancel,
}: LabelEditorProps) {
  const t = useT();
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) onCommit(ref.current?.value ?? initial);
    else onCancel();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    } else if (e.key === 'Enter' && !(multiline && e.shiftKey) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      finish(true);
    }
  };

  return (
    <textarea
      ref={ref}
      className={`sf-label-editor${multiline ? '' : ' sf-label-editor-edge'}`}
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        // Roughly center the first line vertically.
        paddingTop: Math.max(3, (rect.height - 22) / 2),
      }}
      defaultValue={initial}
      aria-label={t('labelEditor')}
      placeholder={placeholder ?? t('labelPlaceholder')}
      spellCheck={false}
      rows={1}
      onKeyDown={onKeyDown}
      onBlur={() => finish(true)}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}
