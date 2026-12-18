/** i.O./n.i.O.-Bewertung eines eingetragenen Istwerts. */

import { round } from "./format";
import type { ResolvedTolerance } from "./types";

export type Verdict = "ok" | "nok" | null;

/** Liest einen Istwert: „17,93“, „17.93 mm“, „29°50′“, „29,8°“. */
export function parseActual(text: string, unit: ResolvedTolerance["unit"]): number | null {
  const t = text
    .trim()
    .replace(/[−–]/g, "-")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/\s*(mm|µm|um)$/i, "");
  if (!t) return null;
  if (unit === "°") {
    const a = /^(-?\d+(?:\.\d+)?)\s*°?\s*(?:(\d+(?:\.\d+)?)\s*['′])?$/.exec(t);
    if (a) {
      const deg = Number(a[1]);
      const min = a[2] ? Number(a[2]) / 60 : 0;
      return round(deg < 0 ? deg - min : deg + min);
    }
    return null;
  }
  return /^[+-]?\d+(?:\.\d+)?$/.test(t) ? Number(t) : null;
}

export function evaluateActual(actual: string, r: ResolvedTolerance): Verdict {
  const t = actual.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return null;
  if (/^(n\.?i\.?o\.?|nio|nok|ausschuss|schlecht|x)$/.test(t)) return "nok";
  if (/^(i\.?o\.?|io|ok|gut|✓|✔)$/.test(t)) return "ok";
  if (r.lower === null && r.upper === null) return null;
  const v = parseActual(actual, r.unit);
  if (v === null) return null;
  const eps = 1e-9;
  if (r.lower !== null && v < r.lower - eps) return "nok";
  if (r.upper !== null && v > r.upper + eps) return "nok";
  return "ok";
}
