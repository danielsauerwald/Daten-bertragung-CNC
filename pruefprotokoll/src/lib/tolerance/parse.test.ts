import { describe, expect, it } from "vitest";
import { NICHT_ERKANNT, type FeatureType, type InspectionItem } from "../types";
import { inferType, parseFeature, parseTolerance, resolveTolerance } from "./parse";
import { linearGeneral, parseGeneralClass, radiusGeneral } from "./iso2768";

const item = (feature: string, tolerance: string, type: FeatureType, extra: Partial<InspectionItem> = {}) => ({
  feature,
  tolerance,
  type,
  ...extra,
});

describe("ISO 2768", () => {
  it("liest die Klasse aus dem Schriftfeld", () => {
    expect(parseGeneralClass("ISO 2768-mK")).toBe("m");
    expect(parseGeneralClass("DIN ISO 2768-f-H")).toBe("f");
    expect(parseGeneralClass("Allgemeintoleranzen ISO 2768 c L")).toBe("c");
    expect(parseGeneralClass("DIN 7168 mittel")).toBe("m");
    expect(parseGeneralClass("mK")).toBe("m");
    expect(parseGeneralClass("ISO 8015")).toBeNull();
  });

  it("Längenmaße und Radien", () => {
    expect(linearGeneral(25.5, "m")).toBe(0.2);
    expect(linearGeneral(3, "m")).toBe(0.1);
    expect(linearGeneral(120, "f")).toBe(0.15);
    expect(linearGeneral(0.3, "m")).toBeNull();
    expect(linearGeneral(3000, "f")).toBeNull();
    expect(radiusGeneral(2, "m")).toBe(0.2);
    expect(radiusGeneral(10, "c")).toBe(2);
  });
});

describe("Merkmal lesen", () => {
  it("Durchmesser, Radius, SW, Gewinde", () => {
    expect(parseFeature("Ø 18")).toMatchObject({ kind: "diameter", nominal: 18 });
    expect(parseFeature("⌀24,5")).toMatchObject({ kind: "diameter", nominal: 24.5 });
    expect(parseFeature("R 0,5")).toMatchObject({ kind: "radius", nominal: 0.5 });
    expect(parseFeature("max. R1")).toMatchObject({ kind: "radius", nominal: 1, limitKind: "max" });
    expect(parseFeature("SW 16")).toMatchObject({ kind: "width", nominal: 16 });
    expect(parseFeature("M10-LH")).toMatchObject({ kind: "thread", nominal: 10 });
    expect(parseFeature("M16x1,5")).toMatchObject({ kind: "thread", nominal: 16 });
    expect(parseFeature("4x Ø6,6")).toMatchObject({ kind: "diameter", nominal: 6.6 });
  });

  it("Winkel, Fase, Hilfsmaß", () => {
    expect(parseFeature("30°")).toMatchObject({ kind: "angle", nominal: 30 });
    expect(parseFeature("1x45°")).toMatchObject({ kind: "chamfer", nominal: 1 });
    expect(parseFeature("(6)")).toMatchObject({ kind: "plain", nominal: 6, isReference: true });
  });

  it("Oberfläche und Form/Lage", () => {
    expect(parseFeature("Ra 3,2")).toMatchObject({ kind: "surface", limitValue: 3.2, surfaceParam: "Ra" });
    expect(parseFeature("⊥ 0,02 A")).toMatchObject({ kind: "geometric", gdt: "perpendicularity", limitValue: 0.02, datum: "A" });
    expect(parseFeature("↗ 0,05 A-B")).toMatchObject({ gdt: "circular_runout", limitValue: 0.05, datum: "A-B" });
    expect(parseFeature("⌖ Ø0,1 A B C")).toMatchObject({ gdt: "position", limitValue: 0.1, datum: "A B C" });
    expect(parseFeature("Rundlauf 0,03 A")).toMatchObject({ gdt: "circular_runout", limitValue: 0.03 });
  });

  it("Toleranz im Merkmalstext", () => {
    expect(parseFeature("25,5 ±0,1").trailingTolerance).toBe("±0,1");
    expect(parseFeature("Ø 18 d11").trailingTolerance).toBe("d11");
    expect(parseFeature("SW16-0,1").trailingTolerance).toBe("-0,1");
    expect(parseFeature("Ø 18 Bohrung").trailingTolerance).toBeUndefined();
  });

  it("Art ableiten", () => {
    expect(inferType("Ra 1,6")?.type).toBe("surface");
    expect(inferType("⊥ 0,02 A")).toEqual({ type: "geometric", gdt: "perpendicularity" });
    expect(inferType("M8")?.type).toBe("thread");
    expect(inferType("Kanten gebrochen")?.type).toBe("visual");
    expect(inferType("25,5")).toBeNull();
    expect(inferType(NICHT_ERKANNT)).toBeNull();
  });
});

