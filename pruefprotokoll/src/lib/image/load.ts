/** Bilder laden, drehen, verkleinern und exportieren. */

/** Größte Kantenlänge beim Laden (Handyfotos mit 50 MP sprengen sonst den Speicher). */
export const MAX_SOURCE_DIM = 3600;
/** Größte Kantenlänge des Bildes, das an die KI geht. */
export const MAX_ANALYSIS_DIM = 2800;

function drawScaled(source: CanvasImageSource, sw: number, sh: number, maxDim: number): HTMLCanvasElement {
  const s = Math.min(1, maxDim / Math.max(sw, sh));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * s));
  c.height = Math.max(1, Math.round(sh * s));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff"; // transparente PNG/SVG auf Weiß
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

function loadViaImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Bild konnte nicht gelesen werden"));
    img.src = url;
  });
}

/** Lädt eine Bilddatei (EXIF-Drehung wird vom Browser berücksichtigt) als Canvas. */
export async function loadImageFile(file: Blob, maxDim = MAX_SOURCE_DIM): Promise<HTMLCanvasElement> {
  if (/heic|heif/i.test(file.type)) {
    // Safari kann HEIC; andere Browser nicht → Versuch, sonst verständliche Meldung
    try {
      const bmp = await createImageBitmap(file);
      return drawScaled(bmp, bmp.width, bmp.height, maxDim);
    } catch {
      throw new Error("HEIC-Fotos kann dieser Browser nicht lesen. Bitte als JPEG aufnehmen oder in der Kamera „Kompatibel“ wählen.");
    }
  }
  if (file.type !== "image/svg+xml" && typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const c = drawScaled(bmp, bmp.width, bmp.height, maxDim);
      bmp.close();
      return c;
    } catch {
      /* Fallback über <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadViaImg(url);
    const w = img.naturalWidth || 1600;
    const h = img.naturalHeight || 1131;
    // SVGs groß genug rastern
    const target = file.type === "image/svg+xml" ? Math.max(maxDim, 2400) : maxDim;
    const s = file.type === "image/svg+xml" ? Math.min(target / Math.max(w, h), 4) : 1;
    return drawScaled(img, w * s, h * s, target);
  } catch {
    throw new Error("Dieses Bildformat wird nicht unterstützt. Bitte JPEG, PNG oder WebP verwenden.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadImageUrl(url: string, maxDim = MAX_SOURCE_DIM): Promise<HTMLCanvasElement> {
  const res = await fetch(url);
  return loadImageFile(await res.blob(), maxDim);
}

/** Dreht um ±90° oder 180°. */
export function rotateCanvas(src: HTMLCanvasElement, deg: 90 | -90 | 180): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const swap = deg !== 180;
  c.width = swap ? src.height : src.width;
  c.height = swap ? src.width : src.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

export function scaleCanvas(src: HTMLCanvasElement, maxDim: number): HTMLCanvasElement {
  if (Math.max(src.width, src.height) <= maxDim) return src;
  return drawScaled(src, src.width, src.height, maxDim);
}

export function canvasToBlob(c: HTMLCanvasElement, type = "image/jpeg", quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden"))), type, quality),
  );
}

/** Kleines JPEG als Data-URL für Kopfzeile, Ausdruck und Verlauf. */
export function thumbnailDataUrl(c: HTMLCanvasElement, maxDim = 1000, quality = 0.75): string {
  return scaleCanvas(c, maxDim).toDataURL("image/jpeg", quality);
}
