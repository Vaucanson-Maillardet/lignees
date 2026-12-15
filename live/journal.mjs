import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Connection-local triggers never follow an export into the public reader.
export function track(db, actor) {
  if (!/^(?:agent|humain):[a-zA-Z0-9_-]{1,39}$/.test(actor))
    throw Error("Auteur invalide");
  db.exec(`
 CREATE TABLE IF NOT EXISTS edit_log(
 seq INTEGER PRIMARY KEY, at INTEGER DEFAULT(unixepoch()),actor TEXT NOT NULL,
 kind TEXT NOT NULL,id TEXT NOT NULL,other TEXT,relation TEXT,
 before_value TEXT,after_value TEXT,undo_of INTEGER UNIQUE);
 CREATE INDEX IF NOT EXISTS edit_target ON edit_log(id,seq);
 CREATE TEMP TRIGGER IF NOT EXISTS new_card AFTER INSERT ON main.people BEGIN
 INSERT INTO edit_log(actor,kind,id) VALUES('${actor}','fiche',NEW.id); END;
 CREATE TEMP TRIGGER IF NOT EXISTS new_link AFTER INSERT ON main.links BEGIN
 INSERT INTO edit_log(actor,kind,id,other,relation) VALUES('${actor}','lien',NEW.a,NEW.b,NEW.kind); END;
 CREATE TEMP TRIGGER IF NOT EXISTS edit_dates AFTER UPDATE OF birth,death ON main.people
 WHEN OLD.birth IS NOT NEW.birth OR OLD.death IS NOT NEW.death BEGIN
 INSERT INTO edit_log(actor,kind,id,before_value,after_value) VALUES('${actor}','dates',NEW.id,json_array(OLD.birth,OLD.death),json_array(NEW.birth,NEW.death)); END;
 CREATE TEMP TRIGGER IF NOT EXISTS edit_facts AFTER UPDATE OF facts ON main.people WHEN OLD.facts IS NOT NEW.facts BEGIN
 INSERT INTO edit_log(actor,kind,id,before_value,after_value) VALUES('${actor}','faits',NEW.id,OLD.facts,NEW.facts); END;
 CREATE TEMP TRIGGER IF NOT EXISTS edit_link AFTER UPDATE OF role,source,evidence ON main.links
 WHEN OLD.role IS NOT NEW.role OR OLD.source IS NOT NEW.source OR OLD.evidence IS NOT NEW.evidence BEGIN
 INSERT INTO edit_log(actor,kind,id,other,relation,before_value,after_value)
 VALUES('${actor}','preuves',NEW.a,NEW.b,NEW.kind,json_array(OLD.role,OLD.source,OLD.evidence),json_array(NEW.role,NEW.source,NEW.evidence)); END;
 `);
}
export function undo(db, seq, actor) {
  if (!Number.isSafeInteger(seq) || seq < 1) throw Error("Révision invalide");
  db.exec("BEGIN IMMEDIATE");
  try {
    track(db, actor);
    const r = db.prepare("select * from edit_log where seq=?").get(seq);
    if (!r?.before_value)
      throw Error("Seules les corrections sont réversibles");
    if (
      db
        .prepare(
          "select 1 from edit_log where seq>? and kind=? and id=? and other is ? and relation is ?",
        )
        .get(seq, r.kind, r.id, r.other, r.relation)
    )
      throw Error("Correction plus récente");
    const before = JSON.parse(r.before_value);
    let result;
    if (r.kind === "dates")
      result = db
        .prepare(
          "update people set birth=?,death=? where id=? and json_array(birth,death)=?",
        )
        .run(...before, r.id, r.after_value);
    else if (r.kind === "preuves")
      result = db
        .prepare(
          "update links set role=?,source=?,evidence=? where a=? and b=? and kind=? and json_array(role,source,evidence)=?",
        )
        .run(...before, r.id, r.other, r.relation, r.after_value);
    else if (r.kind === "faits") {
      result = db
        .prepare("update people set facts=? where id=? and facts=?")
        .run(r.before_value, r.id, r.after_value);
      const sources = (items) =>
        new Set(items.filter((f) => f.kind === "archive").map((f) => f.source))
          .size;
      db.prepare(
        "update meta set value=max(0,cast(value as integer)+?) where key='extraSources'",
      ).run(sources(before) - sources(JSON.parse(r.after_value)));
    }
    if (result?.changes !== 1) throw Error("État différent de la révision");
    const rev = db.prepare("select max(seq) n from edit_log").get().n;
    if (rev <= seq) throw Error("Échec du journal");
    db.prepare("update edit_log set undo_of=?,actor=? where seq=?").run(
      seq,
      actor,
      rev,
    );
    for (const id of [r.id, r.other].filter(Boolean))
      db.prepare("insert into changes(id) values(?)").run(id);
    db.exec("COMMIT");
    return rev;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [file, op, seq, actor] = process.argv.slice(2);
  if (!file || !existsSync(file) || !["list", "undo", "stats"].includes(op))
    throw Error("BASE list | stats | undo NUMÉRO AUTEUR");
  const db = new DatabaseSync(file, { readOnly: op !== "undo" });
  try {
    if (op === "undo") console.log("Révision", undo(db, Number(seq), actor));
    else if (op === "list")
      console.table(
        db
          .prepare(
            "select seq,datetime(at,'unixepoch') utc,actor,kind,id,other,relation,undo_of from edit_log order by seq desc limit 50",
          )
          .all(),
      );
    else
      console.table(
        db
          .prepare(
            "select actor,kind,count(*) total,count(undo_of) retours,datetime(max(at),'unixepoch') dernier_utc from edit_log group by actor,kind order by max(seq) desc",
          )
          .all(),
      );
  } finally {
    db.close();
  }
}
