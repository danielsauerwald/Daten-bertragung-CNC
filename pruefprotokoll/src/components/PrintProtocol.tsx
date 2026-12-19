/**
 * Druckansicht (nur @media print sichtbar): A4, Tabellenkopf wiederholt sich auf jeder Seite,
 * Zeilen werden nicht zerrissen, leere Felder bieten Platz für handschriftliche Istwerte.
 */

import { Fragment } from "react";
import { evaluateActual } from "@/lib/conformity";
import { instrumentName } from "@/lib/instruments";
import { activeItems, deriveItem } from "@/lib/protocol";
import { isUnrecognized } from "@/lib/tolerance/parse";
import type { Instrument, InspectionProtocol } from "@/lib/types";

export interface PrintOptions {
  orientation: "portrait" | "landscape";
  attachDrawing: boolean;
  includeActuals: boolean;
  /** kleine Zeichnungsansicht neben dem Kopf (Standard: aus) */
  showThumbnail?: boolean;
}

interface Props {
  protocol: InspectionProtocol;
  instruments: Instrument[];
  options: PrintOptions;
  drawingUrl?: string;
}

function Blank({ value, minH = "" }: { value: string; minH?: string }) {
  if (isUnrecognized(value)) {
    return (
      <span className={`block border-b border-dashed border-slate-500 ${minH}`}>
        <span className="text-[6.5pt] text-slate-500 italic">nicht erkannt</span>
      </span>
    );
  }
  return <>{value}</>;
}

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-block h-[3.2mm] w-[3.2mm] border border-black text-center align-middle text-[7pt] leading-[3mm]">
      {checked ? "✕" : ""}
    </span>
  );
}

