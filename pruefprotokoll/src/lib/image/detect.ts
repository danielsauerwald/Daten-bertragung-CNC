/**
 * Automatische Blatterkennung über Kanten und Geraden.
 *
 * Ablauf: „Papier-Kanal" (hell und farblos) → Glätten → Sobel-Gradienten → dünne Kanten
 * → orientierte Hough-Transformation (Normale zeigt zur helleren Seite, also ins Blatt)
 * → je Seite (oben/rechts/unten/links) einige Kandidaten-Geraden + Bildrand
 * → alle Kombinationen als Viereck bewerten.
 *
 * Eine Seite zählt nur, wenn entlang der Strecke Kanten liegen UND innen deutlich heller ist
 * als außen. Dadurch gewinnt die Papierkante gegen Zeichnungsrahmen und Schriftfeldlinien
 * (dort ist es auf beiden Seiten gleich hell). Reine Pixelfunktion ohne DOM → testbar.
 */

import { quadArea, type Pt, type Quad } from "./perspective";

/** Gerade n·P = rho; die Normale n zeigt ins Blatt (zur helleren Seite). */
interface Line {
  nx: number;
  ny: number;
  rho: number;
  border: boolean;
}

interface Field {
  w: number;
  h: number;
  /** geglätteter Papier-Kanal */
  p: Float32Array;
  /** Gradientenrichtung (zur helleren Seite), nur gültig wo edge = 1 */
  ang: Float32Array;
  edge: Uint8Array;
}

export interface SheetDetection {
  quad: Quad;
  score: number;
}

const DEG = Math.PI / 180;
/** Bewertung einer Seite, die auf dem Bildrand liegt (Blatt ragt aus dem Bild). */
const BORDER_VALUE = 0.3;
/** Mindestbewertung, damit ein Viereck vorgeschlagen wird. */
const MIN_SCORE = 0.36;
/** Kontrast (Graustufen), ab dem eine Seite voll zählt. */
const FULL_CONTRAST = 18;
const EDGE_THRESHOLD = 3;
const PEAKS_PER_SIDE = 9;

/** Hell und farblos = Papier; Holz, Karton, Hände usw. werden durch die Sättigung abgewertet. */
function paperChannel(rgba: ArrayLike<number>, n: number): Float32Array {
  const p = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const mn = Math.min(r, g, b);
    const mx = Math.max(r, g, b);
    p[i] = mn - 0.5 * (mx - mn);
  }
  return p;
}

/** Separierbarer 3er-Boxfilter. */
function box3(src: Float32Array, w: number, h: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) {
      const a = src[o + Math.max(0, x - 1)];
      const c = src[o + Math.min(w - 1, x + 1)];
      tmp[o + x] = (a + src[o + x] + c) / 3;
    }
  }
  for (let y = 0; y < h; y++) {
    const up = Math.max(0, y - 1) * w;
    const dn = Math.min(h - 1, y + 1) * w;
    const o = y * w;
    for (let x = 0; x < w; x++) out[o + x] = (tmp[up + x] + tmp[o + x] + tmp[dn + x]) / 3;
  }
  return out;
}

function buildField(rgba: ArrayLike<number>, w: number, h: number): Field & { mag: Float32Array } {
  const n = w * h;
  const p = box3(box3(paperChannel(rgba, n), w, h), w, h);
  const mag = new Float32Array(n);
  const ang = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx =
        (p[i - w + 1] + 2 * p[i + 1] + p[i + w + 1] - p[i - w - 1] - 2 * p[i - 1] - p[i + w - 1]) / 4;
      const gy =
        (p[i + w - 1] + 2 * p[i + w] + p[i + w + 1] - p[i - w - 1] - 2 * p[i - w] - p[i - w + 1]) / 4;
      mag[i] = Math.hypot(gx, gy);
      ang[i] = Math.atan2(gy, gx);
    }
  }
  // Non-Maximum-Suppression: nur der Kamm jeder Kante bleibt übrig
  const edge = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = mag[i];
      if (m < EDGE_THRESHOLD) continue;
      const dx = Math.round(Math.cos(ang[i]));
      const dy = Math.round(Math.sin(ang[i]));
      const j = i + dy * w + dx;
      const k = i - dy * w - dx;
      if (m >= mag[j] && m >= mag[k]) edge[i] = 1;
    }
  }
  return { w, h, p, ang, edge, mag };
}

