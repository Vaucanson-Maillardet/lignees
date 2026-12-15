import { track } from "./journal.mjs";
import { DatabaseSync, backup } from "node:sqlite";
import { cleanDates } from "./french.mjs";
import { existsSync, readFileSync } from "node:fs";
const file = process.argv[2];
if (!file || !existsSync(file)) throw Error("Indiquer la base de travail");
const db = new DatabaseSync(file, { open: true });
try {
  if (!db.prepare("select 1 from people limit 1").get())
    throw Error("Base vide");
  await backup(db, file + ".avant-normalisation-" + Date.now());
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  db.exec("begin immediate");
  track(db, "agent:normalisation");
  const report = cleanDates(db);
  if (
    db.prepare("pragma integrity_check").get().integrity_check !== "ok" ||
    db.prepare("pragma foreign_key_check").get()
  )
    throw Error("Intégrité");
  db.exec("commit");
  console.log(report);
} finally {
  db.close();
}
