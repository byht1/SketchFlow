import type { RecognitionLabel } from '../recognition/types.ts';
import type { MessageKey } from './i18n.ts';
import { useT } from './i18nContext.ts';
import { RECORD_KINDS } from './record.ts';

const kindLabelKey: Record<RecognitionLabel, MessageKey> = {
  rectangle: 'kindRectangle',
  ellipse: 'kindEllipse',
  diamond: 'kindDiamond',
  line: 'kindLine',
  arrow: 'kindArrow',
  arrowhead: 'kindArrowhead',
  path: 'kindPath',
  unknown: 'kindUnknown',
};

interface RecordPanelProps {
  kind: RecognitionLabel;
  count: number;
  last: { label: RecognitionLabel; confidence: number } | null;
  onKindChange: (kind: RecognitionLabel) => void;
  onDownload: () => void;
  onReset: () => void;
}

/** Dev panel of the "record stroke" mode (see record.ts). */
export function RecordPanel({
  kind,
  count,
  last,
  onKindChange,
  onDownload,
  onReset,
}: RecordPanelProps) {
  const t = useT();
  return (
    <aside className="sf-record" aria-label={t('recordTitle')}>
      <strong>{t('recordTitle')}</strong>
      <label>
        {t('recordKind')}{' '}
        <select value={kind} onChange={(e) => onKindChange(e.target.value as RecognitionLabel)}>
          {RECORD_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(kindLabelKey[k])}
            </option>
          ))}
        </select>
      </label>
      <span>
        {t('recordCount')}: {count}
      </span>
      {last && (
        <span className={last.label === kind ? 'sf-ok' : 'sf-miss'}>
          {t('recordLast')}: {t(kindLabelKey[last.label])} ({last.confidence.toFixed(2)})
        </span>
      )}
      <div className="sf-record-actions">
        <button type="button" onClick={onDownload} disabled={count === 0}>
          {t('recordDownload')}
        </button>
        <button type="button" onClick={onReset} disabled={count === 0}>
          {t('recordReset')}
        </button>
      </div>
      <small>{t('recordHint')}</small>
    </aside>
  );
}
