/**
 * Regelwerk für die Messmittel-Vorauswahl.
 *
 * Die Regeln werden von oben nach unten geprüft, die ERSTE passende Regel gewinnt.
 * Alle Bedingungen einer Regel müssen zutreffen. Toleranzbreite = obere − untere Grenze
 * in der Einheit des Merkmals (mm, bei Winkeln Grad, bei Oberflächen µm).
 *
 * Anpassen: Reihenfolge, Grenzwerte (maxWidth) und instrumentId hier ändern.
 * Neue Messmittel in instruments.ts eintragen. Der Prüfer kann jede Empfehlung in
 * der Tabelle überschreiben; die Regel greift dann für diese Zeile nicht mehr.
 *
 * Platzhalter im Hinweis: {width} Toleranzbreite, {nominal} Nennmaß, {fit} Passung.
 */

import { formatAngle, formatNumber } from "./format";
import { isUnrecognized } from "./tolerance/parse";
import type { InspectionItem, InstrumentRecommendation, MeasuringRule, ResolvedTolerance } from "./types";

export const MEASURING_RULES: MeasuringRule[] = [
  // --- nicht prüfbar / nicht erkannt ---------------------------------------
  {
    id: "nicht-erkannt",
    label: "Merkmal „Nicht erkannt“ → leer lassen",
    when: { unrecognized: true },
    instrumentId: null,
    hint: "Merkmal nicht erkannt – bitte wählen",
  },
  {
    id: "hilfsmass",
    label: "Hilfsmaß (in Klammern) → leer lassen",
    when: { reference: true },
    instrumentId: null,
    hint: "Hilfsmaß – wird nicht geprüft",
  },

  // --- Merkmale, bei denen die Toleranzbreite keine Rolle spielt -------------
  {
    id: "oberflaeche",
    label: "Oberfläche Ra/Rz → Rauheitsmessgerät",
    when: { types: ["surface"] },
    instrumentId: "rauheit",
    hint: "Oberflächenkennwert",
  },
  {
    id: "beschichtung",
    label: "Beschichtung (verzinkt, eloxiert …) → Schichtdickenmessgerät",
    when: { types: ["visual", "other"], pattern: "verzinkt|Fe/Zn|eloxiert|beschicht|Schichtdicke|vernickelt|verchromt" },
    instrumentId: "schichtdicke",
    hint: "Beschichtung – Schichtdicke und Sicht",
  },
  {
    id: "raendel",
    label: "Rändel → Vergleichsmuster",
    when: { types: ["visual", "other"], pattern: "rändel|kordel" },
    instrumentId: "vergleichsmuster",
    hint: "Rändelung – Vergleich mit Muster",
  },
  {
    id: "sicht",
    label: "Sicht-/Kennzeichnungsmerkmal → Sichtprüfung",
    when: { types: ["visual"] },
    instrumentId: "sichtpruefung",
    hint: "Sicht-/Kennzeichnungsmerkmal",
  },
  {
    id: "innengewinde",
    label: "Innengewinde → Gewindelehrdorn",
    when: { types: ["thread"], internal: true },
    instrumentId: "gewindelehrdorn",
    hint: "Innengewinde – Gut/Ausschuss",
  },
  {
    id: "aussengewinde",
    label: "Außengewinde → Gewindelehrring",
    when: { types: ["thread"] },
    instrumentId: "gewindelehrring",
    hint: "Außengewinde – Gut/Ausschuss",
  },
  {
    id: "toleranz-unbekannt",
    label: "Toleranz „Nicht erkannt“ → leer lassen",
    when: { sources: ["unknown"] },
    instrumentId: null,
    hint: "Toleranz nicht erkannt – bitte wählen",
  },

  // --- Form- und Lagetoleranzen ----------------------------------------------
  {
    id: "lage-kmg",
    label: "Position, Profil, Symmetrie, Zylinderform → KMG",
    when: { types: ["geometric"], gdt: ["position", "line_profile", "surface_profile", "symmetry", "cylindricity"] },
    instrumentId: "kmg",
    hint: "Lagetoleranz mit Bezugssystem",
  },
  {
    id: "lauf-fein",
    label: "Lauf/Koaxialität ≤ 0,01 mm → KMG",
    when: { types: ["geometric"], gdt: ["circular_runout", "total_runout", "concentricity"], maxWidth: 0.01 },
    instrumentId: "kmg",
    hint: "Lauftoleranz {width} ≤ 0,01 mm",
  },
  {
    id: "lauf-mittel",
    label: "Lauf/Koaxialität ≤ 0,03 mm → Fühlhebelmessgerät",
    when: { types: ["geometric"], gdt: ["circular_runout", "total_runout", "concentricity"], maxWidth: 0.03 },
    instrumentId: "fuehlhebel",
    hint: "Lauftoleranz {width} ≤ 0,03 mm",
  },
  {
    id: "lauf-grob",
    label: "Lauf/Koaxialität → Messuhr mit Stativ",
    when: { types: ["geometric"], gdt: ["circular_runout", "total_runout", "concentricity"] },
    instrumentId: "messuhr_stativ",
    hint: "Lauftoleranz {width} – zwischen Spitzen / im Prisma",
  },
  {
    id: "form-fein",
    label: "Form/Richtung ≤ 0,02 mm → KMG",
    when: { types: ["geometric"], maxWidth: 0.02 },
    instrumentId: "kmg",
    hint: "Form-/Lagetoleranz {width} ≤ 0,02 mm",
  },
  {
    id: "form-mittel",
    label: "Form/Richtung ≤ 0,05 mm → 3D-Taster",
    when: { types: ["geometric"], maxWidth: 0.05 },
    instrumentId: "taster_3d",
    hint: "Form-/Lagetoleranz {width} ≤ 0,05 mm",
  },
  {
    id: "form-grob",
    label: "Form/Richtung > 0,05 mm → Messuhr mit Stativ",
    when: { types: ["geometric"] },
    instrumentId: "messuhr_stativ",
    hint: "Form-/Lagetoleranz {width} > 0,05 mm",
  },

  // --- Winkel, Fasen, Radien ---------------------------------------------------
  {
    id: "winkel-sehr-eng",
    label: "Winkel, Toleranzbreite ≤ 0°6′ → Sinuslineal",
    when: { types: ["angle"], maxWidth: 0.1 },
    instrumentId: "sinuslineal",
    hint: "Winkeltoleranz {width} ≤ 0°6′",
  },
  {
    id: "winkel-eng",
    label: "Winkel, Toleranzbreite ≤ 1° → optisch",
    when: { types: ["angle"], maxWidth: 1 },
    instrumentId: "profilprojektor",
    hint: "Winkeltoleranz {width} ≤ 1°",
  },
  {
    id: "winkel",
    label: "Winkel → Universalwinkelmesser",
    when: { types: ["angle"] },
    instrumentId: "winkelmesser",
    hint: "Winkel, Standardtoleranz",
  },
  {
    id: "fase-eng",
    label: "Fase, Toleranzbreite ≤ 0,2 mm → optisch",
    when: { types: ["chamfer"], maxWidth: 0.2 },
    instrumentId: "profilprojektor",
    hint: "Fase, Toleranz {width} ≤ 0,2 mm",
  },
  {
    id: "fase",
    label: "Fase → Messschieber",
    when: { types: ["chamfer"] },
    instrumentId: "messschieber",
    hint: "Fase, Standardtoleranz",
  },
  {
    id: "radius-eng",
    label: "Radius, Toleranzbreite ≤ 0,1 mm → Profilprojektor",
    when: { types: ["radius"], maxWidth: 0.1, sources: ["explicit", "fit", "general"] },
    instrumentId: "profilprojektor",
    hint: "Radius, Toleranz {width} ≤ 0,1 mm",
  },
  {
    id: "radius",
    label: "Radius / max. R → Radiuslehre",
    when: { types: ["radius"] },
    instrumentId: "radiuslehre",
    hint: "Radius",
  },

  // --- Bohrungen -----------------------------------------------------------------
  {
    id: "bohrung-sehr-eng",
    label: "Innen-Ø, Toleranzbreite ≤ 0,02 mm → Grenzlehrdorn",
    when: { types: ["inner_diameter"], maxWidth: 0.02 },
    instrumentId: "grenzlehrdorn",
    hint: "Bohrung, Toleranz {width} ≤ 0,02 mm",
  },
  {
    id: "bohrung-gross-eng",
    label: "Innen-Ø > 50 mm, Toleranzbreite ≤ 0,05 mm → 2-Punkt-Innenmessgerät",
    when: { types: ["inner_diameter"], maxWidth: 0.05, minNominal: 50.001 },
    instrumentId: "innen_2punkt",
    hint: "Große Bohrung, Toleranz {width} ≤ 0,05 mm",
  },
  {
    id: "bohrung-passung",
    label: "Innen-Ø mit Passung (ab Ø 6) → 3-Punkt-Innenmessgerät",
    when: { types: ["inner_diameter"], sources: ["fit"], minNominal: 6 },
    instrumentId: "innen_3punkt",
    hint: "Passung {fit}, Toleranz {width}",
  },
  {
    id: "bohrung-eng",
    label: "Innen-Ø (ab Ø 6), Toleranzbreite ≤ 0,05 mm → 3-Punkt-Innenmessgerät",
    when: { types: ["inner_diameter"], maxWidth: 0.05, minNominal: 6 },
    instrumentId: "innen_3punkt",
    hint: "Bohrung, Toleranz {width} ≤ 0,05 mm",
  },
  {
    id: "bohrung-klein-eng",
    label: "Innen-Ø < 6 mm, Toleranzbreite ≤ 0,1 mm oder Passung → Grenzlehrdorn",
    when: { types: ["inner_diameter"], maxWidth: 0.1, maxNominal: 6 },
    instrumentId: "grenzlehrdorn",
    hint: "Kleine Bohrung, Toleranz {width}",
  },
  {
    id: "bohrung-mittel",
    label: "Innen-Ø, Toleranzbreite ≤ 0,1 mm → Innenmessschraube",
    when: { types: ["inner_diameter"], maxWidth: 0.1 },
    instrumentId: "innenmessschraube",
    hint: "Bohrung, Toleranz {width} ≤ 0,1 mm",
  },
  {
    id: "bohrung",
    label: "Innen-Ø → Messschieber",
    when: { types: ["inner_diameter"] },
    instrumentId: "messschieber",
    hint: "Bohrung, Standardtoleranz",
  },

  // --- Tiefen ----------------------------------------------------------------------
  {
    id: "tiefe-eng",
    label: "Tiefe, Toleranzbreite ≤ 0,1 mm → Tiefenmessschraube",
    when: { types: ["depth"], maxWidth: 0.1 },
    instrumentId: "tiefenmessschraube",
    hint: "Tiefe, Toleranz {width} ≤ 0,1 mm",
  },
  {
    id: "tiefe",
    label: "Tiefe → Tiefenmessschieber",
    when: { types: ["depth"] },
    instrumentId: "tiefenmessschieber",
    hint: "Tiefe, Standardtoleranz",
  },

  // --- Außenmaße und Längen ----------------------------------------------------------
  {
    id: "aussen-passung",
    label: "Außen-Ø/Länge mit Passung → Bügelmessschraube",
    when: { types: ["outer_diameter", "length"], sources: ["fit"] },
    instrumentId: "buegelmessschraube",
    hint: "Passung {fit}, Toleranz {width}",
  },
  {
    id: "aussen-eng",
    label: "Außen-Ø/Länge, Toleranzbreite ≤ 0,1 mm → Bügelmessschraube",
    when: { types: ["outer_diameter", "length"], maxWidth: 0.1 },
    instrumentId: "buegelmessschraube",
    hint: "Toleranz {width} ≤ 0,1 mm",
  },
  {
    id: "standard",
    label: "Standardmaß / Allgemeintoleranz → Messschieber",
    when: { types: ["outer_diameter", "length", "other"] },
    instrumentId: "messschieber",
    hint: "Standardmaß / Allgemeintoleranz",
  },
];