/** Orientierte Hough-Transformation: θ = 0…359° (Normale zur helleren Seite), ρ in Pixeln. */
function hough(f: Field & { mag: Float32Array }) {
  const { w, h, edge, ang, mag } = f;
  const diag = Math.ceil(Math.hypot(w, h));
  const R = 2 * diag + 1;
  const acc = new Float32Array(360 * R);
  const cos = new Float32Array(360);
  const sin = new Float32Array(360);
  for (let t = 0; t < 360; t++) {
    cos[t] = Math.cos(t * DEG);
    sin[t] = Math.sin(t * DEG);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!edge[i]) continue;
      const phi = Math.round(ang[i] / DEG);
      const wgt = Math.min(mag[i], 30);
      for (let d = -5; d <= 5; d++) {
        const t = (((phi + d) % 360) + 360) % 360;
        const r = Math.round(x * cos[t] + y * sin[t]) + diag;
        acc[t * R + r] += wgt;
      }
    }
  }
  return { acc, R, diag };
}

/** Stärkste Geraden mit Normalenrichtung center ± 40°. */
function peaks(acc: Float32Array, R: number, diag: number, center: number, minVotes: number): Line[] {
  const found: { t: number; r: number; v: number }[] = [];
  const at = (t: number, r: number) => acc[((((t % 360) + 360) % 360) * R) + r];
  for (let dt = -40; dt <= 40; dt++) {
    const t = (((center + dt) % 360) + 360) % 360;
    for (let r = 3; r < R - 3; r++) {
      const v = acc[t * R + r];
      if (v < minVotes) continue;
      let isMax = true;
      for (let a = -2; a <= 2 && isMax; a++) {
        for (let b = -3; b <= 3; b++) {
          if ((a || b) && at(t + a, r + b) > v) {
            isMax = false;
            break;
          }
        }
      }
      if (isMax) found.push({ t, r, v });
    }
  }
  found.sort((a, b) => b.v - a.v);
  const picked: { t: number; r: number }[] = [];
  // eng: Zeichnungsrahmen liegt oft nur wenige Pixel neben der Papierkante
  const rhoTol = 4;
  for (const c of found) {
    const close = picked.some((p) => {
      const dt = Math.abs(((c.t - p.t + 540) % 360) - 180);
      return dt <= 6 && Math.abs(c.r - p.r) <= rhoTol;
    });
    if (close) continue;
    picked.push(c);
    if (picked.length >= PEAKS_PER_SIDE) break;
  }
  return picked.map((c) => ({
    nx: Math.cos(c.t * DEG),
    ny: Math.sin(c.t * DEG),
    rho: c.r - diag,
    border: false,
  }));
}

function intersect(a: Line, b: Line): Pt | null {
  const det = a.nx * b.ny - a.ny * b.nx;
  if (Math.abs(det) < 1e-6) return null;
  return {
    x: (a.rho * b.ny - a.ny * b.rho) / det,
    y: (a.nx * b.rho - a.rho * b.nx) / det,
  };
}

const INNER_DIST = [3, 6, 10];
const OUTER_DIST = [3, 6, 10, 14];

function brightest(
  sample: (x: number, y: number) => number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  dists: number[],
): number {
  let m = -Infinity;
  for (const d of dists) {
    const v = sample(x + dx * d, y + dy * d);
    if (v > m) m = v;
  }
  return m;
}

/**
 * Bewertung einer Seite (0…1):
 * - Kantenanteil: wie viel der Strecke liegt auf einer passend orientierten Kante,
 * - Eckenbeleg: auch nahe beider Ecken muss Kante sein (sonst ist die Ecke erfunden,
 *   z. B. wenn die Gerade über das Blatt hinaus bis zu einer Schiene verlängert wurde),
 * - Kontrast: Median von (innen − außen); Rahmen- und Schriftfeldlinien haben beidseitig Papier
 *   und damit ≈ 0, vereinzelte Beschriftung fällt beim Median nicht ins Gewicht.
 */
