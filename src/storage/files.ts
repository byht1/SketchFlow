/** Browser file helpers: download a file, pick and read a local file. */
import { SketchFlowFileError } from '../export/json.ts';

/** Largest file Open accepts (bytes). */
export const MAX_OPEN_BYTES = 20 * 1024 * 1024;

const pad = (n: number) => String(n).padStart(2, '0');

/** File name like `sketchflow-2026-12-18-1430.svg` (local time). */
export function fileName(ext: string, date: Date = new Date(), base = 'sketchflow'): string {
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${base}-${stamp}${ext}`;
}

/** Start a download of `blob` as `name`. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const downloadText = (text: string, name: string, mime: string): void =>
  downloadBlob(new Blob([text], { type: mime }), name);

/** Let the user pick one file. Resolves null if the dialog is cancelled. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

/** Read a picked file as text; refuses files larger than `maxBytes`. */
export async function readFileText(file: File, maxBytes = MAX_OPEN_BYTES): Promise<string> {
  if (file.size > maxBytes)
    throw new SketchFlowFileError(
      'too-large',
      `The file is too large (${Math.round(file.size / 1024 / 1024)} MB).`,
    );
  return file.text();
}
