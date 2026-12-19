# Prüfprotokoll aus Zeichnungsfoto

Web-App / installierbare PWA für PC und Smartphone: Foto einer technischen Zeichnung aufnehmen
oder hochladen → Blatt ausrichten → KI liest Schriftfeld und Maße → editierbares, druckfertiges
Prüfprotokoll mit vorgeschlagenem Messmittel je Merkmal.

Alles läuft im Browser. Protokolle, Verlauf und eigene Messmittel liegen im `localStorage`
des Geräts. Den Server braucht man nur, wenn der Gemini-Schlüssel dort hinterlegt wird.

## Download

| Datei | Wofür |
| --- | --- |
| `Pruefprotokoll.exe` | Desktop-Version für Windows: doppelklicken, die App öffnet sich im Browser |
| `Pruefprotokoll-Projekt.zip` | kompletter Projektordner (Quelltext) |
| `Pruefprotokoll-Web.zip` | fertige Web-Dateien für einen eigenen HTTPS-Webserver (Smartphone, Installieren) |

- **Sofort:** GitHub → *Actions* → *Prüfprotokoll-App (PWA)* → letzter grüner Lauf → unten bei
  *Artifacts* „Pruefprotokoll-Windows“. Das ZIP enthält alle drei Dateien. Der Download geht nur mit
  GitHub-Anmeldung, und das Artefakt wird nach 90 Tagen gelöscht.
- **Dauerhafter Link (Release):** GitHub → *Releases* → *Draft a new release* → bei *Choose a tag*
  einen neuen Tag `pruefprotokoll-v0.1.0` eintippen → als *Target* den Branch mit der App wählen →
  *Publish release*. GitHub Actions baut dann die EXE und hängt sie nach etwa 5–10 Minuten
  zusammen mit den beiden ZIPs an das Release an. Direkter Link danach:
  `https://github.com/danielsauerwald/Daten-bertragung-CNC/releases/download/pruefprotokoll-v0.1.0/Pruefprotokoll.exe`

## Ablauf

1. **Foto**: Kamera (`capture="environment"`) am Handy, Datei/Drag & Drop/Strg+V am PC.
2. **Ausrichten**: Das Blatt wird automatisch gesucht. Die vier Ecken lassen sich ziehen
   (oder per Pfeiltaste verschieben). Danach wird das Blatt perspektivisch entzerrt. Drehen um 90°,
   Kontrast *Original / Kontrast+ / Scan / S/W*. „Scan“ gleicht Schatten aus und passt meist am besten.
3. **Auswerten**: Das entzerrte Bild geht an den Vision-Provider (Gemini oder Demo).
4. **Protokoll**: Kopfdaten und Prüfmerkmale bearbeiten, Istwerte eintragen (i.O./n.i.O. wird bei
   Zahlenwerten automatisch bewertet), drucken oder als CSV/JSON exportieren.

**Keine erfundenen Werte:** Was die KI nicht sicher lesen kann, steht als **`Nicht erkannt`** im
Feld (orange markiert) und lässt sich direkt überschreiben. Bildausschnitte werden nie eingefügt.
Im Druck bleiben solche Felder leer, zum Ausfüllen von Hand.

Löschen geht mit einem Klick: Die Zeile wandert in den Tab **„Gelöscht (X)“**, und ein Toast bietet
„Rückgängig“ an. Im Tab „Gelöscht“ lassen sich Zeilen einzeln oder gefiltert wiederherstellen oder
endgültig entfernen. Hilfsmaße `(…)` werden auf Wunsch gleich ausgeblendet (Einstellung). Maße
mit Allgemeintoleranz blendet ein Klick aus.

## Schnellstart

```bash
cd pruefprotokoll
npm install
npm run dev          # http://localhost:3000
```

Ohne API-Schlüssel läuft die App im **Demo-Modus**: Sie liefert feste Beispieldaten zur
mitgelieferten, frei erfundenen Musterzeichnung („Musterzeichnung laden“). Damit lässt sich der
ganze Ablauf ausprobieren.

Voraussetzung: Node.js ≥ 22.12.

## KI-Auswertung mit Gemini

Es gibt zwei Wege, die sich in **Einstellungen → Auswertung** wählen lassen:

| Weg | Einrichtung | Schlüssel liegt … |
| --- | --- | --- |
| **Server-Schlüssel** (empfohlen) | `.env.local` aus `.env.example` anlegen und `GEMINI_API_KEY` eintragen | nur auf dem Server (`/api/analyze`) |
| **Eigener Schlüssel** | In der App unter Einstellungen eintragen | im Browser des Geräts, Aufruf direkt an Google |

