import { DatabaseSync, backup } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";
import { rename, copyFile, readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { constants, freemem, setPriority, totalmem } from "node:os";
import { existsSync, statfsSync } from "node:fs";
import { orderedPlan } from "./ordered.mjs";
import { pathToFileURL } from "node:url";
import { cpu, pauseReason, plan } from "./collect.mjs";
import { lotPlan } from "./campaign.mjs";
import { publicGoal } from "./eligibility.mjs";

function probe(file, route) {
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
    const source = copy
      .prepare("select value from meta where key='orderedSource'")
      .get()?.value;
    if (source && !route)
      throw Error("Plan ordonné requis pour vérifier la reprise");
    const work = route
      ? orderedPlan(copy, "snapshot", route.roots, route.later)
      : plan(copy);
    if (route && (!source || work.source !== source))
      throw Error("Plan différent de la campagne active");
    if (
      copy
        .prepare(
          "select 1 from frontier f left join walks w using(source,root) where f.source=? and w.state is not 'active' limit 1",
        )
        .get(source ?? "wikidata")
    )
      throw Error("Branche de reprise incohérente");
    // Skip already completed entries exactly as the collector does, without
    // contacting any source. All changes, including the lease, are rolled back.
    let task;
    do {
      task = work.next();
    } while (task === false);
    if (
      !route &&
      !task &&
      copy.prepare("select 1 from queue where state='pending' limit 1").get()
    )
      throw Error("Pistes en attente inaccessibles");
    return {
      mode: route ? "ordered" : "tree",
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
function checkResume(file, route) {
  const first = probe(file, route);
  if (JSON.stringify(first) !== JSON.stringify(probe(file, route)))
    throw Error("Reprise non reproductible");
  return first.mode === "campaign"
    ? { mode: first.mode, lots: first.tasks.length }
    : { mode: first.mode, pending: !!first.task, depth: first.task?.[2] };
}
export async function saveSnapshot(db, file, report = () => {}, planFile) {
  const raw = planFile ? await readFile(planFile, "utf8") : null;
  const route = planFile ? JSON.parse(raw) : undefined;
  if (planFile && !Array.isArray(route?.roots)) throw Error("Plan invalide");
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
  const result = checkResume(file + ".partial", route);
  if (route) {
    const target = file + "." + basename(planFile);
    await writeFile(target, raw, { flag: "wx" });
    if ((await readFile(target, "utf8")) !== raw)
      throw Error("Copie du plan incohérente");
  }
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
  const ordered = process.argv.indexOf("--ordered");
  const planFile =
    ordered >= 0 ? await outside(process.argv[ordered + 1]) : undefined;
  if (watch) {
    try {
      setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {}
  }
  const verified = process.argv.includes("--public-goal")
    ? publicGoal(db)
    : null;
  let last = -1,
    lastSaved = 0;
  try {
    do {
      const count = db.prepare("select count(*) n from people").get().n;
      const finished = planFile
        ? !db
            .prepare(
              "select 1 from leases where source='wikidata' and expires>unixepoch()",
            )
            .get()
        : verified
          ? verified()
          : count >= 10000;
      if (watch && planFile && (finished || existsSync(planFile + ".pause")))
        break;
      if (
        last === -1 ||
        finished ||
        (planFile && count !== last && Date.now() - lastSaved >= 3600000) ||
        Math.floor(count / 500) > Math.floor(last / 500)
      ) {
        if (watch && planFile) {
          const a = cpu();
          await wait(1000);
          const b = cpu();
          if (existsSync(planFile + ".pause")) break;
          const disk = statfsSync(path);
          const need =
            db.prepare("pragma page_count").get().page_count *
            db.prepare("pragma page_size").get().page_size;
          if (
            disk.bavail * disk.bsize < need + 2 ** 31 ||
            pauseReason(
              1 - (b[0] - a[0]) / Math.max(1, b[1] - a[1]),
              freemem() - 96 * 1024 ** 2,
              totalmem(),
            )
          ) {
            await wait(15000);
            continue;
          }
        }
        const file = path + ".snapshot-" + Date.now();
        last = await saveSnapshot(
          db,
          file,
          (result) => console.log("Reprise vérifiée", result),
          planFile,
        );
        console.log(last, db.prepare("select count(*) n from queue").get().n);
        lastSaved = Date.now();
        try {
          await copyFile(path + ".addresses.json", file + ".addresses.json");
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
        }
      }
      if (!watch || finished) break;
      await wait(15000);
    } while (true);
  } finally {
    db.close();
  }
}
