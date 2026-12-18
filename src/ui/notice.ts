/**
 * Toolbar notices (an error or a confirmation). A notice stores a message key, not
 * text, so it re-renders in the new language when the user switches.
 */
import { SketchFlowFileError } from '../export/json.ts';
import type { FileErrorCode } from '../export/json.ts';
import { MAX_OPEN_BYTES } from '../storage/files.ts';
import type { MessageKey, MessageParams } from './i18n.ts';

export interface Notice {
  kind: 'error' | 'info';
  key: MessageKey;
  params?: MessageParams;
  /** Technical detail (English), shown as a tooltip. */
  detail?: string;
}

const FILE_ERROR_KEYS: Record<FileErrorCode, MessageKey> = {
  'not-json': 'openErrorNotJson',
  'not-sketchflow': 'openErrorNotSketchflow',
  'newer-version': 'openErrorNewerVersion',
  'too-large': 'openErrorTooLarge',
  invalid: 'openErrorInvalid',
};

export const errorText = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);

/** The error notice for a failed Open: a translated category, the raw message as detail. */
export function openErrorNotice(err: unknown): Notice {
  const key = err instanceof SketchFlowFileError ? FILE_ERROR_KEYS[err.code] : 'openError';
  const params = key === 'openErrorTooLarge' ? { max: MAX_OPEN_BYTES / 1024 / 1024 } : undefined;
  return { kind: 'error', key, ...(params && { params }), detail: errorText(err) };
}
