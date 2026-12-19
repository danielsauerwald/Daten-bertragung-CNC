/**
 * Prüfprotokoll als PDF (A4) – für „Teilen“ am Handy (AirPrint, Android-Druckdienst,
 * Hersteller-Apps, Bluetooth-Drucker, Mail, WhatsApp …). Wird erst beim Klick nachgeladen.
 * Aufbau entspricht der Druckansicht (PrintProtocol.tsx).
 */

import { evaluateActual } from "@/lib/conformity";
import { instrumentName } from "@/lib/instruments";
import { activeItems, deriveItem } from "@/lib/protocol";
import { isUnrecognized } from "@/lib/tolerance/parse";
import type { Instrument, InspectionProtocol } from "@/lib/types";
import { assetUrl } from "./basePath";
import type { PrintOptions } from "@/components/PrintProtocol";

/** Symbole, die in der PDF-Schrift (DejaVu Sans) fehlen → lesbare Kürzel. */
const SYMBOL_FALLBACK: Record<string, string> = {
  "⌖": "Pos.",
  "⌓": "Flächenf.",
  "⌒": "Linienf.",
  "⏤": "Gerad.",
  "⌭": "Zyl.",
  "⌯": "Symm.",
  "⌰": "Gesamtl.",
};

export function pdfText(s: string): string {
  return s.replace(/[⌖⌓⌒⏤⌭⌯⌰]/g, (c) => SYMBOL_FALLBACK[c] ?? c);
}

export function pdfFileName(p: InspectionProtocol): string {
  const h = p.header;
  const base = [h.drawingNumber, h.drawingTitle].filter(Boolean).join("_");
  const safe = base
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `Pruefprotokoll_${safe || "neu"}.pdf`;
}

