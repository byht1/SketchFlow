import { t } from './i18n.ts';

export interface ToolbarProps {
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canClear: boolean;
}

export function Toolbar({ onUndo, onRedo, onClear, canUndo, canRedo, canClear }: ToolbarProps) {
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
    </header>
  );
}
