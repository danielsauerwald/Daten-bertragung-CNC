import { describe, expect, it } from "vitest";
import { detectSheetInPixels } from "./detect";
import { homography, type Quad } from "./perspective";

type Rgb = [number, number, number];

/** Kleines synthetisches „Foto": Blatt (mit Rahmen und Strichen) schräg auf einem Hintergrund. */
function scene(opts: {
  w: number;
  h: number;
  quad: Quad;
  background: (x: number, y: number) => Rgb;
  shade?: number;
}): Uint8ClampedArray {
  const { w, h, quad } = opts;
  const shade = opts.shade ?? 1;
  const sheetW = 420;
  const sheetH = 297;
  // Bild → Blattkoordinaten
  const H = homography(quad, [
    { x: 0, y: 0 },
    { x: sheetW, y: 0 },
    { x: sheetW, y: sheetH },
    { x: 0, y: sheetH },
  ]);
  const data = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * 8;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const den = H[6] * x + H[7] * y + H[8];
      const u = (H[0] * x + H[1] * y + H[2]) / den;
      const v = (H[3] * x + H[4] * y + H[5]) / den;
      let c: Rgb;
      if (u >= 0 && v >= 0 && u < sheetW && v < sheetH) {
        const frame =
          (Math.abs(u - 12) < 1.2 || Math.abs(u - (sheetW - 12)) < 1.2) && v > 12 && v < sheetH - 12;
        const frameH =
          (Math.abs(v - 12) < 1.2 || Math.abs(v - (sheetH - 12)) < 1.2) && u > 12 && u < sheetW - 12;
        const titleBlock = Math.abs(v - 230) < 1 && u > 250 && u < sheetW - 12;
        const text = u > 60 && u < 200 && v > 60 && v < 200 && Math.floor(u / 6) % 3 === 0 && Math.floor(v / 9) % 2 === 0;
        c = frame || frameH || titleBlock || text ? [40, 40, 45] : [236, 236, 232];
      } else {
        c = opts.background(x, y);
      }
      const light = shade + (1 - shade) * (x / w);
      const o = (y * w + x) * 4;
      const n = noise();
      data[o] = c[0] * light + n;
      data[o + 1] = c[1] * light + n;
      data[o + 2] = c[2] * light + n;
      data[o + 3] = 255;
    }
  }
  return data;
}

function maxCornerError(found: Quad, truth: Quad, w: number, h: number): number {
  const clip = truth.map((p) => ({ x: Math.min(w, Math.max(0, p.x)), y: Math.min(h, Math.max(0, p.y)) }));
  return Math.max(...found.map((p, i) => Math.hypot(p.x - clip[i].x, p.y - clip[i].y))) / Math.max(w, h);
}

const wood = (x: number, y: number): Rgb => {
  const grain = 14 * Math.sin(y * 0.15 + Math.sin(x * 0.03) * 3);
  return [195 + grain, 160 + grain, 115 + grain];
};

describe("Blatterkennung", () => {
  it("findet ein schräges, einseitig verschattetes Blatt auf Holz", () => {
    const w = 300;
    const h = 400;
    const quad: Quad = [
      { x: 25, y: 95 },
      { x: 285, y: 85 },
      { x: 278, y: 275 },
      { x: 40, y: 288 },
    ];
    const found = detectSheetInPixels(scene({ w, h, quad, background: wood, shade: 0.6 }), w, h);
    expect(found).not.toBeNull();
    expect(maxCornerError(found!.quad, quad, w, h)).toBeLessThan(0.015);
  });

  it("wählt die Papierkante und nicht den Zeichnungsrahmen, auch neben einer hellen Schiene", () => {
    const w = 400;
    const h = 300;
    const quad: Quad = [
      { x: 40, y: 50 },
      { x: 370, y: 40 },
      { x: 385, y: 270 },
      { x: 25, y: 280 },
    ];
    const background = (x: number, y: number): Rgb =>
      y < 20 ? [50, 52, 55] : y < 46 ? [200, 200, 202] : [90, 92, 96];
    const found = detectSheetInPixels(scene({ w, h, quad, background }), w, h);
    expect(found).not.toBeNull();
    expect(maxCornerError(found!.quad, quad, w, h)).toBeLessThan(0.015);
  });

  it("nimmt den Bildrand, wenn das Blatt seitlich aus dem Bild ragt", () => {
    const w = 400;
    const h = 300;
    const quad: Quad = [
      { x: 60, y: 30 },
      { x: 430, y: 25 },
      { x: 425, y: 270 },
      { x: 70, y: 280 },
    ];
    const found = detectSheetInPixels(scene({ w, h, quad, background: () => [60, 62, 66] }), w, h);
    expect(found).not.toBeNull();
    expect(found!.quad[1].x).toBeCloseTo(400, 0);
    expect(found!.quad[2].x).toBeCloseTo(400, 0);
    expect(maxCornerError(found!.quad, quad, w, h)).toBeLessThan(0.02);
  });

  it("schlägt bei einem bereits sauberen Scan nichts vor", () => {
    const w = 400;
    const h = 283;
    const quad: Quad = [
      { x: -2, y: -2 },
      { x: w + 2, y: -2 },
      { x: w + 2, y: h + 2 },
      { x: -2, y: h + 2 },
    ];
    const found = detectSheetInPixels(scene({ w, h, quad, background: () => [255, 255, 255] }), w, h);
    if (found) {
      // höchstens das ganze Bild – kein Zuschnitt auf den Rahmen
      expect(found.quad[0].x).toBeLessThan(3);
      expect(found.quad[0].y).toBeLessThan(3);
      expect(found.quad[2].x).toBeGreaterThan(w - 3);
      expect(found.quad[2].y).toBeGreaterThan(h - 3);
    }
  });

  it("liefert null bei einem Bild ohne Blatt", () => {
    const w = 200;
    const h = 150;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const [r, g, b] = wood(i % w, Math.floor(i / w));
      data.set([r, g, b, 255], i * 4);
    }
    expect(detectSheetInPixels(data, w, h)).toBeNull();
  });
});
