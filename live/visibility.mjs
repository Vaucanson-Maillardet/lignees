import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { initVisibility } from "./collect.mjs";

export const privatePlace = (f) =>
  ["P551", "P937"].includes(f.property) ||
  ["residence", "workPlace"].includes(f.kind);

// Recover only dated claims tied to this person and this exact source revision.
// Never treat a calculated display year or the absence of an article as evidence.
export function historicBasis({ id, source }, facts) {
  if (
    !/^Q[1-9]\d*$/.test(id) ||
    !/^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=[1-9]\d*$/.test(
      source,
    )
  )
    return null;
  let birth = null;
  for (const f of facts) {
    if (
      !["P569", "P570"].includes(f.property) ||
      !["normal", "preferred"].includes(f.rank) ||
      !f.source?.startsWith(source + "#") ||
      f.source
        .slice(source.length + 1, source.length + 1 + id.length)
        .toUpperCase() !== id ||
      !/^\$[a-z0-9_-]+$/i.test(f.source.slice(source.length + 1 + id.length))
    )
      continue;
    const date = f.time?.time?.match(/^([+-]\d+)-\d\d-\d\dT00:00:00Z$/);
    if (
      !date ||
      !Number(date[1]) ||
      Number(date[1]) > new Date().getUTCFullYear()
    )
      continue;
    if (f.kind === "death" && f.property === "P570") return "P570";
    if (
      f.kind === "birth" &&
      f.property === "P569" &&
      f.time.precision >= 9 &&
      Number(date[1]) < new Date().getUTCFullYear() - 130
    )
      birth = "P569";
  }
  return birth;
}
export function recover(db, apply = false) {
  if (db.prepare("select 1 from sqlite_master where name='campaign'").get())
    throw Error("Base de collecte locale requise");
  const exists = db
    .prepare("select 1 from sqlite_master where name='visibility_proofs'")
    .get();
  const batch =
    db.prepare(`select rowid as seq,id,source,facts from people where rowid>? and exists(select 1 from queue q where q.id=people.id and q.state='done')
 and id not in(select id from protected_people union select id from review where reason='identity')
 ${exists ? "and id not in(select id from visibility_proofs)" : ""} order by rowid limit 100`);
  const result = { examined: 0, historical: 0, unresolved: 0, inserted: 0 };
  if (apply) initVisibility(db);
  const insert =
    apply &&
    db.prepare(`insert or ignore into visibility_proofs(id,source,basis)
 select id,source,? from people where id=? and source=? and facts=?
 and id not in(select id from protected_people union select id from review where reason='identity')`);
  let after = 0;
  while (true) {
    const rows = batch.all(after);
    if (!rows.length) break;
    const proofs = [];
    for (const p of rows) {
      after = p.seq;
      result.examined++;
      const basis = historicBasis(p, JSON.parse(p.facts));
      if (basis) {
        proofs.push([basis, p.id, p.source, p.facts]);
        result.historical++;
      } else result.unresolved++;
    }
    if (!apply || !proofs.length) continue;
    db.exec("begin immediate");
    try {
      for (const proof of proofs)
        result.inserted += Number(insert.run(...proof).changes);
      db.exec("commit");
    } catch (e) {
      db.exec("rollback");
      throw e;
    }
  }
  return result;
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [, , file, flag] = process.argv;
  if (!file || !existsSync(file) || (flag && flag !== "--apply"))
    throw Error("node live/visibility.mjs BASE_LOCALE [--apply]");
  const db = new DatabaseSync(file, { readOnly: !flag });
  try {
    db.exec("pragma busy_timeout=5000");
    console.log(recover(db, !!flag));
  } finally {
    db.close();
  }
}
