# 🗂️ Folders Ultimate

Ein All-in-one-Plugin für den Dateiexplorer von Obsidian:

1. **Sortieren, Anpinnen, Verstecken** – eigene Reihenfolge per Drag & Drop, Sortierung pro Ordner, angepinnte Einträge oben, versteckte Ordner und Notizen (Kern von [Flexplorer](https://github.com/kh4f/flexplorer)).
2. **Icons** – ein einheitliches Icon für alle Ordner bzw. alle Notizen *und* ein eigenes Icon für einzelne Ordner oder Notizen. Lucide-Icons, Emojis oder eigene Bilder, jeweils in frei wählbarer Farbe.
3. **Farben** – Ordner- und Notiznamen, Icons und Hintergründe einfärben: eine Farbe für alle, mehrere Farben als Palette oder Verlauf mit Abstufungen – und gleichzeitig eine eigene Farbe für einen bestimmten Ordner.

<p>
  <img src="assets/gradient-light.png" width="49%" alt="Verlauf im hellen Theme">
  <img src="assets/gradient-dark.png" width="49%" alt="Verlauf im dunklen Theme">
</p>

## Funktionen

### Sortieren, Anpinnen, Verstecken

Alles aus Flexplorer 5.2.3:

- Eigene Reihenfolge per Drag & Drop, auch über Ordner hinweg und für mehrere markierte Einträge
- Sortierreihenfolge pro Ordner (eigene, Name, Erstellt, Geändert – auf- oder absteigend), „Ordner zuerst“, Standardreihenfolge, „Auf alle Ordner anwenden“
- **Anpinnen** (Rechtsklick → *Pin*): bleibt oben im Ordner
- **Verstecken** (Rechtsklick → *Hide*) oder per Muster wie `*.png`, `/Vorlagen`, `Archiv/**`; „Show hidden“ im Sortiermenü zeigt alles wieder
- Klickbares Sortier-Symbol neben jedem Ordner

### Icons

- **Für alle**: Icon für alle geschlossenen Ordner, eigenes Icon für geöffnete Ordner, Icon für alle Notizen
- **Pro Dateityp**: PDFs, Bilder, Canvas, Code, Tabellen … bekommen automatisch ein eigenes Icon und auf Wunsch eine eigene Farbe
- **Pro Eintrag**: Rechtsklick → *Change icon…* – über 1.700 Lucide-Icons und 1.900 Emojis, durchsuchbar nach Name *und* englischem Stichwort (z. B. findet „money“ auch `wallet`, `coins` …), oder eigene Bilder (SVG, PNG, WebP …)
- **Icon-Farbe**: für alle Ordner, alle Notizen, pro Dateityp oder pro Eintrag – direkt im Icon-Auswahlfenster
- Icon-Größe einstellbar, Dateiendungs-Label (PDF, PNG …) ausblendbar

<img src="assets/icon-picker.png" width="70%" alt="Icon-Auswahl mit Suche und Farbe">

### Farben

- **Für alle**: Namensfarbe, Hintergrund, fett, kursiv und Schriftgröße für *alle Ordner* bzw. *alle Dateien*
- **Automatische Ordnerfarben** (Einstellungen → *Colors*):
  - *Single color* – eine Farbe für alle Ordner
  - *Palette* – die Farben der Palette nacheinander
  - *Gradient* – ein fließender Verlauf durch die Palettenfarben
  - wahlweise nur für **oberste Ordner** (Inhalt übernimmt die Farbe) oder für **jede Ebene**
  - **Abstufung pro Ebene**: Unterordner und Notizen werden mit jeder Ebene sanft heller/blasser („Fade per level“)
  - einzeln schaltbar: Namen, Icons, Hintergründe, Einrückungslinien
  - Farben folgen der angezeigten Reihenfolge – inklusive eigener Sortierung und angepinnter Ordner
  - Paletten-Vorlagen: Theme-Farben, *Colored sidebar*, Regenbogen, Pastell, Sonnenuntergang, Ozean, Wald, Akzent-Abstufungen – oder eigene Farben
  - Ein-Klick-Look *„Colored sidebar look“*
- **Pro Ordner / Notiz**: Rechtsklick → *Edit style…* oder schnell über *Color* → Farbe. Eine Farbe am Eintrag gewinnt immer über die automatischen Farben. Mit *„Pass colors to contents“* gibt ein Ordner seine Farbe abgestuft an seinen Inhalt weiter.

<p>
  <img src="assets/style-dialog.png" width="49%" alt="Stil-Dialog">
  <img src="assets/palette-every-level.png" width="49%" alt="Palette auf jeder Ebene">
</p>

### Regeln

Einstellungen → *Rules*: Jeder Eintrag, der zu einem Muster passt, bekommt Icon und Farben – z. B. `*.pdf` → rotes Icon, `Archiv/**` → grau und kursiv, `/Projekte/*` → Raketen-Icon. Gleiche Mustersyntax wie bei den Versteck-Mustern, wahlweise nur für Dateien, nur für Ordner oder beides. Obere Regeln haben Vorrang; per Ziehen umsortierbar.

### Reihenfolge, wer gewinnt

Von schwach nach stark:

`Standard für alle Ordner/Dateien` → `Farben pro Dateityp` → `automatische Ordnerfarben` → `Regeln` → `vom Elternordner weitergegebene Farbe` → `Stil des Eintrags selbst`

### Weiteres

- Mehrfachauswahl: mehrere Einträge markieren → Rechtsklick → Icon/Stil/Farbe für alle
- Umbenennen und Verschieben behalten Icons und Stile, Kopieren übernimmt sie, Löschen entfernt sie
- Befehle: *Change icon of the current note*, *Edit style of the current note*, *Edit style of the current note's folder*, *Toggle hidden items*
- Helles und dunkles Theme: Vorgabefarben nutzen die Theme-Variablen
- Notizen werden nie verändert, alles steht in den Plugin-Einstellungen; eigene Bilder liegen im Plugin-Ordner (`.obsidian/plugins/folders-ultimate/icons`)

## Installation

### Mit BRAT (empfohlen, bekommt Updates)

1. Das Community-Plugin **BRAT** installieren und aktivieren.
2. BRAT → *Add beta plugin* → `Mai1153/Obsidian-Folders-Ultimate` eintragen.
3. Unter *Community plugins* **Folders Ultimate** aktivieren.

### Manuell

1. Aus dem neuesten [Release](https://github.com/Mai1153/Obsidian-Folders-Ultimate/releases) die Dateien `main.js`, `manifest.json` und `styles.css` laden.
2. In den Ordner `<Vault>/.obsidian/plugins/folders-ultimate/` kopieren.
3. Obsidian neu laden und **Folders Ultimate** unter *Community plugins* aktivieren.

### Selbst bauen

```bash
bun install
```

```bash
bun run build
```

Danach `main.js`, `manifest.json` und `styles.css` wie oben kopieren.

### Hinweise

- **Flexplorer, Iconize, Iconic, Folder Sty1es** oder ähnliche Explorer-Plugins bitte deaktivieren – sie greifen in dieselben Stellen ein.
- **Umstieg von Flexplorer**: Die Datei `.obsidian/plugins/flexplorer/data.json` kann 1:1 nach `.obsidian/plugins/folders-ultimate/data.json` kopiert werden (vor dem ersten Aktivieren); Reihenfolgen, Pins und versteckte Einträge bleiben erhalten.
- Benötigt Obsidian 1.13 oder neuer, läuft auf Desktop und Mobil.

## Danksagung

Folders Ultimate übernimmt Code und Ideen aus [Flexplorer](https://github.com/kh4f/flexplorer) (kh4f), [Folder Sty1es](https://github.com/ha1ssam/obsidian-folder-sty1es) (Haissam Makki), [Obsidian Colored Sidebar](https://github.com/CyanVoxel/Obsidian-Colored-Sidebar) (CyanVoxel), [Iconic](https://github.com/gfxholo/iconic) (Holo) und [Iconize](https://github.com/FlorianWoelki/obsidian-iconize) (Florian Woelki). Details in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Lizenz

MIT – siehe [LICENSE](LICENSE).
