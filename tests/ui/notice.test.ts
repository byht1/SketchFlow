import { describe, expect, it } from 'vitest';
import { SketchFlowFileError } from '../../src/export';
import { openErrorNotice } from '../../src/ui/notice';

describe('openErrorNotice', () => {
  it('maps file error codes to translated message keys', () => {
    const notice = (code: ConstructorParameters<typeof SketchFlowFileError>[0]) =>
      openErrorNotice(new SketchFlowFileError(code, 'raw detail')).key;
    expect(notice('not-json')).toBe('openErrorNotJson');
    expect(notice('not-sketchflow')).toBe('openErrorNotSketchflow');
    expect(notice('newer-version')).toBe('openErrorNewerVersion');
    expect(notice('invalid')).toBe('openErrorInvalid');
  });

  it('keeps the raw English message as the detail', () => {
    const n = openErrorNotice(
      new SketchFlowFileError('invalid', 'diagram.nodes must be an object'),
    );
    expect(n).toMatchObject({ kind: 'error', detail: 'diagram.nodes must be an object' });
  });

  it('passes the size limit for a too-large file', () => {
    const n = openErrorNotice(new SketchFlowFileError('too-large', 'x'));
    expect(n).toMatchObject({ key: 'openErrorTooLarge', params: { max: 20 } });
  });

  it('falls back to the generic message for other errors', () => {
    expect(openErrorNotice(new Error('NotReadableError'))).toMatchObject({
      key: 'openError',
      detail: 'NotReadableError',
    });
    expect(openErrorNotice('weird').key).toBe('openError');
  });
});
