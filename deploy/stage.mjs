import { mkdir, copyFile, readdir } from "node:fs/promises";
import { join, resolve, dirname, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyEdition } from "./public.mjs";
const [src, dest] = process.argv.slice(2);
const root = fileURLToPath(new URL("../", import.meta.url));
const rel = dest && relative(root, resolve(dest));
if (
  !src ||
  !rel ||
  (!isAbsolute(rel) &&
    !rel.startsWith(".." + (process.platform === "win32" ? "\\" : "/")))
)
  throw Error("Indiquer une édition publique et un nouveau dossier hors dépôt");
await verifyEdition(src, true);
await mkdir(dest);
const names = ["atlas.sqlite", "SHA256SUMS"];
if ((await readdir(src)).includes("SOURCES.md")) names.push("SOURCES.md");
for (const name of names) {
  await mkdir(join(dest, "data"), { recursive: true });
  await copyFile(join(src, name), join(dest, "data", name));
}
await verifyEdition(join(dest, "data"));
for (const name of [
  "LICENSE",
  "package-lock.json",
  "package.json",
  "scripts/compile.mjs",
  "engine/path.wat",
  "engine/layout.wasm",
  "live/web/kernel.js",
  "live/web/gpu.js",
  "engine/graph.mjs",
  "ui/geometry.js",
  "deploy/public.mjs",
  "deploy/check.mjs",
  "deploy/lignees.service",
  "deploy/nginx.inc",
  "live/server.mjs",
  "live/french.mjs",
  "live/date.mjs",
  "live/quality.mjs",
  "live/metrics.mjs",
  "live/branches.mjs",
  "live/web/app.js",
  "live/web/forest.js",
  "live/web/index.html",
  "live/web/style.css",
  "live/web/fonts/literata-latin-wght-normal.woff2",
  "live/web/fonts/literata-latin-ext-wght-normal.woff2",
  "live/web/fonts/source-sans-3-latin-wght-normal.woff2",
  "live/web/fonts/source-sans-3-latin-ext-wght-normal.woff2",
  "live/web/fonts/LICENSE-literata.txt",
  "live/web/fonts/LICENSE-source-sans-3.txt",
]) {
  await mkdir(dirname(join(dest, name)), { recursive: true });
  await copyFile(join(root, name), join(dest, name));
}
