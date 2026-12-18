/**
 * Datenmodell des Prüfprotokolls.
 *
 * Grundsatz: Alles, was aus der Zeichnung kommt, steht als Text so im Protokoll,
 * wie es auf der Zeichnung steht (z. B. „Ø 18“ und „d11“). Nennmaß, Grenzmaße und
 * Toleranzbreite werden daraus berechnet (siehe lib/tolerance). So laufen KI-Ergebnis
 * und Handeingabe durch denselben Weg, und der Prüfer kann jeden Wert überschreiben.
 */

/** Platzhalter, wenn die KI einen Wert nicht eindeutig lesen konnte. */
export const NICHT_ERKANNT = "Nicht erkannt";

/** Art des Prüfmerkmals; steuert die Messmittel-Empfehlung. */
export type FeatureType =
  | "length" // Länge, Abstand, Absatz
  | "depth" // Tiefe (Bohrungstiefe, Einstich)
  | "outer_diameter" // Außen-Ø, Schlüsselweite
  | "inner_diameter" // Innen-Ø, Bohrung
  | "thread" // Gewinde (Innen/Außen über `internal`)
  | "angle" // Winkel, Kegel
  | "chamfer" // Fase (z. B. 1×45°)
  | "radius" // Radius, max. R
  | "surface" // Oberflächenkennwert Ra / Rz
  | "geometric" // Form- und Lagetoleranz
  | "visual" // Sichtprüfung, Kennzeichnung, Rändel, Beschichtung, Kanten
  | "other";

export const FEATURE_TYPE_LABELS: Record<FeatureType, string> = {
  length: "Länge",
  depth: "Tiefe",
  outer_diameter: "Außen-Ø",
  inner_diameter: "Innen-Ø",
  thread: "Gewinde",
  angle: "Winkel",
  chamfer: "Fase",
  radius: "Radius",
  surface: "Oberfläche",
  geometric: "Form/Lage",
  visual: "Sicht",
  other: "Sonstiges",
};

/** Form- und Lagetoleranzen nach ISO 1101. */
export type GdtType =
  | "straightness"
  | "flatness"
  | "roundness"
  | "cylindricity"
  | "line_profile"
  | "surface_profile"
  | "parallelism"
  | "perpendicularity"
  | "angularity"
  | "position"
  | "concentricity"
  | "symmetry"
  | "circular_runout"
  | "total_runout";

export const GDT_SYMBOLS: Record<GdtType, { symbol: string; label: string }> = {
  straightness: { symbol: "⏤", label: "Geradheit" },
  flatness: { symbol: "⏥", label: "Ebenheit" },
  roundness: { symbol: "○", label: "Rundheit" },
  cylindricity: { symbol: "⌭", label: "Zylinderform" },
  line_profile: { symbol: "⌒", label: "Linienform" },
  surface_profile: { symbol: "⌓", label: "Flächenform" },
  parallelism: { symbol: "∥", label: "Parallelität" },
  perpendicularity: { symbol: "⊥", label: "Rechtwinkligkeit" },
  angularity: { symbol: "∠", label: "Neigung" },
  position: { symbol: "⌖", label: "Position" },
  concentricity: { symbol: "◎", label: "Koaxialität" },
  symmetry: { symbol: "⌯", label: "Symmetrie" },
  circular_runout: { symbol: "↗", label: "Lauf (Rund-/Planlauf)" },
  total_runout: { symbol: "⌰", label: "Gesamtlauf" },
};

/** Woher die Toleranz eines Merkmals stammt. */
export type ToleranceSource =
  | "explicit" // ±0,1 / +0,1/−0,05 direkt am Maß
  | "fit" // ISO-Passung (H7, d11 …)
  | "general" // Allgemeintoleranz (ISO 2768 …)
  | "limit" // nur Höchst-/Mindestwert (Ra 3,2; ⊥ 0,02; max. R1)
  | "none" // keine prüfbare Zahl (z. B. Gewinde 6G, Sichtprüfung)
  | "unknown"; // „Nicht erkannt“ oder nicht auswertbar

/** Aus Merkmal- und Toleranztext berechnete Werte (nie gespeichert, immer abgeleitet). */
export interface ResolvedTolerance {
  type: FeatureType;
  gdt?: GdtType;
  nominal: number | null;
  /** Untere / obere Grenze als absolute Werte (z. B. 17,84 / 17,95). */
  lower: number | null;
  upper: number | null;
  /** Toleranzbreite oben − unten (für die Messmittel-Regeln). */
  width: number | null;
  source: ToleranceSource;
  unit: "mm" | "°" | "µm";
  fitCode?: string;
  /** Kurztext für die Anzeige, z. B. „17,840 … 17,950“ oder „max. 3,2 µm“. */
  summary: string;
  /** Herkunft der Grenzen, z. B. „d11: −0,050 / −0,160“ oder „ISO 2768-m: ±0,2“. */
  detail: string;
  /** Bezug bei Form-/Lagetoleranzen, z. B. „A“. */
  datum?: string;
  /** Hilfsmaß (in Klammern) – wird nicht geprüft. */
  isReference: boolean;
  /** Hinweise, z. B. „Passung d11 nicht in Tabelle“. */
  warnings: string[];
}

