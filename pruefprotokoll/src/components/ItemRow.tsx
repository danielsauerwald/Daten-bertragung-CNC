"use client";

import { memo } from "react";
import { evaluateActual } from "@/lib/conformity";
import { deriveItem } from "@/lib/protocol";
import { isUnrecognized } from "@/lib/tolerance/parse";
import { GDT_SYMBOLS, NICHT_ERKANNT, type FeatureType, type InspectionItem, type Instrument, type ProtocolHeader } from "@/lib/types";
import { InstrumentSelect } from "./InstrumentSelect";

/** Auswahl „Art“ – Innen/Außen bei Gewinde und Ø gleich mit drin. */
const TYPE_OPTIONS: { value: string; label: string; type: FeatureType; internal?: boolean }[] = [
  { value: "length", label: "Länge", type: "length" },
  { value: "depth", label: "Tiefe", type: "depth" },
  { value: "outer_diameter", label: "Außen-Ø/SW", type: "outer_diameter" },
  { value: "inner_diameter", label: "Innen-Ø", type: "inner_diameter", internal: true },
  { value: "thread_ext", label: "Außengewinde", type: "thread", internal: false },
  { value: "thread_int", label: "Innengewinde", type: "thread", internal: true },
  { value: "angle", label: "Winkel", type: "angle" },
  { value: "chamfer", label: "Fase", type: "chamfer" },
  { value: "radius", label: "Radius", type: "radius" },
  { value: "surface", label: "Oberfläche", type: "surface" },
  { value: "geometric", label: "Form/Lage", type: "geometric" },
  { value: "visual", label: "Sicht", type: "visual" },
  { value: "other", label: "Sonstiges", type: "other" },
];

function typeValue(item: InspectionItem): string {
  if (item.type === "thread") return item.internal ? "thread_int" : "thread_ext";
  return item.type;
}

export interface ItemRowHandlers {
  onPatch: (id: string, patch: Partial<InspectionItem>) => void;
  onFeature: (id: string, value: string) => void;
  onInstrument: (id: string, instrumentId: string | null) => void;
  onResetInstrument: (id: string) => void;
  onAddInstrument: (itemId: string) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onEnterNext: (pos: number) => void;
}

interface Props extends ItemRowHandlers {
  item: InspectionItem;
  pos: number;
  header: ProtocolHeader;
  instruments: Instrument[];
  isFirst: boolean;
  isLast: boolean;
}

/** Fokus auf „Nicht erkannt“ markiert den Text, damit man direkt drüberschreiben kann. */
function selectIfUnrecognized(e: React.FocusEvent<HTMLInputElement>) {
  if (isUnrecognized(e.target.value)) e.target.select();
}