const FALLBACK: InstrumentRecommendation = {
  instrumentId: null,
  ruleId: "keine-regel",
  hint: "Bitte Messmittel wählen",
};

type ItemInput = Pick<InspectionItem, "feature" | "tolerance" | "type" | "internal" | "isReference">;

function matches(rule: MeasuringRule, item: ItemInput, r: ResolvedTolerance): boolean {
  const w = rule.when;
  const featureUnrecognized = isUnrecognized(item.feature);
  if (w.unrecognized !== undefined && w.unrecognized !== featureUnrecognized) return false;
  if (w.reference !== undefined && w.reference !== (r.isReference || !!item.isReference)) return false;
  if (w.types && !w.types.includes(item.type)) return false;
  if (w.pattern && !new RegExp(w.pattern, "i").test(item.feature)) return false;
  if (w.gdt && (!r.gdt || !w.gdt.includes(r.gdt))) return false;
  if (w.internal !== undefined && w.internal !== !!item.internal) return false;
  if (w.sources && !w.sources.includes(r.source)) return false;
  if (w.maxWidth !== undefined && (r.width === null || r.width > w.maxWidth + 1e-9)) return false;
  if (w.minWidth !== undefined && (r.width === null || r.width < w.minWidth - 1e-9)) return false;
  if (w.minNominal !== undefined && (r.nominal === null || r.nominal < w.minNominal)) return false;
  if (w.maxNominal !== undefined && (r.nominal === null || r.nominal >= w.maxNominal)) return false;
  return true;
}

function fillHint(template: string, r: ResolvedTolerance): string {
  const width =
    r.width === null ? "" : r.unit === "°" ? formatAngle(r.width) : `${formatNumber(r.width)}${r.unit === "µm" ? " µm" : " mm"}`;
  return template
    .replace("{width}", width)
    .replace("{nominal}", r.nominal === null ? "" : formatNumber(r.nominal))
    .replace("{fit}", r.fitCode ?? "")
    .replace(/\s+/g, " ")
    .replace(/,\s*$/, "")
    .trim();
}

/** Empfohlenes Messmittel für ein Merkmal (erste passende Regel). */
export function recommendInstrument(
  item: ItemInput,
  resolved: ResolvedTolerance,
  rules: MeasuringRule[] = MEASURING_RULES,
): InstrumentRecommendation {
  for (const rule of rules) {
    if (matches(rule, item, resolved)) {
      return { instrumentId: rule.instrumentId, ruleId: rule.id, hint: fillHint(rule.hint, resolved) };
    }
  }
  return FALLBACK;
}
