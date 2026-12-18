/** Zahlen im deutschen Format lesen und schreiben (Komma als Dezimaltrennzeichen). */

const MINUS = /[−–—‐‑]/g; // typografische Minuszeichen → "-"

/** Normalisiert Minuszeichen, Leerzeichen und Komma. */
export function normalizeNumberText(text: string): string {
  return text.replace(MINUS, "-").replace(/\u00a0/g, " ").replace(/,/g, ".");
}

/**
 * Liest eine Zahl wie „17,95“, „-0,05“, „+0.1“, „,5“. Gibt null zurück,
 * wenn der Text keine eindeutige Zahl ist.
 */
export function parseNumber(text: string): number | null {
  const t = normalizeNumberText(text).trim();
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Rundet gegen Gleitkomma-Rauschen (0.1 + 0.2). */
export function round(n: number, digits = 6): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/** Anzahl sinnvoller Nachkommastellen (max. 4). */
function decimals(n: number): number {
  const s = round(n, 4).toString();
  const i = s.indexOf(".");
  return i < 0 ? 0 : Math.min(4, s.length - i - 1);
}

/** 17.95 → „17,95“; mit minDigits Mindest-Nachkommastellen. */
export function formatNumber(n: number, minDigits = 0): string {
  const d = Math.max(minDigits, decimals(n));
  return round(n, 4).toFixed(d).replace(".", ",").replace("-", "−");
}

/** Abmaß mit Vorzeichen: 0.05 → „+0,05“, -0.16 → „−0,16“, 0 → „0“. */
export function formatDeviation(n: number, minDigits = 0): string {
  if (round(n, 6) === 0) return "0";
  const s = formatNumber(Math.abs(n), minDigits);
  return (n > 0 ? "+" : "−") + s;
}

/** Winkel in Grad als „0°30′“ bzw. „1°“. */
export function formatAngle(deg: number): string {
  const sign = deg < 0 ? "−" : "";
  const a = Math.abs(deg);
  let d = Math.floor(a + 1e-9);
  let m = Math.round((a - d) * 60);
  if (m === 60) {
    d += 1;
    m = 0;
  }
  return m ? `${sign}${d}°${m}′` : `${sign}${d}°`;
}
