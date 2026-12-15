import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Legacy collectors followed family properties before checking the human type.
// Never alter the top row: another process may be fetching that entity.
export function deferLegacy(db, apply = false) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const rows = db
      .prepare(
        `select seq,root,id,depth from frontier f
 where source='wikidata' and depth>0 and seq < (select max(seq) from frontier where source='wikidata')
 and not exists(select 1 from queue where id=f.id)
 and not exists(select 1 from visited where source=f.source and id=f.id)
 and not exists(select 1 from people where id=f.id)
 and not exists(select 1 from protected_people where id=f.id)
 and not exists(select 1 from review where id=f.id)
 and not exists(select 1 from edges where a=f.id or b=f.id)
 order by seq desc`,
      )
      .all()
      .filter((r) => /^Q[1-9]\d*$/.test(r.id));
    const distinct = new Set(rows.map((r) => r.id));
    if (apply && rows.length) {
      db.exec(
        "create table if not exists legacy_frontier(root text,id text,depth integer,position integer,at integer default(unixepoch()))",
      );
      const archive = db.prepare(
        "insert into legacy_frontier(root,id,depth,position) values(?,?,?,?)",
      );
      const remove = db.prepare(
        "delete from frontier where seq=? and source='wikidata'",
      );
      const enqueue = db.prepare("insert into queue(id,priority) values(?,9)");
      for (const r of rows) {
        archive.run(r.root, r.id, r.depth, r.seq);
        remove.run(r.seq);
      }
      const start = db
        .prepare("select coalesce(max(seq),0) n from queue_events")
        .get().n;
      for (const id of distinct) enqueue.run(id);
      db.prepare(
        "update queue_events set actor='system:legacy' where seq>? and actor is null and delta=1",
      ).run(start);
    }
    db.exec("COMMIT");
    return {
      positions: rows.length,
      references: distinct.size,
      applied: apply,
    };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [, , file, flag] = process.argv;
  if (!file || !existsSync(file) || (flag && flag !== "--apply"))
    throw Error("BASE [--apply]");
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000");
    console.log(deferLegacy(db, flag === "--apply"));
  } finally {
    db.close();
  }
}
