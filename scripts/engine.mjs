import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
mkdirSync("dist", { recursive: true });
const native = process.argv.includes("--native");
const output = native ? "dist/kinship.node" : "dist/layout.wasm";
const result = spawnSync(
  "rustc",
  [
    native ? "engine/native.rs" : "engine/layout.rs",
    "--edition=2021",
    "--crate-type",
    "cdylib",
    "-C",
    "opt-level=3",
    "-C",
    "strip=symbols",
    "-C",
    "lto=fat",
    ...(native
      ? []
      : ["--target", "wasm32-unknown-unknown", "-C", "panic=abort"]),
    "-o",
    output,
  ],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
if (result.status !== 0) process.exit(1);
if (!native) {
  const bytes = readFileSync(output);
  if (!WebAssembly.validate(bytes)) throw Error("Module Rust invalide");
  writeFileSync("engine/layout.wasm", bytes);
  console.log("Module de calcul", bytes.length, "octets");
}
