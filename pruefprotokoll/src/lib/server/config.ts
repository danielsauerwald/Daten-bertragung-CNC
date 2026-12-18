import "server-only";
import { DEFAULT_GEMINI_MODEL } from "../vision/gemini";

/** Serverseitige Einstellungen aus der Umgebung (.env.local bzw. Hosting). */
export function serverConfig() {
  return {
    apiKey: process.env.GEMINI_API_KEY?.trim() ?? "",
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    accessToken: process.env.APP_ACCESS_TOKEN?.trim() ?? "",
  };
}

/** Prüft den optionalen Zugangscode (Header x-app-token), damit Fremde den Server-Schlüssel nicht nutzen. */
export function checkAccess(request: Request): Response | null {
  const { accessToken } = serverConfig();
  if (!accessToken) return null;
  if (request.headers.get("x-app-token") === accessToken) return null;
  return Response.json(
    { error: "Zugangscode fehlt oder ist falsch – in den Einstellungen eintragen." },
    { status: 401 },
  );
}
