// Schreibt eine eindeutige Build-Kennung nach public/version.json. next.config.ts übernimmt sie als
// NEXT_PUBLIC_BUILD_ID; die laufende App vergleicht sie mit der Datei auf dem Server und zeigt bei
// Abweichung den Update-Hinweis.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function stampVersion() {
  let sha = process.env.GITHUB_SHA?.slice(0, 7) ?? "";
  if (!sha) {
    try {
      sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {
      sha = "lokal";
    }
  }
  const id = `${sha}-${Date.now().toString(36)}`;
  const file = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "version.json");
  writeFileSync(file, JSON.stringify({ id, builtAt: new Date().toISOString() }) + "\n");
  return id;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log("Build-Kennung:", stampVersion());
}
