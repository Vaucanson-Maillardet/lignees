import { DatabaseSync, backup } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";
import { rename, copyFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { plan } from "./collect.mjs";
import { lotPlan } from "./campaign.mjs";

function probe(file) {
  const copy = new DatabaseSync(file);
  try {
    copy.exec("BEGIN IMMEDIATE");
    const has = (table) =>
      !!copy
        .prepare("select 1 from sqlite_master where type='table' and name=?")
        .get(table);
    if (has("leases") && copy.prepare("select 1 from leases limit 1").get())
      throw Error("Réservation temporaire dans la sauvegarde");
    if (has("campaign")) {
      const tasks = [];
      for (const { lot } of copy
        .prepare("select distinct lot from campaign order by lot")
        .iterate()) {
        const next = lotPlan(copy, lot).next();
        if (next) tasks.push([lot, next.id]);
      }
      return { mode: "campaign", tasks };
    }
    const work = plan(copy);
    if (
      copy
        .prepare(
          "select 1 from frontier f left join walks w using(source,root) where f.source='wikidata' and w.state is not 'active' limit 1",
        )
        .get()
    )
      throw Error("Branche de reprise incohérente");
    // Skip already completed entries exactly as the collector does, without
    // contacting any source. All changes, including the lease, are rolled back.
    let task;
    do {
      task = work.next();
    } while (task === false);
    if (
      !task &&
      copy.prepare("select 1 from queue where state='pending' limit 1").get()
    )
      throw Error("Pistes en attente inaccessibles");
    return {
      mode: "tree",
      task: task && [task.root, task.id, task.depth, task.seq],
    };
  } finally {
    try {
      if (copy.isTransaction) copy.exec("ROLLBACK");
    } finally {
      copy.close();
    }
  }
}
function checkResume(file) {
  const first = probe(file);
  if (JSON.stringify(first) !== JSON.stringify(probe(file)))
    throw Error("Reprise non reproductible");
  return first.mode === "campaign"
    ? { mode: first.mode, lots: first.tasks.length }
    : { mode: first.mode, pending: !!first.task, depth: first.task?.[2] };
}
export async function saveSnapshot(db, file, report = () => {}) {
  // Pin a WAL read snapshot before the first asynchronous step. Without it
  // SQLite can restart the copy on every commit by the running collector.
  db.exec("SAVEPOINT snapshot_read");
  try {
    db.prepare("SELECT 1 FROM people LIMIT 1").get();
    await backup(db, file + ".partial", { rate: 512 });
  } finally {
    db.exec("RELEASE snapshot_read");
  }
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
  const result = checkResume(file + ".partial");
  await rename(file + ".partial", file);
  report(result);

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
        last = await saveSnapshot(db, file, (result) =>
          console.log("Reprise vérifiée", result),
        );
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
