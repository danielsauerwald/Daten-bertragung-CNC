import { describe, expect, it } from "vitest";
import { fitDeviations, isFitCode, itValue } from "./iso286";

/** Erwartete Abmaße in µm (oben, unten) aus ISO 286-2. */
const CASES: [number, string, number, number][] = [
  // aus der Beispielzeichnung (Abmaßtabelle im Schriftfeld)
  [18, "d11", -50, -160],
  [24, "h11", 0, -130],
  // Bohrungen
  [25, "H7", 21, 0],
  [10, "H7", 15, 0],
  [12, "H7", 18, 0],
  [50, "H8", 39, 0],
  [25, "F7", 41, 20],
  [10, "G6", 14, 5],
  [25, "K7", 6, -15],
  [12, "K7", 6, -12],
  [50, "K6", 3, -13],
  [40, "M7", 0, -25],
  [12, "M6", -4, -15],
  [25, "N7", -7, -28],
  [12, "N7", -5, -23],
  [25, "P7", -14, -35],
  [60, "R7", -30, -60],
  [70, "S7", -48, -78],
  [12, "N9", 0, -43],
  [2, "N9", -4, -29],
  [12, "JS7", 9, -9],
  // Wellen
  [25, "f7", -20, -41],
  [25, "e8", -40, -73],
  [25, "g6", -7, -20],
  [12, "g6", -6, -17],
  [25, "h6", 0, -13],
  [25, "k6", 15, 2],
  [25, "m6", 21, 8],
  [25, "n6", 28, 15],
  [25, "p6", 35, 22],
  [25, "r6", 41, 28],
  [25, "s6", 48, 35],
  [25, "js6", 6.5, -6.5],
  [12, "js9", 21, -21],
  [100, "c11", -170, -390],
  [3, "h7", 0, -10],
  [500, "h6", 0, -40],
];

describe("ISO 286 Toleranzklassen", () => {
  it.each(CASES)("Ø%s %s → %s / %s µm", (nominal, code, es, ei) => {
    const d = fitDeviations(nominal, code);
    expect(d).not.toBeNull();
    expect(d!.upper).toBeCloseTo(es / 1000, 6);
    expect(d!.lower).toBeCloseTo(ei / 1000, 6);
  });

  it("IT-Grundtoleranzen", () => {
    expect(itValue(7, 18)).toBe(18); // 18 gehört zu „über 10 bis 18“
    expect(itValue(7, 18.01)).toBe(21);
    expect(itValue(11, 24)).toBe(130);
    expect(itValue(7, 600)).toBeNull();
  });

  it("unbekannte Kürzel und Nennmaße", () => {
    expect(fitDeviations(18, "x7")).toBeNull();
    expect(fitDeviations(18, "H20")).toBeNull();
    expect(fitDeviations(800, "H7")).toBeNull();
    expect(fitDeviations(0, "H7")).toBeNull();
  });

  it("erkennt Kürzel", () => {
    expect(isFitCode("H7")).toBe(true);
    expect(isFitCode("js6")).toBe(true);
    expect(isFitCode("JS7")).toBe(true);
    expect(isFitCode("6G")).toBe(false);
    expect(isFitCode("Hx")).toBe(false);
  });
});