function ItemRowInner(props: Props) {
  const { item, pos, header, instruments, isFirst, isLast } = props;
  const d = deriveItem(item, header);
  const r = d.resolved;
  const verdict = evaluateActual(item.actual, r);
  const featureBad = isUnrecognized(item.feature);
  const tolBad = isUnrecognized(item.tolerance);
  const gdt = r.gdt ? GDT_SYMBOLS[r.gdt] : null;
  const fid = `f-${item.id}`;

  return (
    <div
      className={`item-grid border-b border-slate-200 px-2 py-2.5 md:px-3 ${
        d.unrecognized ? "bg-orange-50/40" : "bg-white"
      } ${item.confidence === "low" ? "border-l-4 border-l-orange-300" : ""}`}
      data-item={item.id}
    >
      <div className="ga-pos flex items-start pt-2 font-mono text-sm font-bold text-slate-700 md:justify-center">
        <span className="rounded bg-slate-100 px-1.5 py-0.5 md:bg-transparent md:p-0">{pos}</span>
      </div>

      <div className="ga-view">
        <input
          aria-label={`Ansicht Pos. ${pos}`}
          className="input text-sm"
          value={item.view}
          placeholder="Ansicht"
          onChange={(e) => props.onPatch(item.id, { view: e.target.value })}
        />
      </div>

      <div className="ga-feat min-w-0">
        <div className="flex flex-wrap gap-1.5 sm:flex-nowrap">
          <select
            aria-label={`Art Pos. ${pos}`}
            className="input w-auto shrink-0 pr-6 text-sm sm:w-36"
            value={typeValue(item)}
            onChange={(e) => {
              const opt = TYPE_OPTIONS.find((o) => o.value === e.target.value)!;
              props.onPatch(item.id, {
                type: opt.type,
                internal: opt.internal ?? (opt.type === "inner_diameter" ? true : opt.type === "outer_diameter" ? false : item.internal),
              });
            }}
          >
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <input
            id={fid}
            aria-label={`Merkmal / Nennmaß Pos. ${pos}`}
            className={`input min-w-0 flex-1 font-mono font-semibold ${featureBad ? "unrecognized" : ""}`}
            value={item.feature}
            placeholder="Merkmal, z. B. Ø 18"
            onFocus={selectIfUnrecognized}
            onChange={(e) => props.onFeature(item.id, e.target.value)}
          />
          <input
            aria-label={`Toleranz Pos. ${pos}`}
            className={`input min-w-0 flex-1 font-mono ${tolBad ? "unrecognized" : ""}`}
            value={item.tolerance}
            placeholder={r.source === "general" || !item.tolerance ? "Allg.-Tol." : "Toleranz"}
            onFocus={selectIfUnrecognized}
            onChange={(e) => props.onPatch(item.id, { tolerance: e.target.value })}
          />
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
          {r.summary && <span className="font-mono text-[13px] font-semibold text-slate-800">{r.summary}</span>}
          {gdt && <span className="text-slate-600">{gdt.symbol} {gdt.label}</span>}
          {r.detail && !d.unrecognized && <span className="text-slate-500">{r.detail}</span>}
          {d.unrecognized && (
            <span className="font-medium text-orange-700">
              {featureBad ? "Merkmal" : "Toleranz"} „{NICHT_ERKANNT}“ – bitte von Hand eintragen
            </span>
          )}
          {item.confidence === "low" && !d.unrecognized && <span className="text-orange-700">unsicher gelesen – bitte prüfen</span>}
          {r.warnings.map((w) => (
            <span key={w} className="text-amber-700">
              ⚠ {w}
            </span>
          ))}
          {item.note && <span className="text-slate-500 italic">{item.note}</span>}
        </div>
      </div>

      <div className="ga-inst">
        <InstrumentSelect
          id={`m-${item.id}`}
          value={d.instrumentId}
          manual={item.instrumentManual}
          recommendation={d.recommendation}
          instruments={instruments}
          onChange={(v) => props.onInstrument(item.id, v)}
          onReset={() => props.onResetInstrument(item.id)}
          onAddCustom={() => props.onAddInstrument(item.id)}
        />
      </div>

      <div className="ga-val">
        <div className="flex items-center gap-1.5">
          <input
            aria-label={`Istwert Pos. ${pos}`}
            data-actual={pos}
            className={`input font-mono ${
              verdict === "ok" ? "border-emerald-500 bg-emerald-50" : verdict === "nok" ? "border-red-500 bg-red-50" : ""
            }`}
            inputMode="decimal"
            enterKeyHint="next"
            placeholder="Istwert"
            value={item.actual}
            onChange={(e) => props.onPatch(item.id, { actual: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                props.onEnterNext(pos);
              }
            }}
          />
          {verdict && (
            <span
              className={`shrink-0 rounded px-1.5 py-1 text-xs font-bold ${
                verdict === "ok" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
              }`}
            >
              {verdict === "ok" ? "i.O." : "n.i.O."}
            </span>
          )}
        </div>
      </div>

      <div className="ga-act flex items-start justify-end gap-0.5">
        <div className="hidden flex-col md:flex">
          <button
            type="button"
            className="h-5 w-6 rounded text-[11px] leading-none text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:invisible"
            onClick={() => props.onMove(item.id, -1)}
            disabled={isFirst}
            aria-label={`Pos. ${pos} nach oben`}
          >
            ▲
          </button>
          <button
            type="button"
            className="h-5 w-6 rounded text-[11px] leading-none text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:invisible"
            onClick={() => props.onMove(item.id, 1)}
            disabled={isLast}
            aria-label={`Pos. ${pos} nach unten`}
          >
            ▼
          </button>
        </div>
        <button
          type="button"
          className="btn btn-danger min-h-10 px-2.5"
          onClick={() => props.onDelete(item.id)}
          aria-label={`Pos. ${pos} löschen`}
          title="Löschen (kann wiederhergestellt werden)"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export const ItemRow = memo(ItemRowInner);
