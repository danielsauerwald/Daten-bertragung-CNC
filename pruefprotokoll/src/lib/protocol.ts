/** Protokoll anlegen, Zeilen ändern, löschen und wiederherstellen (reiner Reducer, testbar). */

import { recommendInstrument } from "./measuringRules";
import type { VisionResult } from "./vision/types";
import { inferType, isUnrecognized, resolveTolerance } from "./tolerance/parse";
import type {
  InspectionItem,
  InspectionProtocol,
  InstrumentRecommendation,
  ProtocolHeader,
  RemovalReason,
  ResolvedTolerance,
} from "./types";

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function todayIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function emptyHeader(inspector = ""): ProtocolHeader {
  return {
    customer: "",
    drawingTitle: "",
    drawingNumber: "",
    revision: "",
    drawingDate: "",
    material: "",
    generalTolerances: "",
    standards: "",
    orderNumber: "",
    inspector,
    inspectionDate: todayIso(),
    quantity: "",
    remarks: "",
  };
}

export function newProtocol(inspector = ""): InspectionProtocol {
  const now = Date.now();
  return { id: uid(), createdAt: now, updatedAt: now, header: emptyHeader(inspector), items: [] };
}

export function createItem(partial: Partial<InspectionItem> = {}): InspectionItem {
  return {
    id: uid(),
    view: "",
    type: "length",
    feature: "",
    tolerance: "",
    instrumentId: null,
    instrumentManual: false,
    actual: "",
    note: "",
    source: "manual",
    removed: null,
    ...partial,
  };
}

export interface DerivedItem {
  resolved: ResolvedTolerance;
  recommendation: InstrumentRecommendation;
  /** Tatsächlich gewähltes Messmittel (manuell oder Empfehlung). */
  instrumentId: string | null;
  unrecognized: boolean;
}

export function deriveItem(item: InspectionItem, header: ProtocolHeader): DerivedItem {
  const resolved = resolveTolerance(item, header.generalTolerances);
  const recommendation = recommendInstrument(item, resolved);
  return {
    resolved,
    recommendation,
    instrumentId: item.instrumentManual ? item.instrumentId : recommendation.instrumentId,
    unrecognized: isUnrecognized(item.feature) || isUnrecognized(item.tolerance),
  };
}

export const activeItems = (p: InspectionProtocol) => p.items.filter((i) => !i.removed);
export const removedItems = (p: InspectionProtocol) => p.items.filter((i) => i.removed);

/** Positionsnummer = laufende Nummer unter den aktiven Zeilen. */
export function positionOf(p: InspectionProtocol, id: string): number {
  return activeItems(p).findIndex((i) => i.id === id) + 1;
}

export type ProtocolAction =
  | { type: "replace"; protocol: InspectionProtocol }
  | { type: "setHeader"; field: keyof ProtocolHeader; value: string }
  | { type: "updateItem"; id: string; patch: Partial<InspectionItem> }
  | { type: "setFeature"; id: string; value: string }
  | { type: "setInstrument"; id: string; instrumentId: string | null }
  | { type: "resetInstrument"; id: string }
  | { type: "addItem"; item?: InspectionItem; afterId?: string }
  | { type: "removeItem"; id: string; reason?: RemovalReason }
  | { type: "removeMany"; ids: string[]; reason: RemovalReason }
  | { type: "restoreItem"; id: string }
  | { type: "restoreMany"; ids: string[] }
  | { type: "purgeItem"; id: string }
  | { type: "purgeMany"; ids: string[] }
  | { type: "purgeRemoved" }
  | { type: "moveItem"; id: string; delta: -1 | 1 }
  | { type: "setThumbnail"; thumbnail: string | undefined };

function mapItem(p: InspectionProtocol, id: string, fn: (i: InspectionItem) => InspectionItem): InspectionProtocol {
  return { ...p, items: p.items.map((i) => (i.id === id ? fn(i) : i)) };
}

function touch(p: InspectionProtocol): InspectionProtocol {
  return { ...p, updatedAt: Date.now() };
}

