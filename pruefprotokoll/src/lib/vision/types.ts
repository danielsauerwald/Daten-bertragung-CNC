import type { FeatureType, GdtType, ProtocolHeader } from "../types";

/** Ein von der KI gelesenes Merkmal (bereits bereinigt, siehe normalize.ts). */
export interface VisionFeature {
  view: string;
  type: FeatureType;
  gdt?: GdtType;
  internal: boolean;
  /** Merkmal/Nennmaß oder „Nicht erkannt“. */
  feature: string;
  /** Toleranz; "" = keine am Maß (Allgemeintoleranz), „Nicht erkannt“ = unleserlich. */
  tolerance: string;
  isReference: boolean;
  confidence: "high" | "medium" | "low";
  note: string;
}

export type VisionHeader = Omit<ProtocolHeader, "inspector" | "inspectionDate" | "quantity" | "remarks">;

export interface VisionResult {
  header: VisionHeader;
  features: VisionFeature[];
  /** Allgemeine Hinweise der KI (Bildqualität, unleserliche Bereiche). */
  remarks: string[];
  provider: string;
  model?: string;
}

export interface AnalyzeOptions {
  signal?: AbortSignal;
}

/** Austauschbarer Anbieter für die Zeichnungserkennung. */
export interface VisionProvider {
  id: string;
  label: string;
  analyze(image: Blob, options?: AnalyzeOptions): Promise<VisionResult>;
}

/** Fehler mit deutscher, für den Prüfer verständlicher Meldung. */
export class VisionError extends Error {
  constructor(
    message: string,
    public status = 500,
  ) {
    super(message);
    this.name = "VisionError";
  }
}
