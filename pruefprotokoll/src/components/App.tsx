"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { assetUrl } from "@/lib/basePath";
import { usePwa } from "@/hooks/usePwa";
import { useUpdateCheck } from "@/hooks/useUpdateCheck";
import { UpdatePrompt } from "./UpdatePrompt";
import { canvasToBlob, loadImageFile, loadImageUrl, thumbnailDataUrl } from "@/lib/image/load";
import { customInstrumentId, STANDARD_INSTRUMENTS } from "@/lib/instruments";
import { createItem, newProtocol, protocolFromVision, protocolReducer } from "@/lib/protocol";
import {
  deleteFromHistory,
  loadCurrentId,
  loadCustomInstruments,
  loadHistory,
  loadSettings,
  saveCustomInstruments,
  saveSettings,
  saveToHistory,
  type AppSettings,
} from "@/lib/storage";
import { isUnrecognized } from "@/lib/tolerance/parse";
import type { Instrument, InspectionProtocol } from "@/lib/types";
import { analyzeDrawing, fetchServerStatus, OFFLINE_STATUS, PROVIDER_LABELS, resolveProvider, type ServerStatus } from "@/lib/vision/client";
import { DEMO_IMAGE_URL } from "@/lib/vision/mock";
import { AnalyzeStep } from "./AnalyzeStep";
import { CaptureStep } from "./CaptureStep";
import { PromptDialog } from "./Dialog";
import { HistoryDialog } from "./HistoryDialog";
import { ImageEditor } from "./ImageEditor";
import { ProtocolView } from "./ProtocolView";
import { SettingsDialog } from "./SettingsDialog";
import { Toast, type ToastData } from "./Toast";

type Step = "capture" | "edit" | "analyze" | "protocol";

const STEPS: { key: Step; label: string }[] = [
  { key: "capture", label: "Foto" },
  { key: "edit", label: "Ausrichten" },
  { key: "analyze", label: "Auswerten" },
  { key: "protocol", label: "Protokoll" },
];

