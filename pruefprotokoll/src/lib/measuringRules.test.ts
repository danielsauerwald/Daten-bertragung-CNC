import { describe, expect, it } from "vitest";
import { evaluateActual } from "./conformity";
import { MEASURING_RULES, recommendInstrument } from "./measuringRules";
import { STANDARD_INSTRUMENTS } from "./instruments";
import { createItem, newProtocol, positionOf, protocolReducer } from "./protocol";
import { resolveTolerance } from "./tolerance/parse";
import { NICHT_ERKANNT, type FeatureType, type InspectionItem } from "./types";

const GT = "ISO 2768-mK";

function rec(feature: string, tolerance: string, type: FeatureType, extra: Partial<InspectionItem> = {}) {
  const item = { feature, tolerance, type, ...extra };
  return recommendInstrument(item, resolveTolerance(item, GT));
}

describe("Messmittel-Regeln", () => {
  it("alle Regel-Messmittel existieren im Katalog", () => {
    const ids = new Set(STANDARD_INSTRUMENTS.map((i) => i.id));
    for (const r of MEASURING_RULES) if (r.instrumentId) expect(ids.has(r.instrumentId), r.id).toBe(true);
  });

  it.each([
    // [Merkmal, Toleranz, Art, Zusatz, erwartetes Messmittel]
    ["Ra 3,2", "", "surface", {}, "rauheit"],
    ["Kanten gebrochen", "", "visual", {}, "sichtpruefung"],
    ["galv. verzinkt Fe/Zn8/A", "", "visual", {}, "schichtdicke"],
    ["Rändel RAA 0,8", "", "visual", {}, "vergleichsmuster"],
    ["M10-LH", "6G", "thread", { internal: true }, "gewindelehrdorn"],
    ["M16x1,5", "6g", "thread", {}, "gewindelehrring"],
    ["↗ 0,05 A", "", "geometric", { gdt: "circular_runout" }, "messuhr_stativ"],
    ["↗ 0,02 A", "", "geometric", { gdt: "circular_runout" }, "fuehlhebel"],
    ["↗ 0,01 A", "", "geometric", { gdt: "circular_runout" }, "kmg"],
    ["⊥ 0,1 A", "", "geometric", {}, "messuhr_stativ"],
    ["⊥ 0,05 A", "", "geometric", {}, "taster_3d"],
    ["⊥ 0,02 A", "", "geometric", {}, "kmg"],
    ["⌖ Ø0,2 A B", "", "geometric", {}, "kmg"],
    ["30°", "", "angle", {}, "winkelmesser"],
    ["30°", "±15′", "angle", {}, "profilprojektor"],
    ["30°", "±2′", "angle", {}, "sinuslineal"],
    ["R 2", "", "radius", {}, "radiuslehre"],
    ["max. R 0,5", "", "radius", {}, "radiuslehre"],
    ["R 2", "±0,02", "radius", {}, "profilprojektor"],
    ["Ø 18", "d11", "outer_diameter", {}, "buegelmessschraube"],
    ["SW 16", "-0,1", "outer_diameter", {}, "buegelmessschraube"],
    ["25,5", "", "length", {}, "messschieber"],
    ["25,5", "±0,05", "length", {}, "buegelmessschraube"],
    ["Ø 12", "H7", "inner_diameter", {}, "grenzlehrdorn"], // 0,018 ≤ 0,02
    ["Ø 30", "H8", "inner_diameter", {}, "innen_3punkt"], // 0,033, Passung
    ["Ø 80", "+0,04/0", "inner_diameter", {}, "innen_2punkt"],
    ["Ø 14", "+0,08/0", "inner_diameter", {}, "innenmessschraube"],
    ["Ø 4", "+0,05/0", "inner_diameter", {}, "grenzlehrdorn"],
    ["Ø 14", "", "inner_diameter", {}, "messschieber"],
    ["6,5", "", "depth", {}, "tiefenmessschieber"],
    ["6,5", "+0,1/0", "depth", {}, "tiefenmessschraube"],
  ] as [string, string, FeatureType, Partial<InspectionItem>, string][])(
    "%s %s (%s) → %s",
    (feature, tol, type, extra, expected) => {
      expect(rec(feature, tol, type, extra).instrumentId).toBe(expected);
    },
  );

  it("Nicht erkannt → kein Messmittel", () => {
    expect(rec(NICHT_ERKANNT, "", "outer_diameter")).toMatchObject({ instrumentId: null, ruleId: "nicht-erkannt" });
    expect(rec("Ø 14", NICHT_ERKANNT, "outer_diameter")).toMatchObject({ instrumentId: null, ruleId: "toleranz-unbekannt" });
    expect(rec("(6)", "", "length").instrumentId).toBeNull();
  });

  it("Hinweis enthält die Toleranzbreite", () => {
    expect(rec("25,5", "±0,05", "length").hint).toBe("Toleranz 0,1 mm ≤ 0,1 mm");
    expect(rec("30°", "±15′", "angle").hint).toBe("Winkeltoleranz 0°30′ ≤ 1°");
  });
});

