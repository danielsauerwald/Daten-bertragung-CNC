"use client";

import { useState } from "react";
import { REMOVAL_REASON_LABELS, type InspectionItem, type RemovalReason } from "@/lib/types";

interface Props {
  items: InspectionItem[];
  onRestore: (ids: string[]) => void;
  onPurge: (ids: string[]) => void;
}

const REASON_STYLE: Record<RemovalReason, string> = {
  manual: "bg-slate-200 text-slate-700",
  general_tolerance: "bg-sky-100 text-sky-800",
  reference: "bg-violet-100 text-violet-800",
  unrecognized: "bg-orange-100 text-orange-800",
};

/** Bereich „Gelöscht“: einzeln oder gefiltert wiederherstellen bzw. endgültig löschen. */
export function DeletedPanel({ items, onRestore, onPurge }: Props) {
  const [filter, setFilter] = useState<RemovalReason | "all">("all");
  const reasons = [...new Set(items.map((i) => i.removed!.reason))];
  const shown = filter === "all" ? items : items.filter((i) => i.removed?.reason === filter);
  const ids = shown.map((i) => i.id);

  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        Nichts gelöscht. Gelöschte Zeilen landen hier und lassen sich mit einem Klick wiederherstellen.
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-300 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
        <button type="button" className={`chip ${filter === "all" ? "chip-active" : ""}`} onClick={() => setFilter("all")}>
          Alle ({items.length})
        </button>
        {reasons.map((r) => (
          <button key={r} type="button" className={`chip ${filter === r ? "chip-active" : ""}`} onClick={() => setFilter(r)}>
            {REMOVAL_REASON_LABELS[r]} ({items.filter((i) => i.removed?.reason === r).length})
          </button>
        ))}
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn" onClick={() => onRestore(ids)} disabled={!ids.length}>
            ↺ {filter === "all" ? "Alle" : "Diese"} wiederherstellen
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={!ids.length}
            onClick={() => {
              if (confirm(`${ids.length} Zeile(n) endgültig löschen? Das lässt sich nicht rückgängig machen.`)) onPurge(ids);
            }}
          >
            Endgültig löschen
          </button>
        </div>
      </div>
      <ul>
        {shown.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 px-3 py-2 last:border-0">
            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${REASON_STYLE[item.removed!.reason]}`}>
              {REMOVAL_REASON_LABELS[item.removed!.reason]}
            </span>
            {item.view && <span className="text-sm text-slate-500">{item.view}</span>}
            <span className="font-mono font-semibold">{item.feature || "—"}</span>
            {item.tolerance && <span className="font-mono text-slate-600">{item.tolerance}</span>}
            {item.actual && <span className="text-sm text-slate-500">Ist: {item.actual}</span>}
            <span className="ml-auto flex gap-1.5">
              <button type="button" className="btn min-h-9" onClick={() => onRestore([item.id])}>
                ↺ Wiederherstellen
              </button>
              <button
                type="button"
                className="btn btn-danger min-h-9 px-2.5"
                onClick={() => onPurge([item.id])}
                aria-label={`${item.feature} endgültig löschen`}
                title="Endgültig löschen"
              >
                ✕
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