/** Grund, warum eine Zeile im Bereich „Gelöscht“ liegt. */
export type RemovalReason = "manual" | "general_tolerance" | "reference" | "unrecognized";

export const REMOVAL_REASON_LABELS: Record<RemovalReason, string> = {
  manual: "Gelöscht",
  general_tolerance: "Allgemeintoleranz",
  reference: "Hilfsmaß",
  unrecognized: "Nicht erkannt",
};

export interface InspectionItem {
  id: string;
  /** Ansicht/Detail, z. B. „Hauptansicht“, „Detail Z“, „Schnitt A-A“. */
  view: string;
  type: FeatureType;
  gdt?: GdtType;
  /** Innenmaß (Bohrung, Innengewinde)? Für Ø/Gewinde relevant. */
  internal?: boolean;
  /** Merkmal / Nennmaß wie auf der Zeichnung, z. B. „Ø 18“, „R 2“, „Ra 3,2“, „⊥ 0,02 A“. */
  feature: string;
  /** Toleranz wie auf der Zeichnung, z. B. „d11“, „±0,1“, „+0,1/−0,05“. Leer = Allgemeintoleranz. */
  tolerance: string;
  /** Hilfsmaß in Klammern, z. B. „(6)“. */
  isReference?: boolean;
  /** Gewähltes Messmittel (ID aus dem Katalog oder eigenes), null = „Bitte wählen“. */
  instrumentId: string | null;
  /** true, sobald der Prüfer das Messmittel selbst gewählt hat (Regel greift dann nicht mehr). */
  instrumentManual: boolean;
  /** Istwert (frei, Komma oder Punkt). */
  actual: string;
  note: string;
  confidence?: "high" | "medium" | "low";
  source: "ai" | "demo" | "manual";
  /** Gesetzt, wenn die Zeile im Bereich „Gelöscht“ liegt. */
  removed?: { at: number; reason: RemovalReason } | null;
}

export interface ProtocolHeader {
  customer: string;
  drawingTitle: string;
  drawingNumber: string;
  revision: string;
  drawingDate: string;
  material: string;
  /** Allgemeintoleranzen, z. B. „ISO 2768-mK“. */
  generalTolerances: string;
  /** Weitere Normangaben, z. B. „ISO 8015“, Oberflächenbehandlung. */
  standards: string;
  /** Auftrag / Artikel- / Sachnummer. */
  orderNumber: string;
  inspector: string;
  inspectionDate: string;
  quantity: string;
  remarks: string;
}

export interface InspectionProtocol {
  id: string;
  createdAt: number;
  updatedAt: number;
  header: ProtocolHeader;
  items: InspectionItem[];
  /** Verkleinerte Zeichnung (JPEG-Data-URL) für Kopf und Verlauf. */
  thumbnail?: string;
  /** Wer hat ausgewertet? */
  analysis?: {
    provider: string;
    model?: string;
    at: number;
    notes?: string[];
  };
}

/** Bedingungen einer Messmittel-Regel. Alle gesetzten Bedingungen müssen zutreffen. */
export interface RuleCondition {
  types?: FeatureType[];
  gdt?: GdtType[];
  internal?: boolean;
  /** Toleranzbreite (oben − unten) in der Einheit des Merkmals. */
  maxWidth?: number;
  minWidth?: number;
  sources?: ToleranceSource[];
  /** Nennmaß-Grenzen in mm. */
  minNominal?: number;
  maxNominal?: number;
  /** Merkmal ist „Nicht erkannt“. */
  unrecognized?: boolean;
  /** Hilfsmaß (in Klammern). */
  reference?: boolean;
  /** Regulärer Ausdruck auf den Merkmalstext (ohne Groß-/Kleinschreibung), z. B. „verzinkt|Fe/Zn“. */
  pattern?: string;
}

export interface MeasuringRule {
  id: string;
  /** Kurzbeschreibung für die Regelübersicht. */
  label: string;
  when: RuleCondition;
  /** Empfohlenes Messmittel; null = bewusst leer lassen („Bitte wählen“). */
  instrumentId: string | null;
  /**
   * Kurzer Hinweis unter dem Dropdown. Platzhalter: {width} {nominal} {unit}
   * z. B. „Toleranz {width} mm ≤ 0,1 mm“.
   */
  hint: string;
}

export interface Instrument {
  id: string;
  name: string;
  group: "Längenmessung" | "Bohrung/Innen" | "Gewinde" | "Form/Lage" | "Winkel/Radius/Optik" | "Oberfläche/Sicht" | "Eigene";
  custom?: boolean;
}

export interface InstrumentRecommendation {
  instrumentId: string | null;
  ruleId: string;
  hint: string;
}