```bash
cp .env.example .env.local
# GEMINI_API_KEY=…            Schlüssel aus Google AI Studio
# GEMINI_MODEL=…              optional, Standard: gemini-flash-latest
# APP_ACCESS_TOKEN=…          optional: Zugangscode, damit Fremde den Server-Schlüssel nicht nutzen
```

> **Datenschutz:** Bei der **kostenlosen** Gemini-Stufe darf Google die Eingaben zur
> Produktverbesserung verwenden. Für vertrauliche Kundenzeichnungen einen Schlüssel aus einem
> Google-Cloud-Projekt **mit aktivierter Abrechnung** verwenden.

**Modell:** Standard ist der Alias `gemini-flash-latest`. Bei schwierigen Fotos liefert
`gemini-pro-latest` oft bessere Ergebnisse (langsamer, teurer). Google ändert die Modellnamen
gelegentlich. In den Einstellungen holt „Liste laden“ die aktuell verfügbaren Modelle.

## Als App installieren / betreiben

- `npm run build && npm start`: Produktionsserver (Port 3000, `PORT=…` zum Ändern).
- Für Kamera, Service Worker und „Installieren“ braucht der Browser **HTTPS** (Ausnahme: `localhost`).
  Im Werksnetz also hinter einem Reverse-Proxy mit Zertifikat betreiben oder bei einem Hoster wie
  Vercel deployen. Am einfachsten ist GitHub Pages, siehe „Am Handy nutzen“. Bei einer öffentlich erreichbaren Adresse unbedingt `APP_ACCESS_TOKEN` setzen.
- Installation: in Chrome/Edge über die Taste **„Installieren“** in der Kopfzeile, auf dem iPhone über
  Safari → Teilen → „Zum Home-Bildschirm“.
- Der Service Worker (`public/sw.js`) ist nur im Produktionsbetrieb aktiv. Die Oberfläche läuft dann
  auch offline. Für die KI-Auswertung braucht man Netz, der Demo-Modus geht auch ohne.

## Am Handy nutzen (Android und iPhone)

Es gibt **eine App für beide Systeme**: die Web-App wird einmal im Internet bereitgestellt und dann
auf dem Handy zum Startbildschirm hinzugefügt. Sie startet danach im Vollbild mit eigenem Symbol,
nutzt die Kamera und funktioniert auch offline (nur die KI-Auswertung braucht Netz). Eine App aus
dem App Store oder Play Store ist dafür nicht nötig.

**1. Einmal bereitstellen (GitHub Pages, kostenlos, HTTPS):**
1. Den Branch mit der App in den Standard-Branch des Repos übernehmen (Merge).
2. GitHub → *Settings* → *Pages* → *Source*: **GitHub Actions**.
3. *Actions* → *Prüfprotokoll-App veröffentlichen* → *Run workflow*. Nach etwa 2 Minuten steht die App unter
   `https://danielsauerwald.github.io/Daten-bertragung-CNC/pruefprotokoll/`.

Wer das lieber nicht öffentlich im Netz haben möchte: `Pruefprotokoll-Web.zip` (siehe Download) auf einen
eigenen Webserver mit HTTPS legen, oder `npm run build && npm start` hinter einem HTTPS-Proxy betreiben.
Auf der Seite stehen nur das Programm, keine Zeichnungen oder Protokolle. Alle Daten bleiben auf dem Handy.

**2. Auf dem Handy installieren:**
- **Android (Chrome):** Adresse öffnen → Menü ⋮ → *App installieren* (oder *Zum Startbildschirm hinzufügen*),
  oder die Taste „Installieren“ oben in der App.
- **iPhone/iPad (Safari, nicht Chrome):** Adresse öffnen → Teilen-Symbol □↑ → *Zum Home-Bildschirm*.

**3. Gemini-Schlüssel eintragen:** In der App unter ⚙ Einstellungen den eigenen Schlüssel einfügen
(einmal je Gerät, er bleibt nur auf dem Handy). Tipp: Schlüssel am PC kopieren und per Notizen-App oder
Messenger ans Handy schicken. Ohne Schlüssel läuft der Demo-Modus.

## Drucken vom Handy (WLAN und Bluetooth)

Im Protokoll auf **🖨 Drucken** tippen. Dort gibt es zwei Wege:

| Weg | Wann | So geht es |
| --- | --- | --- |
| **🖨 Jetzt drucken** | WLAN-Drucker im selben Netz | iPhone: Druckeroptionen von AirPrint → Drucker wählen. Android: Druckdienst des Systems (Standard „Standard-Druckdienst“ oder das Plug-in des Herstellers) → Drucker wählen |
| **📤 Als PDF teilen** | Bluetooth-Drucker, Hersteller-App, Mail, Messenger | Es öffnet sich das Teilen-Menü des Handys. Dort die App des Druckers wählen (z. B. von HP, Brother, Epson, Canon) oder das PDF per Mail/WhatsApp an den PC schicken |

