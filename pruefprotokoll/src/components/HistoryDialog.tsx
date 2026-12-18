"use client";

import { useRef } from "react";
import { download, fileBaseName, fromJson, toJson } from "@/lib/export";
import { activeItems } from "@/lib/protocol";
import type { InspectionProtocol } from "@/lib/types";
import { Dialog } from "./Dialog";

interface Props {
  open: boolean;
  onClose: () => void;
  history: InspectionProtocol[];
  currentId?: string;
  onOpen: (p: InspectionProtocol) => void;
  onDelete: (id: string) => void;
  onImport: (p: InspectionProtocol) => void;
  onError: (msg: string) => void;
}

/** Verlauf der gespeicherten Protokolle (localStorage) mit Öffnen, Löschen, JSON-Import. */
export function HistoryDialog({ open, onClose, history, currentId, onOpen, onDelete, onImport, onError }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Verlauf"
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            JSON importieren …
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Schließen
          </button>
        </>
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            onImport(fromJson(await f.text()));
          } catch {
            onError("Datei ist kein gültiger Prüfprotokoll-Export.");
          }
        }}
      />
      {history.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Noch keine Protokolle gespeichert.</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {history.map((p) => {
            const n = activeItems(p).length;
            const filled = activeItems(p).filter((i) => i.actual.trim()).length;
            return (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                {p.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.thumbnail} alt="" className="h-14 w-20 shrink-0 rounded border border-slate-200 object-cover" />
                ) : (
                  <div className="h-14 w-20 shrink-0 rounded border border-slate-200 bg-slate-100" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">
                    {p.header.drawingTitle || "Ohne Titel"} {p.id === currentId && <span className="text-xs text-amber-700">(geöffnet)</span>}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {[p.header.drawingNumber, p.header.customer].filter(Boolean).join(" · ") || "—"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {new Date(p.updatedAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · {n} Merkmale ·{" "}
                    {filled}/{n} gemessen
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                  <button type="button" className="btn min-h-9" onClick={() => onOpen(p)}>
                    Öffnen
                  </button>
                  <button
                    type="button"
                    className="btn min-h-9"
                    onClick={() => download(`${fileBaseName(p)}.json`, toJson(p), "application/json")}
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger min-h-9"
                    onClick={() => {
                      if (confirm(`Protokoll „${p.header.drawingTitle || "Ohne Titel"}“ aus dem Verlauf löschen?`)) onDelete(p.id);
                    }}
                  >
                    Löschen
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
