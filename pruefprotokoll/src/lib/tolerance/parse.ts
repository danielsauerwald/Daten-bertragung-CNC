/**
 * Liest Merkmal- und Toleranztexte („Ø 18“ + „d11“, „25,5“ + „±0,1“, „⊥ 0,02 A“, „Ra 3,2“)
 * und berechnet Nennmaß, Grenzmaße und Toleranzbreite.
 */

import {
  NICHT_ERKANNT,
  type FeatureType,
  type GdtType,
  type InspectionItem,
  type ResolvedTolerance,
  type ToleranceSource,
} from "../types";
import { formatAngle, formatDeviation, formatNumber, round } from "../format";
import { fitDeviations, isFitCode } from "./iso286";
import {
  angleGeneralSpan,
  CLASS_LABELS,
  linearGeneral,
  parseGeneralClass,
  radiusGeneral,
  type GeneralClass,
} from "./iso2768";

const NUM = String.raw`\d+(?:[.,]\d+)?`;

/** „Nicht erkannt“, „nicht erkannt“, „?“ … */
export function isUnrecognized(text: string | null | undefined): boolean {
  if (text == null) return false;
  const t = text.trim().toLowerCase();
  return t === NICHT_ERKANNT.toLowerCase() || t === "?" || t === "??" || t === "unleserlich";
}

function toNum(s: string): number {
  return Number(s.replace(",", "."));
}

