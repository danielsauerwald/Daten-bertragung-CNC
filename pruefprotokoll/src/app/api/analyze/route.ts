import { connection } from "next/server";
import { checkAccess, serverConfig } from "@/lib/server/config";
import { analyzeWithGemini } from "@/lib/vision/gemini";
import { VisionError } from "@/lib/vision/types";

export const maxDuration = 120;

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

/** Status für die App: Ist ein Server-Schlüssel hinterlegt? (der Schlüssel selbst wird nie ausgeliefert) */
export async function GET() {
  await connection();
  const cfg = serverConfig();
  return Response.json(
    { configured: !!cfg.apiKey, model: cfg.model, tokenRequired: !!cfg.accessToken },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Zeichnung auswerten: multipart/form-data mit „image“ (Datei) und optional „model“. */
export async function POST(request: Request) {
  const denied = checkAccess(request);
  if (denied) return denied;

  const cfg = serverConfig();
  if (!cfg.apiKey) {
    return Response.json(
      { error: "Auf dem Server ist kein GEMINI_API_KEY hinterlegt. Eigenen Schlüssel in den Einstellungen eintragen oder Demo-Modus nutzen." },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Ungültige Anfrage – Bild fehlt." }, { status: 400 });
  }
  const image = form.get("image");
  if (!(image instanceof Blob) || image.size === 0) {
    return Response.json({ error: "Kein Bild übertragen." }, { status: 400 });
  }
  if (image.size > MAX_BYTES) {
    return Response.json({ error: "Bild zu groß (max. 15 MB)." }, { status: 413 });
  }
  const mimeType = image.type || "image/jpeg";
  if (!ALLOWED.includes(mimeType)) {
    return Response.json({ error: `Bildformat ${mimeType} wird nicht unterstützt.` }, { status: 415 });
  }
  const requested = form.get("model");
  const model = typeof requested === "string" && requested.trim() ? requested : cfg.model;

  try {
    const result = await analyzeWithGemini({
      apiKey: cfg.apiKey,
      model,
      imageBase64: Buffer.from(await image.arrayBuffer()).toString("base64"),
      mimeType,
      signal: request.signal,
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof VisionError) return Response.json({ error: e.message }, { status: e.status });
    if ((e as Error).name === "AbortError") return Response.json({ error: "Abgebrochen." }, { status: 499 });
    console.error("Auswertung fehlgeschlagen", e);
    return Response.json({ error: "Unerwarteter Fehler bei der Auswertung." }, { status: 500 });
  }
}
