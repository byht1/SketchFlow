/**
 * A dialog-like popover for the colour picker. It sits beside the style panel,
 * level with its trigger, and stays inside the viewport; on a narrow screen it
 * is a bottom sheet above the tool bar. Focus moves into it on open and Tab
 * stays inside. Escape cancels; a press outside (not on the trigger) and Done
 * commit. Keys pressed inside never reach the editor's shortcuts.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { placeBelow, placePopover } from './popoverPlacement.ts';
import type { Placement } from './popoverPlacement.ts';
import { useT } from './i18nContext.ts';

export type CloseHow = 'commit' | 'cancel';

export interface ColorPopoverProps {
  /** The trigger button and the panel to sit beside (read when placing). */
  anchor: () => { trigger: HTMLElement | null; panel: HTMLElement | null };
  /** Accessible name of the dialog. */
  label: string;
  /** Visible heading (the property: Line, Fill, Text). */
  title: string;
  /** `returnFocus`: move focus back to the trigger (not when the user pressed elsewhere). */
  onClose: (how: CloseHow, returnFocus: boolean) => void;
  /** `beside` the panel (the colour picker, default) or `below` a toolbar button. */
  placement?: 'beside' | 'below';
  /** Tooltip of the Done button. */
  doneTitle?: string;
  /** Extra class on the dialog. */
  className?: string;
  children: ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), [tabindex="0"]';

const rectOf = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
};

export function ColorPopover({
  anchor,
  label,
  title,
  onClose,
  placement: mode = 'beside',
  doneTitle,
  className,
  children,
}: ColorPopoverProps) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const close = useRef(onClose);
  const getAnchor = useRef(anchor);
  useEffect(() => {
    close.current = onClose;
    getAnchor.current = anchor;
  });

  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current;
      const { trigger, panel } = getAnchor.current();
      if (!el || !trigger) return;
      const size = { width: el.offsetWidth, height: el.offsetHeight };
      const view = { width: window.innerWidth, height: window.innerHeight };
      setPlacement(
        mode === 'below'
          ? placeBelow(rectOf(trigger), size, view)
          : placePopover(rectOf(trigger), panel ? rectOf(panel) : null, size, view),
      );
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [mode]);

  // Focus the first control once it is placed (a hidden element cannot take focus).
  const placed = placement !== null;
  useEffect(() => {
    if (placed)
      ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  }, [placed]);

  // A press outside commits; the trigger handles its own press (it toggles).
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      const { trigger } = getAnchor.current();
      if (!target || ref.current?.contains(target) || trigger?.contains(target)) return;
      close.current('commit', false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    // Keep editor shortcuts (Delete, tool keys, undo) away from the picker.
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose('cancel', true);
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const sheet = placement?.mode === 'sheet';
  const style =
    placement?.mode === 'popover'
      ? { left: placement.left, top: placement.top }
      : placement
        ? undefined
        : { visibility: 'hidden' as const };

  return (
    <div
      ref={ref}
      className={`sf-popover${sheet ? ' sf-popover-sheet' : ''}${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-modal="false"
      aria-label={label}
      style={style}
      onKeyDown={onKeyDown}
    >
      <div className="sf-popover-head">
        <span className="sf-popover-title">{title}</span>
        <button
          type="button"
          className="sf-popover-done"
          title={doneTitle ?? t('pickerDoneTitle')}
          onClick={() => onClose('commit', true)}
        >
          {t('pickerDone')}
        </button>
      </div>
      {children}
    </div>
  );
}
