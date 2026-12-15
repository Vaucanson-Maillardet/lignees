import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { freemem, totalmem, setPriority, constants } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import {
  cpu,
  overloaded,
  visibilityProof,
  initVisibility,
  retryDelay,
} from "./collect.mjs";
import { traversal } from "./traversal.mjs";
import { privatePlace } from "./visibility.mjs";

export function pendingVisibility(db) {
  if (db.prepare("select 1 from sqlite_master where name='campaign'").get())
    throw Error("Base de collecte locale requise");
  initVisibility(db);
  return db
    .prepare(
      `select p.id,p.source from people p join queue q using(id) where q.state='done'
 and p.id not in(select id from visibility_proofs union select id from protected_people union select id from review where reason='identity')
 order by p.rowid`,
    )
    .all()
    .filter(
      (p) =>
        /^Q[1-9]\d*$/.test(p.id) &&
        /^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=[1-9]\d*$/.test(
          p.source,
        ),
    );
}

// No change to public facts, identities, or traversal status. A newer revision
// may refer to a different person. Keep every unresolved case for review.
export function recordVisibility(db, batch, entities) {
  const read =
    db.prepare(`select facts from people join queue using(id) where id=? and source=? and state='done'
 and id not in(select id from protected_people union select id from review where reason='identity')`);
  const write = db.prepare(
    "insert or ignore into visibility_proofs(id,source,basis) values(?,?,?)",
  );
  let recorded = 0;
  db.exec("begin immediate");
  try {
    for (const { id, source } of batch) {
      const e = entities[id];
      if (
        e?.id !== id ||
        !Number.isSafeInteger(e.lastrevid) ||
        source !== "https://www.wikidata.org/w/index.php?oldid=" + e.lastrevid
      )
        continue;
      const basis = visibilityProof(e);
      if (!basis) continue;
      const row = read.get(id, source);
      if (
        !row ||
        (basis.startsWith("https:") && JSON.parse(row.facts).some(privatePlace))
      )
        continue;
      recorded += Number(write.run(id, source, basis).changes);
    }
    db.exec("commit");
    return recorded;
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
async function request(ids) {
  const query = new URLSearchParams({
    action: "wbgetentities",
    format: "json",
    props: "info|claims|sitelinks|sitelinks/urls",
    ids: ids.join("|"),
    maxlag: 5,
  });
  const r = await fetch("https://www.wikidata.org/w/api.php?" + query, {
    headers: {
      "User-Agent":
        "Lignees/0.1 (https://github.com/Vaucanson-Maillardet/lignees)",
    },
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok)
    throw Object.assign(Error("Wikidata " + r.status), {
      delay: retryDelay(r.headers.get("retry-after")),
    });
  const data = await r.json();
  if (!data.entities) throw Error(data.error?.code || "Réponse incomplète");
  return data.entities;
}
export async function auditVisibility(db, fetchBatch = request, pause = wait) {
  const todo = pendingVisibility(db);
  const lease = traversal(db, "wikidata", randomUUID());
  let last = cpu(),
    done = 0,
    recorded = 0,
    delay = 12000,
    errors = 0;
  try {
    while (done < todo.length) {
      lease.reserve();
      await pause(Math.min(delay, 60000));
      if (delay > 60000) {
        delay -= 60000;
        continue;
      }
      const now = cpu(),
        busy = 1 - (now[0] - last[0]) / Math.max(1, now[1] - last[1]);
      last = now;
      if (fetchBatch === request && overloaded(busy, freemem(), totalmem())) {
        delay = 15000;
        continue;
      }
      lease.reserve();
      const batch = todo.slice(done, done + 10);
      let entities;
      try {
        entities = await fetchBatch(batch.map((p) => p.id));
      } catch (e) {
        if (++errors >= 4) throw e;
        delay = Math.max(e.delay || 0, 15000 * 2 ** errors);
        continue;
      }
      lease.reserve();
      recorded += recordVisibility(db, batch, entities);
      done += batch.length;
      delay = 12000;
      errors = 0;
    }
    return { checked: done, recorded, review: done - recorded };
  } finally {
    lease.release();
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const file = process.argv[2];
  if (!file || !existsSync(file))
    throw Error("node live/recheck.mjs BASE_LOCALE");
  try {
    setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {}
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=5000");
    console.log(await auditVisibility(db));
  } finally {
    db.close();
  }
}
