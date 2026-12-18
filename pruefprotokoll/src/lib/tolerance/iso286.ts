/**
 * ISO 286-1/-2: Grundtoleranzen (IT) und Grundabmaße für Passungen bis 500 mm.
 *
 * Unterstützt Wellen c d e f g h js k m n p r s und Bohrungen C D E F G H JS K M N P R S
 * in den Grundtoleranzgraden IT1…IT16. Alle Tabellenwerte in µm, Rückgabe in mm.
 * Geprüft gegen die Tabellen aus ISO 286-2 (siehe iso286.test.ts).
 */

import { round } from "../format";

/** Obergrenzen der Nennmaßbereiche für IT-Werte und Δ (jeweils „über … bis einschließlich“). */
const IT_RANGES = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500];

/** Grundtoleranzen in µm, Index = Nennmaßbereich aus IT_RANGES. */
const IT: Record<number, number[]> = {
  1: [0.8, 1, 1, 1.2, 1.5, 1.5, 2, 2.5, 3.5, 4.5, 6, 7, 8],
  2: [1.2, 1.5, 1.5, 2, 2.5, 2.5, 3, 4, 5, 7, 8, 9, 10],
  3: [2, 2.5, 2.5, 3, 4, 4, 5, 6, 8, 10, 12, 13, 15],
  4: [3, 4, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20],
  5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27],
  6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40],
  7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63],
  8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97],
  9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155],
  10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250],
  11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400],
  12: [100, 120, 150, 180, 210, 250, 300, 350, 400, 460, 520, 570, 630],
  13: [140, 180, 220, 270, 330, 390, 460, 540, 630, 720, 810, 890, 970],
  14: [250, 300, 360, 430, 520, 620, 740, 870, 1000, 1150, 1300, 1400, 1550],
  15: [400, 480, 580, 700, 840, 1000, 1200, 1400, 1600, 1850, 2100, 2300, 2500],
  16: [600, 750, 900, 1100, 1300, 1600, 1900, 2200, 2500, 2900, 3200, 3600, 4000],
};

/** Δ-Werte für Bohrungen K…S bei IT3…IT8 (µm), Index wie IT_RANGES. */
const DELTA: Record<number, number[]> = {
  3: [0, 1, 1, 1, 1.5, 1.5, 2, 2, 3, 3, 4, 4, 5],
  4: [0, 1.5, 1.5, 2, 2, 3, 3, 4, 4, 4, 4, 5, 5],
  5: [0, 1, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7, 7],
  6: [0, 3, 3, 3, 4, 5, 6, 7, 7, 9, 9, 11, 13],
  7: [0, 4, 6, 7, 8, 9, 11, 13, 15, 17, 20, 21, 23],
  8: [0, 6, 7, 9, 12, 14, 16, 19, 23, 26, 29, 32, 34],
};

/** Feinere Bereiche für die Grundabmaße. */
const FD_RANGES = [3, 6, 10, 14, 18, 24, 30, 40, 50, 65, 80, 100, 120, 140, 160, 180, 200, 225, 250, 280, 315, 355, 400, 450, 500];

/** Oberes Abmaß es der Wellen a…h (µm), Index wie FD_RANGES. */
const SHAFT_ES: Record<string, number[]> = {
  c: [-60, -70, -80, -95, -95, -110, -110, -120, -130, -140, -150, -170, -180, -200, -210, -230, -240, -260, -280, -300, -330, -360, -400, -440, -480],
  d: [-20, -30, -40, -50, -50, -65, -65, -80, -80, -100, -100, -120, -120, -145, -145, -145, -170, -170, -170, -190, -190, -210, -210, -230, -230],
  e: [-14, -20, -25, -32, -32, -40, -40, -50, -50, -60, -60, -72, -72, -85, -85, -85, -100, -100, -100, -110, -110, -125, -125, -135, -135],
  f: [-6, -10, -13, -16, -16, -20, -20, -25, -25, -30, -30, -36, -36, -43, -43, -43, -50, -50, -50, -56, -56, -62, -62, -68, -68],
  g: [-2, -4, -5, -6, -6, -7, -7, -9, -9, -10, -10, -12, -12, -14, -14, -14, -15, -15, -15, -17, -17, -18, -18, -20, -20],
  h: Array(25).fill(0),
};