export function PrintProtocol({ protocol, instruments, options, drawingUrl }: Props) {
  const h = protocol.header;
  const items = activeItems(protocol);
  const landscape = options.orientation === "landscape";

  const headerFields: [string, string][] = [
    ["Kunde", h.customer],
    ["Zeichnung", h.drawingTitle],
    ["Zeichnungs-Nr. / Index", [h.drawingNumber, h.revision].filter(Boolean).join(" / ")],
    ["Werkstoff", h.material],
    ["Allgemeintoleranzen", h.generalTolerances],
    ["Weitere Angaben", h.standards],
    ["Auftrag / Artikel", h.orderNumber],
    ["Prüfmenge", h.quantity],
    ["Prüfer", h.inspector],
    ["Prüfdatum", h.inspectionDate ? new Date(h.inspectionDate).toLocaleDateString("de-DE") : ""],
  ];

  return (
    <div className="hidden bg-white text-[8.5pt] leading-tight text-black print:block">
      <style>{`@page { size: A4 ${options.orientation}; margin: 9mm 9mm 12mm 9mm;
        @bottom-left { content: "${(h.drawingNumber || h.drawingTitle || "").replace(/"/g, "'")}"; font-size: 7pt; color: #555; }
        @bottom-right { content: "Seite " counter(page) " / " counter(pages); font-size: 7pt; color: #555; } }`}</style>

      <div className="mb-[3mm] flex items-start gap-[4mm] border-b-2 border-black pb-[2mm]">
        <div className="flex-1">
          <div className="text-[15pt] font-bold tracking-tight">Prüfprotokoll</div>
          <table className="mt-[1.5mm] w-full table-fixed border-collapse">
            <colgroup>
              <col className="w-[24mm]" />
              <col />
              <col className="w-[24mm]" />
              <col />
            </colgroup>
            <tbody>
              {Array.from({ length: Math.ceil(headerFields.length / 2) }, (_, r) => (
                <tr key={r}>
                  {headerFields.slice(r * 2, r * 2 + 2).map(([label, value]) => (
                    <Fragment key={label}>
                      <td className="py-[0.6mm] pr-[1.5mm] align-top text-[6.5pt] text-slate-600">{label}</td>
                      <td className="py-[0.6mm] pr-[3mm] align-top font-semibold break-words">
                        <Blank value={value} />
                      </td>
                    </Fragment>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {options.showThumbnail && protocol.thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={protocol.thumbnail}
            alt=""
            className={`${landscape ? "max-h-[42mm] max-w-[70mm]" : "max-h-[38mm] max-w-[52mm]"} border border-slate-400 object-contain`}
          />
        )}
      </div>

      <table className="w-full border-collapse [&_td]:border [&_td]:border-black [&_td]:px-[1.2mm] [&_td]:py-[1mm] [&_th]:border [&_th]:border-black [&_th]:px-[1.2mm] [&_th]:py-[1mm]">
        <thead className="table-header-group bg-slate-200 text-left text-[7.5pt]">
          <tr>
            <th className="w-[8mm] text-center">Pos</th>
            <th className="w-[18mm]">Ansicht</th>
            <th>Merkmal</th>
            <th className="w-[22mm]">Toleranz</th>
            <th className="w-[28mm]">Grenzmaße</th>
            <th className={landscape ? "w-[45mm]" : "w-[32mm]"}>Messmittel</th>
            <th className={landscape ? "w-[42mm]" : "w-[26mm]"}>Istwert</th>
            <th className="w-[13mm] text-center">i.O.</th>
            <th className="w-[13mm] text-center">n.i.O.</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => {
            const d = deriveItem(item, h);
            const verdict = options.includeActuals ? evaluateActual(item.actual, d.resolved) : null;
            return (
              <tr key={item.id} className="break-inside-avoid">
                <td className="text-center font-bold">{i + 1}</td>
                <td className="text-[7.5pt]">{item.view}</td>
                <td className="font-mono font-semibold">
                  <Blank value={item.feature} minH="min-h-[5mm]" />
                  {item.note && <div className="font-sans text-[6.5pt] font-normal text-slate-600">{item.note}</div>}
                </td>
                <td className="font-mono">
                  {isUnrecognized(item.tolerance) ? (
                    <Blank value={item.tolerance} />
                  ) : (
                    item.tolerance || <span className="font-sans text-[7pt] text-slate-600">{d.resolved.source === "general" ? "Allg.-Tol." : ""}</span>
                  )}
                </td>
                <td className="font-mono text-[7.5pt]">{d.resolved.summary}</td>
                <td className="text-[7.5pt]">{instrumentName(d.instrumentId, instruments)}</td>
                <td className="h-[8mm] font-mono">{options.includeActuals ? item.actual : ""}</td>
                <td className="text-center">
                  <Box checked={verdict === "ok"} />
                </td>
                <td className="text-center">
                  <Box checked={verdict === "nok"} />
                </td>
              </tr>
            );
          })}
          {/* zwei Leerzeilen für Nachträge */}
          {[0, 1].map((k) => (
            <tr key={`leer-${k}`} className="break-inside-avoid">
              <td className="h-[8mm]" />
              <td />
              <td />
              <td />
              <td />
              <td />
              <td />
              <td className="text-center">
                <Box />
              </td>
              <td className="text-center">
                <Box />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-[4mm] grid break-inside-avoid grid-cols-[1fr_auto] gap-[4mm]">
        <div className="min-h-[16mm] border border-black p-[1.5mm]">
          <div className="text-[7pt] text-slate-600 uppercase">Bemerkung</div>
          <div className="whitespace-pre-wrap">{h.remarks}</div>
        </div>
        <div className="w-[70mm] border border-black p-[1.5mm]">
          <div className="text-[7pt] text-slate-600 uppercase">Gesamtergebnis</div>
          <div className="mt-[1.5mm] flex gap-[6mm]">
            <span>
              <Box /> i.O.
            </span>
            <span>
              <Box /> n.i.O.
            </span>
          </div>
          <div className="mt-[6mm] border-t border-black pt-[0.5mm] text-[7pt] text-slate-600">Datum, Unterschrift Prüfer</div>
        </div>
      </div>

      {options.attachDrawing && (drawingUrl || protocol.thumbnail) && (
        <div className="break-before-page">
          <div className="mb-[2mm] text-[10pt] font-bold">
            Anlage: Zeichnung {h.drawingNumber} {h.drawingTitle && `– ${h.drawingTitle}`}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={drawingUrl || protocol.thumbnail} alt="" className="max-h-[260mm] w-full object-contain" />
        </div>
      )}
    </div>
  );
}
