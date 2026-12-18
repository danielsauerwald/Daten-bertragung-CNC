/** Einstellungen, eigene Messmittel und Verlauf im localStorage des Browsers. */

import type { Instrument, InspectionProtocol } from "./types";

export type ProviderChoice = "auto" | "demo" | "gemini";

export interface AppSettings {
  /** auto = Gemini, wenn ein Schlüssel (eigener oder auf dem Server) vorhanden ist, sonst Demo. */
  provider: ProviderChoice;
  /** Eigener Gemini-Schlüssel; leer = Schlüssel des Servers (GEMINI_API_KEY) verwenden. */
  geminiApiKey: string;
  geminiModel: string;
  /** Zugangscode, falls der Server APP_ACCESS_TOKEN verlangt. */
  accessToken: string;
  inspector: string;
  /** Hilfsmaße „(6)“ nach der Auswertung gleich in „Gelöscht“ legen. */
  hideReferenceDims: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  provider: "auto",
  geminiApiKey: "",
  geminiModel: "",
  accessToken: "",
  inspector: "",
  hideReferenceDims: true,
};

const KEYS = {
  settings: "pruefprotokoll.settings.v1",
  instruments: "pruefprotokoll.instruments.v1",
  history: "pruefprotokoll.history.v1",
  current: "pruefprotokoll.current.v1",
};

const MAX_HISTORY = 30;

function read<T>(key: string, fallback: T): T {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // Speicher voll oder privat
  }
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...read<Partial<AppSettings>>(KEYS.settings, {}) };
}

export function saveSettings(s: AppSettings): void {
  write(KEYS.settings, s);
}

export function loadCustomInstruments(): Instrument[] {
  return read<Instrument[]>(KEYS.instruments, []).map((i) => ({ ...i, group: "Eigene" as const, custom: true }));
}

export function saveCustomInstruments(list: Instrument[]): void {
  write(KEYS.instruments, list);
}

export function loadHistory(): InspectionProtocol[] {
  return read<InspectionProtocol[]>(KEYS.history, []).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Speichert/aktualisiert ein Protokoll im Verlauf. Gibt false zurück, wenn der Speicher voll ist. */
export function saveToHistory(p: InspectionProtocol): boolean {
  let list = loadHistory().filter((x) => x.id !== p.id);
  list.unshift(p);
  list = list.slice(0, MAX_HISTORY);
  // Bei vollem Speicher ältere Einträge opfern, zuletzt ohne Vorschaubild speichern
  while (!write(KEYS.history, list)) {
    if (list.length > 1) list.pop();
    else if (list[0].thumbnail) list[0] = { ...list[0], thumbnail: undefined };
    else return false;
  }
  write(KEYS.current, p.id);
  return true;
}

export function deleteFromHistory(id: string): void {
  write(
    KEYS.history,
    loadHistory().filter((x) => x.id !== id),
  );
}

export function loadCurrentId(): string | null {
  return read<string | null>(KEYS.current, null);
}

export function clearCurrent(): void {
  try {
    localStorage.removeItem(KEYS.current);
  } catch {
    /* egal */
  }
}
