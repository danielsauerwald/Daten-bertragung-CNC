import type { NextConfig } from "next";

/**
 * STATIC_EXPORT=1 (npm run build:static): reine HTML/JS-Dateien in out/ – für die
 * Desktop-Version (EXE) oder jeden einfachen Webserver. Ohne Server gibt es /api nicht;
 * die KI-Auswertung läuft dann mit dem eigenen Schlüssel direkt aus dem Browser.
 */
const staticExport = process.env.STATIC_EXPORT === "1";

/** Unterverzeichnis beim Hosting, z. B. "/Daten-bertragung-CNC" auf GitHub Pages (nur statischer Export). */
const basePath = staticExport ? process.env.NEXT_PUBLIC_BASE_PATH || "" : "";

const nextConfig: NextConfig = {
  ...(basePath ? { basePath } : {}),
  ...(staticExport ? { output: "export" as const } : {}),
  // Cache Components wird von output: "export" (noch) nicht unterstützt; die Seite rendert
  // ohnehin rein im Browser, daher ändert das am Verhalten nichts.
  cacheComponents: !staticExport,
  partialPrefetching: !staticExport,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
