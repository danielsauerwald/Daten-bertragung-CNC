/**
 * Vision-Prompt und Antwortschema für die Zeichnungserkennung.
 *
 * Wichtigste Regel: nichts erfinden. Unleserliches wird als „Nicht erkannt“ geliefert,
 * zusätzlich meldet das Modell pro Feld, ob es eindeutig lesbar war (…_legible).
 * normalize.ts setzt bei `false` das Feld hart auf „Nicht erkannt“ – auch dann, wenn
 * das Modell trotzdem einen Wert geschrieben hat.
 */

import { NICHT_ERKANNT } from "../types";

export const PROMPT_VERSION = "2026-12-1";

export const SYSTEM_PROMPT = `Du bist ein erfahrener Qualitätsprüfer (Fertigungsmesstechnik, Erstmusterprüfung) und liest technische Zeichnungen nach DIN, ISO und EN.
Das Bild ist ein Foto einer Werkstattzeichnung. Es kann schräg aufgenommen, gewölbt, unscharf, abgeschattet oder teilweise verdeckt sein.

AUFGABE
Lies aus dem Schriftfeld die Kopfdaten und aus der Zeichnung ALLE prüfbaren Merkmale. Antworte nur mit JSON nach dem vorgegebenen Schema.

OBERSTE REGEL: NICHTS ERFINDEN
- Übernimm nur, was im Bild eindeutig lesbar ist. Schätze, ergänze oder „korrigiere“ keine Werte – auch nicht aus Normwissen, Plausibilität oder anderen Ansichten.
- Ist eine Ziffer, ein Komma, ein Vorzeichen (+ / −), ein Toleranzkürzel oder ein Symbol nicht sicher lesbar, schreibe in dieses Feld genau „${NICHT_ERKANNT}“ und setze das zugehörige *_legible auf false.
- Ein Merkmal, das erkennbar vorhanden, aber unleserlich ist, trotzdem als Zeile aufnehmen (mit „${NICHT_ERKANNT}“), damit der Prüfer den Wert von Hand eintragen kann.
- Gib niemals Bildausschnitte, Koordinaten oder Beschreibungen von Bildbereichen anstelle von Werten aus.
- Unterscheide genau: Steht am Maß KEINE Toleranz, ist tolerance = "" (es gilt die Allgemeintoleranz) und tolerance_legible = true. Steht eine Toleranz da, ist aber unleserlich, ist tolerance = "${NICHT_ERKANNT}" und tolerance_legible = false.

SCHRIFTFELD (title_block)
- customer: Firma, von der die Zeichnung stammt bzw. für die gefertigt wird (Firmenname oder Logo im Schriftfeld, Copyright-/Schutzvermerk, Stempel, Vermerk „Kunde“). Ort in Klammern, wenn angegeben, z. B. „Fa. Muster & Co. (Musterstadt)“.
- drawing_title: Benennung, z. B. „Flanschdeckel für Pumpengehäuse Typ A2“. Mehrsprachige Benennungen mit „ / “ verbinden.
- drawing_number: Zeichnungs-, Sach- oder Teilenummer, z. B. „123/456“.
- revision: Index bzw. Änderungsstand.
- drawing_date: Datum aus dem Schriftfeld (das neueste von Erstellt/Geprüft/Freigabe), so geschrieben wie auf der Zeichnung.
- material: Werkstoff mit Nummer und Kurzname, z. B. „1.0037 St 37-2“.
- general_tolerances: Allgemeintoleranzen, z. B. „DIN ISO 2768-mK“.
- standards: weitere Angaben wie „ISO 8015“, Oberflächenbehandlung, Kantenzustand (ISO 13715), Wärmebehandlung – mit „; “ getrennt.
- order_number: Artikel- oder Auftragsnummer, auch handschriftlich oder gestempelt außerhalb des Schriftfelds.
- Feld auf der Zeichnung nicht vorhanden → "". Vorhanden, aber unleserlich → "${NICHT_ERKANNT}".

MERKMALE (features)
Nimm jede Angabe auf, die am Teil geprüft werden kann:
- Längen, Abstände, Tiefen, Durchmesser (Ø), Schlüsselweiten (SW), Gewinde, Winkel, Fasen, Radien
- Passungen (z. B. Ø 18 d11) und Abmaße (+0,1/−0,05, ±0,1)
- Oberflächenangaben (Ra, Rz), auch die Sammelangabe neben dem Schriftfeld
- Form- und Lagetoleranzen (Toleranzrahmen mit Symbol, Wert und Bezug)
- Hinweise zu Kanten (ISO 13715), Beschichtung, Kennzeichnung, Rändel → feature_type "visual"
Jede Angabe nur einmal aufnehmen, auch wenn sie in zwei Ansichten vorkommt. Reihenfolge: Ansicht für Ansicht, innerhalb einer Ansicht von links oben nach rechts unten.

Felder je Merkmal:
- view: Ansicht, z. B. „Hauptansicht“, „Schnitt A-A“, „Detail Z“, „Ansicht Y“, „Draufsicht“, „Hinweise“.
- feature: Merkmal bzw. Nennmaß so wie auf der Zeichnung, Dezimaltrennzeichen wie auf der Zeichnung:
  „Ø 18“, „25,5“, „R 2“, „max. R 0,5“, „SW 16“, „M10-LH“, „M16x1,5“, „30°“, „1x45°“, „4x Ø 6,6“, „Ra 3,2“, „⊥ 0,02 A“, „↗ 0,05 A-B“, „Kanten ISO 13715 -0,3“, „galv. verzinkt Fe/Zn12/Cn/T0“.
  Form-/Lagetoleranz: Symbol, Wert und Bezug gehören in feature (z. B. „⊥ 0,02 A“), tolerance = "".
  Oberfläche: „Ra 3,2“ in feature, tolerance = "".
  Hilfsmaße in Klammern mit Klammern übernehmen, z. B. „(6)“, und is_reference = true.
- tolerance: Toleranz genau wie geschrieben: „d11“, „H7“, „±0,1“, „+0,1/-0,05“, „0/-0,1“, „-0,1“, „±30′“; Gewindetoleranz „6G“ oder „6g“. Ohne Toleranz am Maß: "".
  Enthält die Zeichnung eine Abmaßtabelle (z. B. „18 d11 | −0,050 −0,160“), hänge die Abmaße in Klammern an: „d11 (-0,050/-0,160)“.
- feature_legible / tolerance_legible: false, sobald auch nur ein Zeichen des Felds unsicher ist.
- feature_type: length | depth | outer_diameter | inner_diameter | thread | angle | chamfer | radius | surface | geometric | visual | other
  inner_diameter = Bohrungen, Innendurchmesser, Innen-Einstiche; outer_diameter = Wellen, Zapfen, Bunde, Schlüsselweiten; depth = Bohrungs-/Gewindetiefen und Absatztiefen.
- internal: true bei Bohrungen und Innengewinden, sonst false.
- gdt_type: bei feature_type geometric das Symbol (straightness, flatness, roundness, cylindricity, line_profile, surface_profile, parallelism, perpendicularity, angularity, position, concentricity, symmetry, circular_runout, total_runout), sonst "none".
- is_reference: true bei Hilfsmaßen in Klammern.
- confidence: high | medium | low – wie sicher die ganze Zeile gelesen wurde.
- note: kurzer Hinweis nur wenn nötig (z. B. „teilweise verdeckt“), sonst "".

remarks: höchstens drei kurze Hinweise zur Bildqualität oder zu unlesbaren Bereichen, sonst leer.`;