/** Vereinheitlicht Durchmesserzeichen, Minus, Leerzeichen. */
export function normalizeText(text: string): string {
  return text
    .replace(/[⌀∅øΦφ]/g, "Ø")
    .replace(/[−–—‐‑]/g, "-")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// Form- und Lagetoleranzen

const GDT_BY_SYMBOL: [RegExp, GdtType][] = [
  [/^(⌰|↗↗|gesamtlauf|gesamtrundlauf|gesamtplanlauf)/i, "total_runout"],
  [/^(↗|⏂|rundlauf|planlauf|lauf\b|laufabweichung)/i, "circular_runout"],
  [/^(⏥|▱|ebenheit)/i, "flatness"],
  [/^(⏤|geradheit)/i, "straightness"],
  [/^(○|◯|rundheit)/i, "roundness"],
  [/^(⌭|zylinderform|zylindrizität)/i, "cylindricity"],
  [/^(⌒|linienform|profil einer linie)/i, "line_profile"],
  [/^(⌓|flächenform|profil einer fläche)/i, "surface_profile"],
  [/^(∥|\/\/|parallelität)/i, "parallelism"],
  [/^(⊥|rechtwinkligkeit)/i, "perpendicularity"],
  [/^(∠|neigung)/i, "angularity"],
  [/^(⌖|⊕|position)/i, "position"],
  [/^(◎|⊚|koaxialität|konzentrizität)/i, "concentricity"],
  [/^(⌯|≡|symmetrie)/i, "symmetry"],
];

export function detectGdt(text: string): GdtType | null {
  const t = normalizeText(text);
  for (const [re, type] of GDT_BY_SYMBOL) if (re.test(t)) return type;
  return null;
}

// ---------------------------------------------------------------------------
// Merkmal

export type FeatureKind =
  | "diameter"
  | "radius"
  | "thread"
  | "surface"
  | "geometric"
  | "angle"
  | "chamfer"
  | "width"
  | "plain"
  | "text"
  | "empty";

export interface ParsedFeature {
  kind: FeatureKind;
  nominal: number | null;
  gdt?: GdtType;
  datum?: string;
  /** Grenzwert, der im Merkmal selbst steht (Ra 3,2; ⊥ 0,02). */
  limitValue?: number;
  /** „max.“ / „min.“ am Merkmal. */
  limitKind?: "max" | "min";
  surfaceParam?: string;
  /** Toleranzanteil, der im Merkmalstext mitsteht („25,5 ±0,1“, „Ø 18 d11“). */
  trailingTolerance?: string;
  isReference: boolean;
}

export function parseFeature(raw: string): ParsedFeature {
  let t = normalizeText(raw);
  if (!t) return { kind: "empty", nominal: null, isReference: false };

  let isReference = false;
  const ref = /^\((.*)\)$/.exec(t);
  if (ref) {
    isReference = true;
    t = ref[1].trim();
  }

  // Anzahl vorneweg: „4x Ø6,6“, „2× R1“
  t = t.replace(/^\d+\s*[x×]\s*(?=[ØRM])/i, "");

  let limitKind: "max" | "min" | undefined;
  const lim = /^(max|min)\.?\s+/i.exec(t) ?? /\s+(max|min)\.?$/i.exec(t);
  if (lim) {
    limitKind = lim[1].toLowerCase() as "max" | "min";
    t = t.replace(lim[0], " ").trim();
  }

  const gdt = detectGdt(t);
  if (gdt) {
    const m = new RegExp(String.raw`(?:Ø\s*)?(${NUM})(.*)$`).exec(t);
    const value = m ? toNum(m[1]) : undefined;
    const datum = m ? /([A-Z](?:\s*[-|, ]\s*[A-Z])*)\s*$/.exec(m[2].replace(/[ⓂⓁⓈⓅⒻ]/g, "").trim())?.[1] : undefined;
    return { kind: "geometric", nominal: null, gdt, limitValue: value, datum: datum?.replace(/\s*\|\s*/g, " "), isReference };
  }

  const surf = new RegExp(String.raw`^(?:√\s*)?(Ra|Rz|Rmax|Rt|Rq)\s*=?\s*(${NUM})`, "i").exec(t);
  if (surf) {
    return { kind: "surface", nominal: null, surfaceParam: surf[1], limitValue: toNum(surf[2]), isReference };
  }

  const thread = new RegExp(String.raw`^(?:M|MF|Tr|Rd|G|UNC|UNF)\s*(${NUM})`, "i").exec(t);
  if (thread && /^(M|MF|Tr|Rd|UNC|UNF)/i.test(t) || /^G\s*\d+\/\d+/i.test(t)) {
    return { kind: "thread", nominal: thread ? toNum(thread[1]) : null, isReference };
  }

  const chamfer = new RegExp(String.raw`(${NUM})\s*[x×]\s*(${NUM})\s*°`).exec(t);
  if (chamfer) {
    return { kind: "chamfer", nominal: toNum(chamfer[1]), isReference, limitKind };
  }

  const angle = new RegExp(String.raw`^(${NUM})\s*°(?:\s*(\d+)\s*['′])?(.*)$`).exec(t);
  if (angle) {
    const deg = toNum(angle[1]) + (angle[2] ? Number(angle[2]) / 60 : 0);
    return { kind: "angle", nominal: round(deg), trailingTolerance: tail(angle[3]), isReference, limitKind };
  }

  const radius = new RegExp(String.raw`^R\s*(${NUM})(.*)$`, "i").exec(t);
  if (radius) {
    return { kind: "radius", nominal: toNum(radius[1]), trailingTolerance: tail(radius[2]), isReference, limitKind };
  }

  const width = new RegExp(String.raw`^SW\s*(${NUM})(.*)$`, "i").exec(t);
  if (width) {
    return { kind: "width", nominal: toNum(width[1]), trailingTolerance: tail(width[2]), isReference, limitKind };
  }

  const dia = new RegExp(String.raw`^Ø\s*(${NUM})(.*)$`).exec(t);
  if (dia) {
    return { kind: "diameter", nominal: toNum(dia[1]), trailingTolerance: tail(dia[2]), isReference, limitKind };
  }

  const plain = new RegExp(String.raw`^(${NUM})(.*)$`).exec(t);
  if (plain) {
    return { kind: "plain", nominal: toNum(plain[1]), trailingTolerance: tail(plain[2]), isReference, limitKind };
  }

  return { kind: "text", nominal: null, isReference, limitKind };
}

/** Rest hinter dem Nennmaß, wenn er wie eine Toleranz aussieht. */
function tail(rest: string | undefined): string | undefined {
  const r = (rest ?? "").trim();
  if (!r) return undefined;
  if (/^[±+\-]/.test(r) || /^\+\/-/.test(r)) return r;
  const first = r.split(/\s+/)[0];
  if (isFitCode(first)) return r;
  return undefined;
}

/**
 * Merkmalsart aus dem Text ableiten – nur bei eindeutigen Zeichen (Ø, R, M, Ra, ⊥, °).
 * Gibt null zurück, wenn der Text nichts Eindeutiges verrät (z. B. „25,5“).
 */
export function inferType(text: string): { type: FeatureType; gdt?: GdtType } | null {
  if (isUnrecognized(text)) return null;
  const p = parseFeature(text);
  switch (p.kind) {
    case "geometric":
      return { type: "geometric", gdt: p.gdt };
    case "surface":
      return { type: "surface" };
    case "thread":
      return { type: "thread" };
    case "chamfer":
      return { type: "chamfer" };
    case "angle":
      return { type: "angle" };
    case "radius":
      return { type: "radius" };
    case "width":
      return { type: "outer_diameter" };
    case "diameter":
      return { type: "outer_diameter" };
    case "text":
      return { type: "visual" };
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Toleranz

export type ParsedTolerance =
  | { kind: "empty" }
  | { kind: "unknown"; reason: string }
  | { kind: "general"; cls: GeneralClass | null }
  | { kind: "thread"; code: string }
  | { kind: "fit"; code: string; explicit?: { upper: number; lower: number } }
  | { kind: "deviation"; upper: number; lower: number }
  | { kind: "limits"; upper: number; lower: number }
  | { kind: "max" }
  | { kind: "min" }
  | { kind: "attribute"; text: string };

/** Wandelt Winkelangaben (1°30′, 30′, 20″) in Dezimalgrad um. */
function anglesToDecimal(t: string): string {
  return t
    .replace(/(\d+(?:\.\d+)?)\s*°(?:\s*(\d+(?:\.\d+)?)\s*(?:′|'(?!')))?(?:\s*(\d+(?:\.\d+)?)\s*(?:″|''|"))?/g, (_, d, m, s) =>
      String(round(Number(d) + (m ? Number(m) / 60 : 0) + (s ? Number(s) / 3600 : 0))),
    )
    .replace(/(\d+(?:\.\d+)?)\s*(?:′|'(?!'))(?:\s*(\d+(?:\.\d+)?)\s*(?:″|''|"))?/g, (_, m, s) =>
      String(round(Number(m) / 60 + (s ? Number(s) / 3600 : 0))),
    )
    .replace(/(\d+(?:\.\d+)?)\s*(?:″|''|")/g, (_, s) => String(round(Number(s) / 3600)));
}

export function parseTolerance(raw: string, nominal: number | null): ParsedTolerance {
  const original = normalizeText(raw);
  if (!original) return { kind: "empty" };
  if (isUnrecognized(original)) return { kind: "unknown", reason: "Toleranz nicht erkannt" };

  let t = original.replace(/\+\s*\/\s*-|\+-|-\s*\/\s*\+/g, "±").replace(/\bmm\b/gi, "").trim();

  if (/2768|7168|allgemein/i.test(t) || /^[fmcv]\s*-?\s*[HKL]$/i.test(t)) {
    return { kind: "general", cls: parseGeneralClass(t) };
  }
  if (/^-?\s*\d[A-Ha-h](\d[A-Ha-h])?$/.test(t)) return { kind: "thread", code: t.replace(/^-\s*/, "") };
  if (/^max\.?$/i.test(t)) return { kind: "max" };
  if (/^min\.?$/i.test(t)) return { kind: "min" };

  // Toleranzklasse, optional mit Abmaßen: „d11“, „H7 (+0,018/0)“
  const fit = /^(JS|js|[A-Za-z])(\d{1,2})\b\s*(.*)$/.exec(t);
  if (fit && isFitCode(fit[1] + fit[2])) {
    const code = fit[1] + fit[2];
    const rest = fit[3].replace(/[()[\]]/g, "").trim();
    if (rest) {
      const dev = parseTolerance(rest, nominal);
      if (dev.kind === "deviation") return { kind: "fit", code, explicit: { upper: dev.upper, lower: dev.lower } };
    }
    return { kind: "fit", code };
  }

  t = anglesToDecimal(t.replace(/(\d),(\d)/g, "$1.$2"));

  const range = /^(\d+(?:\.\d+)?)\s*(?:…|\.\.\.?|bis)\s*(\d+(?:\.\d+)?)$/i.exec(t);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    return { kind: "limits", upper: Math.max(a, b), lower: Math.min(a, b) };
  }

  if (!/\d/.test(t)) return { kind: "attribute", text: original };

  const rest = t.replace(/([+\-±]?)\s*(\d+(?:\.\d+)?|\.\d+)/g, "").replace(/[\s/;|]/g, "");
  if (rest) return { kind: "unknown", reason: `Toleranz „${original}“ nicht auswertbar` };

  const tokens = [...t.matchAll(/([+\-±]?)\s*(\d+(?:\.\d+)?|\.\d+)/g)].map((m) => ({
    sign: m[1],
    value: Number(m[2]),
  }));

  if (tokens.length === 1) {
    const { sign, value } = tokens[0];
    if (sign === "±") return { kind: "deviation", upper: value, lower: -value };
    if (sign === "+") return { kind: "deviation", upper: value, lower: 0 };
    if (sign === "-") return { kind: "deviation", upper: 0, lower: -value };
    if (value === 0) return { kind: "deviation", upper: 0, lower: 0 };
    return { kind: "unknown", reason: `Vorzeichen fehlt bei „${original}“` };
  }

  if (tokens.length === 2) {
    if (tokens.some((x) => x.sign === "±")) return { kind: "unknown", reason: `Toleranz „${original}“ nicht eindeutig` };
    const unsignedNonZero = tokens.filter((x) => !x.sign && x.value !== 0);
    if (unsignedNonZero.length === 2) {
      // zwei Zahlen ohne Vorzeichen: nur als Grenzmaße deutbar, wenn sie nahe am Nennmaß liegen
      if (nominal && tokens.every((x) => Math.abs(x.value - nominal) < nominal * 0.2)) {
        const [a, b] = tokens.map((x) => x.value);
        return { kind: "limits", upper: Math.max(a, b), lower: Math.min(a, b) };
      }
      return { kind: "unknown", reason: `Vorzeichen fehlt bei „${original}“` };
    }
    const values = tokens.map((x) => (x.sign === "-" ? -x.value : x.value));
    return { kind: "deviation", upper: round(Math.max(...values)), lower: round(Math.min(...values)) };
  }

  return { kind: "unknown", reason: `Toleranz „${original}“ nicht auswertbar` };
}

// ---------------------------------------------------------------------------
// Zusammenführen

type ItemInput = Pick<InspectionItem, "feature" | "tolerance" | "type" | "gdt" | "internal">;

function decimalsOf(n: number): number {
  const s = round(n, 4).toString();
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
}

function unitFor(type: FeatureType): "mm" | "°" | "µm" {
  if (type === "angle") return "°";
  if (type === "surface") return "µm";
  return "mm";
}

function fmtValue(n: number, unit: "mm" | "°" | "µm", digits: number): string {
  return unit === "°" ? formatAngle(n) : formatNumber(n, digits);
}

export function resolveTolerance(item: ItemInput, generalTolerances = ""): ResolvedTolerance {
  const type = item.type;
  const unit = unitFor(type);
  const warnings: string[] = [];
  const base = {
    type,
    gdt: item.gdt,
    unit,
    warnings,
    isReference: false,
    nominal: null as number | null,
    lower: null as number | null,
    upper: null as number | null,
    width: null as number | null,
  };

  if (isUnrecognized(item.feature)) {
    return { ...base, source: "unknown", summary: "", detail: "Merkmal nicht erkannt" };
  }

  const pf = parseFeature(item.feature);
  base.isReference = pf.isReference;
  base.nominal = pf.nominal;
  const datum = pf.datum;
  const tolText = item.tolerance.trim() || pf.trailingTolerance || "";

  if (isUnrecognized(tolText)) {
    return { ...base, datum, source: "unknown", summary: "", detail: "Toleranz nicht erkannt" };
  }

  const done = (
    source: ToleranceSource,
    lower: number | null,
    upper: number | null,
    detail: string,
    extra: Partial<ResolvedTolerance> = {},
    digits = 0,
  ): ResolvedTolerance => {
    const width = lower !== null && upper !== null ? round(upper - lower) : upper !== null && source === "limit" ? upper : null;
    let summary = "";
    if (lower !== null && upper !== null) {
      summary = `${fmtValue(lower, unit, digits)} … ${fmtValue(upper, unit, digits)}`;
    } else if (upper !== null) {
      summary = `max. ${fmtValue(upper, unit, digits)}${unit === "°" ? "" : " " + unit}`;
    } else if (lower !== null) {
      summary = `min. ${fmtValue(lower, unit, digits)}${unit === "°" ? "" : " " + unit}`;
    }
    return { ...base, datum, source, lower, upper, width, summary, detail, ...extra };
  };

  // Form-/Lagetoleranz und Oberfläche: Grenzwert steht im Merkmal (oder als Zahl in „Toleranz“)
  if (type === "geometric" || type === "surface" || pf.kind === "geometric" || pf.kind === "surface") {
    let value = pf.limitValue;
    const asNumber = /^\d+(?:[.,]\d+)?$/.test(tolText) ? toNum(tolText) : undefined;
    if (asNumber !== undefined) value = asNumber;
    if (value === undefined) {
      return { ...base, datum, source: "unknown", summary: "", detail: "Grenzwert fehlt" };
    }
    const sym = item.gdt ?? pf.gdt;
    const detail =
      type === "surface" || pf.kind === "surface"
        ? `${pf.surfaceParam ?? "Rauheit"} höchstens ${formatNumber(value)} µm`
        : `Abweichung höchstens ${formatNumber(value)} mm${datum ? `, Bezug ${datum}` : ""}`;
    const unitOverride = type === "surface" || pf.kind === "surface" ? "µm" : "mm";
    return {
      ...base,
      gdt: sym ?? undefined,
      unit: unitOverride,
      datum,
      source: "limit",
      lower: null,
      upper: value,
      width: value,
      summary: `max. ${formatNumber(value)} ${unitOverride}`,
      detail,
    };
  }

  const pt = parseTolerance(tolText, pf.nominal);

  if (type === "thread" || pf.kind === "thread") {
    const code = pt.kind === "thread" ? pt.code : pt.kind === "fit" ? pt.code : tolText;
    return done("none", null, null, code ? `Gewindetoleranz ${code}` : "Gewinde", { fitCode: code || undefined });
  }

  const nominal = pf.nominal;
  if (nominal === null) {
    if (pt.kind === "unknown") warnings.push(pt.reason);
    return done("none", null, null, type === "visual" ? "Sichtprüfung" : "");
  }

  if (pf.limitKind === "max") return done("limit", null, nominal, `höchstens ${fmtValue(nominal, unit, 0)}`);
  if (pf.limitKind === "min") return done("limit", nominal, null, `mindestens ${fmtValue(nominal, unit, 0)}`);

  const digitsFor = (...vals: number[]) => Math.max(decimalsOf(nominal), ...vals.map(decimalsOf));

  switch (pt.kind) {
    case "empty":
    case "general": {
      const header = parseGeneralClass(generalTolerances);
      const cls = (pt.kind === "general" ? pt.cls : null) ?? header;
      const std = generalTolerances.trim() || "Allgemeintoleranz";
      if (!cls) {
        if (!generalTolerances.trim()) warnings.push("Keine Allgemeintoleranz im Kopf angegeben");
        return done("general", null, null, `Allgemeintoleranz${generalTolerances.trim() ? ` (${std})` : ""}`);
      }
      if (type === "angle") {
        const span = angleGeneralSpan(cls);
        return done(
          "general",
          null,
          null,
          `Allgemeintol. ISO 2768-${cls}: ±${formatAngle(span.max)} … ±${formatAngle(span.min)} je nach Schenkellänge`,
        );
      }
      const tol = type === "radius" || type === "chamfer" ? radiusGeneral(nominal, cls) : linearGeneral(nominal, cls);
      if (tol === null) {
        warnings.push(`ISO 2768-${cls}: für ${formatNumber(nominal)} mm nicht festgelegt`);
        return done("general", null, null, `ISO 2768-${cls} (${CLASS_LABELS[cls]})`);
      }
      const d = digitsFor(tol);
      return done("general", round(nominal - tol), round(nominal + tol), `ISO 2768-${cls}: ±${formatNumber(tol)}`, {}, d);
    }
    case "fit": {
      const fd = fitDeviations(nominal, pt.code);
      if (fd && type === "inner_diameter" && !fd.hole) warnings.push(`${pt.code} ist eine Wellen-Toleranz, Merkmal ist eine Bohrung`);
      if (fd && type === "outer_diameter" && fd.hole) warnings.push(`${pt.code} ist eine Bohrungs-Toleranz, Merkmal ist eine Welle`);
      let upper = fd?.upper;
      let lower = fd?.lower;
      if (pt.explicit) {
        if (fd && (Math.abs(fd.upper - pt.explicit.upper) > 0.0005 || Math.abs(fd.lower - pt.explicit.lower) > 0.0005)) {
          warnings.push(
            `Abmaße auf der Zeichnung weichen von ${pt.code} nach ISO 286 ab (${formatDeviation(fd.upper, 3)}/${formatDeviation(fd.lower, 3)})`,
          );
        }
        upper = pt.explicit.upper;
        lower = pt.explicit.lower;
      }
      if (upper === undefined || lower === undefined) {
        warnings.push(`Passung ${pt.code} für Nennmaß ${formatNumber(nominal)} nicht in der Tabelle`);
        return done("unknown", null, null, `Passung ${pt.code}`, { fitCode: pt.code });
      }
      const d = Math.max(3, digitsFor(upper, lower));
      return done(
        "fit",
        round(nominal + lower),
        round(nominal + upper),
        `${pt.code}: ${formatDeviation(upper, 3)} / ${formatDeviation(lower, 3)}`,
        { fitCode: pt.code },
        d,
      );
    }
    case "deviation": {
      const d = digitsFor(pt.upper, pt.lower);
      const detail =
        pt.upper === -pt.lower && pt.upper !== 0
          ? `±${unit === "°" ? formatAngle(pt.upper) : formatNumber(pt.upper)}`
          : unit === "°"
            ? `${pt.upper >= 0 ? "+" : "−"}${formatAngle(Math.abs(pt.upper))} / ${pt.lower >= 0 ? "+" : "−"}${formatAngle(Math.abs(pt.lower))}`
            : `${formatDeviation(pt.upper)} / ${formatDeviation(pt.lower)}`;
      return done("explicit", round(nominal + pt.lower), round(nominal + pt.upper), detail, {}, d);
    }
    case "limits": {
      const d = digitsFor(pt.upper, pt.lower);
      return done("explicit", pt.lower, pt.upper, "Grenzmaße", {}, d);
    }
    case "max":
      return done("limit", null, nominal, `höchstens ${fmtValue(nominal, unit, 0)}`);
    case "min":
      return done("limit", nominal, null, `mindestens ${fmtValue(nominal, unit, 0)}`);
    case "thread":
      return done("none", null, null, `Toleranzklasse ${pt.code}`, { fitCode: pt.code });
    case "attribute":
      return done("none", null, null, pt.text);
    case "unknown":
      warnings.push(pt.reason);
      return done("unknown", null, null, pt.reason);
  }
}
