/** Wählt im Browser den Anbieter und führt die Auswertung aus. */

import type { AppSettings } from "../storage";
import { analyzeWithGemini, DEFAULT_GEMINI_MODEL, listGeminiModels } from "./gemini";
import { mockProvider } from "./mock";
import { VisionError, type VisionResult } from "./types";

export interface ServerStatus {
  /** GEMINI_API_KEY auf dem Server gesetzt? */
  configured: boolean;
  model: string;
  /** Server verlangt einen Zugangscode (APP_ACCESS_TOKEN). */
  tokenRequired: boolean;
  /** Server erreichbar (false bei reinem Offline-Betrieb). */
  reachable: boolean;
}

export const OFFLINE_STATUS: ServerStatus = { configured: false, model: DEFAULT_GEMINI_MODEL, tokenRequired: false, reachable: false };

/** Statischer Export (Desktop-EXE, einfacher Webserver): es gibt kein /api. */
export const SERVERLESS = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

const NEED_OWN_KEY = "Für die KI-Auswertung unter Einstellungen einen eigenen Gemini-API-Schlüssel eintragen.";

export async function fetchServerStatus(): Promise<ServerStatus> {
  if (SERVERLESS) return OFFLINE_STATUS;
  try {
    const res = await fetch("/api/analyze", { cache: "no-store" });
    if (!res.ok) return OFFLINE_STATUS;
    const data = await res.json();
    return {
      configured: !!data.configured,
      model: data.model || DEFAULT_GEMINI_MODEL,
      tokenRequired: !!data.tokenRequired,
      reachable: true,
    };
  } catch {
    return OFFLINE_STATUS;
  }
}

export type ResolvedProvider = "demo" | "gemini-direct" | "gemini-server";

export function resolveProvider(settings: AppSettings, status: ServerStatus): ResolvedProvider {
  if (settings.provider === "demo") return "demo";
  if (settings.geminiApiKey.trim()) return "gemini-direct";
  if (settings.provider === "gemini") return "gemini-server";
  return status.configured ? "gemini-server" : "demo";
}

export const PROVIDER_LABELS: Record<ResolvedProvider, string> = {
  demo: "Demo-Modus (Beispieldaten, keine KI)",
  "gemini-direct": "Gemini – eigener API-Schlüssel (direkt vom Browser)",
  "gemini-server": "Gemini – über den Server",
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function authHeaders(settings: AppSettings): HeadersInit {
  return settings.accessToken ? { "x-app-token": settings.accessToken } : {};
}

export async function analyzeDrawing(
  image: Blob,
  settings: AppSettings,
  status: ServerStatus,
  signal?: AbortSignal,
): Promise<VisionResult> {
  const provider = resolveProvider(settings, status);
  const model = settings.geminiModel.trim() || status.model || DEFAULT_GEMINI_MODEL;

  if (provider === "demo") return mockProvider.analyze(image, { signal });

  if (provider === "gemini-direct") {
    return analyzeWithGemini({
      apiKey: settings.geminiApiKey.trim(),
      model,
      imageBase64: await blobToBase64(image),
      mimeType: image.type || "image/jpeg",
      signal,
    });
  }

  if (SERVERLESS) throw new VisionError(NEED_OWN_KEY, 400);
  const form = new FormData();
  form.append("image", image, "zeichnung.jpg");
  form.append("model", model);
  let res: Response;
  try {
    res = await fetch("/api/analyze", { method: "POST", body: form, headers: authHeaders(settings), signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new VisionError("Server nicht erreichbar – Verbindung prüfen oder eigenen API-Schlüssel eintragen.", 502);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new VisionError(data?.error ?? `Serverfehler (HTTP ${res.status})`, res.status);
  return data as VisionResult;
}

export async function fetchModels(settings: AppSettings): Promise<string[]> {
  if (settings.geminiApiKey.trim()) return listGeminiModels(settings.geminiApiKey.trim());
  if (SERVERLESS) throw new VisionError("Erst einen eigenen API-Schlüssel eintragen.", 400);
  const res = await fetch("/api/models", { headers: authHeaders(settings), cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new VisionError(data?.error ?? `Serverfehler (HTTP ${res.status})`, res.status);
  return data.models as string[];
}
