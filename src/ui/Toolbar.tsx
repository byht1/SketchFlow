import type { LayoutDirection } from '../model/types.ts';
import { t } from './i18n.ts';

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
  /** Message of the last failed layout, or null. */
  layoutError: string | null;
}

export function Toolbar(props: ToolbarProps) {
  const { onUndo, onRedo, onClear, canUndo, canRedo, canClear } = props;
  const { onAlign, canAlign, aligning, direction, onToggleDirection } = props;
  const { autoLayout, onToggleAutoLayout, layoutError } = props;
  return (
    <header className="sf-toolbar">
      <span className="sf-brand">{t('appName')}</span>
      <span className="sf-hint">{t('hint')}</span>
      <div className="sf-actions">
        <button type="button" onClick={onUndo} disabled={!canUndo} title={t('undoTitle')}>
          {t('undo')}
        </button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title={t('redoTitle')}>
          {t('redo')}
        </button>
        <button type="button" onClick={onClear} disabled={!canClear} title={t('clearTitle')}>
          {t('clear')}
        </button>
      </div>
      <div className="sf-actions" role="group" aria-label={t('align')}>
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
      {layoutError && (
        <span className="sf-error" role="alert" title={layoutError}>
          {t('layoutError')}
        </span>
      )}
    </header>
  );
}
