"use client";

import { useEffect, useState } from "react";

interface Props {
  previewUrl: string;
  providerLabel: string;
  error: string | null;
  onCancel: () => void;
  onRetry: () => void;
  onBack: () => void;
  onManual: () => void;
}

/** Schritt 3: Auswertung läuft (mit Abbrechen) bzw. Fehler mit Wiederholen / manuell weiter. */
export function AnalyzeStep({ previewUrl, providerLabel, error, onCancel, onRetry, onBack, onManual }: Props) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (error) return;
    const start = Date.now();
    const t = setInterval(() => setSeconds(Math.round((Date.now() - start) / 1000)), 500);
    return () => clearInterval(t);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-3 py-6">
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
        {previewUrl && (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="Zeichnung" className={`block max-h-72 w-full object-contain ${error ? "" : "opacity-60"}`} />
            {!error && <div className="scanline pointer-events-none absolute inset-x-0 h-1 bg-amber-400/80 shadow-[0_0_12px_#f59e0b]" />}
          </div>
        )}
        <div className="p-5 text-center">
          {error ? (
            <>
              <div className="text-lg font-bold text-red-700">Auswertung fehlgeschlagen</div>
              <p className="mt-2 text-sm text-slate-700">{error}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" className="btn btn-signal" onClick={onRetry}>
                  Erneut versuchen
                </button>
                <button type="button" className="btn" onClick={onBack}>
                  Bild bearbeiten
                </button>
                <button type="button" className="btn btn-ghost" onClick={onManual}>
                  Leeres Protokoll anlegen
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-lg font-bold">Zeichnung wird gelesen …</div>
              <p className="mt-1 text-sm text-slate-600">
                {providerLabel} · {seconds} s
              </p>
              <p className="mt-3 text-xs text-slate-500">
                Schriftfeld, Maße, Toleranzen und Oberflächen werden erkannt. Unleserliches wird als „Nicht erkannt“
                markiert. Das kann bis zu einer Minute dauern.
              </p>
              <button type="button" className="btn mt-5" onClick={onCancel}>
                Abbrechen
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
