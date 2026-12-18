/**
 * ISO 2768-1: Allgemeintoleranzen für Längen-, Radius-/Fasen- und Winkelmaße.
 * Klassen f (fein), m (mittel), c (grob), v (sehr grob). DIN 7168 hat dieselben Werte.
 */

export type GeneralClass = "f" | "m" | "c" | "v";

const CLASS_INDEX: Record<GeneralClass, number> = { f: 0, m: 1, c: 2, v: 3 };

export const CLASS_LABELS: Record<GeneralClass, string> = {
  f: "fein",
  m: "mittel",
  c: "grob",
  v: "sehr grob",
};

/** [bis einschließlich, f, m, c, v] – null = für diese Klasse nicht festgelegt. */
const LINEAR: [number, ...(number | null)[]][] = [
  [3, 0.05, 0.1, 0.2, null],
  [6, 0.05, 0.1, 0.3, 0.5],
  [30, 0.1, 0.2, 0.5, 1],
  [120, 0.15, 0.3, 0.8, 1.5],
  [400, 0.2, 0.5, 1.2, 2.5],
  [1000, 0.3, 0.8, 2, 4],
  [2000, 0.5, 1.2, 3, 6],
  [4000, null, 2, 4, 8],
];

/** Rundungshalbmesser und Fasenhöhen. */
const RADIUS: [number, ...number[]][] = [
  [3, 0.2, 0.2, 0.4, 0.4],
  [6, 0.5, 0.5, 1, 1],
  [Infinity, 1, 1, 2, 2],
];

/** Winkel nach Länge des kürzeren Schenkels; Werte in Grad. */
const ANGLE: [number, ...number[]][] = [
  [10, 1, 1, 1.5, 3],
  [50, 0.5, 0.5, 1, 2],
  [120, 20 / 60, 20 / 60, 0.5, 1],
  [400, 10 / 60, 10 / 60, 0.25, 0.5],
  [Infinity, 5 / 60, 5 / 60, 10 / 60, 20 / 60],
];

/**
 * Liest die Toleranzklasse aus einer Angabe wie „ISO 2768-mK“, „DIN ISO 2768 m“,
 * „2768-f-H“, „DIN 7168 mittel“ oder nur „mK“.
 */
export function parseGeneralClass(text: string): GeneralClass | null {
  const t = text.trim();
  if (!t) return null;
  const m = /2768\s*[-–‑ ]?\s*([fmcv])(?:\s*[-–‑ ]?\s*[HKL])?\b/i.exec(t);
  if (m) return m[1].toLowerCase() as GeneralClass;
  const old = /7168\s*[-–‑ ]?\s*(fein|mittel|grob|sehr grob|[fmgs])\b/i.exec(t);
  if (old) {
    const w = old[1].toLowerCase();
    if (w.startsWith("sehr") || w === "s") return "v";
    if (w.startsWith("f")) return "f";
    if (w.startsWith("m")) return "m";
    return "c";
  }
  const short = /^([fmcv])\s*[-–‑]?\s*[HKL]?$/i.exec(t);
  if (short) return short[1].toLowerCase() as GeneralClass;
  return null;
}

/** ± Allgemeintoleranz für ein Längenmaß, oder null (außerhalb der Tabelle). */
export function linearGeneral(nominal: number, cls: GeneralClass): number | null {
  if (!(nominal >= 0.5)) return null;
  const row = LINEAR.find((r) => nominal <= r[0] + 1e-9);
  return row ? (row[CLASS_INDEX[cls] + 1] as number | null) : null;
}

/** ± Allgemeintoleranz für Radien und Fasenhöhen. */
export function radiusGeneral(nominal: number, cls: GeneralClass): number | null {
  if (!(nominal >= 0.5)) return null;
  const row = RADIUS.find((r) => nominal <= r[0] + 1e-9);
  return row ? row[CLASS_INDEX[cls] + 1] : null;
}

/** ± Allgemeintoleranz für Winkel (Grad) bei bekannter kürzerer Schenkellänge. */
export function angleGeneral(shorterLegMm: number, cls: GeneralClass): number {
  const row = ANGLE.find((r) => shorterLegMm <= r[0] + 1e-9)!;
  return row[CLASS_INDEX[cls] + 1];
}

/** Spanne der Winkel-Allgemeintoleranz (größte … kleinste), für Hinweise. */
export function angleGeneralSpan(cls: GeneralClass): { max: number; min: number } {
  const i = CLASS_INDEX[cls] + 1;
  return { max: ANGLE[0][i], min: ANGLE[ANGLE.length - 1][i] };
}
