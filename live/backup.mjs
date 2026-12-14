import { DatabaseSync, backup } from "node:sqlite";
import { outside } from "../scripts/build.mjs";
import { setTimeout as wait } from "node:timers/promises";
import { rename, copyFile } from "node:fs/promises";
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
      await backup(db, file + ".partial", { rate: 512 });
      const copy = new DatabaseSync(file + ".partial", { readOnly: true });
      try {
        if (
          copy.prepare("pragma integrity_check").get().integrity_check !==
            "ok" ||
          copy.prepare("pragma foreign_key_check").get()
        )
          throw Error("Sauvegarde incohérente");
        last = copy.prepare("select count(*) n from people").get().n;
        console.log(last, copy.prepare("select count(*) n from queue").get().n);
      } finally {
        copy.close();
      }
      await rename(file + ".partial", file);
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