async function loadFont(name: string): Promise<string> {
  const res = await fetch(assetUrl(`/fonts/${name}`));
  if (!res.ok) throw new Error(`Schrift ${name} nicht ladbar (HTTP ${res.status})`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Beliebige Bild-URL (auch SVG/Blob) → JPEG-Data-URL für jsPDF. */
async function toJpegDataUrl(url: string, maxDim = 2000): Promise<{ data: string; w: number; h: number }> {
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("Bild nicht ladbar"));
    img.src = url;
  });
  const s = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * s));
  const h = Math.max(1, Math.round(img.naturalHeight * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return { data: c.toDataURL("image/jpeg", 0.85), w, h };
}

/** Lädt PDF-Bibliothek und Schriften schon vorab (für den Offline-Betrieb). */
export async function warmPdf(): Promise<void> {
  await Promise.all([import("jspdf"), import("jspdf-autotable"), loadFont("DejaVuSans.ttf"), loadFont("DejaVuSans-Bold.ttf")]);
}

export async function buildPdf(
  protocol: InspectionProtocol,
  instruments: Instrument[],
  options: PrintOptions,
  drawingUrl?: string,
): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }, regular, bold] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    loadFont("DejaVuSans.ttf"),
    loadFont("DejaVuSans-Bold.ttf"),
  ]);

  const landscape = options.orientation === "landscape";
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
  doc.addFileToVFS("DejaVuSans.ttf", regular);
  doc.addFileToVFS("DejaVuSans-Bold.ttf", bold);
  doc.addFont("DejaVuSans.ttf", "DejaVu", "normal");
  doc.addFont("DejaVuSans-Bold.ttf", "DejaVu", "bold");
  doc.setFont("DejaVu", "normal");

  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 9;
  const h = protocol.header;
  const items = activeItems(protocol);

  // ---- Kopf ----------------------------------------------------------------
  doc.setFont("DejaVu", "bold");
  doc.setFontSize(15);
  doc.text("Prüfprotokoll", M, M + 5);

  const fields: [string, string][] = [
    ["Kunde", h.customer],
    ["Zeichnung", h.drawingTitle],
    ["Zeichn.-Nr. / Index", [h.drawingNumber, h.revision].filter(Boolean).join(" / ")],
    ["Werkstoff", h.material],
    ["Allg.-Toleranzen", h.generalTolerances],
    ["Weitere Angaben", h.standards],
    ["Auftrag / Artikel", h.orderNumber],
    ["Prüfmenge", h.quantity],
    ["Prüfer", h.inspector],
    ["Prüfdatum", h.inspectionDate ? new Date(h.inspectionDate).toLocaleDateString("de-DE") : ""],
  ];

  let thumb: { data: string; w: number; h: number } | null = null;
  if (options.showThumbnail && protocol.thumbnail) {
    try {
      thumb = await toJpegDataUrl(protocol.thumbnail, 600);
    } catch {
      thumb = null;
    }
  }
  const thumbBox = landscape ? { w: 70, h: 42 } : { w: 52, h: 38 };
  let thumbW = 0;
  let thumbH = 0;
  if (thumb) {
    const k = Math.min(thumbBox.w / thumb.w, thumbBox.h / thumb.h);
    thumbW = thumb.w * k;
    thumbH = thumb.h * k;
  }
  const headRight = W - M - (thumb ? thumbW + 4 : 0);

  const halfW = (headRight - M) / 2;
  const labelW = 31;
  let y = M + 9.5;
  doc.setFontSize(8);
  for (let r = 0; r < fields.length; r += 2) {
    let rowH = 0;
    fields.slice(r, r + 2).forEach(([label, value], c) => {
      const x = M + c * halfW;
      const text = isUnrecognized(value) ? "" : pdfText(value);
      const lines = doc.splitTextToSize(text || " ", halfW - labelW - 3) as string[];
      doc.setFont("DejaVu", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(90);
      doc.text(label, x, y);
      doc.setFont("DejaVu", "bold");
      doc.setFontSize(8);
      doc.setTextColor(0);
      doc.text(lines, x + labelW, y);
      rowH = Math.max(rowH, lines.length * 3.4);
    });
    y += Math.max(4.2, rowH + 0.8);
  }
  const headEnd = Math.max(y, thumb ? M + 1 + thumbH : 0) + 1;
  if (thumb) {
    doc.addImage(thumb.data, "JPEG", W - M - thumbW, M, thumbW, thumbH);
    doc.setDrawColor(150);
    doc.setLineWidth(0.2);
    doc.rect(W - M - thumbW, M, thumbW, thumbH);
  }
  doc.setDrawColor(0);
  doc.setLineWidth(0.5);
  doc.line(M, headEnd, W - M, headEnd);

  // ---- Tabelle -------------------------------------------------------------
  type Row = (string | { content: string; styles?: Record<string, unknown> })[];
  const body: Row[] = items.map((item, i) => {
    const d = deriveItem(item, h);
    const verdict = options.includeActuals ? evaluateActual(item.actual, d.resolved) : null;
    const grey = { fontSize: 6.5, textColor: 90, fontStyle: "normal" as const };
    const feature = isUnrecognized(item.feature)
      ? { content: "nicht erkannt", styles: grey }
      : pdfText(item.feature) + (item.note ? `\n${pdfText(item.note)}` : "");
    const tol = isUnrecognized(item.tolerance)
      ? { content: "nicht erkannt", styles: grey }
      : pdfText(item.tolerance) || { content: d.resolved.source === "general" ? "Allg.-Tol." : "", styles: grey };
    return [
      String(i + 1),
      pdfText(item.view),
      feature,
      tol,
      pdfText(d.resolved.summary),
      pdfText(instrumentName(d.instrumentId, instruments)),
      options.includeActuals ? item.actual : "",
      verdict === "ok" ? "x" : "",
      verdict === "nok" ? "x" : "",
    ];
  });
  body.push(new Array(9).fill("") as Row, new Array(9).fill("") as Row);

  autoTable(doc, {
    startY: headEnd + 2.5,
    margin: { left: M, right: M, bottom: 12 },
    head: [["Pos", "Ansicht", "Merkmal", "Toleranz", "Grenzmaße", "Messmittel", "Istwert", "i.O.", "n.i.O."]],
    body: body as never,
    theme: "grid",
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: { font: "DejaVu", fontSize: 8, cellPadding: 1.2, lineColor: 0, lineWidth: 0.2, textColor: 0, valign: "middle", minCellHeight: 8, overflow: "linebreak" },
    headStyles: { fillColor: [226, 232, 240], textColor: 0, fontStyle: "bold", fontSize: 7.5 },
    columnStyles: {
      0: { cellWidth: 8, halign: "center", fontStyle: "bold" },
      1: { cellWidth: 16, fontSize: 7 },
      2: { cellWidth: "auto", fontStyle: "bold" },
      3: { cellWidth: 22 },
      4: { cellWidth: 26, fontSize: 7 },
      5: { cellWidth: landscape ? 52 : 40, fontSize: 7 },
      6: { cellWidth: landscape ? 42 : 22 },
      7: { cellWidth: 13, halign: "center" },
      8: { cellWidth: 13, halign: "center" },
    },
    // Kästchen für i.O./n.i.O. statt Text; ein „x“ kennzeichnet das gesetzte Kreuz
    didParseCell: (data) => {
      if (data.section === "body" && (data.column.index === 7 || data.column.index === 8)) {
        (data.cell as { _mark?: boolean })._mark = data.cell.text.join("") === "x";
        data.cell.text = [""];
      }
    },
    didDrawCell: (data) => {
      if (data.section !== "body" || (data.column.index !== 7 && data.column.index !== 8)) return;
      const s = 3.4;
      const x = data.cell.x + (data.cell.width - s) / 2;
      const yy = data.cell.y + (data.cell.height - s) / 2;
      doc.setDrawColor(0);
      doc.setLineWidth(0.25);
      doc.rect(x, yy, s, s);
      if ((data.cell as { _mark?: boolean })._mark) {
        doc.line(x + 0.6, yy + 0.6, x + s - 0.6, yy + s - 0.6);
        doc.line(x + s - 0.6, yy + 0.6, x + 0.6, yy + s - 0.6);
      }
    },
  });

  // ---- Bemerkung + Gesamtergebnis -----------------------------------------
  const last = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? headEnd;
  const remarks = doc.splitTextToSize(pdfText(h.remarks || ""), W - 2 * M - 70 - 8 - 3) as string[];
  const boxH = Math.max(24, remarks.length * 3.6 + 8);
  let by = last + 5;
  if (by + boxH > H - 12) {
    doc.addPage();
    by = M;
  }
  doc.setDrawColor(0);
  doc.setLineWidth(0.25);
  doc.rect(M, by, W - 2 * M - 70 - 4, boxH);
  doc.rect(W - M - 70, by, 70, boxH);
  doc.setFont("DejaVu", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(90);
  doc.text("BEMERKUNG", M + 1.5, by + 3.5);
  doc.text("GESAMTERGEBNIS", W - M - 68.5, by + 3.5);
  doc.text("Datum, Unterschrift Prüfer", W - M - 68.5, by + boxH - 1.5);
  doc.setLineWidth(0.2);
  doc.line(W - M - 68.5, by + boxH - 5, W - M - 1.5, by + boxH - 5);
  doc.setTextColor(0);
  doc.setFontSize(8);
  doc.text(remarks, M + 1.5, by + 8);
  doc.setFontSize(8);
  doc.rect(W - M - 66, by + 7, 3.4, 3.4);
  doc.text("i.O.", W - M - 61.5, by + 9.8);
  doc.rect(W - M - 44, by + 7, 3.4, 3.4);
  doc.text("n.i.O.", W - M - 39.5, by + 9.8);

  // ---- Anlage: Zeichnung ---------------------------------------------------
  const attachUrl = options.attachDrawing ? drawingUrl || protocol.thumbnail : undefined;
  if (attachUrl) {
    try {
      const img = await toJpegDataUrl(attachUrl, 2200);
      doc.addPage();
      doc.setFont("DejaVu", "bold");
      doc.setFontSize(10);
      doc.text(pdfText(`Anlage: Zeichnung ${h.drawingNumber} ${h.drawingTitle ? "– " + h.drawingTitle : ""}`.trim()), M, M + 4);
      const maxW = W - 2 * M;
      const maxH = H - 2 * M - 10 - 8;
      const k = Math.min(maxW / img.w, maxH / img.h);
      doc.addImage(img.data, "JPEG", M, M + 8, img.w * k, img.h * k);
    } catch {
      /* Anlage weglassen, Protokoll bleibt gültig */
    }
  }

  // ---- Fußzeile mit Seitenzahl auf jeder Seite -----------------------------
  const pages = doc.getNumberOfPages();
  const foot = pdfText(h.drawingNumber || h.drawingTitle || "");
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("DejaVu", "normal");
    doc.setFontSize(7);
    doc.setTextColor(90);
    doc.text(foot, M, H - 6);
    doc.text(`Seite ${p} / ${pages}`, W - M, H - 6, { align: "right" });
  }

  return doc.output("blob");
}

export type ShareResult = "shared" | "downloaded" | "cancelled";

/**
 * Teilen-Menü des Betriebssystems mit dem PDF (iPhone: „Drucken“, AirPrint, Hersteller-Apps;
 * Android: Druckdienst, Bluetooth, Mail …). Ohne Teilen-Unterstützung (PC) wird das PDF geladen.
 */
export async function sharePdf(blob: Blob, filename: string, title: string): Promise<ShareResult> {
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      // sonst: auf Download ausweichen
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return "downloaded";
}
