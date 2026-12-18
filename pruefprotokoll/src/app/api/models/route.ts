import { connection } from "next/server";
import { checkAccess, serverConfig } from "@/lib/server/config";
import { listGeminiModels } from "@/lib/vision/gemini";
import { VisionError } from "@/lib/vision/types";

/** Liste der Gemini-Modelle, die mit dem Server-Schlüssel nutzbar sind. */
export async function GET(request: Request) {
  await connection();
  const denied = checkAccess(request);
  if (denied) return denied;
  const { apiKey } = serverConfig();
  if (!apiKey) return Response.json({ error: "Kein GEMINI_API_KEY auf dem Server." }, { status: 503 });
  try {
    return Response.json({ models: await listGeminiModels(apiKey, request.signal) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const status = e instanceof VisionError ? e.status : 500;
    return Response.json({ error: (e as Error).message }, { status });
  }
}