/** Unteres Abmaß ei der Wellen k…s (µm), Index wie FD_RANGES. k gilt für IT4…IT7. */
const SHAFT_EI: Record<string, number[]> = {
  k: [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5],
  m: [2, 4, 6, 7, 7, 8, 8, 9, 9, 11, 11, 13, 13, 15, 15, 15, 17, 17, 17, 20, 20, 21, 21, 23, 23],
  n: [4, 8, 10, 12, 12, 15, 15, 17, 17, 20, 20, 23, 23, 27, 27, 27, 31, 31, 31, 34, 34, 37, 37, 40, 40],
  p: [6, 12, 15, 18, 18, 22, 22, 26, 26, 32, 32, 37, 37, 43, 43, 43, 50, 50, 50, 56, 56, 62, 62, 68, 68],
  r: [10, 15, 19, 23, 23, 28, 28, 34, 34, 41, 43, 51, 54, 63, 65, 68, 77, 80, 84, 94, 98, 108, 114, 126, 132],
  s: [14, 19, 23, 28, 28, 35, 35, 43, 43, 53, 59, 71, 79, 92, 100, 108, 122, 130, 140, 158, 170, 190, 208, 232, 252],
};

function rangeIndex(ranges: number[], nominal: number): number {
  if (!(nominal > 0)) return -1;
  return ranges.findIndex((max) => nominal <= max + 1e-9);
}

/** Grundtoleranz in µm oder null, wenn außerhalb der Tabelle. */
export function itValue(grade: number, nominal: number): number | null {
  const row = IT[grade];
  const i = rangeIndex(IT_RANGES, nominal);
  if (!row || i < 0) return null;
  return row[i];
}

/** ±IT/2; bei js7…js11 und ungeradem IT-Wert auf ganze µm abgerundet (ISO 286-2). */
function jsHalf(grade: number, it: number): number {
  if (grade >= 7 && grade <= 11 && it % 2 === 1) return (it - 1) / 2;
  return it / 2;
}

export interface FitDeviations {
  /** Oberes Abmaß in mm (es bzw. ES). */
  upper: number;
  /** Unteres Abmaß in mm (ei bzw. EI). */
  lower: number;
  /** Toleranzgrad, z. B. 7 bei H7. */
  grade: number;
  hole: boolean;
}

const FIT_PATTERN = /^(JS|js|[A-Za-z])(\d{1,2})$/;

/** Ist der Text ein ISO-Toleranzklassen-Kürzel wie „H7“, „d11“, „js6“? */
export function isFitCode(text: string): boolean {
  const m = FIT_PATTERN.exec(text.trim());
  if (!m) return false;
  const letter = m[1];
  // nur einheitliche Groß- oder Kleinschreibung (H7, h7, JS7, js7)
  return letter === letter.toUpperCase() || letter === letter.toLowerCase();
}

/**
 * Abmaße einer Toleranzklasse, z. B. fitDeviations(18, "d11") → { upper: −0,050, lower: −0,160 }.
 * Gibt null zurück, wenn Kürzel, Grad oder Nennmaß nicht unterstützt werden.
 */
export function fitDeviations(nominal: number, code: string): FitDeviations | null {
  const m = FIT_PATTERN.exec(code.trim());
  if (!m) return null;
  const letterRaw = m[1];
  const grade = Number(m[2]);
  const hole = letterRaw === letterRaw.toUpperCase();
  const letter = letterRaw.toLowerCase();
  const it = itValue(grade, nominal);
  const fi = rangeIndex(FD_RANGES, nominal);
  const ii = rangeIndex(IT_RANGES, nominal);
  if (it === null || fi < 0 || ii < 0) return null;

  let upper: number;
  let lower: number;

  if (letter === "js") {
    const half = jsHalf(grade, it);
    upper = half;
    lower = -half;
  } else if (SHAFT_ES[letter]) {
    const es = SHAFT_ES[letter][fi];
    if (hole) {
      lower = -es; // EI = −es
      upper = lower + it;
    } else {
      upper = es;
      lower = es - it;
    }
  } else if (SHAFT_EI[letter]) {
    if (!hole) {
      let ei = SHAFT_EI[letter][fi];
      if (letter === "k" && (grade <= 3 || grade > 7)) ei = 0;
      lower = ei;
      upper = ei + it;
    } else {
      // Bohrungen K…S: ES aus dem Wellenabmaß ei, ggf. + Δ
      const small = nominal <= 3;
      const delta = DELTA[grade]?.[ii] ?? 0;
      const ei = SHAFT_EI[letter][fi];
      let es: number;
      switch (letter) {
        case "k":
          es = small ? 0 : grade <= 8 ? -ei + delta : 0;
          break;
        case "m":
          es = small ? -2 : grade <= 8 ? -ei + delta : -ei;
          break;
        case "n":
          es = small ? -4 : grade <= 8 ? -ei + delta : 0;
          break;
        default: // p, r, s
          es = small ? -ei : grade <= 7 ? -ei + delta : -ei;
      }
      upper = es;
      lower = es - it;
    }
  } else {
    return null;
  }

  return { upper: round(upper / 1000), lower: round(lower / 1000), grade, hole };
}
