import wabt from "wabt";
import { readFile } from "node:fs/promises";

export async function compile() {
  const compiler = await wabt();
  const text = await readFile(
    new URL("../engine/path.wat", import.meta.url),
    "utf8",
  );
  const mod = compiler.parseWat("path.wat", text);
  try {
    mod.resolveNames();
    mod.validate();
    const { buffer } = mod.toBinary({
      canonicalize_lebs: true,
      write_debug_names: false,
    });
    if (!WebAssembly.validate(buffer))
      throw Error("Module WebAssembly invalide");
    return Buffer.from(buffer);
  } finally {
    mod.destroy();
  }
}
