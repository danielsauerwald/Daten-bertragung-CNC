// Statischer Export nach out/ (für die Desktop-EXE oder einen einfachen Webserver).
// Die API-Routen brauchen einen Server und werden für diesen Build kurz in einen
// privaten Ordner (_api, wird vom App Router ignoriert) verschoben und danach zurückgelegt.
import { spawnSync } from "node:child_process";
import { existsSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { stampVersion } from "./stamp-version.mjs";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const api = join(root, "src", "app", "api");
const parked = join(root, "src", "app", "_api");

if (existsSync(parked)) {
  console.error(`${parked} existiert noch (abgebrochener Build?). Bitte nach src/app/api zurückbenennen.`);
  process.exit(1);
}

stampVersion();
rmSync(join(root, "out"), { recursive: true, force: true });
renameSync(api, parked);
let status = 1;
try {
  const next = join(root, "node_modules", "next", "dist", "bin", "next");
  const result = spawnSync(process.execPath, [next, "build"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, STATIC_EXPORT: "1", NEXT_PUBLIC_STATIC_EXPORT: "1" },
  });
  status = result.status ?? 1;
} finally {
  renameSync(parked, api);
}
if (status === 0 && !existsSync(join(root, "out", "index.html"))) {
  console.error("out/index.html fehlt – statischer Export fehlgeschlagen.");
  status = 1;
}
process.exit(status);