function sideValue(f: Field, L: Line, A: Pt, B: Pt): number {
  if (L.border) return BORDER_VALUE;
  const { w, h, p, ang, edge } = f;
  const len = Math.hypot(B.x - A.x, B.y - A.y);
  // etwa alle 2 px prüfen – genau genug und halb so teuer
  const steps = Math.max(8, Math.round(len / 2));
  const lineAng = Math.atan2(L.ny, L.nx);
  const sample = (x: number, y: number) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    return xi < 0 || yi < 0 || xi >= w || yi >= h ? NaN : p[yi * w + xi];
  };
  const k0 = Math.round(steps * 0.03);
  const k1 = Math.round(steps * 0.97);
  const endLen = Math.max(3, Math.round(steps * 0.12));
  let count = 0;
  let support = 0;
  let startHits = 0;
  let endHits = 0;
  const contrasts: number[] = [];
  for (let k = k0; k <= k1; k++) {
    const x = A.x + ((B.x - A.x) * k) / steps;
    const y = A.y + ((B.y - A.y) * k) / steps;
    count++;
    let hit = false;
    for (const t of [0, -1, 1, -2, 2]) {
      const xi = Math.round(x + L.nx * t);
      const yi = Math.round(y + L.ny * t);
      if (xi < 0 || yi < 0 || xi >= w || yi >= h) continue;
      const i = yi * w + xi;
      if (!edge[i]) continue;
      const d = Math.abs(((ang[i] - lineAng + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      if (d < 25 * DEG) {
        hit = true;
        break;
      }
    }
    if (hit) {
      support++;
      if (k < k0 + endLen) startHits++;
      if (k > k1 - endLen) endHits++;
    }
    // jeweils hellster Wert eines Streifens: Schrift innen bzw. dünne Linien außen
    // (z. B. doppelter Zeichnungsrahmen) täuschen so keinen Kontrast vor
    const inner = brightest(sample, x, y, L.nx, L.ny, INNER_DIST);
    const outer = brightest(sample, x, y, -L.nx, -L.ny, OUTER_DIST);
    if (inner > -Infinity && outer > -Infinity) contrasts.push(inner - outer);
  }
  if (!count || contrasts.length < count / 2) return 0;
  contrasts.sort((a, b) => a - b);
  const contrast = contrasts[contrasts.length >> 1];
  const corners = Math.min(startHits, endHits) / endLen;
  return (
    (support / count) *
    Math.max(0, Math.min(1, contrast / FULL_CONTRAST)) *
    (0.4 + 0.6 * Math.min(1, corners / 0.8))
  );
}

function angleAt(prev: Pt, at: Pt, next: Pt): number {
  const a = Math.atan2(prev.y - at.y, prev.x - at.x);
  const b = Math.atan2(next.y - at.y, next.x - at.x);
  const d = Math.abs(a - b) % (2 * Math.PI);
  return (d > Math.PI ? 2 * Math.PI - d : d) / DEG;
}

/**
 * Sucht das Blatt in einem (verkleinerten) RGBA-Bild. Liefert das Viereck in Pixelkoordinaten
 * dieses Bildes (Bildrand = 0 bzw. w/h) oder null, wenn nichts Überzeugendes gefunden wird.
 */
export function detectSheetInPixels(
  rgba: ArrayLike<number>,
  w: number,
  h: number,
): SheetDetection | null {
  if (w < 16 || h < 16) return null;
  const f = buildField(rgba, w, h);
  const { acc, R, diag } = hough(f);
  const minVotes = Math.min(w, h) * 0.08 * 6;

  // Normalenrichtung: oben → nach unten (90°), rechts → nach links (180°) usw.
  const sides = [90, 180, 270, 0].map((center) => peaks(acc, R, diag, center, minVotes));
  // Bildränder als Ersatz, falls das Blatt aus dem Bild ragt (Pixelmitten → Rand bei −0,5)
  sides[0].push({ nx: 0, ny: 1, rho: -0.5, border: true });
  sides[1].push({ nx: -1, ny: 0, rho: -(w - 0.5), border: true });
  sides[2].push({ nx: 0, ny: -1, rho: -(h - 0.5), border: true });
  sides[3].push({ nx: 1, ny: 0, rho: -0.5, border: true });
  const [tops, rights, bottoms, lefts] = sides;

  const margin = 0.02 * Math.max(w, h);
  const inside = (q: Pt) => q.x >= -margin && q.y >= -margin && q.x <= w + margin && q.y <= h + margin;
  // Seitenwerte hängen nur von der Geraden und ihren beiden Nachbarn ab → zwischenspeichern
  const nT = tops.length;
  const nR = rights.length;
  const nB = bottoms.length;
  const nL = lefts.length;
  const cacheT = new Float32Array(nT * nL * nR).fill(NaN);
  const cacheR = new Float32Array(nR * nT * nB).fill(NaN);
  const cacheB = new Float32Array(nB * nL * nR).fill(NaN);
  const cacheL = new Float32Array(nL * nT * nB).fill(NaN);
  const cached = (cache: Float32Array, key: number, L: Line, A: Pt, B: Pt) => {
    let v = cache[key];
    if (Number.isNaN(v)) {
      v = Math.max(sideValue(f, L, A, B), 0.02);
      cache[key] = v;
    }
    return v;
  };

  let best: SheetDetection | null = null;
  let bestScore = 0;
  const total = w * h;
  for (let ti = 0; ti < nT; ti++) {
    const T = tops[ti];
    for (let bi = 0; bi < nB; bi++) {
      const Bo = bottoms[bi];
      for (let li = 0; li < nL; li++) {
        const Le = lefts[li];
        const tl = intersect(T, Le);
        const bl = intersect(Bo, Le);
        if (!tl || !bl || !inside(tl) || !inside(bl) || tl.y >= bl.y) continue;
        for (let ri = 0; ri < nR; ri++) {
          const Ri = rights[ri];
          const tr = intersect(T, Ri);
          const br = intersect(Bo, Ri);
          if (!tr || !br || !inside(tr) || !inside(br)) continue;
          if (tl.x >= tr.x || bl.x >= br.x || tr.y >= br.y) continue;
          const q: Quad = [tl, tr, br, bl];
          const area = quadArea(q);
          if (area < total * 0.15) continue;
          let ok = true;
          for (let i = 0; i < 4 && ok; i++) {
            const a = angleAt(q[(i + 3) % 4], q[i], q[(i + 1) % 4]);
            ok = a >= 50 && a <= 130;
          }
          if (!ok) continue;
          // Obergrenze: fehlende Seiten mit 1 angesetzt → früh abbrechen, wenn chancenlos
          const areaFactor = 0.8 + 0.2 * Math.min(1, area / total);
          let prod = cached(cacheT, (ti * nL + li) * nR + ri, T, tl, tr);
          if (Math.pow(prod, 0.25) * areaFactor <= bestScore) continue;
          prod *= cached(cacheB, (bi * nL + li) * nR + ri, Bo, bl, br);
          if (Math.pow(prod, 0.25) * areaFactor <= bestScore) continue;
          prod *= cached(cacheL, (li * nT + ti) * nB + bi, Le, tl, bl);
          if (Math.pow(prod, 0.25) * areaFactor <= bestScore) continue;
          prod *= cached(cacheR, (ri * nT + ti) * nB + bi, Ri, tr, br);
          const score = Math.pow(prod, 0.25) * areaFactor;
          if (score > bestScore) {
            bestScore = score;
            best = { quad: q, score };
          }
        }
      }
    }
  }

  const result = best as SheetDetection | null;
  if (!result || result.score < MIN_SCORE) return null;
  const quad = result.quad.map((pt) => ({
    x: Math.min(w, Math.max(0, pt.x + 0.5)),
    y: Math.min(h, Math.max(0, pt.y + 0.5)),
  })) as Quad;
  return { quad, score: result.score };
}

/** Größe, auf die das Foto für die Erkennung verkleinert wird. */
export const DETECT_DIM = 400;

/**
 * Sucht das Zeichnungsblatt im Foto. Gibt null zurück, wenn nichts Plausibles gefunden wird
 * oder das Blatt ohnehin (fast) das ganze Bild füllt.
 */
export function detectSheet(src: HTMLCanvasElement): Quad | null {
  const scale = Math.min(1, DETECT_DIM / Math.max(src.width, src.height));
  const w = Math.max(16, Math.round(src.width * scale));
  const h = Math.max(16, Math.round(src.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  const found = detectSheetInPixels(ctx.getImageData(0, 0, w, h).data, w, h);
  if (!found) return null;
  const sx = src.width / w;
  const sy = src.height / h;
  const q = found.quad.map((p) => ({ x: p.x * sx, y: p.y * sy })) as Quad;
  if (quadArea(q) > src.width * src.height * 0.97) return null;
  return q;
}
