import { matchesGndRole } from "./quality.mjs";
import { comparisonLabel } from "./date.mjs";
import { cpu, overloaded } from "./collect.mjs";
import { freemem, totalmem, setPriority, constants } from "node:os";
import { track } from "./journal.mjs";
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

// Métadonnées GND (CC0), via https://lobid.org/usage-policy/.
// Une notice d'autorité est un recoupement, jamais une preuve d'état civil.
const valid = /^[0-9]{3,14}-?[0-9X]$/;
const roles = {
  hasParent: "parent",
  hasChild: "enfant",
  hasSpouse: "conjoint",
  hasSibling: "fratrie",
};
export function extract(record) {
  if (!record?.type?.includes("Person")) return null;
  const ids = new Set(
    record.sameAs
      ?.map(
        (x) =>
          x.id?.match(/^https?:\/\/www\.wikidata\.org\/entity\/(Q\d+)$/)?.[1],
      )
      .filter(Boolean),
  );
  if (ids.size !== 1) return null;
  const data = { id: [...ids][0], dates: [], relatives: [] };
  for (const [prop, field] of [
    ["dateOfBirth", "birth"],
    ["dateOfDeath", "death"],
  ]) {
    for (const date of record[prop] ?? [])
      if (
        typeof date === "string" &&
        /^-?\d{4}(?:-\d\d(?:-\d\d)?)?$/.test(date)
      )
        data.dates.push([field, date]);
  }
  for (const prop of Object.keys(roles)) {
    for (const ref of record[prop] ?? []) {
      const number = ref.id?.match(/^https?:\/\/d-nb\.info\/gnd\/(.+)$/)?.[1];
      if (valid.test(number)) data.relatives.push([prop, number]);
    }
  }
  return data;
}

export function prepare(db) {
  db.exec(
    "PRAGMA busy_timeout=10000; CREATE TABLE IF NOT EXISTS gnd_cache(number TEXT PRIMARY KEY,checked INTEGER,data TEXT)",
  );
}
const eligiblePerson =
  "SELECT 1 FROM people WHERE id=$id AND NOT EXISTS(SELECT 1 FROM protected_people WHERE id=$id) AND NOT EXISTS(SELECT 1 FROM review WHERE id=$id AND reason='identity')";
function indexPeople(db) {
  const byNumber = new Map(),
    byId = new Map();
  for (const { id, number } of db
    .prepare(
      `SELECT p.id,json_extract(j.value,'$.value') number FROM people p,json_each(p.facts) j WHERE json_extract(j.value,'$.kind')='gnd' and coalesce(json_extract(j.value,'$.rank'),'')!='deprecated'`,
    )
    .iterate()) {
    if (!valid.test(number)) continue;
    if (!byNumber.has(number)) byNumber.set(number, id);
    else if (byNumber.get(number) !== id) byNumber.set(number, null);
    if (!byId.has(id)) byId.set(id, number);
    else if (byId.get(id) !== number) byId.set(id, null);
  }
  // Count every owner before excluding protected identities: a shared
  // identifier must never become unique just because an owner is hidden.
  const allowed = db.prepare(eligiblePerson);
  for (const [n, id] of byNumber)
    if (!id || byId.get(id) !== n || !allowed.get({ id })) byNumber.delete(n);
  return byNumber;
}
export function reconcile(db) {
  const indexed = indexPeople(db);
  const allowed = db.prepare(eligiblePerson);
  const get = db.prepare("SELECT birth,death,facts FROM people WHERE id=?");
  const link = db.prepare(
    'SELECT a as "from",b as "to",kind FROM links WHERE (a=? AND b=?) OR (a=? AND b=?)',
  );
  const update = db.prepare("UPDATE people SET facts=? WHERE id=?");
  const signal = db.prepare("INSERT INTO changes(id) VALUES (?)");
  const records = new Map();
  for (const row of db
    .prepare("SELECT * FROM gnd_cache WHERE data IS NOT NULL")
    .iterate()) {
    const data = JSON.parse(row.data);
    if (indexed.get(row.number) === data.id)
      records.set(row.number, { ...data, checked: row.checked });
  }
  let changed = 0;
  for (const [number, { id, dates, relatives, checked }] of records) {
    const source = "https://lobid.org/gnd/" + number + ".json";
    const base = {
      kind: "archive",
      rank: "normal",
      source,
      captured: new Date(checked).toISOString().slice(0, 10),
    };
    const person = get.get(id);
    if (!person) continue;
    const additions = [
      { ...base, label: "GND · notice réciproque", value: number },
    ];
    for (const [field, date] of dates) {
      additions.push({
        ...base,
        label: comparisonLabel(field, person[field], date),
        value: date,
        date,
      });
    }
    for (const [prop, n] of relatives) {
      const other = records.get(n)?.id;
      if (
        other &&
        other !== id &&
        link.all(id, other, other, id).some((l) => matchesGndRole(l, id, prop))
      ) {
        additions.push({
          ...base,
          label: "GND · " + roles[prop] + " · mention",
          value: other + " (GND " + n + ")",
          property: prop,
        });
      }
    }
    const missing = (facts) =>
      additions.filter(
        (a) =>
          !facts.some(
            (f) =>
              f.source === source &&
              f.value === a.value &&
              (a.property ? a.property === f.property : f.label === a.label),
          ),
      );
    if (!missing(JSON.parse(person.facts)).length) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      if (!allowed.get({ id })) {
        db.exec("ROLLBACK");
        continue;
      }
      const facts = JSON.parse(get.get(id).facts);
      const extra = missing(facts).filter(
        (f) => !f.property || allowed.get({ id: f.value.split(" ")[0] }),
      );
      if (extra.length) {
        if (!facts.some((f) => f.source === source))
          db.exec(
            "INSERT INTO meta(key,value) VALUES ('extraSources','1') ON CONFLICT(key) DO UPDATE SET value=CAST(value AS INTEGER)+1",
          );
        update.run(JSON.stringify([...facts, ...extra]), id);
        signal.run(id);
        changed++;
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return changed;
}

async function retrieve(numbers) {
  const url = new URL("https://lobid.org/gnd/search");
  url.search = new URLSearchParams({
    q: "gndIdentifier:(" + numbers.map((n) => '"' + n + '"').join(" OR ") + ")",
    format: "json",
    size: 100,
  });
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetch(url, {
        headers: {
          "User-Agent":
            "Lignees/1.0 (https://github.com/Vaucanson-Maillardet/lignees)",
        },
        signal: AbortSignal.timeout(30000),
      });
      if (response.ok) {
        const data = await response.json();
        if (!Array.isArray(data.member) || data.totalItems > data.member.length)
          throw Error("Réponse incomplète");
        return data.member;
      }
      throw Error("lobid HTTP " + response.status);
    } catch (error) {
      if (attempt >= 4 || (response?.status < 500 && response.status !== 429))
        throw error;
      const retry = response?.headers.get("retry-after");
      await sleep(
        Math.max(
          10000 * 2 ** attempt,
          Number(retry) * 1000 || Date.parse(retry) - Date.now() || 0,
        ),
      );
    }
  }
}

