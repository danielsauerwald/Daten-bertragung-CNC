"use client";

/** Popup „Neue Version verfügbar“ – oben eingeblendet, bis aktualisiert oder auf „Später“ getippt wird. */
export function UpdatePrompt({ onUpdate, onLater }: { onUpdate: () => void; onLater: () => void }) {
  return (
    <div role="alertdialog" aria-label="Update verfügbar" className="fixed inset-x-0 top-14 z-50 mx-auto w-[calc(100%-1.5rem)] max-w-md print:hidden">
      <div className="rounded-xl border border-amber-400 bg-white p-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="text-2xl leading-none">🔄</div>
          <div className="flex-1">
            <div className="font-bold">Neue Version verfügbar</div>
            <p className="mt-0.5 text-sm text-slate-600">
              Die App wurde verbessert. Zum Aktualisieren neu laden. Protokolle und Einstellungen bleiben erhalten.
            </p>
          </div>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onLater}>
            Später
          </button>
          <button type="button" className="btn btn-signal" onClick={onUpdate}>
            Jetzt aktualisieren
          </button>
        </div>
      </div>
    </div>
  );
}
