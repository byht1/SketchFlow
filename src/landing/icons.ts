/**
 * Small line icons for the landing page (24×24, drawn with `currentColor`).
 * Inline SVG: no icon font, no extra requests.
 */
export const ICONS = {
  logo: '<rect x="3" y="4" width="10" height="7" rx="1.5"/><circle cx="17.5" cy="17.5" r="3.5"/><path class="lp-icon-accent" d="M8 11v6.5h5.5M11.5 15.5l2 2-2 2"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  shapes:
    '<rect x="3" y="3" width="8" height="8" rx="1"/><circle cx="17" cy="7" r="4"/><path d="M7 14l4 4-4 4-4-4z"/><path d="M14 18h7m-3-3 3 3-3 3"/>',
  align:
    '<rect x="8" y="2" width="8" height="5" rx="1"/><rect x="2" y="17" width="8" height="5" rx="1"/><rect x="14" y="17" width="8" height="5" rx="1"/><path d="M12 7v5M6 17v-5h12v5"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  ports:
    '<rect x="4" y="6" width="12" height="10" rx="1.5"/><circle cx="10" cy="6" r="1.6"/><circle cx="16" cy="11" r="1.6"/><circle cx="10" cy="16" r="1.6"/><circle cx="4" cy="11" r="1.6"/><path class="lp-icon-accent" d="M17.6 11H21v8"/>',
  guides:
    '<rect x="6" y="3" width="12" height="6" rx="1"/><rect x="3" y="15" width="18" height="6" rx="1"/><path class="lp-icon-accent" d="M12 1v22"/>',
  cursor: '<path d="M5 3l6 16 2.5-6.5L20 10z"/><path d="M14 14l5 5"/>',
  palette:
    '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2.5-1.5H18a3 3 0 0 0 3-3c0-5-4-9-9-9z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
  history: '<path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="M8 5 4 9l4 4"/>',
  label: '<path d="M3 5h18v10H9l-4 4v-4H3z"/><path d="M7 9h10M7 12h6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  offline:
    '<path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1 .5 9z"/><path d="M9.5 13.5l2 2 3.5-4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  system: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  github:
    '<path d="M9 19c-4 1.3-4-2-6-2.5M15 21v-3.4a3 3 0 0 0-.8-2.3c2.7-.3 5.5-1.3 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.3 4.3 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6 0C6.5 2.6 5.5 2.9 5.5 2.9a4.3 4.3 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.3c0 4.6 2.8 5.6 5.5 6a3 3 0 0 0-.8 2.3V21"/>',
  arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
} as const;

export type IconName = keyof typeof ICONS;

/** An icon as inline SVG; decorative (hidden from screen readers). */
export const icon = (name: IconName, cls = 'lp-icon'): string =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
