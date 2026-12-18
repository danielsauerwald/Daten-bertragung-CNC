/**
 * Gemini (Google AI Studio / Gemini API) über REST – läuft im Server (Route /api/analyze)
 * und direkt im Browser (eigener API-Schlüssel in den Einstellungen).
 */

import { extractJson, normalizeVisionResponse } from "./normalize";
import { RESPONSE_SCHEMA, SYSTEM_PROMPT, USER_PROMPT } from "./prompt";
import { VisionError, type VisionResult } from "./types";

const API = "https://generativelanguage.googleapis.com/v1beta";

/** Alias auf das jeweils aktuelle Flash-Modell; in den Einstellungen änderbar. */
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";
export const SUGGESTED_MODELS = ["gemini-flash-latest", "gemini-pro-latest", "gemini-flash-lite-latest"];

export interface GeminiRequest {
  apiKey: string;
  model?: string;
  /** Bild als Base64 ohne „data:“-Präfix. */
  imageBase64: string;
  mimeType: string;
  signal?: AbortSignal;
}

function cleanModel(model: string | undefined): string {
  const m = (model ?? "").trim().replace(/^models\//, "");
  if (!m) return DEFAULT_GEMINI_MODEL;
  if (!/^[\w.-]+$/.test(m)) throw new VisionError(`Ungültiger Modellname „${m}“`, 400);
  return m;
}

async function errorFromResponse(res: Response, model: string): Promise<VisionError> {
  let detail = "";
  try {
    const body = await res.json();
    detail = body?.error?.message ?? "";
  } catch {
    /* ignorieren */
  }
  const short = detail ? ` (${detail.slice(0, 200)})` : "";
  switch (res.status) {
    case 400:
      if (/api key/i.test(detail)) return new VisionError("Gemini-API-Schlüssel ungültig.", 401);
      return new VisionError(`Gemini hat die Anfrage abgelehnt${short}`, 400);
    case 401:
    case 403:
      return new VisionError(`Kein Zugriff auf Gemini – API-Schlüssel oder Projekt prüfen${short}`, res.status);
    case 404:
      return new VisionError(`Modell „${model}“ nicht gefunden – in den Einstellungen ein anderes Modell wählen.`, 404);
    case 429:
      return new VisionError("Gemini-Kontingent erschöpft oder zu viele Anfragen – kurz warten und erneut versuchen.", 429);
    default:
      return new VisionError(`Gemini-Dienst nicht erreichbar (HTTP ${res.status})${short}`, 502);
  }
}

export async function analyzeWithGemini(req: GeminiRequest): Promise<VisionResult> {
  if (!req.apiKey) throw new VisionError("Kein Gemini-API-Schlüssel hinterlegt.", 401);
  const model = cleanModel(req.model);

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [
      {
        role: "user",
        parts: [{ inlineData: { mimeType: req.mimeType, data: req.imageBase64 } }, { text: USER_PROMPT }],
      },
    ],
    // Temperatur bewusst nicht gesetzt: neuere Gemini-Modelle sind auf den Standardwert abgestimmt.
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
    },
  };

  let res: Response;
  try {
    res = await fetch(`${API}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": req.apiKey },
      body: JSON.stringify(body),
      signal: req.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new VisionError("Gemini nicht erreichbar – Internetverbindung prüfen.", 502);
  }
  if (!res.ok) throw await errorFromResponse(res, model);

  const data = await res.json();
  if (data?.promptFeedback?.blockReason) {
    throw new VisionError(`Gemini hat das Bild abgelehnt (${data.promptFeedback.blockReason}).`, 422);
  }
  const candidate = data?.candidates?.[0];
  const text: string = (candidate?.content?.parts ?? [])
    .filter((p: { text?: string; thought?: boolean }) => typeof p.text === "string" && !p.thought)
    .map((p: { text: string }) => p.text)
    .join("");
  if (!text) {
    throw new VisionError(`Gemini hat keine Daten geliefert (${candidate?.finishReason ?? "leere Antwort"}).`, 502);
  }
  let json: unknown;
  try {
    json = extractJson(text);
  } catch {
    const cut = candidate?.finishReason === "MAX_TOKENS" ? " – Antwort wurde abgeschnitten" : "";
    throw new VisionError(`Antwort von Gemini war kein gültiges JSON${cut}.`, 502);
  }
  return normalizeVisionResponse(json, "gemini", data?.modelVersion ?? model);
}

/** Verfügbare Gemini-Modelle mit generateContent (für die Auswahl in den Einstellungen). */
export async function listGeminiModels(apiKey: string, signal?: AbortSignal): Promise<string[]> {
  const res = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": apiKey }, signal });
  if (!res.ok) throw await errorFromResponse(res, "");
  const data = await res.json();
  const names: string[] = (data?.models ?? [])
    .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m: { name: string }) => m.name.replace(/^models\//, ""))
    .filter((n: string) => n.startsWith("gemini"));
  return [...new Set([...SUGGESTED_MODELS, ...names.sort().reverse()])];
}
