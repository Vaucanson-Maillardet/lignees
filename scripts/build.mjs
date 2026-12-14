import { readFile, mkdir, writeFile, realpath, lstat } from "node:fs/promises";
import {
  basename,
  dirname,
  join,
  relative,
  resolve,
  sep,
  isAbsolute,
} from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";
import { project } from "../core/projection.mjs";
import { compile } from "./compile.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFile(join(root, file), "utf8");

async function world() {
  const geo = JSON.parse(
    await read("node_modules/world-atlas/countries-110m.json"),
  );
  const shapes = [];
  for (const f of feature(geo, geo.objects.countries).features) {
    const { type, coordinates } = f.geometry;
    const polygons = type === "Polygon" ? [coordinates] : coordinates;
    for (const polygon of polygons)
      for (const ring of polygon) {
        shapes.push(
          ring.map(([x, y]) => [
            Math.round(x * 100) / 100,
            Math.round(y * 100) / 100,
          ]),
        );
      }
  }
  return shapes;
}
const encode = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

export async function render(data, mode, wasm) {
  const view = project(data, mode);
  const [template, style, reader, engine, map, notice] = await Promise.all([
    read("ui/index.html"),
    read("ui/style.css"),
    read("ui/reader.js"),
    read("engine/graph.mjs"),
    world(),
    read("node_modules/world-atlas/LICENSE"),
  ]);
  const script = [
    '"use strict";',
    engine.replace(/^export /gm, ""),
    "const data=" + encode(view) + ";",
    "const land=" + encode(map) + ";",
    'const wasm=Uint8Array.from(atob("' +
      wasm.toString("base64") +
      '"), c=>c.charCodeAt(0));',
    await read("ui/geometry.js"),
    await read("ui/circle.js"),
    mode === "owner"
      ? await read("ui/profile.js")
      : "function restoreProfiles(){} function profileExtras(){return '';}",
    reader,
  ].join("\n");
  return template
    .replace("/* STYLE */", () => style)
    .replace("<!-- NOTICE -->", () => "<!-- world-atlas\n" + notice + "-->")
    .replace("/* SCRIPT */", () => script);
}

export async function outside(file, output = false) {
  const path = resolve(file);
  const actual = output
    ? join(await realpath(dirname(path)), basename(path))
    : await realpath(path);
  const rel = relative(await realpath(root), actual);
  if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep))
    throw Error("Les fichiers personnels doivent rester hors du dépôt");
  if (output) {
    const stat = await lstat(path).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    if (stat && (!stat.isFile() || stat.nlink !== 1))
      throw Error("Sortie interdite");
  }
  return path;
}
async function main(args) {
  const wasm = await compile();
  if (args.length === 0) {
    const demo = JSON.parse(await read("examples/demo.json"));
    await mkdir(join(root, "dist"), { recursive: true });
    await writeFile(join(root, "dist/path.wasm"), wasm);
    await writeFile(
      join(root, "dist/index.html"),
      await render(demo, "visitor", wasm),
    );
    console.log(
      "Démonstration fictive prête dans dist/index.html. Module Wasm de " +
        wasm.length +
        " octets.",
    );
    return;
  }
  const [mode, input, output] = args;
  if (
    args.length !== 3 ||
    !["owner", "visitor"].includes(mode) ||
    !/\.html$/i.test(output)
  )
    throw Error(
      "Usage : node scripts/build.mjs owner|visitor source.json destination.html",
    );
  const source = await outside(input),
    dest = await outside(output, true);
  if (source === dest) throw Error("Choisir un fichier de sortie distinct");
  const html = await render(
    JSON.parse(await readFile(source, "utf8")),
    mode,
    wasm,
  );
  await writeFile(dest, html, { mode: 0o600 });
  console.log(
    mode === "owner"
      ? "Lecture privée prête. Ne pas transmettre ce fichier."
      : "Lecture visiteur prête. Les connexions restent visibles.",
  );
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(
      e instanceof SyntaxError ? "Fichier JSON invalide" : e.message,
    );
    process.exitCode = 1;
  });
}