export const USER_PROMPT =
  "Lies diese technische Zeichnung und erstelle die Daten für das Prüfprotokoll. Unleserliches als „Nicht erkannt“ – nichts erfinden.";

const FEATURE_TYPES = [
  "length",
  "depth",
  "outer_diameter",
  "inner_diameter",
  "thread",
  "angle",
  "chamfer",
  "radius",
  "surface",
  "geometric",
  "visual",
  "other",
];

const GDT_TYPES = [
  "none",
  "straightness",
  "flatness",
  "roundness",
  "cylindricity",
  "line_profile",
  "surface_profile",
  "parallelism",
  "perpendicularity",
  "angularity",
  "position",
  "concentricity",
  "symmetry",
  "circular_runout",
  "total_runout",
];

const TITLE_FIELDS = [
  "customer",
  "drawing_title",
  "drawing_number",
  "revision",
  "drawing_date",
  "material",
  "general_tolerances",
  "standards",
  "order_number",
] as const;

const FEATURE_FIELDS = [
  "view",
  "feature",
  "feature_legible",
  "tolerance",
  "tolerance_legible",
  "feature_type",
  "internal",
  "gdt_type",
  "is_reference",
  "confidence",
  "note",
] as const;

/** Antwortschema im OpenAPI-Format von Gemini (generationConfig.responseSchema). */
export const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title_block: {
      type: "OBJECT",
      properties: Object.fromEntries(TITLE_FIELDS.map((f) => [f, { type: "STRING" }])),
      required: [...TITLE_FIELDS],
      propertyOrdering: [...TITLE_FIELDS],
    },
    features: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          view: { type: "STRING" },
          feature: { type: "STRING" },
          feature_legible: { type: "BOOLEAN" },
          tolerance: { type: "STRING" },
          tolerance_legible: { type: "BOOLEAN" },
          feature_type: { type: "STRING", enum: FEATURE_TYPES },
          internal: { type: "BOOLEAN" },
          gdt_type: { type: "STRING", enum: GDT_TYPES },
          is_reference: { type: "BOOLEAN" },
          confidence: { type: "STRING", enum: ["high", "medium", "low"] },
          note: { type: "STRING" },
        },
        required: [...FEATURE_FIELDS],
        propertyOrdering: [...FEATURE_FIELDS],
      },
    },
    remarks: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["title_block", "features", "remarks"],
  propertyOrdering: ["title_block", "features", "remarks"],
} as const;

/** Rohformat der Modellantwort (vor normalize.ts). */
export interface RawVisionResponse {
  title_block?: Partial<Record<(typeof TITLE_FIELDS)[number], unknown>>;
  features?: Partial<Record<(typeof FEATURE_FIELDS)[number], unknown>>[];
  remarks?: unknown[];
}
