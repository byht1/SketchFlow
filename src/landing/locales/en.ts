/**
 * English landing page strings: the reference dictionary. Every other language
 * has the same keys (tests/landing/i18n.test.ts). The editor's own strings live
 * in src/ui/locales.
 */
export const en = {
  metaTitle: 'SketchFlow: sketch a diagram by hand, get it aligned in one click',
  metaDescription:
    'A free, open-source diagram editor in the browser. Draw shapes and arrows freehand; one click lays out the whole graph cleanly.',
  skipToContent: 'Skip to content',
  navLabel: 'Main',
  navHowItWorks: 'How it works',
  navFeatures: 'Features',
  heroTitle: 'Sketch by hand. Get a clean, aligned diagram in one click.',
  heroLead:
    'Draw boxes, circles, diamonds and arrows freehand. SketchFlow recognizes every stroke, and one click on Align lays out the whole graph: equal sizes, a tidy grid, straight arrows.',
  ctaOpen: 'Open editor',
  ctaGithub: 'GitHub',
  ctaNote: 'Free and open source. Runs in your browser, no sign-up.',
  illustrationTitle: 'From sketch to diagram',
  illustrationSketch: 'Your sketch',
  illustrationAligned: 'After Align',
  illustrationSketchAlt: 'A hand-drawn flowchart with wobbly shapes and crooked arrows.',
  illustrationAlignedAlt:
    'The same flowchart after Align: equal shapes on a grid, connected by straight arrows.',
  illustrationReplay: 'Replay',
  sampleIdea: 'Idea',
  sampleSketch: 'Sketch',
  sampleCheck: 'Clear?',
  sampleLabel: 'Add labels',
  sampleAlign: 'Align',
  sampleYes: 'yes',
  sampleNo: 'no',
  stepsTitle: 'How it works',
  stepDrawTitle: 'Draw',
  stepDrawText:
    'Sketch shapes and arrows with a mouse, a touchpad or a pen. You do not need a palette, and you do not drag blocks into place.',
  stepRecognizedTitle: 'Recognized',
  stepRecognizedText:
    'Each stroke turns into a clean shape or arrow. Arrows attach to the shapes they touch and follow them.',
  stepAlignTitle: 'Align',
  stepAlignText:
    'One click (or Shift+A) lays out the whole graph and animates every shape into its place.',
  featuresTitle: 'Features',
  featureRecognitionTitle: 'Local recognition',
  featureRecognitionText:
    'Strokes become rectangles, ellipses, diamonds, lines and arrows right in your browser. No server and no AI model needed.',
  featureLayoutTitle: 'Graph-aware layout',
  featureLayoutText:
    'Align places the whole graph with elkjs: layered, top-down or left-right, with orthogonal arrows.',
  featurePortsTitle: 'Fixed connection points',
  featurePortsText:
    'Every shape has four connection points: top, right, bottom and left. Arrows snap to them, stay on them when you move or resize a shape, and keep them through Align.',
  featureSketchTitle: 'Sketch mode: draw everything, format once',
  featureSketchText:
    'Sketch the whole diagram without interruptions, then press Format. Boxes drawn with several strokes, arrows with a separate head and connectors all become a clean, aligned diagram in one undo step.',
  featureGuidesTitle: 'Smart alignment guides',
  featureGuidesText:
    'Move, resize or place a shape by hand and it snaps to the edges and centers of the others, to equal gaps and to equal sizes. Guides show why; hold Alt to move freely.',
  featureToolsTitle: 'Tools and a shape library',
  featureToolsText:
    'Select, erase, draw straight arrows and add text. Drag rounded boxes, cylinders and other shapes from the library, or keep sketching them.',
  featureColorsTitle: 'Colours',
  featureColorsText:
    'Give lines, fills and text a colour of their own, with opacity. Pick one in the colour picker or take a preset that reads well in light and dark themes. Your colours stay at hand, and every export keeps them.',
  featureHistoryTitle: 'Undo and redo',
  featureHistoryText:
    'Every stroke, move, label and layout can be undone. One undo reverts a stroke together with its automatic layout.',
  featureLabelsTitle: 'Labels',
  featureLabelsText:
    'Double-click a shape or an arrow and type. Long labels wrap, and the layout makes room for them.',
  featureExportTitle: 'Export',
  featureExportText:
    'SVG and PNG images, draw.io and Mermaid, plus a JSON file you can open again later.',
  featureOfflineTitle: 'Works offline',
  featureOfflineText:
    'After the first visit the editor runs without a network. Your diagram autosaves in the browser.',
  featureThemeTitle: 'Dark theme',
  featureThemeText: 'Light, dark, or follow your system. Exported images always stay light.',
  featureLanguagesTitle: 'Three languages',
  featureLanguagesText:
    'English, German and Ukrainian. SketchFlow picks one from your browser settings.',
  featureOpenSourceTitle: 'MIT open source',
  featureOpenSourceText: 'Read the code, change it, run it yourself. Contributions are welcome.',
  compareTitle: 'Why SketchFlow',
  compareText:
    'draw.io and yEd make you drag blocks from a palette, one by one. Whiteboards straighten a single shape you drew, but the diagram stays as messy as your sketch. SketchFlow straightens the whole graph.',
  footerLicense: 'Released under the MIT License.',
  footerSource: 'Source code on GitHub',
  footerCredit: 'Layout made with {elkjs}.',
};

export type LandingDictionary = Record<keyof typeof en, string>;
export type LandingKey = keyof LandingDictionary;
