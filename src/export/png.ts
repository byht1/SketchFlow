/**
 * PNG export (browser only): draw the SVG export on a canvas. All drawing logic
 * lives in svg.ts; this only rasterizes.
 */
import type { Diagram } from '../model/types.ts';
import { svgDocument } from './svg.ts';

/** Browsers cap canvas sides around 16k-32k px; stay well inside. */
export const MAX_PNG_SIDE = 8192;

/** Scale that keeps both sides within MAX_PNG_SIDE. */
export function pngScale(width: number, height: number, scale: number): number {
  const side = Math.max(width, height, 1);
  return Math.max(0.01, Math.min(scale, MAX_PNG_SIDE / side));
}

export async function toPng(d: Diagram, scale = 2): Promise<Blob> {
  const { svg, width, height } = svgDocument(d);
  const k = pngScale(width, height, scale);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  ctx.scale(k, k);
  ctx.drawImage(img, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'),
  );
}
