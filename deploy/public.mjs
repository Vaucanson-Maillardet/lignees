import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { liveServer } from "../live/server.mjs";

export async function verifyEdition(dir, source = false) {
  const files = (await readdir(dir)).filter(
    (f) => !source || f !== "pistes.csv",
  );
  if (
    files.length !== (files.includes("SOURCES.md") ? 3 : 2) ||
    !files.includes("atlas.sqlite") ||
    !files.includes("SHA256SUMS")
  )
    throw Error("Dossier public non isolé");
  const file = join(dir, "atlas.sqlite");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  const manifest = await readFile(join(dir, "SHA256SUMS"), "utf8");
  if (files.includes("SOURCES.md") || manifest.includes("  SOURCES.md")) {
    const digest = createHash("sha256")
      .update(await readFile(join(dir, "SOURCES.md")))
      .digest("hex");
    if (!manifest.split(/\r?\n/).includes(digest + "  SOURCES.md"))
      throw Error("Attribution invalide");
  }
  if (!manifest.split(/\r?\n/).includes(hash.digest("hex") + "  atlas.sqlite"))
    throw Error("Empreinte de publication invalide");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (
      db.prepare("pragma quick_check").get().quick_check !== "ok" ||
      !db
        .prepare(
          "select 1 from meta where key='status' and value='Instantané public'",
        )
        .get() ||
      !db
        .prepare(
          "select 1 from sqlite_master where type='table' and name='campaign'",
        )
        .get() ||
      db
        .prepare(
          "select 1 from sqlite_master where name in ('edit_log','visibility_proofs') union all select 1 from protected_people union all select 1 from review union all select 1 from edges limit 1",
        )
        .get()
    )
      throw Error("Édition publique requise");
  } finally {
    db.close();
  }
  return file;
}
export async function publicReader(dir) {
  return liveServer(await verifyEdition(dir), 5000, { edition: true });
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const server = await publicReader(
    fileURLToPath(new URL("../data/", import.meta.url)),
  );
  server.listen(43874, "127.0.0.1", () =>
    console.log("Atlas public prêt sur la boucle locale, port 43874"),
  );
}