- **WLAN:** Handy und Drucker müssen im selben WLAN sein. Fast alle Drucker ab etwa 2015 unterstützen AirPrint
  (iPhone) und Mopria bzw. den Android-Standarddruckdienst. Android installiert das Hersteller-Plug-in meist
  automatisch (*Einstellungen → Verbindungen → Weitere Verbindungseinstellungen → Drucken*).
- **Bluetooth:** Webseiten dürfen aus Sicherheitsgründen nicht direkt auf Bluetooth-Drucker zugreifen. Deshalb
  den Weg über **PDF teilen** und die App des Druckerherstellers nehmen. Reine Bluetooth-Drucker ohne
  WLAN haben dafür fast immer eine eigene App, die PDFs aus dem Teilen-Menü annimmt.
- Das PDF hat dieselben Optionen wie der Ausdruck (A4 hoch/quer, Istwerte mitdrucken, Zeichnung als Anlage) und
  wird auf dem Handy erzeugt, ohne Netz.
- Am PC speichert „Als PDF teilen“ die Datei im Ordner „Downloads“.

## Desktop-Version (Windows-EXE)

`Pruefprotokoll.exe` enthält die komplette App als statische Webseite und einen kleinen
Webserver nur für diesen PC. Nach dem Doppelklick öffnet sich der Standardbrowser mit
`http://127.0.0.1:47250`. Ein kleines Fenster zeigt, dass die App läuft, und „Beenden“
schließt sie. Ein zweiter Doppelklick öffnet nur wieder den Browser.

- Keine Installation, kein Node.js, keine Administratorrechte. Die EXE läuft ab Windows 7. Als
  Browser braucht man Chrome/Edge oder Firefox ab Version 111 (unter Windows 7: Firefox 115 ESR).
- Protokolle, Verlauf, Einstellungen und der eigene API-Schlüssel liegen im Browser dieses PCs.
  Die Adresse bleibt immer gleich, damit sie erhalten bleiben.
- KI-Auswertung: Unter ⚙ Einstellungen einen eigenen Gemini-Schlüssel eintragen. Die Bilder gehen dann
  direkt vom Browser an Google. Ohne Schlüssel läuft der Demo-Modus. Server-Schlüssel und
  `/api` gibt es in der Desktop-Version nicht.
- Die EXE ist nicht signiert. Meldet Windows „Der Computer wurde durch Windows geschützt“:
  „Weitere Informationen“ → „Trotzdem ausführen“.
- Am Smartphone hilft die EXE nicht, siehe „Am Handy nutzen“.

Selbst bauen (Windows, Python 3.8+ mit PyInstaller):

```bash
npm run build:static                       # statischer Export nach out/
python desktop/pruefprotokoll_desktop.py   # ohne EXE testen (Fenster + Browser)
python -m PyInstaller --onefile --windowed --name Pruefprotokoll --icon desktop/app.ico ^
  --add-data "out;web" --add-data "desktop/app.ico;." desktop/pruefprotokoll_desktop.py
```

`npm run build:static` erzeugt reine HTML/JS-Dateien in `out/`. Diese laufen auf jedem
Webserver, z. B. GitHub Pages, Netlify oder IIS. Der Selbsttest
`python desktop/pruefprotokoll_desktop.py --selftest` prüft Startseite, Skripte und Manifest.

## Anpassen

### Messmittel-Regelwerk – `src/lib/measuringRules.ts`

Geordnete Liste von Regeln, **die erste passende gewinnt**. Jede Regel hat Bedingungen (`when`),
ein Messmittel (`instrumentId`, `null` = leer lassen) und einen kurzen Hinweis, der in der Tabelle
erscheint. Platzhalter im Hinweis: `{width}`, `{nominal}`, `{fit}`.

```ts
{
  id: "bohrung-eng",
  label: "Innen-Ø (ab Ø 6), Toleranzbreite ≤ 0,05 mm → 3-Punkt-Innenmessgerät",
  when: { types: ["inner_diameter"], maxWidth: 0.05, minNominal: 6 },
  instrumentId: "innen_3punkt",
  hint: "Bohrung, Toleranz {width} ≤ 0,05 mm",
}
```

Mögliche Bedingungen: `types`, `gdt`, `internal`, `maxWidth`/`minWidth` (Toleranzbreite),
`minNominal`/`maxNominal`, `sources` (explicit, fit, general …), `unrecognized`, `reference`,
`pattern` (regulärer Ausdruck auf den Merkmalstext). Die Standard-Messmittel stehen in
`src/lib/instruments.ts`. Eigene Messmittel legt der Prüfer im Auswahlfeld an
(„＋ Eigenes Messmittel hinzufügen …“). Sie bleiben auf dem Gerät gespeichert. In der Tabelle
lässt sich jede Empfehlung überschreiben, ↺ stellt den Vorschlag wieder her. Die geltenden
Regeln zeigt die App unter Einstellungen.

