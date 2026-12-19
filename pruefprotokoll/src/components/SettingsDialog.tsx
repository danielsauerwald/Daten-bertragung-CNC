"use client";

import { useState } from "react";
import { MEASURING_RULES } from "@/lib/measuringRules";
import { instrumentName } from "@/lib/instruments";
import type { AppSettings, ProviderChoice } from "@/lib/storage";
import type { Instrument } from "@/lib/types";
import { fetchModels, PROVIDER_LABELS, resolveProvider, SERVERLESS, type ServerStatus } from "@/lib/vision/client";
import { SUGGESTED_MODELS } from "@/lib/vision/gemini";
import { Dialog } from "./Dialog";

interface Props {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSave: (s: AppSettings) => void;
  status: ServerStatus;
  instruments: Instrument[];
  customInstruments: Instrument[];
  onAddInstrument: () => void;
  onRemoveInstrument: (id: string) => void;
}

const PROVIDERS: { value: ProviderChoice; label: string; hint: string }[] = [
  { value: "auto", label: "Automatisch", hint: "Gemini, wenn ein Schlüssel vorhanden ist, sonst Demo" },
  { value: "gemini", label: "Gemini", hint: "Immer KI-Auswertung" },
  { value: "demo", label: "Demo", hint: "Beispieldaten, ohne KI und ohne Internet" },
];

export function SettingsDialog(props: Props) {
  const { open, onClose, status } = props;
  const [s, setS] = useState(props.settings);
  const [models, setModels] = useState<string[]>(SUGGESTED_MODELS);
  const [modelMsg, setModelMsg] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const effective = resolveProvider(s, status);

  const loadModels = async () => {
    setModelMsg("Lade …");
    try {
      const list = await fetchModels(s);
      setModels(list);
      setModelMsg(`${list.length} Modelle verfügbar`);
    } catch (e) {
      setModelMsg((e as Error).message);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Einstellungen"
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              props.onSave(s);
              onClose();
            }}
          >
            Speichern
          </button>
        </>
      }
    >
      <div className="space-y-6 text-sm">
        <section>
          <h3 className="mb-2 font-bold">Zeichnungserkennung</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {PROVIDERS.map((p) => (
              <label
                key={p.value}
                className={`rounded-lg border p-2.5 ${s.provider === p.value ? "border-amber-500 bg-amber-50" : "border-slate-300"}`}
              >
                <input
                  type="radio"
                  name="provider"
                  className="mr-2"
                  checked={s.provider === p.value}
                  onChange={() => set("provider", p.value)}
                />
                <b>{p.label}</b>
                <div className="mt-0.5 text-xs text-slate-500">{p.hint}</div>
              </label>
            ))}
          </div>
          <p className="mt-2 rounded bg-slate-100 px-2.5 py-1.5">
            Aktiv: <b>{PROVIDER_LABELS[effective]}</b>
            <br />
            <span className="text-slate-600">
              {SERVERLESS
                ? "Desktop-Version ohne Server – für die KI-Auswertung eigenen Schlüssel eintragen."
                : `Server: ${status.reachable ? (status.configured ? "Gemini-Schlüssel hinterlegt" : "kein Schlüssel hinterlegt") : "nicht erreichbar (offline)"}`}
            </span>
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="s-key">
                Eigener Gemini-API-Schlüssel (optional)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="s-key"
                  className="input font-mono"
                  type={showKey ? "text" : "password"}
                  autoComplete="off"
                  value={s.geminiApiKey}
                  placeholder={status.configured ? "leer = Schlüssel des Servers" : "AIza…"}
                  onChange={(e) => set("geminiApiKey", e.target.value)}
                />
                <button type="button" className="btn shrink-0" onClick={() => setShowKey((v) => !v)}>
                  {showKey ? "Verbergen" : "Zeigen"}
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Wird nur in diesem Browser gespeichert; Bilder gehen dann direkt vom Gerät an Google. Schlüssel gibt es
                im Google AI Studio.
              </p>
            </div>
            <div>
              <label className="label" htmlFor="s-model">
                Modell
              </label>
              <div className="flex gap-1.5">
                <input
                  id="s-model"
                  className="input font-mono"
                  list="model-list"
                  value={s.geminiModel}
                  placeholder={status.model}
                  onChange={(e) => set("geminiModel", e.target.value)}
                />
                <button type="button" className="btn shrink-0" onClick={loadModels}>
                  Liste laden
                </button>
              </div>
              <datalist id="model-list">
                {models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <p className="mt-1 text-xs text-slate-500">
                {modelMsg || "Leer = Standard. Bei dichten Zeichnungen liest „gemini-pro-latest“ genauer, braucht aber länger."}
              </p>
            </div>
            {(status.tokenRequired || s.accessToken) && (
              <div>
                <label className="label" htmlFor="s-token">
                  Zugangscode des Servers
                </label>
                <input id="s-token" className="input" value={s.accessToken} onChange={(e) => set("accessToken", e.target.value)} />
              </div>
            )}
          </div>
          <p className="mt-3 rounded border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
            <b>Datenschutz:</b> Zur Auswertung wird das Bild an Google (Gemini API) übertragen. Für vertrauliche
            Kundenzeichnungen nur einen Schlüssel aus einem Google-Cloud-Projekt <b>mit aktivierter Abrechnung</b>{" "}
            verwenden – in der kostenlosen Stufe darf Google Eingaben zur Produktverbesserung nutzen. Im Demo-Modus
            verlässt nichts das Gerät.
          </p>
        </section>

        <section>
          <h3 className="mb-2 font-bold">Protokoll</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="s-inspector">
                Prüfer (Vorbelegung)
              </label>
              <input id="s-inspector" className="input" value={s.inspector} onChange={(e) => set("inspector", e.target.value)} />
            </div>
            <label className="flex items-center gap-2 self-end pb-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={s.hideReferenceDims}
                onChange={(e) => set("hideReferenceDims", e.target.checked)}
              />
              Hilfsmaße „(…)“ automatisch in „Gelöscht“ legen
            </label>
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-bold">Eigene Messmittel</h3>
            <button type="button" className="btn" onClick={props.onAddInstrument}>
              ＋ Hinzufügen
            </button>
          </div>
          {props.customInstruments.length === 0 ? (
            <p className="text-slate-500">Noch keine. Eigene Messmittel erscheinen in jeder Zeile im Dropdown.</p>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-300">
              {props.customInstruments.map((i) => (
                <li key={i.id} className="flex items-center justify-between px-3 py-1.5">
                  {i.name}
                  <button type="button" className="btn btn-danger min-h-8 px-2" onClick={() => props.onRemoveInstrument(i.id)}>
                    Entfernen
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <button type="button" className="font-bold" onClick={() => setShowRules((v) => !v)}>
            {showRules ? "▾" : "▸"} Regelwerk für die Messmittel-Vorauswahl ({MEASURING_RULES.length} Regeln)
          </button>
          {showRules && (
            <>
              <p className="mt-1 text-xs text-slate-500">
                Die erste passende Regel gewinnt. Anpassen in <code>src/lib/measuringRules.ts</code>.
              </p>
              <ol className="mt-2 list-decimal space-y-0.5 pl-6 text-xs">
                {MEASURING_RULES.map((r) => (
                  <li key={r.id}>
                    {r.label}
                    {r.instrumentId && <span className="text-slate-500"> ({instrumentName(r.instrumentId, props.instruments)})</span>}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </Dialog>
  );
}
