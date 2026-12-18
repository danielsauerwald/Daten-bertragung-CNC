"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  onFile: (file: Blob) => void;
  onDemo: () => void;
  onManual: () => void;
  busy: boolean;
  providerLabel: string;
  isDemo: boolean;
}

/** Schritt 1: Foto aufnehmen (Handy), Datei wählen/ziehen/einfügen (PC) oder Demo starten. */
export function CaptureStep({ onFile, onDemo, onManual, busy, providerLabel, isDemo }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  // Strg+V: Bild aus der Zwischenablage (Screenshot, Snipping Tool)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      const file = item?.getAsFile();
      if (file) {
        e.preventDefault();
        onFile(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onFile]);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) onFile(f);
  };

  return (
    <div className="mx-auto max-w-3xl px-3 py-5 sm:py-8">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          pick(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors sm:p-10 ${
          dragOver ? "border-amber-500 bg-amber-50" : "border-slate-300 bg-white"
        }`}
      >
        <h1 className="text-xl font-bold sm:text-2xl">Zeichnung erfassen</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Zeichnung möglichst gerade und formatfüllend fotografieren, ohne Blitz-Spiegelung. Schräge Fotos werden im
          nächsten Schritt entzerrt.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            className="btn btn-signal min-h-16 text-base"
            disabled={busy}
            onClick={() => cameraRef.current?.click()}
          >
            <span aria-hidden className="text-2xl">
              📷
            </span>
            Foto aufnehmen
          </button>
          <button type="button" className="btn btn-primary min-h-16 text-base" disabled={busy} onClick={() => fileRef.current?.click()}>
            <span aria-hidden className="text-2xl">
              🗂
            </span>
            Bild oder Foto wählen
          </button>
        </div>
        <p className="mt-4 hidden text-sm text-slate-500 sm:block">
          … oder Bilddatei hierher ziehen bzw. mit <kbd className="rounded border border-slate-300 bg-slate-50 px-1">Strg</kbd>+
          <kbd className="rounded border border-slate-300 bg-slate-50 px-1">V</kbd> einfügen.
        </p>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-semibold">Auswertung: {providerLabel}</div>
          {isDemo && (
            <div className="text-slate-600">
              Ohne API-Schlüssel liefert die App Beispieldaten. Schlüssel unter <b>Einstellungen</b> eintragen.
            </div>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn" onClick={onDemo} disabled={busy}>
            Musterzeichnung laden
          </button>
          <button type="button" className="btn btn-ghost" onClick={onManual} disabled={busy}>
            Ohne Foto anlegen
          </button>
        </div>
      </div>
    </div>
  );
}
