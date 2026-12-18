import { t } from './i18n.ts';

export function Toolbar({ onClear, canClear }: { onClear: () => void; canClear: boolean }) {
  return (
    <header className="sf-toolbar">
      <span className="sf-brand">{t('appName')}</span>
      <span className="sf-hint">{t('hint')}</span>
      <button type="button" onClick={onClear} disabled={!canClear} title={t('clearTitle')}>
        {t('clear')}
      </button>
    </header>
  );
}
