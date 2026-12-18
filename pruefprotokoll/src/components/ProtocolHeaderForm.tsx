"use client";

import { isUnrecognized } from "@/lib/tolerance/parse";
import type { ProtocolHeader } from "@/lib/types";

interface Props {
  header: ProtocolHeader;
  thumbnail?: string;
  onChange: (field: keyof ProtocolHeader, value: string) => void;
  onShowImage: () => void;
}

const FIELDS: { key: keyof ProtocolHeader; label: string; wide?: boolean; type?: string; placeholder?: string }[] = [
  { key: "customer", label: "Kunde", wide: true, placeholder: "z. B. Fa. Muster & Co. (Musterstadt)" },
  { key: "drawingTitle", label: "Zeichnungstitel", wide: true, placeholder: "Benennung lt. Schriftfeld" },
  { key: "drawingNumber", label: "Zeichnungs-Nr.", placeholder: "z. B. 123/456" },
  { key: "revision", label: "Index" },
  { key: "drawingDate", label: "Zeichnungsdatum" },
  { key: "material", label: "Werkstoff", placeholder: "z. B. 1.0037 St 37-2" },
  { key: "generalTolerances", label: "Allgemeintoleranzen", placeholder: "z. B. ISO 2768-mK" },
  { key: "standards", label: "Weitere Angaben", wide: true, placeholder: "z. B. ISO 8015; Oberfläche …" },
  { key: "orderNumber", label: "Auftrag / Artikel-Nr." },
  { key: "quantity", label: "Prüfmenge", placeholder: "z. B. 5 Stk." },
  { key: "inspector", label: "Prüfer" },
  { key: "inspectionDate", label: "Prüfdatum", type: "date" },
];

/** Kopfdaten des Protokolls mit Miniatur der Zeichnung. */
export function ProtocolHeaderForm({ header, thumbnail, onChange, onShowImage }: Props) {
  return (
    <section className="rounded-xl border border-slate-300 bg-white p-3 shadow-xs md:p-4">
      <div className="flex flex-col gap-4 md:flex-row">
        <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2.5 lg:grid-cols-4">
          {FIELDS.map((f) => {
            const bad = isUnrecognized(header[f.key]);
            return (
              <div key={f.key} className={f.wide ? "col-span-2" : ""}>
                <label className="label" htmlFor={`h-${f.key}`}>
                  {f.label}
                </label>
                <input
                  id={`h-${f.key}`}
                  type={f.type ?? "text"}
                  className={`input ${bad ? "unrecognized" : ""}`}
                  value={header[f.key]}
                  placeholder={f.placeholder}
                  onFocus={(e) => bad && e.target.select()}
                  onChange={(e) => onChange(f.key, e.target.value)}
                />
              </div>
            );
          })}
          <div className="col-span-2 lg:col-span-4">
            <label className="label" htmlFor="h-remarks">
              Bemerkung
            </label>
            <textarea
              id="h-remarks"
              rows={2}
              className="input min-h-14 py-2"
              value={header.remarks}
              onChange={(e) => onChange("remarks", e.target.value)}
            />
          </div>
        </div>
        {thumbnail && (
          <button
            type="button"
            onClick={onShowImage}
            className="group relative shrink-0 self-start overflow-hidden rounded-lg border border-slate-300 bg-slate-50 md:w-64"
            title="Zeichnung groß anzeigen"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbnail} alt="Zeichnung (Miniatur)" className="block max-h-56 w-full object-contain" />
            <span className="absolute right-1.5 bottom-1.5 rounded bg-ink/80 px-2 py-0.5 text-xs text-white group-hover:bg-ink">
              🔍 Vergrößern
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
