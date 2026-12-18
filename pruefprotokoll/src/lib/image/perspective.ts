/** Perspektivische Entzerrung (4 Ecken → Rechteck). Blatterkennung: siehe detect.ts. */

export interface Pt {
  x: number;
  y: number;
}

/** Ecken in der Reihenfolge oben-links, oben-rechts, unten-rechts, unten-links. */
export type Quad = [Pt, Pt, Pt, Pt];

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function fullQuad(w: number, h: number): Quad {
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
}

export function isFullQuad(q: Quad, w: number, h: number): boolean {
  const f = fullQuad(w, h);
  return q.every((p, i) => dist(p, f[i]) < 1);
}

/** Achsparalleles Rechteck? Dann reicht ein einfacher Zuschnitt. */
function axisAligned(q: Quad): boolean {
  return (
    Math.abs(q[0].y - q[1].y) < 1 &&
    Math.abs(q[3].y - q[2].y) < 1 &&
    Math.abs(q[0].x - q[3].x) < 1 &&
    Math.abs(q[1].x - q[2].x) < 1
  );
}

/** Löst A·x = b (8×8) mit Gauß-Elimination. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

/** Homographie H (3×3, zeilenweise, h33 = 1), die from[i] auf to[i] abbildet. */
export function homography(from: Quad, to: Quad): number[] {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...solve(A, b), 1];
}

/** Ausgabegröße aus den Kantenlängen, begrenzt auf maxDim. */
export function outputSize(q: Quad, maxDim: number): { w: number; h: number } {
  const w = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  const h = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const s = Math.min(1, maxDim / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Schneidet das Viereck aus und entzerrt es auf ein Rechteck (bilineare Interpolation). */
export function warpQuad(src: HTMLCanvasElement, q: Quad, maxDim: number): HTMLCanvasElement {
  const { w, h } = outputSize(q, maxDim);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d")!;

  if (axisAligned(q)) {
    const x = Math.min(q[0].x, q[3].x);
    const y = Math.min(q[0].y, q[1].y);
    octx.imageSmoothingQuality = "high";
    octx.drawImage(src, x, y, q[1].x - q[0].x, q[3].y - q[0].y, 0, 0, w, h);
    return out;
  }

  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  const sw = src.width;
  const sh = src.height;
  const s = sctx.getImageData(0, 0, sw, sh).data;
  const img = octx.createImageData(w, h);
  const d = img.data;
  // Abbildung Ziel → Quelle
  const H = homography(fullQuad(w, h), q);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const den = H[6] * x + H[7] * y + H[8];
      const fx = (H[0] * x + H[1] * y + H[2]) / den;
      const fy = (H[3] * x + H[4] * y + H[5]) / den;
      const o = (y * w + x) * 4;
      if (fx < 0 || fy < 0 || fx > sw - 1 || fy > sh - 1) {
        d[o] = d[o + 1] = d[o + 2] = 255;
        d[o + 3] = 255;
        continue;
      }
      const x0 = fx | 0;
      const y0 = fy | 0;
      const x1 = Math.min(x0 + 1, sw - 1);
      const y1 = Math.min(y0 + 1, sh - 1);
      const ax = fx - x0;
      const ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[i00 + c] + (s[i10 + c] - s[i00 + c]) * ax;
        const bot = s[i01 + c] + (s[i11 + c] - s[i01 + c]) * ax;
        d[o + c] = top + (bot - top) * ay;
      }
      d[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/** Fläche eines Vierecks (Gaußsche Trapezformel). */
export function quadArea(q: Quad): number {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i];
    const n = q[(i + 1) % 4];
    a += p.x * n.y - n.x * p.y;
  }
  return Math.abs(a) / 2;
}
