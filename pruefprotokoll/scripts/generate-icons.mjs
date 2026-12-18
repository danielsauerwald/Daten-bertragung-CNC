// Erzeugt die PNG-Icons aus public/icons/icon.svg (einmalig, Ergebnis ist eingecheckt).
// Aufruf: NODE_PATH=$(npm root -g) node scripts/generate-icons.mjs  (benötigt Playwright mit Chromium)
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import path from "node:path";

// Playwright wird nicht als Abhängigkeit installiert; global vorhandene Installation nutzen (NODE_PATH).
const { chromium } = createRequire(import.meta.url)("playwright");

const dir = path.resolve(import.meta.dirname, "../public/icons");
const svg = await readFile(path.join(dir, "icon.svg"), "utf8");
// Maskierbares Icon: volle Fläche, Motiv in der sicheren Zone (80 %)
const maskable = svg
  .replace('<rect width="512" height="512" rx="96" fill="#1b2430"/>', '<rect width="512" height="512" fill="#1b2430"/><g transform="translate(76 76) scale(0.703)">')
  .replace("</svg>", "</g></svg>");

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(source, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${source.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: path.join(dir, file), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
await render(svg, 192, "icon-192.png");
await render(svg, 512, "icon-512.png");
await render(maskable, 512, "icon-maskable-512.png");
await render(maskable, 180, "apple-touch-icon.png");
await browser.close();
console.log("Icons erzeugt in", dir);
