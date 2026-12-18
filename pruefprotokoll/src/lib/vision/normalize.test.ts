import { describe, expect, it } from "vitest";
import { NICHT_ERKANNT } from "../types";
import { extractJson, normalizeVisionResponse } from "./normalize";
import { DEMO_RESULT } from "./mock";
import { RESPONSE_SCHEMA, SYSTEM_PROMPT } from "./prompt";

describe("Modellantwort bereinigen", () => {
  const raw = {
    title_block: { customer: "Fa. Muster & Co. (Musterstadt)", drawing_title: "Flanschdeckel", drawing_number: "123/456", material: "unleserlich" },
    features: [
      { view: "Hauptansicht", feature: "Ø 18", feature_legible: true, tolerance: "d11", tolerance_legible: true, feature_type: "outer_diameter" },
      // Modell schreibt einen Wert, meldet aber „nicht lesbar“ → wird zu „Nicht erkannt“
      { view: "Detail Z", feature: "4,7", feature_legible: true, tolerance: "+0,1", tolerance_legible: false, feature_type: "length" },
      { view: "Detail Z", feature: "12", feature_legible: false, tolerance: "", tolerance_legible: true, feature_type: "length" },
      // Bildausschnitt statt Wert
      { view: "Y", feature: "siehe Bildausschnitt", tolerance: "", feature_type: "length" },
      { view: "", feature: "⊥ 0,02 A", tolerance: "", feature_type: "geometric", gdt_type: "none" },
      { view: "", feature: "(6)", tolerance: "", feature_type: "bogus" },
      { feature: "", tolerance: "" },
    ],
    remarks: ["Ecke unscharf", 42],
  };
  const r = normalizeVisionResponse(raw, "gemini", "test");

  it("übernimmt Kopfdaten und markiert Unleserliches", () => {
    expect(r.header.customer).toBe("Fa. Muster & Co. (Musterstadt)");
    expect(r.header.material).toBe(NICHT_ERKANNT);
    expect(r.header.revision).toBe("");
  });

  it("erfindet nichts", () => {
    expect(r.features).toHaveLength(6);
    expect(r.features[1]).toMatchObject({ feature: "4,7", tolerance: NICHT_ERKANNT });
    expect(r.features[2]).toMatchObject({ feature: NICHT_ERKANNT, tolerance: "" });
    expect(r.features[3].feature).toBe(NICHT_ERKANNT);
  });

  it("leitet Art und Symbol ab", () => {
    expect(r.features[4]).toMatchObject({ type: "geometric", gdt: "perpendicularity" });
    expect(r.features[5]).toMatchObject({ type: "length", isReference: true });
    expect(r.remarks).toEqual(["Ecke unscharf", "42"]);
  });

  it("liest JSON auch aus Codeblöcken", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Hier: {"a":2} fertig')).toEqual({ a: 2 });
  });

  it("Demo-Daten und Prompt passen zusammen", () => {
    expect(DEMO_RESULT.features.some((f) => f.feature === NICHT_ERKANNT)).toBe(true);
    expect(SYSTEM_PROMPT).toContain(NICHT_ERKANNT);
    expect(RESPONSE_SCHEMA.properties.features.items.required).toContain("tolerance_legible");
  });
});