describe("Toleranz lesen", () => {
  it("Abmaße", () => {
    expect(parseTolerance("±0,1", 10)).toEqual({ kind: "deviation", upper: 0.1, lower: -0.1 });
    expect(parseTolerance("+/- 0,05", 10)).toEqual({ kind: "deviation", upper: 0.05, lower: -0.05 });
    expect(parseTolerance("+0,1/−0,05", 10)).toEqual({ kind: "deviation", upper: 0.1, lower: -0.05 });
    expect(parseTolerance("-0,050 / -0,160", 18)).toEqual({ kind: "deviation", upper: -0.05, lower: -0.16 });
    expect(parseTolerance("0/-0,1", 16)).toEqual({ kind: "deviation", upper: 0, lower: -0.1 });
    expect(parseTolerance("-0,1", 16)).toEqual({ kind: "deviation", upper: 0, lower: -0.1 });
    expect(parseTolerance("+0,2", 16)).toEqual({ kind: "deviation", upper: 0.2, lower: 0 });
  });

  it("Winkel", () => {
    expect(parseTolerance("±30′", 30)).toEqual({ kind: "deviation", upper: 0.5, lower: -0.5 });
    expect(parseTolerance("±0°30'", 30)).toEqual({ kind: "deviation", upper: 0.5, lower: -0.5 });
    expect(parseTolerance("±1°", 30)).toEqual({ kind: "deviation", upper: 1, lower: -1 });
  });

  it("Passung, Gewinde, Allgemein, Grenzmaße", () => {
    expect(parseTolerance("H7", 10)).toEqual({ kind: "fit", code: "H7" });
    expect(parseTolerance("d11 (−0,050/−0,160)", 18)).toEqual({
      kind: "fit",
      code: "d11",
      explicit: { upper: -0.05, lower: -0.16 },
    });
    expect(parseTolerance("6G", 10)).toEqual({ kind: "thread", code: "6G" });
    expect(parseTolerance("ISO 2768-f", 10)).toEqual({ kind: "general", cls: "f" });
    expect(parseTolerance("17,84 … 17,95", 18)).toEqual({ kind: "limits", upper: 17.95, lower: 17.84 });
    expect(parseTolerance("max.", 18)).toEqual({ kind: "max" });
  });

  it("keine Vermutungen bei fehlendem Vorzeichen oder Unlesbarem", () => {
    expect(parseTolerance("0,1", 10).kind).toBe("unknown");
    expect(parseTolerance("0,1 0,05", 10).kind).toBe("unknown");
    expect(parseTolerance(NICHT_ERKANNT, 10).kind).toBe("unknown");
    expect(parseTolerance("+0,1 / ?", 10).kind).toBe("unknown");
  });
});

describe("Grenzmaße berechnen", () => {
  it("Passung aus der Beispielzeichnung", () => {
    const r = resolveTolerance(item("Ø 18", "d11", "outer_diameter"), "ISO 2768-mK");
    expect(r.source).toBe("fit");
    expect(r.lower).toBeCloseTo(17.84);
    expect(r.upper).toBeCloseTo(17.95);
    expect(r.width).toBeCloseTo(0.11);
    expect(r.summary).toBe("17,840 … 17,950");
    expect(r.detail).toBe("d11: −0,050 / −0,160");
  });

  it("Allgemeintoleranz aus dem Kopf", () => {
    const r = resolveTolerance(item("25,5", "", "length"), "ISO 2768-mK");
    expect(r.source).toBe("general");
    expect(r.lower).toBeCloseTo(25.3);
    expect(r.upper).toBeCloseTo(25.7);
    expect(r.summary).toBe("25,3 … 25,7");
  });

  it("Allgemeintoleranz Radius und Winkel", () => {
    expect(resolveTolerance(item("R 2", "", "radius"), "ISO 2768-m").width).toBeCloseTo(0.4);
    const a = resolveTolerance(item("30°", "", "angle"), "ISO 2768-m");
    expect(a.source).toBe("general");
    expect(a.width).toBeNull(); // Schenkellänge unbekannt → keine erfundene Grenze
  });

  it("Schlüsselweite mit Abmaß im Merkmal", () => {
    const r = resolveTolerance(item("SW 16-0,1", "", "outer_diameter"), "");
    expect(r.lower).toBeCloseTo(15.9);
    expect(r.upper).toBeCloseTo(16);
  });

  it("Winkel mit Toleranz", () => {
    const r = resolveTolerance(item("15°", "±30′", "angle"), "");
    expect(r.width).toBeCloseTo(1);
    expect(r.summary).toBe("14°30′ … 15°30′");
  });

  it("Form/Lage und Oberfläche als Höchstwert", () => {
    const g = resolveTolerance(item("⊥ 0,02 A", "", "geometric"), "");
    expect(g).toMatchObject({ source: "limit", upper: 0.02, width: 0.02, datum: "A", gdt: "perpendicularity" });
    const s = resolveTolerance(item("Ra 3,2", "", "surface"), "");
    expect(s).toMatchObject({ source: "limit", upper: 3.2, unit: "µm", summary: "max. 3,2 µm" });
  });

  it("Gewinde wird nicht numerisch bewertet", () => {
    const r = resolveTolerance(item("M10-LH", "6G", "thread", { internal: true }), "");
    expect(r).toMatchObject({ source: "none", fitCode: "6G", lower: null, upper: null });
  });

  it("Nicht erkannt bleibt unbekannt", () => {
    expect(resolveTolerance(item(NICHT_ERKANNT, "", "length"), "ISO 2768-m").source).toBe("unknown");
    const r = resolveTolerance(item("Ø 14", NICHT_ERKANNT, "inner_diameter"), "ISO 2768-m");
    expect(r).toMatchObject({ source: "unknown", nominal: 14, lower: null, upper: null });
  });

  it("warnt bei abweichenden Abmaßen", () => {
    const r = resolveTolerance(item("Ø 18", "d11 (−0,05/−0,15)", "outer_diameter"), "");
    expect(r.upper).toBeCloseTo(17.95);
    expect(r.lower).toBeCloseTo(17.85);
    expect(r.warnings.join()).toMatch(/weichen von d11/);
  });

  it("Hilfsmaß wird markiert", () => {
    expect(resolveTolerance(item("(6)", "", "length"), "ISO 2768-m").isReference).toBe(true);
  });
});