### Reihenfolge der Messmittel – `src/lib/instruments.ts`

Oben in der Auswahl steht die Gruppe „Häufig verwendet“ in der Reihenfolge von `PRIORITY_INSTRUMENT_IDS`:
Messschieber, Bügelmessschraube, Messuhr, Innenmessuhr, Gewindelehrdorn, Gewindelehrring, Lehrdorn, Keyence.
Danach folgen die übrigen Gruppen. Die Liste lässt sich dort ändern.

### Update-Hinweis

Liegt online eine neuere Version, blendet die App „Neue Version verfügbar“ ein (Prüfung beim Start,
beim Zurückkehren in die App und alle 10 Minuten). „Jetzt aktualisieren“ lädt neu, Protokolle und
Einstellungen bleiben erhalten. Technik: `scripts/stamp-version.mjs` schreibt bei jedem Build eine Kennung
in `public/version.json`, `src/hooks/useUpdateCheck.ts` vergleicht sie mit der laufenden Version.

### Vision-Prompt – `src/lib/vision/prompt.ts`

System-Prompt, Antwortschema (JSON-Schema für Gemini) und `PROMPT_VERSION`. Die Antwort wird in
`src/lib/vision/normalize.ts` geprüft: Felder mit `*_legible: false` oder Bildverweisen werden zu
`Nicht erkannt`, unbekannte Typen werden korrigiert.

### Weitere KI-Anbieter

`src/lib/vision/types.ts` definiert `VisionProvider`. Ein neuer Anbieter muss nur ein
`VisionResult` liefern. Beispiele sind `gemini.ts` (REST, `responseSchema`) und `mock.ts` (Demo).
Die Auswahl trifft `src/lib/vision/client.ts`.

### Toleranzen

`src/lib/tolerance/`: ISO 286 (Passungen c–s / C–S, IT1–IT16), ISO 2768-1 (f/m/c/v, auch
Radien/Fasen und Winkel) und der Parser für Toleranzangaben (`±0,1`, `+0,1/0`, `h11 (0/−0,130)`,
`14 … 14,1`, `max.`, GD&T mit Bezug). Daraus entstehen Grenzmaße, Toleranzbreite und die
automatische i.O./n.i.O.-Bewertung.

## Projektstruktur

```
src/
  app/                 Next.js App Router: Seite, Manifest, API (/api/analyze, /api/models)
  components/          Oberfläche (App, Foto, Ausrichten, Protokoll, Druck, Dialoge)
  hooks/usePwa.ts      Service Worker + Installieren-Taste
  lib/
    types.ts           Datenmodell: InspectionProtocol, InspectionItem, MeasuringRule …
    protocol.ts        Reducer (Bearbeiten, Löschen/Wiederherstellen), Vision → Protokoll
    measuringRules.ts  Messmittel-Regelwerk
    instruments.ts     Standard-Messmittel
    tolerance/         ISO 286, ISO 2768, Toleranz-Parser
    conformity.ts      Istwert → i.O./n.i.O.
    image/             Laden (EXIF), Blatterkennung, Entzerrung, Kontrast
    vision/            Prompt, Schema, Gemini, Demo, Normalisierung
    pdf.ts             PDF-Erzeugung (jsPDF) und Teilen-Menü
    basePath.ts        Unterverzeichnis beim Hosting (GitHub Pages)
    export.ts          CSV (Excel, Semikolon) und JSON
    storage.ts         Einstellungen, Verlauf, eigene Messmittel (localStorage)
public/                Icons, Service Worker, Musterzeichnung (frei erfunden)
desktop/               Starter für die Windows-EXE (Python, Webserver nur für diesen PC)
scripts/               statischer Export, Icon-Erzeugung
```

## Entwicklung

```bash
npm run check        # ESLint + TypeScript + Unit-Tests (Vitest)
npm test             # nur Tests
npm run build        # Server-Version (next start)
npm run build:static # statische Dateien in out/ (Desktop-EXE, einfacher Webserver)
```

GitHub Actions (`.github/workflows/pruefprotokoll.yml`) führt bei jeder Änderung unter
`pruefprotokoll/` Lint, Typprüfung, Tests und Build aus und baut die Windows-EXE samt Selbsttest.
Ein Tag `pruefprotokoll-v*` (z. B. `pruefprotokoll-v0.2.0`) veröffentlicht EXE und ZIPs als Release.

> **Hinweis:** Die KI liest Zeichnungen gut, aber nicht fehlerfrei. Das Protokoll ist ein Entwurf.
> Merkmale und Toleranzen vor der Prüfung immer mit der Zeichnung abgleichen.
