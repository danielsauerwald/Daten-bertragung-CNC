"use client";

import { useEffect } from "react";

export interface ToastData {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: "info" | "error";
}

/** Hinweis unten am Rand, z. B. „Pos. 4 gelöscht – Rückgängig“. Verschwindet nach 7 s. */
export function Toast({ toast, onDismiss }: { toast: ToastData | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDismiss, toast.tone === "error" ? 9000 : 7000);
    return () => clearTimeout(t);
  }, [toast, onDismiss]);

  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] print:hidden">
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg px-4 py-2.5 text-sm text-white shadow-xl ${
          toast.tone === "error" ? "bg-red-700" : "bg-ink"
        }`}
      >
        <span>{toast.message}</span>
        {toast.onAction && (
          <button
            type="button"
            className="rounded-md bg-amber-400 px-3 py-1.5 font-semibold text-slate-900 hover:bg-amber-300"
            onClick={() => {
              toast.onAction?.();
              onDismiss();
            }}
          >
            {toast.actionLabel ?? "Rückgängig"}
          </button>
        )}
        <button type="button" className="px-1 text-slate-300 hover:text-white" onClick={onDismiss} aria-label="Hinweis schließen">
          ✕
        </button>
      </div>
    </div>
  );
}
