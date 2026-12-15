import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { freemem, totalmem, setPriority, constants } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { cpu, overloaded } from "./collect.mjs";
import { comparisonLabel } from "./date.mjs";
import { track } from "./journal.mjs";

const ark = "http://data.bnf.fr/ark:/12148/cb";
const valid = /^[0-9]{8}[0-9bcdfghjkmnpqrstvwxz]$/;
const fields = ["birth", "death"];
const key = (r) =>
  r.person?.value?.match(
    /^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9]\d*)$/,
  )?.[1];
function index(ids, rows) {
  const people = new Map(),
    owners = new Map();
  for (const r of rows) {
    const id = key(r),
      code = r.bnf?.value,
      viaf = r.viaf?.value;
    if (!ids.includes(id) || !valid.test(code)) continue;
    if (!people.has(id)) people.set(id, new Map());
    const codes = people.get(id);
    if (!codes.has(code)) codes.set(code, new Set());
    if (/^\d+$/.test(viaf)) codes.get(code).add(viaf);
    if (!owners.has(code)) owners.set(code, id);
    if (owners.get(code) !== id) owners.set(code, null);
  }
  const viafOwners = new Map();
  for (const [id, codes] of people)
    for (const numbers of codes.values())
      for (const number of numbers) {
        if (!viafOwners.has(number)) viafOwners.set(number, id);
        else if (viafOwners.get(number) !== id) viafOwners.set(number, null);
      }
  const unique = new Map();
  for (const [code, id] of owners)
    if (
      id &&
      people.get(id).size === 1 &&
      people.get(id).get(code).size === 1 &&
      viafOwners.get([...people.get(id).get(code)][0]) === id
    )
      unique.set(code, { id, viafs: people.get(id).get(code) });
  return unique;
}
export function compare(ids, rows, notices) {
  const indexed = index(ids, rows),
    matches = new Map();
  for (const n of notices) {
    const code = n.subject?.value?.slice(ark.length, -6);
    const info = indexed.get(code);
    if (!info || n.subject.value !== ark + code + "#about") continue;
    const viaf = n.same?.value?.match(
      /^https?:\/\/viaf\.org\/viaf\/(\d+)$/,
    )?.[1];
    if (!info.viafs.has(viaf)) continue;
    if (!matches.has(info.id))
      matches.set(info.id, { code, viaf, dates: new Map() });
    for (const field of fields) {
      const d = n[field]?.value;
      if (
        !/^[1-9]\d{3}(-(?:0[1-9]|1[012])(-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(d)
      )
        continue;
      if (d.length === 10 && new Date(d).toISOString().slice(0, 10) !== d)
        continue;
      matches.get(info.id).dates.set(field + d, [field, d]);
    }
  }
  return matches;
}
async function query(service, query) {
  const url = new URL(service);
  url.search = new URLSearchParams({
    query,
    format:
      url.host === "data.bnf.fr" ? "application/sparql-results+json" : "json",
  });
  return fetchBindings(url);
}
export async function fetchBindings(url, request = fetch, pause = wait) {
  for (let attempt = 0; ; attempt++) {
    let r;
    try {
      r = await request(url, {
        headers: {
          "User-Agent":
            "Lignees/1.0 (https://github.com/Vaucanson-Maillardet/lignees)",
        },
        signal: AbortSignal.timeout(30000),
      });
      if (
        !r.ok ||
        r.headers.has("x-sparql-maxrows") ||
        r.headers.has("x-sql-state")
      ) {
        await r.body?.cancel();
        throw Error(
          url.host + " HTTP " + r.status + " · réponse refusée ou partielle",
        );
      }
      const data = await r.json();
      if (!Array.isArray(data.results?.bindings)) throw Error("Format inconnu");
      return data.results.bindings;
    } catch (error) {
      if (
        attempt >= 4 ||
        (r &&
          r.status >= 400 &&
          r.status < 500 &&
          ![408, 429].includes(r.status))
      )
        throw error;
      const hint = r?.headers.get("retry-after")?.trim() || "";
      const server = /^\d+$/.test(hint)
        ? Number(hint) * 1000
        : Date.parse(hint) - Date.now();
      const delay = Math.max(30000 * 2 ** attempt, server || 0);
      if (delay > 2147483647) throw error;
      console.warn(
        url.host,
        r?.status || "Réseau",
        "· nouvelle tentative dans",
        Math.ceil(delay / 1000),
        "s",
      );
      await pause(delay);
    }
  }
}
function notice(code, viaf, captured) {
  return {
    kind: "archive",
    label: "BnF · notice d’autorité",
    value: "BnF · VIAF " + viaf,
    source: "https://data.bnf.fr/ark:/12148/cb" + code,
    captured,
    rank: "normal",
  };
}
function storeFacts(db, id, facts, first) {
  if (first)
    db.exec(
      "INSERT INTO meta(key,value) VALUES ('extraSources','1') ON CONFLICT(key) DO UPDATE SET value=CAST(value AS INTEGER)+1",
    );
  db.prepare("UPDATE people SET facts=? WHERE id=?").run(
    JSON.stringify(facts),
    id,
  );
  db.prepare("INSERT INTO changes(id) VALUES (?)").run(id);
}
// Use only previous positive matches. Never infer a birth or death date.
export function recoverNotices(db) {
  db.exec("BEGIN IMMEDIATE");
  try {
    let added = 0;
    const rows = db
      .prepare(
        `select b.id,b.code,b.viaf,date(b.checked,'unixepoch') captured,p.facts
      from bnf_checked b join people p using(id)
      where b.code is not null and b.checked>0 and b.checked<=unixepoch()
      and not exists(select 1 from protected_people where id=b.id)
      and not exists(select 1 from review where id=b.id and reason='identity')
      and b.code in (select code from bnf_checked where code is not null group by code having count(*)=1)
      and b.viaf in (select viaf from bnf_checked where viaf is not null group by viaf having count(*)=1)
      and instr(p.facts,'data.bnf.fr/ark:/12148/cb')=0`,
      )
      .all();
    for (const { id, code, viaf, captured, facts } of rows) {
      if (!valid.test(code) || !/^\d+$/.test(viaf) || !captured) continue;
      storeFacts(
        db,
        id,
        [...JSON.parse(facts), notice(code, viaf, captured)],
        true,
      );
      added++;
    }
    db.exec("COMMIT");
    return added;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
export function batchCursor(db) {
  // Freeze the upper bound. New arrivals belong to the next pass.
  const end = db.prepare("select coalesce(max(rowid),0) n from people").get().n;
  const pending = db.prepare(
    "SELECT rowid,id FROM people WHERE rowid>? AND rowid<=? AND id NOT IN (SELECT id FROM protected_people UNION SELECT id FROM review WHERE reason='identity' UNION SELECT id FROM bnf_checked WHERE checked>unixepoch()-2592000) ORDER BY rowid LIMIT 40",
  );
  let after = 0;
  return () => {
    const rows = pending.all(after, end);
    if (rows.length) after = rows.at(-1).rowid;
    return rows.map((r) => r.id);
  };
}
export async function collectBatch(db, ids, request = query) {
  if (
    !ids.length ||
    ids.length > 40 ||
    ids.some((id) => !/^Q[1-9]\d*$/.test(id))
  )
    throw Error("Lot invalide");
  const eligible = db.prepare(
    "SELECT 1 FROM people WHERE id=$id AND NOT EXISTS(SELECT 1 FROM protected_people WHERE id=$id) AND NOT EXISTS(SELECT 1 FROM review WHERE id=$id AND reason='identity')",
  );
  ids = ids.filter((id) => eligible.get({ id }));
  if (!ids.length) return { checked: 0, matched: 0, added: 0 };
  const rows = await request(
    "https://query.wikidata.org/sparql",
    "SELECT ?person ?bnf ?viaf WHERE { VALUES ?person { " +
      ids.map((id) => "wd:" + id).join(" ") +
      " } ?person wdt:P268 ?bnf . OPTIONAL { ?person wdt:P214 ?viaf } }",
  );
  const codes = [...index(ids, rows).keys()];
  const notices = codes.length
    ? await request(
        "https://data.bnf.fr/sparql",
        "SELECT ?subject ?same ?birth ?death WHERE { VALUES ?subject { " +
          codes.map((c) => "<" + ark + c + "#about>").join(" ") +
          " } ?subject a <http://xmlns.com/foaf/0.1/Person> ; <http://www.w3.org/2002/07/owl#sameAs> ?same . FILTER(CONTAINS(str(?same),'viaf.org/viaf/')) OPTIONAL {?subject <http://vocab.org/bio/0.1/birth> ?birth} OPTIONAL {?subject <http://vocab.org/bio/0.1/death> ?death} }",
      )
    : [];
  const matches = compare(ids, rows, notices);
  db.exec("BEGIN IMMEDIATE");
  let added = 0;
  try {
    db.exec(
      "CREATE TABLE IF NOT EXISTS bnf_checked(id TEXT PRIMARY KEY,checked INTEGER,code TEXT,viaf TEXT)",
    );
    const get = db.prepare(
      "SELECT birth,death,facts FROM people WHERE id=$id AND NOT EXISTS(SELECT 1 FROM protected_people WHERE id=$id) AND NOT EXISTS(SELECT 1 FROM review WHERE id=$id AND reason='identity')",
    );
    const save = db.prepare(
      "INSERT OR REPLACE INTO bnf_checked VALUES(?,unixepoch(),?,?)",
    );
    for (const id of ids) {
      const row = get.get({ id }),
        match = matches.get(id);
      if (!row) continue;
      if (
        match &&
        db
          .prepare(
            "SELECT 1 FROM bnf_checked WHERE (code=? OR viaf=?) AND id<>?",
          )
          .get(match.code, match.viaf, id)
      )
        continue;
      save.run(id, match?.code ?? null, match?.viaf ?? null);
      if (!match) continue;
      const facts = JSON.parse(row.facts);
      const source = "https://data.bnf.fr/ark:/12148/cb" + match.code;
      const first = !facts.some((f) => f.source === source);
      const before = facts.length;
      for (const [field, date] of match.dates.values()) {
        const label = comparisonLabel(field, row[field], date, "BnF");
        if (
          !facts.some(
            (f) => f.source === source && f.label === label && f.date === date,
          )
        )
          facts.push({
            kind: "archive",
            label,
            date,
            value: date,
            source,
            captured: new Date().toISOString().slice(0, 10),
            rank: "normal",
          });
      }
      if (first && !match.dates.size)
        facts.push(
          notice(match.code, match.viaf, new Date().toISOString().slice(0, 10)),
        );
      if (facts.length === before) continue;
      storeFacts(db, id, facts, first);
      added++;
    }
    db.exec("COMMIT");
    return { checked: ids.length, matched: matches.size, added };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  async function main() {
    const file = process.argv[2];
    if (!file || !existsSync(file))
      throw Error("node live/bnf.mjs BASE [--all]");
    try {
      setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {}
    const db = new DatabaseSync(file);
    try {
      db.exec(
        "PRAGMA busy_timeout=10000;CREATE TABLE IF NOT EXISTS bnf_checked(id TEXT PRIMARY KEY,checked INTEGER,code TEXT,viaf TEXT)",
      );
      track(db, "agent:bnf");
      if (process.argv.includes("--notices")) {
        console.log("Notices récupérées", recoverNotices(db));
        return;
      }
      const pending = batchCursor(db);
      let last = cpu();
      do {
        await wait(1200);
        const now = cpu(),
          busy = 1 - (now[0] - last[0]) / Math.max(1, now[1] - last[1]);
        last = now;
        if (overloaded(busy, freemem(), totalmem())) {
          await wait(6000);
          continue;
        }
        const ids = pending();
        if (!ids.length) break;
        console.log(await collectBatch(db, ids));
        if (!process.argv.includes("--all")) break;
        await wait(14000);
      } while (true);
    } finally {
      db.close();
    }
  }
  await main();
}
