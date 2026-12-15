import { DatabaseSync, backup } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";
import { rename, copyFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
export async function saveSnapshot(db, file) {
  await backup(db, file + ".partial", { rate: 512 });
  const copy = new DatabaseSync(file + ".partial");
  let last;
  try {
    // Process leases belong only to the original database. Keep the
    // traversal stack and all durable campaign assignments intact.
    copy.exec("PRAGMA journal_mode=DELETE");
    if (
      copy
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type='table' AND name='leases'",
        )
        .get()
    )
      copy.exec("DELETE FROM leases");
    if (
      copy.prepare("pragma integrity_check").get().integrity_check !== "ok" ||
      copy.prepare("pragma foreign_key_check").get()
    )
      throw Error("Sauvegarde incohérente");
    last = copy.prepare("select count(*) n from people").get().n;
  } finally {
    copy.close();
  }
  await rename(file + ".partial", file);

  return last;
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const { outside } = await import("../scripts/build.mjs");
  const path = await outside(process.argv[2]);
  const db = new DatabaseSync(path, { readOnly: true });
  const watch = process.argv.includes("--watch");
  let last = -1;
  try {
    do {
      const count = db.prepare("select count(*) n from people").get().n;
      if (
        last === -1 ||
        count >= 10000 ||
        Math.floor(count / 500) > Math.floor(last / 500)
      ) {
        const file = path + ".snapshot-" + Date.now();
        last = await saveSnapshot(db, file);
        console.log(last, db.prepare("select count(*) n from queue").get().n);
        try {
          await copyFile(path + ".addresses.json", file + ".addresses.json");
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
        }
      }
      if (!watch || last >= 10000) break;
      await wait(15000);
    } while (true);
  } finally {
    db.close();
  }
}