export function App() {
  // Läuft nur im Browser (siehe ClientApp.tsx) – localStorage direkt beim Start lesen
  const [initial] = useState(() => {
    const settings = loadSettings();
    const currentId = loadCurrentId();
    const last = currentId ? loadHistory().find((p) => p.id === currentId) : undefined;
    return { settings, last, custom: loadCustomInstruments() };
  });
  const [step, setStep] = useState<Step>(initial.last ? "protocol" : "capture");
  const [settings, setSettings] = useState<AppSettings>(initial.settings);
  const [status, setStatus] = useState<ServerStatus>(OFFLINE_STATUS);
  const [custom, setCustom] = useState<Instrument[]>(initial.custom);
  const [protocol, dispatch] = useReducer(protocolReducer, undefined, () => initial.last ?? newProtocol(initial.settings.inspector));
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [sourceKey, setSourceKey] = useState(0);
  const [processed, setProcessed] = useState<{ canvas: HTMLCanvasElement; previewUrl: string } | null>(null);
  const [drawingUrl, setDrawingUrl] = useState<string>();
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<InspectionProtocol[]>([]);
  const [addInstrumentFor, setAddInstrumentFor] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { install } = usePwa();
  const { updateAvailable, applyUpdate, dismissUpdate } = useUpdateCheck();

  const instruments = useMemo(() => [...STANDARD_INSTRUMENTS, ...custom], [custom]);
  const provider = resolveProvider(settings, status);

  const showToast = useCallback((t: Omit<ToastData, "id">) => setToast({ ...t, id: Date.now() }), []);
  const dismissToast = useCallback(() => setToast(null), []);

  // Serverstatus: Ist dort ein Gemini-Schlüssel hinterlegt?
  useEffect(() => {
    fetchServerStatus().then(setStatus);
  }, []);

  // Beim Verlassen/Wegwechseln sofort speichern (Handy: App-Wechsel beendet die Seite oft ohne Vorwarnung)
  const latest = useRef({ protocol, step });
  useEffect(() => {
    latest.current = { protocol, step };
  }, [protocol, step]);
  useEffect(() => {
    const flush = () => {
      if (latest.current.step === "protocol") saveToHistory(latest.current.protocol);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Automatisch speichern
  useEffect(() => {
    if (step !== "protocol") return;
    const t = setTimeout(() => {
      if (!saveToHistory(protocol)) showToast({ message: "Speicher voll – Protokoll bitte als JSON exportieren.", tone: "error" });
    }, 500);
    return () => clearTimeout(t);
  }, [protocol, step, showToast]);

  const openImage = async (load: () => Promise<HTMLCanvasElement>) => {
    setBusy(true);
    try {
      const canvas = await load();
      setSource(canvas);
      setSourceKey((k) => k + 1);
      setStep("edit");
    } catch (e) {
      showToast({ message: (e as Error).message || "Bild konnte nicht geladen werden.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const startManual = () => {
    const p = newProtocol(settings.inspector);
    p.items = [createItem()];
    if (processed) p.thumbnail = processed.previewUrl;
    dispatch({ type: "replace", protocol: p });
    setStep("protocol");
  };

  const runAnalysis = async (canvas: HTMLCanvasElement, previewUrl: string) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setAnalyzeError(null);
    setStep("analyze");
    try {
      const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      const result = await analyzeDrawing(blob, settings, status, ctrl.signal);
      const p = protocolFromVision(result, {
        inspector: settings.inspector,
        hideReferenceDims: settings.hideReferenceDims,
        thumbnail: previewUrl,
      });
      dispatch({ type: "replace", protocol: p });
      setStep("protocol");
      const unrecognized = p.items.filter((i) => !i.removed && (isUnrecognized(i.feature) || isUnrecognized(i.tolerance))).length;
      const refs = p.items.filter((i) => i.removed?.reason === "reference").length;
      showToast({
        message: [
          `${p.items.length - refs} Merkmale erkannt`,
          unrecognized ? `${unrecognized} × „Nicht erkannt“` : "",
          refs ? `${refs} Hilfsmaß ausgeblendet` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setAnalyzeError((e as Error).message || "Unbekannter Fehler");
    }
  };

  const onAnalyze = (canvas: HTMLCanvasElement) => {
    const previewUrl = thumbnailDataUrl(canvas, 360, 0.5); // klein halten: nur Verlauf/Kopf, spart Speicher
    setProcessed({ canvas, previewUrl });
    setDrawingUrl(thumbnailDataUrl(canvas, 2200, 0.85));
    runAnalysis(canvas, previewUrl);
  };

  const cancelAnalysis = () => {
    abortRef.current?.abort();
    setStep(source ? "edit" : "capture");
  };

  const addCustomInstrument = (name: string) => {
    const id = customInstrumentId(name);
    const exists = instruments.find((i) => i.id === id || i.name.toLowerCase() === name.toLowerCase());
    let next = custom;
    if (!exists) {
      next = [...custom, { id, name, group: "Eigene", custom: true }];
      setCustom(next);
      saveCustomInstruments(next);
    }
    if (addInstrumentFor && addInstrumentFor !== "settings") {
      dispatch({ type: "setInstrument", id: addInstrumentFor, instrumentId: exists?.id ?? id });
    }
    setAddInstrumentFor(null);
  };

  const openProtocol = (p: InspectionProtocol) => {
    dispatch({ type: "replace", protocol: p });
    setDrawingUrl(undefined);
    setStep("protocol");
    setHistoryOpen(false);
  };

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const canGo = (k: Step) =>
    k === "capture" || (k === "edit" && !!source) || (k === "protocol" && (protocol.items.length > 0 || step === "protocol"));

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 bg-ink text-white shadow-md print:hidden">
        <div className="mx-auto flex h-[52px] max-w-7xl items-center gap-2 px-3">
          <div className="flex items-center gap-2 font-bold tracking-tight">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={assetUrl("/icons/icon.svg")} alt="" className="h-7 w-7" />
            <span className="hidden sm:inline">Prüfprotokoll</span>
          </div>
          <nav className="ml-2 flex min-w-0 items-center gap-0.5 overflow-x-auto text-xs sm:ml-4 sm:text-sm" aria-label="Schritte">
            {STEPS.map((s, i) => {
              const active = s.key === step;
              const enabled = !active && s.key !== "analyze" && canGo(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  disabled={!enabled}
                  onClick={() => setStep(s.key)}
                  aria-current={active ? "step" : undefined}
                  className={`shrink-0 rounded-md px-2 py-1.5 ${
                    active ? "bg-amber-400 font-bold text-slate-900" : enabled ? "text-slate-200 hover:bg-white/10" : "text-slate-500"
                  }`}
                >
                  <span className={i <= stepIndex || active ? "" : "opacity-80"}>
                    {i + 1}
                    <span className="hidden sm:inline"> {s.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {install && (
              <button type="button" className="rounded-md px-2 py-1.5 text-sm text-amber-300 hover:bg-white/10" onClick={install}>
                ⤓<span className="hidden md:inline"> Installieren</span>
              </button>
            )}
            <button
              type="button"
              className="rounded-md px-2 py-1.5 text-sm hover:bg-white/10"
              onClick={() => {
                setSource(null);
                setProcessed(null);
                setStep("capture");
              }}
              title="Neue Zeichnung"
            >
              ＋<span className="hidden md:inline"> Neu</span>
            </button>
            <button
              type="button"
              className="rounded-md px-2 py-1.5 text-sm hover:bg-white/10"
              onClick={() => {
                setHistory(loadHistory());
                setHistoryOpen(true);
              }}
              title="Verlauf"
            >
              ☰<span className="hidden md:inline"> Verlauf</span>
            </button>
            <button
              type="button"
              className="rounded-md px-2 py-1.5 text-sm hover:bg-white/10"
              onClick={() => setSettingsOpen(true)}
              title="Einstellungen"
            >
              ⚙<span className="hidden md:inline"> Einstellungen</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {step === "capture" && (
          <CaptureStep
            busy={busy}
            providerLabel={PROVIDER_LABELS[provider]}
            isDemo={provider === "demo"}
            onFile={(f) => openImage(() => loadImageFile(f))}
            onDemo={() => openImage(() => loadImageUrl(DEMO_IMAGE_URL))}
            onManual={startManual}
          />
        )}
        {step === "edit" && source && (
          <ImageEditor
            key={sourceKey}
            source={source}
            onBack={() => setStep("capture")}
            onAnalyze={onAnalyze}
            analyzeLabel={provider === "demo" ? "Demo auswerten" : "Zeichnung auswerten"}
          />
        )}
        {step === "analyze" && (
          <AnalyzeStep
            previewUrl={processed?.previewUrl ?? ""}
            providerLabel={PROVIDER_LABELS[provider]}
            error={analyzeError}
            onCancel={cancelAnalysis}
            onRetry={() => processed && runAnalysis(processed.canvas, processed.previewUrl)}
            onBack={() => setStep(source ? "edit" : "capture")}
            onManual={startManual}
          />
        )}
        {step === "protocol" && (
          <ProtocolView
            protocol={protocol}
            dispatch={dispatch}
            instruments={instruments}
            drawingUrl={drawingUrl}
            onAddInstrument={setAddInstrumentFor}
            onToast={showToast}
          />
        )}
      </main>

      {settingsOpen && (
        <SettingsDialog
          open
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          status={status}
          instruments={instruments}
          customInstruments={custom}
          onSave={(s) => {
            setSettings(s);
            saveSettings(s);
            if (s.inspector && !protocol.header.inspector) dispatch({ type: "setHeader", field: "inspector", value: s.inspector });
          }}
          onAddInstrument={() => setAddInstrumentFor("settings")}
          onRemoveInstrument={(id) => {
            const next = custom.filter((i) => i.id !== id);
            setCustom(next);
            saveCustomInstruments(next);
          }}
        />
      )}

      {historyOpen && (
        <HistoryDialog
          open
          onClose={() => setHistoryOpen(false)}
          history={history}
          currentId={step === "protocol" ? protocol.id : undefined}
          onOpen={openProtocol}
          onDelete={(id) => {
            deleteFromHistory(id);
            setHistory(loadHistory());
          }}
          onImport={(p) => {
            openProtocol({ ...p, updatedAt: Date.now() });
            showToast({ message: "Protokoll importiert." });
          }}
          onError={(m) => showToast({ message: m, tone: "error" })}
        />
      )}

      <PromptDialog
        open={addInstrumentFor !== null}
        title="Eigenes Messmittel"
        label="Bezeichnung"
        placeholder="z. B. Bügelmessschraube 25–50 mm, Nr. 1234"
        confirmLabel="Hinzufügen"
        onConfirm={addCustomInstrument}
        onCancel={() => setAddInstrumentFor(null)}
      />

      {updateAvailable && <UpdatePrompt onUpdate={applyUpdate} onLater={dismissUpdate} />}
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
