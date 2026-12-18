/** Kontrastverbesserung für Fotos von Papierzeichnungen. */

export type EnhanceMode = "original" | "contrast" | "scan" | "bw";

export const ENHANCE_LABELS: Record<EnhanceMode, { label: string; hint: string }> = {
  original: { label: "Original", hint: "Foto unverändert" },
  contrast: { label: "Kontrast+", hint: "Farbe, Helligkeit automatisch gespreizt" },
  scan: { label: "Scan", hint: "Graustufen, Schatten ausgeglichen – meist am besten" },
  bw: { label: "S/W", hint: "Schwarz-weiß, nur bei sehr kontrastarmen Fotos" },
};

function percentile(hist: Uint32Array, total: number, p: number): number {
  const target = total * p;
  let acc = 0;
  for (let i = 0; i < hist.length; i++) {
    acc += hist[i];
    if (acc >= target) return i;
  }
  return hist.length - 1;
}

/** Spreizt die Helligkeit zwischen 1 %- und 99 %-Perzentil (Farbe bleibt erhalten). */
function autoContrast(d: Uint8ClampedArray): void {
  const hist = new Uint32Array(256);
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++;
  const lo = percentile(hist, n, 0.01);
  const hi = percentile(hist, n, 0.99);
  if (hi - lo < 10) return;
  const f = 255 / (hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = (d[i] - lo) * f;
    d[i + 1] = (d[i + 1] - lo) * f;
    d[i + 2] = (d[i + 2] - lo) * f;
  }
}

/**
 * „Scan“: Graustufen, ungleichmäßige Beleuchtung herausrechnen, Kontrast spreizen.
 * Hintergrund (= Papierhelligkeit) wird als lokales Maximum geschätzt, damit dichte
 * Linien und Schrift ihn nicht abdunkeln: Blöcke → Maximum → Dilatation → Weichzeichnen.
 */
function scan(d: Uint8ClampedArray, w: number, h: number, threshold: boolean): void {
  const n = w * h;
  const g = new Uint8Array(n);
  for (let i = 0; i < n; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;

  // 1. Blockweises Maximum
  const B = Math.max(8, Math.round(Math.max(w, h) / 150));
  const bw = Math.ceil(w / B);
  const bh = Math.ceil(h / B);
  let pool = new Float32Array(bw * bh);
  for (let y = 0; y < h; y++) {
    const row = ((y / B) | 0) * bw;
    for (let x = 0; x < w; x++) {
      const k = row + ((x / B) | 0);
      const v = g[y * w + x];
      if (v > pool[k]) pool[k] = v;
    }
  }
  // 2. Dilatation (Maximum der Nachbarblöcke) gegen größere dunkle Flächen
  const filter = (src: Float32Array, r: number, op: "max" | "mean") => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        let acc = 0;
        let cnt = 0;
        for (let yy = Math.max(0, y - r); yy <= Math.min(bh - 1, y + r); yy++) {
          for (let xx = Math.max(0, x - r); xx <= Math.min(bw - 1, x + r); xx++) {
            const v = src[yy * bw + xx];
            if (op === "max") acc = v > acc ? v : acc;
            else acc += v;
            cnt++;
          }
        }
        out[y * bw + x] = op === "max" ? acc : acc / cnt;
      }
    }
    return out;
  };
  pool = filter(filter(pool, 1, "max"), 2, "mean");

  // 3. Verhältnis Pixel / Hintergrund (bilinear zwischen den Blockmitten)
  const ratio = new Float32Array(n);
  const hist = new Uint32Array(1001);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1, Math.max(0, y / B - 0.5));
    const y0 = fy | 0;
    const y1 = Math.min(bh - 1, y0 + 1);
    const ay = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1, Math.max(0, x / B - 0.5));
      const x0 = fx | 0;
      const x1 = Math.min(bw - 1, x0 + 1);
      const ax = fx - x0;
      const top = pool[y0 * bw + x0] + (pool[y0 * bw + x1] - pool[y0 * bw + x0]) * ax;
      const bot = pool[y1 * bw + x0] + (pool[y1 * bw + x1] - pool[y1 * bw + x0]) * ax;
      const bg = top + (bot - top) * ay;
      const v = Math.min(1, g[y * w + x] / Math.max(bg, 1));
      ratio[y * w + x] = v;
      hist[Math.round(v * 1000)]++;
    }
  }

  // 4. Papier → weiß, Linien kräftiger
  const lo = percentile(hist, n, 0.005) / 1000;
  const hi = Math.max(lo + 0.1, (percentile(hist, n, 0.5) / 1000) * 0.96);
  const span = hi - lo;
  for (let i = 0; i < n; i++) {
    let v = (ratio[i] - lo) / span;
    v = v < 0 ? 0 : v > 1 ? 1 : v;
    v = Math.pow(v, 1.5);
    let out = v * 255;
    if (threshold) out = out > 160 ? 255 : 0;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = out;
    d[i * 4 + 3] = 255;
  }
}

/** Wendet den Modus auf eine Kopie an und gibt das neue Canvas zurück. */
export function enhance(src: HTMLCanvasElement, mode: EnhanceMode): HTMLCanvasElement {
  if (mode === "original") return src;
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  if (mode === "contrast") autoContrast(img.data);
  else scan(img.data, out.width, out.height, mode === "bw");
  ctx.putImageData(img, 0, 0);
  return out;
}
