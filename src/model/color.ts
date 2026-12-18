/**
 * Colour values with optional transparency. Pure.
 *
 * Stored form: lower-case `#rrggbb` when opaque, `#rrggbbaa` when the alpha is
 * below 1 (`#rrggbbff` is normalized to `#rrggbb`). The alpha is one byte
 * (0–255); the UI shows it as a whole percent.
 */

export interface Rgba {
  /** 0–255 each. */
  r: number;
  g: number;
  b: number;
  /** 0–1. */
  a: number;
}

export interface Hsva {
  /** 0–360. */
  h: number;
  /** 0–100 each. */
  s: number;
  v: number;
  /** 0–1. */
  a: number;
}

const STORED = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const INPUT = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hex2 = (n: number) =>
  Math.round(clamp(n, 0, 255))
    .toString(16)
    .padStart(2, '0');

/** An alpha (0–1) as the stored byte (0–255). */
export const alphaToByte = (a: number): number => Math.round(clamp(a, 0, 1) * 255);

/** An alpha (0–1) as a whole percent (0–100), as the UI shows it. */
export const alphaToPercent = (a: number): number => Math.round((alphaToByte(a) / 255) * 100);

/** A percent (0–100, clamped) as an alpha (0–1) that survives the byte round trip. */
export const percentToAlpha = (p: number): number =>
  Number.isFinite(p) ? alphaToByte(clamp(p, 0, 100) / 100) / 255 : 1;

/** `{r,g,b,a}` in stored form (`#rrggbb` if opaque, else `#rrggbbaa`). */
export function formatColor({ r, g, b, a }: Rgba): string {
  const byte = alphaToByte(a);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${byte === 255 ? '' : hex2(byte)}`;
}

/** Channels of a stored or input colour (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`). Null if invalid. */
export function parseRgba(v: unknown): Rgba | null {
  if (typeof v !== 'string') return null;
  const m = INPUT.exec(v.trim());
  if (!m) return null;
  let digits = m[1]!;
  if (digits.length <= 4) digits = [...digits].map((c) => c + c).join('');
  const n = (i: number) => parseInt(digits.slice(i * 2, i * 2 + 2), 16);
  return { r: n(0), g: n(1), b: n(2), a: digits.length === 8 ? n(3) / 255 : 1 };
}

/**
 * What a user typed (3, 4, 6 or 8 hex digits, with or without `#`, any case,
 * surrounding spaces allowed) in stored form; null if it is anything else.
 */
export function parseColorInput(v: unknown): string | null {
  const c = parseRgba(v);
  return c ? formatColor(c) : null;
}

/**
 * `v` in stored form if it is exactly `#rrggbb` or `#rrggbbaa` (any case);
 * null for anything else (short forms, names, `rgba(...)`, `url(...)`).
 */
export const parseHexColor = (v: unknown): string | null =>
  typeof v === 'string' && STORED.test(v) ? formatColor(parseRgba(v)!) : null;

/** The opaque `#rrggbb` part and the alpha (0–1) of a stored colour. */
export function splitAlpha(color: string): { hex: string; alpha: number } {
  const c = parseRgba(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  return { hex: formatColor({ ...c, a: 1 }), alpha: c.a };
}

/** `color` with its alpha replaced by `alpha` (0–1), in stored form. */
export function withAlpha(color: string, alpha: number): string {
  const c = parseRgba(color) ?? { r: 0, g: 0, b: 0, a: 1 };
  return formatColor({ ...c, a: alpha });
}

/** An alpha as an SVG/CSS opacity value: at most 3 decimals, no trailing zeros. */
export const opacityValue = (alpha: number): string => String(Math.round(alpha * 1000) / 1000);

/** `top` painted over the opaque `under`: an opaque `#rrggbb`. */
export function composite(top: string, under: string): string {
  const t = parseRgba(top) ?? { r: 0, g: 0, b: 0, a: 1 };
  const u = parseRgba(under) ?? { r: 255, g: 255, b: 255, a: 1 };
  const mix = (x: number, y: number) => x * t.a + y * (1 - t.a);
  return formatColor({ r: mix(t.r, u.r), g: mix(t.g, u.g), b: mix(t.b, u.b), a: 1 });
}

/** HSV (+alpha) to RGB (+alpha). */
export function hsvaToRgba({ h, s, v, a }: Hsva): Rgba {
  const hh = (((h % 360) + 360) % 360) / 60;
  const ss = clamp(s, 0, 100) / 100;
  const vv = clamp(v, 0, 100) / 100;
  const f = (n: number) => {
    const k = (n + hh) % 6;
    return (vv - vv * ss * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return { r: f(5), g: f(3), b: f(1), a };
}

/** RGB (+alpha) to HSV (+alpha). Gray has hue 0. */
export function rgbaToHsva({ r, g, b, a }: Rgba): Hsva {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb);
  const d = max - Math.min(rr, gg, bb);
  let h = 0;
  if (d > 0) {
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max === 0 ? 0 : (d / max) * 100, v: max * 100, a };
}

/** A stored colour from HSV (+alpha). */
export const hsvaToColor = (c: Hsva): string => formatColor(hsvaToRgba(c));
