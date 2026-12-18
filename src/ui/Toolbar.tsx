import { useEffect, useRef, useState } from 'react';
import type { LayoutDirection } from '../model/types.ts';
import { LANGUAGE_NAMES, LANGUAGES, parseLanguage } from './i18n.ts';
import type { MessageKey } from './i18n.ts';
import { useI18n, useT } from './i18nContext.ts';
import type { Notice } from './notice.ts';
import type { DrawMode } from './pendingTimer.ts';
import { SettingsPopover } from './SettingsPopover.tsx';
import type { SettingsValues } from './SettingsPopover.tsx';
import { nextThemeMode } from './theme.ts';
import type { ThemeMode } from './theme.ts';

export type ExportKind = 'svg' | 'png' | 'drawio' | 'mermaid' | 'copyMermaid';

export interface ToolbarProps {
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canClear: boolean;
  onAlign: () => void;
  canAlign: boolean;
  /** ELK is running. */
  aligning: boolean;
  direction: LayoutDirection;
  onToggleDirection: () => void;
  autoLayout: boolean;
  onToggleAutoLayout: () => void;
  onOpen: () => void;
  onSave: () => void;
  onExport: (kind: ExportKind) => void;
  /** Nothing to export on an empty canvas. */
  canExport: boolean;
  /** The latest message (an error or a confirmation), or null. */
  notice: Notice | null;
  onDismissNotice: () => void;
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  /** Instant (recognize each stroke) or Sketch (format later). */
  mode: DrawMode;
  onModeChange: (mode: DrawMode) => void;
  /** Raw strokes waiting for formatting. */
  pendingCount: number;
  onFormat: () => void;
  /** The values shown in the settings popover. */
  settings: SettingsValues;
}

const EXPORT_ITEMS: [ExportKind, MessageKey][] = [
  ['svg', 'exportSvg'],
  ['png', 'exportPng'],
  ['drawio', 'exportDrawio'],
  ['mermaid', 'exportMermaid'],
  ['copyMermaid', 'copyMermaid'],
];