export async function collect(db, watch = false, request = retrieve) {
  prepare(db);
  const cache = db.prepare("INSERT OR REPLACE INTO gnd_cache VALUES (?, ?, ?)");
  const allowed = db.prepare(eligiblePerson);
  const status = db.prepare("SELECT value FROM meta WHERE key='status'");
  let cursor = -1;
  while (true) {
    const done = /^(Terminé|Seuil|File parcourue)/.test(status.get()?.value);
    const end =
      db.prepare("SELECT max(rowid) AS last FROM people").get().last ?? 0;
    if (end !== cursor || done) {
      const pending = indexPeople(db);
      for (const { number } of db
        .prepare("SELECT number FROM gnd_cache WHERE checked>?")
        .iterate(Date.now() - 86400000))
        pending.delete(number);
      const numbers = [...pending.keys()];
      for (let i = 0; i < numbers.length; i += 20) {
        if (request === retrieve) {
          for (;;) {
            const a = cpu();
            await sleep(1000);
            const b = cpu();
            if (
              !overloaded(
                1 - (b[0] - a[0]) / Math.max(1, b[1] - a[1]),
                freemem(),
                totalmem(),
              )
            )
              break;
            await sleep(15000);
          }
        }
        const batch = numbers
          .slice(i, i + 20)
          .filter((n) => allowed.get({ id: pending.get(n) }));
        if (!batch.length) {
          if (i + 20 >= numbers.length) reconcile(db);
          continue;
        }
        const rows = await request(batch);
        db.exec("BEGIN IMMEDIATE");
        try {
          for (const n of batch) {
            if (!allowed.get({ id: pending.get(n) })) continue;
            const found = rows.filter((r) => r.gndIdentifier === n);
            const data = found.length === 1 ? extract(found[0]) : null;
            cache.run(
              n,
              Date.now(),
              data?.id === pending.get(n) ? JSON.stringify(data) : null,
            );
          }
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
        console.log(
          "GND",
          Math.min(i + 20, numbers.length),
          "/",
          numbers.length,
          "· fiches enrichies",
          i + 20 >= numbers.length || (i + 20) % 100 === 0
            ? reconcile(db)
            : "en attente",
        );
        if (request === retrieve && i + 20 < numbers.length) await sleep(15000);
      }
      if (!numbers.length) reconcile(db);
      cursor = end;
    }
    if (!watch || done) return;
    await sleep(60000);
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const path = process.argv[2];
  if (!path || !existsSync(path))
    throw Error("node live/gnd.mjs BASE_EXISTANTE [--watch]");
  try {
    setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {}
  const db = new DatabaseSync(path);
  try {
    track(db, "agent:gnd");
    await collect(db, process.argv.includes("--watch"));
  } finally {
    db.close();
  }
}