export function protocolReducer(state: InspectionProtocol, action: ProtocolAction): InspectionProtocol {
  switch (action.type) {
    case "replace":
      return action.protocol;
    case "setHeader":
      return touch({ ...state, header: { ...state.header, [action.field]: action.value } });
    case "updateItem":
      return touch(mapItem(state, action.id, (i) => ({ ...i, ...action.patch })));
    case "setFeature":
      return touch(
        mapItem(state, action.id, (i) => {
          const inferred = inferType(action.value);
          const next: InspectionItem = { ...i, feature: action.value };
          if (inferred) {
            // Ø behält Innen/Außen; sonst Art aus dem Text übernehmen
            const keepDiameter = inferred.type === "outer_diameter" && (i.type === "inner_diameter" || i.type === "outer_diameter");
            if (!keepDiameter) next.type = inferred.type;
            next.gdt = inferred.gdt ?? (inferred.type === "geometric" ? i.gdt : undefined);
          }
          return next;
        }),
      );
    case "setInstrument":
      return touch(mapItem(state, action.id, (i) => ({ ...i, instrumentId: action.instrumentId, instrumentManual: true })));
    case "resetInstrument":
      return touch(mapItem(state, action.id, (i) => ({ ...i, instrumentId: null, instrumentManual: false })));
    case "addItem": {
      const item = action.item ?? createItem();
      const items = [...state.items];
      const at = action.afterId ? items.findIndex((i) => i.id === action.afterId) + 1 : items.length;
      items.splice(at > 0 ? at : items.length, 0, item);
      return touch({ ...state, items });
    }
    case "removeItem":
      return touch(mapItem(state, action.id, (i) => ({ ...i, removed: { at: Date.now(), reason: action.reason ?? "manual" } })));
    case "removeMany": {
      const ids = new Set(action.ids);
      const at = Date.now();
      return touch({
        ...state,
        items: state.items.map((i) => (ids.has(i.id) && !i.removed ? { ...i, removed: { at, reason: action.reason } } : i)),
      });
    }
    case "restoreItem":
      return touch(mapItem(state, action.id, (i) => ({ ...i, removed: null })));
    case "restoreMany": {
      const ids = new Set(action.ids);
      return touch({ ...state, items: state.items.map((i) => (ids.has(i.id) ? { ...i, removed: null } : i)) });
    }
    case "purgeItem":
      return touch({ ...state, items: state.items.filter((i) => i.id !== action.id) });
    case "purgeMany": {
      const ids = new Set(action.ids);
      return touch({ ...state, items: state.items.filter((i) => !ids.has(i.id)) });
    }
    case "purgeRemoved":
      return touch({ ...state, items: state.items.filter((i) => !i.removed) });
    case "moveItem": {
      // nur unter den aktiven Zeilen verschieben
      const active = activeItems(state);
      const idx = active.findIndex((i) => i.id === action.id);
      const target = active[idx + action.delta];
      if (idx < 0 || !target) return state;
      const items = [...state.items];
      const a = items.findIndex((i) => i.id === action.id);
      const b = items.findIndex((i) => i.id === target.id);
      [items[a], items[b]] = [items[b], items[a]];
      return touch({ ...state, items });
    }
    case "setThumbnail":
      return touch({ ...state, thumbnail: action.thumbnail });
  }
}

/** Erstellt aus dem KI-Ergebnis ein neues Protokoll. */
export function protocolFromVision(
  result: VisionResult,
  options: { inspector?: string; hideReferenceDims?: boolean; thumbnail?: string } = {},
): InspectionProtocol {
  const p = newProtocol(options.inspector ?? "");
  const at = Date.now();
  p.header = { ...p.header, ...result.header };
  p.thumbnail = options.thumbnail;
  p.analysis = { provider: result.provider, model: result.model, at, notes: result.remarks };
  p.items = result.features.map((f) =>
    createItem({
      view: f.view,
      type: f.type,
      gdt: f.gdt,
      internal: f.internal,
      feature: f.feature,
      tolerance: f.tolerance,
      isReference: f.isReference,
      confidence: f.confidence,
      note: f.note,
      source: result.provider === "demo" ? "demo" : "ai",
      removed: options.hideReferenceDims && f.isReference ? { at, reason: "reference" } : null,
    }),
  );
  return p;
}
