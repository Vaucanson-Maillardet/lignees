import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { init } from "../live/collect.mjs";
import { verifyEdition } from "../deploy/public.mjs";
test("Une base de travail, un fichier annexe ou une empreinte erronée interdisent la mise en ligne", async () => {
  const dir = await mkdtemp(join(tmpdir(), "atlas-test-"));
  const file = join(dir, "atlas.sqlite"),
    manifest = join(dir, "SHA256SUMS");
  async function edition(sql) {
    const db = init(file);
    try {
      db.exec("pragma journal_mode=delete;" + sql);
    } finally {
      db.close();
    }
    await writeFile(
      manifest,
      createHash("sha256")
        .update(await readFile(file))
        .digest("hex") + "  atlas.sqlite\n",
    );
  }
  try {
    await edition("");
    await assert.rejects(verifyEdition(dir), /Édition publique/);
    await edition(
      "create table campaign(id text);insert into meta values('status','Instantané public');",
    );
    assert.equal(await verifyEdition(dir), file);
    await writeFile(manifest, "");
    await assert.rejects(verifyEdition(dir), /Empreinte/);
    await edition("insert into protected_people values('Q123','test')");
    await assert.rejects(verifyEdition(dir), /Édition publique/);
    await writeFile(file + ".addresses.json", "{}");
    await assert.rejects(verifyEdition(dir), /non isolé/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
