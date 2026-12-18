import type { LandingDictionary } from './en.ts';

/** German landing page strings. */
export const de: LandingDictionary = {
  metaTitle: 'SketchFlow: Diagramme von Hand skizzieren, mit einem Klick ausrichten',
  metaDescription:
    'Ein freier Open-Source-Diagrammeditor im Browser. Formen und Pfeile frei zeichnen; ein Klick ordnet den ganzen Graphen sauber an.',
  skipToContent: 'Zum Inhalt springen',
  navLabel: 'Hauptnavigation',
  navHowItWorks: 'So funktioniert’s',
  navFeatures: 'Funktionen',
  heroTitle: 'Von Hand skizzieren. Mit einem Klick zum sauberen Diagramm.',
  heroLead:
    'Zeichnen Sie Kästen, Kreise, Rauten und Pfeile einfach freihand. SketchFlow erkennt jeden Strich, und ein Klick auf „Ausrichten“ ordnet den ganzen Graphen an: gleich große Formen, ein ordentliches Raster, gerade Pfeile.',
  ctaOpen: 'Editor öffnen',
  ctaGithub: 'GitHub',
  ctaNote: 'Kostenlos und Open Source. Läuft im Browser, ohne Anmeldung.',
  illustrationTitle: 'Von der Skizze zum Diagramm',
  illustrationSketch: 'Ihre Skizze',
  illustrationAligned: 'Nach dem Ausrichten',
  illustrationSketchAlt:
    'Ein handgezeichnetes Flussdiagramm mit wackeligen Formen und schiefen Pfeilen.',
  illustrationAlignedAlt:
    'Dasselbe Flussdiagramm nach dem Ausrichten: gleich große Formen im Raster, verbunden durch gerade Pfeile.',
  illustrationReplay: 'Noch einmal',
  sampleIdea: 'Idee',
  sampleSketch: 'Skizze',
  sampleCheck: 'Klar?',
  sampleLabel: 'Beschriften',
  sampleAlign: 'Ausrichten',
  sampleYes: 'ja',
  sampleNo: 'nein',
  stepsTitle: 'So funktioniert’s',
  stepDrawTitle: 'Zeichnen',
  stepDrawText:
    'Skizzieren Sie Formen und Pfeile mit Maus, Touchpad oder Stift. Sie brauchen keine Palette und schieben keine Blöcke mühsam zurecht.',
  stepRecognizedTitle: 'Erkannt',
  stepRecognizedText:
    'Aus jedem Strich wird eine saubere Form oder ein Pfeil. Pfeile hängen an den Formen, die sie berühren, und wandern mit.',
  stepAlignTitle: 'Ausrichten',
  stepAlignText:
    'Ein Klick (oder Umschalt+A) ordnet den ganzen Graphen an und lässt jede Form animiert an ihren Platz gleiten.',
  featuresTitle: 'Funktionen',
  featureRecognitionTitle: 'Lokale Erkennung',
  featureRecognitionText:
    'Striche werden direkt im Browser zu Rechtecken, Ellipsen, Rauten, Linien und Pfeilen. Ganz ohne Server und ohne KI-Modell.',
  featureLayoutTitle: 'Layout für den ganzen Graphen',
  featureLayoutText:
    '„Ausrichten“ platziert den gesamten Graphen mit elkjs: in Ebenen, von oben nach unten oder von links nach rechts, mit rechtwinkligen Pfeilen.',
  featurePortsTitle: 'Feste Verbindungspunkte',
  featurePortsText:
    'Jede Form hat vier Verbindungspunkte: oben, rechts, unten und links. Pfeile rasten dort ein, bleiben beim Verschieben und Skalieren daran und behalten sie auch beim Ausrichten.',
  featureSketchTitle: 'Skizzenmodus: alles zeichnen, einmal formatieren',
  featureSketchText:
    'Zeichnen Sie das ganze Diagramm ohne Unterbrechung und drücken Sie dann „Formatieren“. Formen aus mehreren Strichen, Pfeile mit eigener Spitze und Verbindungen werden in einem Schritt zu einem sauberen, ausgerichteten Diagramm. Ein Rückgängig holt die Skizze zurück.',
  featureGuidesTitle: 'Intelligente Hilfslinien',
  featureGuidesText:
    'Verschieben, skalieren oder platzieren Sie eine Form von Hand: Sie rastet an Kanten und Mitten anderer Formen, an gleichen Abständen und gleichen Größen ein. Hilfslinien zeigen den Grund; mit gedrückter Alt-Taste bewegen Sie frei.',
  featureToolsTitle: 'Werkzeuge und Formenbibliothek',
  featureToolsText:
    'Auswählen, radieren, gerade Pfeile ziehen und Text setzen. Ziehen Sie abgerundete Kästen, Zylinder und andere Formen aus der Bibliothek oder zeichnen Sie sie weiter von Hand.',
  featureColorsTitle: 'Farben',
  featureColorsText:
    'Linien, Füllungen und Text bekommen eigene Farben, auch mit Deckkraft. Wählen Sie im Farbwähler oder nehmen Sie eine Vorgabe, die im hellen und dunklen Design gut lesbar ist. Ihre Farben bleiben griffbereit, und jeder Export übernimmt sie.',
  featureHistoryTitle: 'Rückgängig und Wiederholen',
  featureHistoryText:
    'Jeder Strich, jede Verschiebung, Beschriftung und Anordnung lässt sich zurücknehmen. Ein Schritt zurück entfernt einen Strich samt automatischem Layout.',
  featureLabelsTitle: 'Beschriftungen',
  featureLabelsText:
    'Doppelklicken Sie auf eine Form oder einen Pfeil und tippen Sie los. Lange Texte werden umbrochen, und das Layout schafft Platz dafür.',
  featureExportTitle: 'Export',
  featureExportText:
    'SVG- und PNG-Bilder, draw.io und Mermaid sowie eine JSON-Datei, die Sie später wieder öffnen können.',
  featureOfflineTitle: 'Funktioniert offline',
  featureOfflineText:
    'Nach dem ersten Besuch läuft der Editor auch ohne Netz. Ihr Diagramm wird automatisch im Browser gespeichert.',
  featureThemeTitle: 'Dunkles Design',
  featureThemeText:
    'Hell, dunkel oder wie im System eingestellt. Exportierte Bilder bleiben immer hell.',
  featureLanguagesTitle: 'Drei Sprachen',
  featureLanguagesText:
    'Englisch, Deutsch und Ukrainisch. SketchFlow wählt die Sprache anhand Ihrer Browsereinstellungen.',
  featureOpenSourceTitle: 'Open Source (MIT)',
  featureOpenSourceText:
    'Lesen Sie den Code, passen Sie ihn an, betreiben Sie ihn selbst. Beiträge sind willkommen.',
  compareTitle: 'Warum SketchFlow',
  compareText:
    'Bei draw.io und yEd ziehen Sie Blöcke einzeln aus einer Palette. Whiteboards begradigen eine einzelne gezeichnete Form, doch das Diagramm bleibt so unordentlich wie Ihre Skizze. SketchFlow begradigt den ganzen Graphen.',
  footerLicense: 'Veröffentlicht unter der MIT-Lizenz.',
  footerSource: 'Quellcode auf GitHub',
  footerCredit: 'Layout mit {elkjs}.',
};
