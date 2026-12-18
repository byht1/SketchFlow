/**
 * Tiny i18n: one dictionary per locale, chosen from `navigator.language`.
 * Default is English. All UI strings go through `t(key)`.
 */
const en = {
  appName: 'SketchFlow',
  hint: 'Draw boxes, circles, diamonds and arrows. Drag a shape by its middle; start an arrow at its edge. Double-click to label.',
  undo: 'Undo',
  undoTitle: 'Undo (Ctrl+Z)',
  redo: 'Redo',
  redoTitle: 'Redo (Ctrl+Shift+Z or Ctrl+Y)',
  clear: 'Clear',
  clearTitle: 'Remove everything from the canvas (can be undone)',
  align: 'Align',
  aligning: 'Aligning…',
  alignTitle: 'Lay out the whole diagram: equal sizes, grid, clean arrows (Shift+A)',
  directionDown: '↓ Top-down',
  directionRight: '→ Left-right',
  directionTitle: 'Layout direction (click to switch; re-aligns the diagram)',
  autoLayout: 'Auto',
  autoLayoutTitle: 'Align automatically shortly after each new shape or arrow',
  layoutError: 'Could not align the diagram',
  canvasLabel: 'Drawing canvas',
  labelEditor: 'Label',
  labelPlaceholder: 'Type a label…',
  emptyHint: 'Draw boxes and arrows here…',
  emptyHintMore: 'Double-click a shape or an arrow to label it. Press Align to tidy up.',
  open: 'Open',
  openTitle: 'Open a .sketchflow.json file (Ctrl+O)',
  save: 'Save',
  saveTitle: 'Save the diagram as a .sketchflow.json file (Ctrl+S)',
  export: 'Export',
  exportTitle: 'Export the diagram as an image or for other tools',
  exportSvg: 'SVG image',
  exportPng: 'PNG image',
  exportDrawio: 'draw.io (.drawio)',
  exportMermaid: 'Mermaid (.mmd)',
  copyMermaid: 'Copy Mermaid',
  copied: 'Mermaid copied to the clipboard',
  copyFailed: 'Could not copy to the clipboard',
  openError: 'Could not open the file',
  exportError: 'Export failed',
  dismiss: 'Dismiss',
  recordTitle: 'Record strokes',
  recordKind: 'Expected kind',
  recordCount: 'Recorded',
  recordLast: 'Last stroke',
  recordDownload: 'Download JSON',
  recordReset: 'Reset',
  recordHint: 'Alt+R toggles this panel',
  kindRectangle: 'rectangle',
  kindEllipse: 'ellipse',
  kindDiamond: 'diamond',
  kindLine: 'line',
  kindArrow: 'arrow',
  kindArrowhead: 'arrowhead',
  kindUnknown: 'unknown',
} as const;

export type MessageKey = keyof typeof en;
export type Locale = 'en' | 'uk';

const uk: Record<MessageKey, string> = {
  appName: 'SketchFlow',
  hint: 'Малюйте прямокутники, кола, ромби і стрілки. Фігуру тягніть за середину, стрілку починайте від краю. Подвійний клік — підпис.',
  undo: 'Скасувати',
  undoTitle: 'Скасувати (Ctrl+Z)',
  redo: 'Повторити',
  redoTitle: 'Повторити (Ctrl+Shift+Z або Ctrl+Y)',
  clear: 'Очистити',
  clearTitle: 'Прибрати все з полотна (можна скасувати)',
  align: 'Вирівняти',
  aligning: 'Вирівнюю…',
  alignTitle: 'Перекласти всю схему: однакові розміри, сітка, охайні стрілки (Shift+A)',
  directionDown: '↓ Згори вниз',
  directionRight: '→ Зліва направо',
  directionTitle: 'Напрямок розкладки (клік перемикає і вирівнює схему)',
  autoLayout: 'Авто',
  autoLayoutTitle: 'Вирівнювати автоматично невдовзі після кожної нової фігури чи стрілки',
  layoutError: 'Не вдалося вирівняти схему',
  canvasLabel: 'Полотно для малювання',
  labelEditor: 'Підпис',
  labelPlaceholder: 'Введіть підпис…',
  emptyHint: 'Малюйте тут прямокутники і стрілки…',
  emptyHintMore: 'Подвійний клік по фігурі чи стрілці додає підпис. «Вирівняти» наводить лад.',
  open: 'Відкрити',
  openTitle: 'Відкрити файл .sketchflow.json (Ctrl+O)',
  save: 'Зберегти',
  saveTitle: 'Зберегти схему у файл .sketchflow.json (Ctrl+S)',
  export: 'Експорт',
  exportTitle: 'Експортувати схему як зображення або для інших програм',
  exportSvg: 'Зображення SVG',
  exportPng: 'Зображення PNG',
  exportDrawio: 'draw.io (.drawio)',
  exportMermaid: 'Mermaid (.mmd)',
  copyMermaid: 'Копіювати Mermaid',
  copied: 'Mermaid скопійовано в буфер обміну',
  copyFailed: 'Не вдалося скопіювати в буфер обміну',
  openError: 'Не вдалося відкрити файл',
  exportError: 'Не вдалося експортувати',
  dismiss: 'Закрити',
  recordTitle: 'Запис штрихів',
  recordKind: 'Очікуваний тип',
  recordCount: 'Записано',
  recordLast: 'Останній штрих',
  recordDownload: 'Завантажити JSON',
  recordReset: 'Скинути',
  recordHint: 'Alt+R вмикає і вимикає цю панель',
  kindRectangle: 'прямокутник',
  kindEllipse: 'еліпс',
  kindDiamond: 'ромб',
  kindLine: 'лінія',
  kindArrow: 'стрілка',
  kindArrowhead: 'наконечник',
  kindUnknown: 'невідомо',
};

export const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, uk };

export function pickLocale(language: string | undefined): Locale {
  return language?.toLowerCase().startsWith('uk') ? 'uk' : 'en';
}

export const translate = (locale: Locale, key: MessageKey): string => dictionaries[locale][key];

const currentLocale: Locale = pickLocale(
  typeof navigator === 'undefined' ? undefined : navigator.language,
);

export const locale = (): Locale => currentLocale;

export const t = (key: MessageKey): string => translate(currentLocale, key);
