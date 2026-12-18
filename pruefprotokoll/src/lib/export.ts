/** Export als JSON (vollständig, wieder einlesbar) und CSV (für Excel, Semikolon, UTF-8). */

import { evaluateActual } from "./conformity";
import { instrumentName } from "./instruments";
import { activeItems, deriveItem, removedItems } from "./protocol";
import { FEATURE_TYPE_LABELS, REMOVAL_REASON_LABELS, type Instrument, type InspectionProtocol } from "./types";

export const EXPORT_FORMAT = "pruefprotokoll";
export const EXPORT_VERSION = 1;

export function fileBaseName(p: InspectionProtocol): string {
  const part = (p.header.drawingNumber || p.header.drawingTitle || "Zeichnung").replace(/[^\wäöüÄÖÜß.-]+/g, "_").slice(0, 40);
  return `Pruefprotokoll_${part}_${p.header.inspectionDate || new Date().toISOString().slice(0, 10)}`;
}

export function toJson(p: InspectionProtocol): string {
  return JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, protocol: p }, null, 2);
}

/** Liest einen JSON-Export wieder ein (auch ein nacktes Protokoll-Objekt). */
export function fromJson(text: string): InspectionProtocol {
  const data = JSON.parse(text);
  const p = data?.format === EXPORT_FORMAT ? data.protocol : data;
  if (!p || typeof p !== "object" || !Array.isArray(p.items) || typeof p.header !== "object") {
    throw new Error("Keine Prüfprotokoll-Datei");
  }
  return p as InspectionProtocol;
}

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(p: InspectionProtocol, instruments: Instrument[]): string {
  const h = p.header;
  const rows: (string | number)[][] = [
    ["Prüfprotokoll"],
    ["Kunde", h.customer],
    ["Zeichnung", h.drawingTitle],
    ["Zeichnungs-Nr.", h.drawingNumber, "Index", h.revision],
    ["Werkstoff", h.material],
    ["Allgemeintoleranzen", h.generalTolerances],
    ["Auftrag/Artikel", h.orderNumber],
    ["Prüfer", h.inspector, "Prüfdatum", h.inspectionDate],
    [],
    ["Pos", "Ansicht", "Art", "Merkmal", "Toleranz", "Min", "Max", "Herkunft", "Messmittel", "Istwert", "Bewertung", "Bemerkung"],
  ];
  activeItems(p).forEach((item, i) => {
    const d = deriveItem(item, h);
    const r = d.resolved;
    const verdict = evaluateActual(item.actual, r);
    rows.push([
      i + 1,
      item.view,
      FEATURE_TYPE_LABELS[item.type],
      item.feature,
      item.tolerance,
      r.lower === null ? "" : String(r.lower).replace(".", ","),
      r.upper === null ? "" : String(r.upper).replace(".", ","),
      r.detail,
      instrumentName(d.instrumentId, instruments),
      item.actual,
      verdict === "ok" ? "i.O." : verdict === "nok" ? "n.i.O." : "",
      item.note,
    ]);
  });
  const removed = removedItems(p);
  if (removed.length) {
    rows.push([], ["Ausgeblendet / gelöscht"]);
    for (const item of removed) rows.push(["", item.view, REMOVAL_REASON_LABELS[item.removed!.reason], item.feature, item.tolerance]);
  }
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
}

export function download(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
