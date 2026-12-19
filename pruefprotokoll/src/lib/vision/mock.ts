/**
 * Demo-Modus ohne API-Schlüssel: liefert feste Beispieldaten zur Musterzeichnung
 * public/demo/musterzeichnung.svg (frei erfundenes Teil). Enthält absichtlich zwei
 * „Nicht erkannt“-Felder und ein Hilfsmaß, damit man den Ablauf ausprobieren kann.
 */

import { NICHT_ERKANNT } from "../types";
import { assetUrl } from "../basePath";
import type { VisionFeature, VisionProvider, VisionResult } from "./types";

export const DEMO_IMAGE_URL = assetUrl("/demo/musterzeichnung.svg");

const f = (
  view: string,
  feature: string,
  tolerance: string,
  type: VisionFeature["type"],
  extra: Partial<VisionFeature> = {},
): VisionFeature => ({
  view,
  feature,
  tolerance,
  type,
  internal: type === "inner_diameter",
  isReference: false,
  confidence: "high",
  note: "",
  ...extra,
});

export const DEMO_RESULT: VisionResult = {
  provider: "demo",
  model: "Beispieldaten",
  header: {
    customer: "Musterkunde GmbH (Musterstadt)",
    drawingTitle: "Bundmutter mit Linksgewinde",
    drawingNumber: "DEMO-4711",
    revision: "B",
    drawingDate: "12.03.2026",
    material: "1.0718 11SMnPb30",
    generalTolerances: "ISO 2768-mK",
    standards: "ISO 8015; Kanten ISO 13715 -0,3",
    orderNumber: "",
  },
  features: [
    f("Schnitt A-A", "Ø 18", "d11 (-0,050/-0,160)", "outer_diameter"),
    f("Schnitt A-A", "Ø 14", "+0,1/0", "inner_diameter"),
    f("Schnitt A-A", "Ø 11", "", "inner_diameter"),
    f("Schnitt A-A", "25,5", "", "length"),
    f("Schnitt A-A", "14", "±0,05", "length"),
    f("Schnitt A-A", "6,5", "", "depth"),
    f("Schnitt A-A", "(6)", "", "length", { isReference: true }),
    f("Schnitt A-A", "30°", "", "angle"),
    f("Schnitt A-A", "15°", "±30′", "angle"),
    f("Schnitt A-A", "M10-LH", "6G", "thread", { internal: true }),
    f("Schnitt A-A", "Ø 24", "h11 (0/-0,130)", "outer_diameter"),
    f("Schnitt A-A", "4,7", NICHT_ERKANNT, "length", { confidence: "low", note: "Toleranz verwischt" }),
    f("Ansicht Y", "SW 16", "-0,1", "outer_diameter"),
    f("Ansicht Y", "M16x1,5", "6g", "thread"),
    f("Ansicht Y", "19,5", "", "length"),
    f("Detail Z", "max. R 0,4", "", "radius"),
    f("Detail Z", NICHT_ERKANNT, "", "length", { confidence: "low", note: "Maßzahl durch Spiegelung verdeckt" }),
    f("Schnitt A-A", "↗ 0,05 A", "", "geometric", { gdt: "circular_runout" }),
    f("Schnitt A-A", "⊥ 0,02 A", "", "geometric", { gdt: "perpendicularity" }),
    f("Hinweise", "Ra 3,2", "", "surface"),
    f("Hinweise", "Kanten ISO 13715 -0,3", "", "visual"),
    f("Hinweise", "galv. verzinkt Fe/Zn8/A", "", "visual"),
  ],
  remarks: ["Demo-Modus: feste Beispieldaten zur Musterzeichnung – nicht aus Ihrem Foto gelesen."],
};

export const mockProvider: VisionProvider = {
  id: "demo",
  label: "Demo (ohne KI)",
  analyze(_image, options) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(structuredClone(DEMO_RESULT)), 1200);
      options?.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new DOMException("Abgebrochen", "AbortError"));
      });
    });
  },
};
