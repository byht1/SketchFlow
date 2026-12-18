/** Small helpers for writing XML text by hand. */

// Characters XML 1.0 does not allow at all, and unpaired UTF-16 surrogates.
// eslint-disable-next-line no-control-regex
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const LONE_SURROGATES = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Remove characters that would make an XML document invalid. */
export const stripInvalidXml = (s: string): string =>
  s.replace(INVALID_XML_CHARS, '').replace(LONE_SURROGATES, '');

/** Escape text for XML element content and (double- or single-quoted) attributes. */
export function escapeXml(s: string): string {
  return stripInvalidXml(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\n/g, '&#10;')
    .replace(/\r/g, '&#13;')
    .replace(/\t/g, '&#9;');
}

/** Number for an attribute: at most 2 decimals, no "-0". */
export const fmt = (n: number): string => String(Math.round(n * 100) / 100 || 0);