function ExportMenu({
  onExport,
  disabled,
}: {
  onExport: (k: ExportKind) => void;
  disabled: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div
      className="sf-menu"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        title={t('exportTitle')}
        onClick={() => setOpen((o) => !o)}
      >
        {t('export')} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="sf-menu-list" role="menu">
          {EXPORT_ITEMS.map(([kind, key]) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onExport(kind);
              }}
            >
              {t(key)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const THEME_ICONS: Record<ThemeMode, string> = {
  // U+FE0E asks for the text (not emoji) form, so the icon follows the ink colour.
  system: '\u25D0',
  light: '\u2600\uFE0E',
  dark: '\u263E\uFE0E',
};

const THEME_NAMES: Record<ThemeMode, MessageKey> = {
  system: 'themeSystem',
  light: 'themeLight',
  dark: 'themeDark',
};

/** One compact button cycling system → light → dark; its label names the current mode. */
function ThemeToggle({ mode, onChange }: { mode: ThemeMode; onChange: (m: ThemeMode) => void }) {
  const t = useT();
  const next = nextThemeMode(mode);
  const label = t('themeTitle', { mode: t(THEME_NAMES[mode]), next: t(THEME_NAMES[next]) });
  return (
    <button
      type="button"
      className="sf-theme-toggle"
      data-mode={mode}
      aria-label={label}
      title={label}
      onClick={() => onChange(next)}
    >
      <span aria-hidden="true">{THEME_ICONS[mode]}</span>
    </button>
  );
}

/** A gear (20×20, currentColor): eight teeth around a hub. */
const GEAR = (() => {
  const at = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(10 + r * Math.cos(a)).toFixed(2)} ${(10 + r * Math.sin(a)).toFixed(2)}`;
  };
  const pts: string[] = [];
  for (let k = 0; k < 8; k++) {
    const a = k * 45;
    pts.push(at(a - 15, 6.6), at(a - 8, 8.8), at(a + 8, 8.8), at(a + 15, 6.6));
  }
  return `M${pts.join('L')}Z M12.6 10a2.6 2.6 0 1 1-5.2 0a2.6 2.6 0 1 1 5.2 0Z`;
})();

/** The ⚙ button and its popover. */
function SettingsMenu({ settings }: { settings: SettingsValues }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`sf-icon-button${open ? ' sf-toggle-on' : ''}`}
        aria-label={t('settings')}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t('settingsTitle')}
        onClick={() => setOpen((o) => !o)}
      >
        <svg className="sf-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path d={GEAR} />
        </svg>
      </button>
      {open && (
        <SettingsPopover
          {...settings}
          trigger={() => button.current}
          onClose={(returnFocus) => {
            setOpen(false);
            if (returnFocus) button.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** Instant | Sketch, and Format while raw strokes wait. */
function DrawModeControls({
  mode,
  onModeChange,
  pendingCount,
  onFormat,
}: Pick<ToolbarProps, 'mode' | 'onModeChange' | 'pendingCount' | 'onFormat'>) {
  const t = useT();
  const option = (m: DrawMode, label: string, title: string) => (
    <button
      type="button"
      className={mode === m ? 'sf-toggle-on' : undefined}
      aria-pressed={mode === m}
      title={title}
      onClick={() => onModeChange(m)}
    >
      {label}
    </button>
  );
  return (
    <div className="sf-actions" role="group" aria-label={t('drawMode')}>
      <div className="sf-segmented">
        {option('instant', t('modeInstant'), t('modeInstantTitle'))}
        {option('sketch', t('modeSketch'), t('modeSketchTitle'))}
      </div>
      {(mode === 'sketch' || pendingCount > 0) && (
        <button
          type="button"
          className="sf-primary sf-format"
          onClick={onFormat}
          disabled={pendingCount === 0}
          title={t('formatTitle')}
        >
          {t('format')}
          {pendingCount > 0 && (
            <span className="sf-badge" title={t('pendingCount', { count: pendingCount })}>
              {pendingCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

/** Compact language switcher; each language is listed in its own name. */
function LanguageSelect() {
  const { lang, setLang, t } = useI18n();
  return (
    <select
      className="sf-language"
      value={lang}
      aria-label={t('language')}
      title={t('language')}
      onChange={(e) => {
        const next = parseLanguage(e.target.value);
        if (next) setLang(next);
      }}
    >
      {LANGUAGES.map((l) => (
        <option key={l} value={l} lang={l}>
          {LANGUAGE_NAMES[l]}
        </option>
      ))}
    </select>
  );
}

export function Toolbar(props: ToolbarProps) {
  const t = useT();
  const { onUndo, onRedo, onClear, canUndo, canRedo, canClear } = props;
  const { onAlign, canAlign, aligning, direction, onToggleDirection } = props;
  const { autoLayout, onToggleAutoLayout } = props;
  const { onOpen, onSave, onExport, canExport, notice, onDismissNotice } = props;
  return (
    <header className="sf-toolbar">
      <span className="sf-brand">{t('appName')}</span>
      <div className="sf-actions" role="group" aria-label={t('groupHistory')}>
        <button type="button" onClick={onUndo} disabled={!canUndo} title={t('undoTitle')}>
          {t('undo')}
        </button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title={t('redoTitle')}>
          {t('redo')}
        </button>
      </div>
      <div className="sf-actions" role="group" aria-label={t('groupLayout')}>
        <button
          type="button"
          className={`sf-primary${aligning ? ' sf-busy' : ''}`}
          onClick={onAlign}
          disabled={!canAlign}
          aria-busy={aligning}
          title={t('alignTitle')}
        >
          {aligning ? t('aligning') : t('align')}
        </button>
        <button type="button" onClick={onToggleDirection} title={t('directionTitle')}>
          {direction === 'DOWN' ? t('directionDown') : t('directionRight')}
        </button>
        <button
          type="button"
          className={autoLayout ? 'sf-toggle-on' : undefined}
          onClick={onToggleAutoLayout}
          aria-pressed={autoLayout}
          title={t('autoLayoutTitle')}
        >
          {t('autoLayout')}
        </button>
      </div>
      <DrawModeControls
        mode={props.mode}
        onModeChange={props.onModeChange}
        pendingCount={props.pendingCount}
        onFormat={props.onFormat}
      />
      <div className="sf-actions" role="group" aria-label={t('groupFile')}>
        <button type="button" onClick={onOpen} title={t('openTitle')}>
          {t('open')}
        </button>
        <button type="button" onClick={onSave} title={t('saveTitle')}>
          {t('save')}
        </button>
        <ExportMenu onExport={onExport} disabled={!canExport} />
      </div>
      <div className="sf-actions">
        <button type="button" onClick={onClear} disabled={!canClear} title={t('clearTitle')}>
          {t('clear')}
        </button>
      </div>
      <div className="sf-actions" role="group" aria-label={t('groupSettings')}>
        <SettingsMenu settings={props.settings} />
        <ThemeToggle mode={props.themeMode} onChange={props.onThemeModeChange} />
        <LanguageSelect />
      </div>
      {notice ? (
        <span
          className={notice.kind === 'error' ? 'sf-error' : 'sf-info'}
          role={notice.kind === 'error' ? 'alert' : 'status'}
          title={notice.detail}
        >
          {t(notice.key, notice.params)}
          <button
            type="button"
            className="sf-dismiss"
            onClick={onDismissNotice}
            aria-label={t('dismiss')}
            title={t('dismiss')}
          >
            ×
          </button>
        </span>
      ) : (
        <span className="sf-hint">{t('hint')}</span>
      )}
    </header>
  );
}