describe("i.O./n.i.O.", () => {
  const d11 = resolveTolerance({ feature: "Ø 18", tolerance: "d11", type: "outer_diameter" }, GT);
  it("numerisch", () => {
    expect(evaluateActual("17,90", d11)).toBe("ok");
    expect(evaluateActual("17.95", d11)).toBe("ok");
    expect(evaluateActual("17,96", d11)).toBe("nok");
    expect(evaluateActual("17,83 mm", d11)).toBe("nok");
    expect(evaluateActual("", d11)).toBeNull();
    expect(evaluateActual("abc", d11)).toBeNull();
  });
  it("Text und Höchstwerte", () => {
    const ra = resolveTolerance({ feature: "Ra 3,2", tolerance: "", type: "surface" }, GT);
    expect(evaluateActual("2,1", ra)).toBe("ok");
    expect(evaluateActual("3,5", ra)).toBe("nok");
    expect(evaluateActual("i.O.", ra)).toBe("ok");
    expect(evaluateActual("n.i.O.", ra)).toBe("nok");
  });
  it("Winkel", () => {
    const a = resolveTolerance({ feature: "15°", tolerance: "±30′", type: "angle" }, GT);
    expect(evaluateActual("15°20′", a)).toBe("ok");
    expect(evaluateActual("14,4", a)).toBe("nok");
  });
});

describe("Protokoll: Löschen und Wiederherstellen", () => {
  const base = () => {
    const p = newProtocol("Prüfer");
    p.items = [createItem({ feature: "A" }), createItem({ feature: "B" }), createItem({ feature: "C" })];
    return p;
  };

  it("Löschen verschiebt in den Papierkorb und nummeriert neu", () => {
    const p = base();
    const [a, b, c] = p.items;
    const s = protocolReducer(p, { type: "removeItem", id: b.id });
    expect(s.items.find((i) => i.id === b.id)?.removed?.reason).toBe("manual");
    expect(positionOf(s, a.id)).toBe(1);
    expect(positionOf(s, c.id)).toBe(2);
    const r = protocolReducer(s, { type: "restoreItem", id: b.id });
    expect(positionOf(r, b.id)).toBe(2);
    const purged = protocolReducer(s, { type: "purgeItem", id: b.id });
    expect(purged.items).toHaveLength(2);
  });

  it("Messmittel manuell wählen und zurücksetzen", () => {
    const p = base();
    const id = p.items[0].id;
    const s = protocolReducer(p, { type: "setInstrument", id, instrumentId: "kmg" });
    expect(s.items[0]).toMatchObject({ instrumentId: "kmg", instrumentManual: true });
    const r = protocolReducer(s, { type: "resetInstrument", id });
    expect(r.items[0]).toMatchObject({ instrumentId: null, instrumentManual: false });
  });

  it("Merkmal ändern leitet die Art ab, Innen-Ø bleibt Innen-Ø", () => {
    const p = base();
    p.items[0].type = "inner_diameter";
    const id = p.items[0].id;
    let s = protocolReducer(p, { type: "setFeature", id, value: "Ø 20" });
    expect(s.items[0].type).toBe("inner_diameter");
    s = protocolReducer(s, { type: "setFeature", id, value: "Ra 0,8" });
    expect(s.items[0].type).toBe("surface");
  });
});
