/**
 * Bereinigt die Modellantwort. Hier wird die „Nichts erfinden“-Regel technisch
 * abgesichert: Was das Modell als nicht eindeutig lesbar meldet, wird zu „Nicht erkannt“.
 */

import { GDT_SYMBOLS, NICHT_ERKANNT, type FeatureType, type GdtType } from "../types";
import { detectGdt, inferType, isUnrecognized } from "../tolerance/parse";
import type { RawVisionResponse } from "./prompt";
import type { VisionFeature, VisionHeader, VisionResult } from "./types";

const FEATURE_TYPES: FeatureType[] = [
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

function str(v: unknown, max = 200): string {
  if (typeof v === "number") return String(v).replace(".", ",");
  if (typeof v !== "string") return "";
  const s = v.replace(/\s+/g, " ").trim().slice(0, max);
  return isUnrecognized(s) || /^(nicht (lesbar|erkennbar)|unleserlich|unknown|n\/a)$/i.test(s) ? NICHT_ERKANNT : s;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

/** Bildbeschreibungen statt Werten („siehe Bild“, „[Ausschnitt]“) gelten als nicht erkannt. */
function looksLikeImageReference(s: string): boolean {
  return /siehe (bild|ausschnitt|foto)|bildausschnitt|\[(bild|image|crop)/i.test(s) || /^data:image\//.test(s);
}

export function normalizeVisionResponse(raw: unknown, provider: string, model?: string): VisionResult {
  const r = (raw && typeof raw === "object" ? raw : {}) as RawVisionResponse;
  const tb = r.title_block ?? {};

  const header: VisionHeader = {
    customer: str(tb.customer),
    drawingTitle: str(tb.drawing_title),
    drawingNumber: str(tb.drawing_number),
    revision: str(tb.revision, 40),
    drawingDate: str(tb.drawing_date, 40),
    material: str(tb.material),
    generalTolerances: str(tb.general_tolerances),
    standards: str(tb.standards, 400),
    orderNumber: str(tb.order_number),
  };

  const features: VisionFeature[] = [];
  for (const f of Array.isArray(r.features) ? r.features : []) {
    if (!f || typeof f !== "object") continue;
    let feature = str(f.feature);
    let tolerance = str(f.tolerance, 80);
    if (!feature && !tolerance) continue;

    if (!feature || looksLikeImageReference(feature) || f.feature_legible === false) feature = NICHT_ERKANNT;
    if (looksLikeImageReference(tolerance) || f.tolerance_legible === false) tolerance = NICHT_ERKANNT;

    let type = FEATURE_TYPES.includes(f.feature_type as FeatureType) ? (f.feature_type as FeatureType) : undefined;
    const inferred = inferType(feature);
    if (!type) type = inferred?.type ?? (/\d/.test(feature) ? "length" : "other");

    let gdt: GdtType | undefined =
      typeof f.gdt_type === "string" && f.gdt_type in GDT_SYMBOLS ? (f.gdt_type as GdtType) : undefined;
    if (type === "geometric" && !gdt) gdt = detectGdt(feature) ?? undefined;
    if (type !== "geometric") gdt = undefined;

    const confidence = f.confidence === "high" || f.confidence === "medium" || f.confidence === "low" ? f.confidence : "medium";

    features.push({
      view: str(f.view, 60) === NICHT_ERKANNT ? "" : str(f.view, 60),
      type,
      gdt,
      internal: bool(f.internal, type === "inner_diameter"),
      feature,
      tolerance,
      isReference: bool(f.is_reference, /^\(.*\)$/.test(feature)),
      confidence,
      note: str(f.note, 120) === NICHT_ERKANNT ? "" : str(f.note, 120),
    });
  }

  const remarks = (Array.isArray(r.remarks) ? r.remarks : [])
    .map((x) => str(x, 200))
    .filter((x) => x && x !== NICHT_ERKANNT)
    .slice(0, 5);

  return { header, features, remarks, provider, model };
}

/** Holt JSON aus einer Modellantwort (auch wenn es in ```json … ``` steht). */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(trimmed);
    if (fenced) return JSON.parse(fenced[1]);
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("Antwort enthält kein JSON");
  }
}
