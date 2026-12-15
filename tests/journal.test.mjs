import { contributors } from "../live/metrics.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { init } from "../live/collect.mjs";
import { track, undo } from "../live/journal.mjs";
test("Journal transactionnel et annulation ciblée avec conservation des preuves", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  track(db, "agent:test");
  const last = () =>
    db.prepare("select * from edit_log order by seq desc limit 1").get();
  db.exec(
    "insert into people(id,name,normalized,source,facts) values('A','A','a','test','[]'),('B','B','b','test','[]');insert into links values('A','B','parent',null,'source','[]')",
  );
  assert.equal(last().kind, "lien");
  assert.throws(() => undo(db, last().seq, "humain:test"), /corrections/);
  db.exec("begin;update people set death='1900' where id='A';rollback");
  assert.equal(last().kind, "lien");
  db.exec("update people set birth='1800' where id='A'");
  const first = last().seq;
  db.exec("update people set birth='1801' where id='A'");
  assert.throws(() => undo(db, first, "humain:test"), /récente/);
  const second = last().seq;
  undo(db, second, "humain:test");
  assert.equal(last().undo_of, second);
  assert.equal(last().actor, "humain:test");
  assert.equal(
    db.prepare("select birth from people where id='A'").get().birth,
    "1800",
  );
  undo(db, last().seq, "humain:test");
  assert.equal(
    db.prepare("select birth from people where id='A'").get().birth,
    "1801",
  );
  db.exec("update links set role='father',evidence='[{}]'");
  undo(db, last().seq, "agent:test");
  assert.equal(db.prepare("select role from links").get().role, null);
  assert.equal(db.prepare("select count(*) n from changes").get().n, 4);
  db.exec(
    "insert into meta values('extraSources','1');update people set facts=json_array(json_object('kind','archive','source','test')) where id='A'",
  );
  undo(db, last().seq, "agent:test");
  assert.equal(
    db.prepare("select value from meta where key='extraSources'").get().value,
    "0",
  );
  db.exec(
    "drop trigger edit_facts;update people set facts='[{}]' where id='A'",
  );
  assert.throws(() => undo(db, last().seq, "agent:test"), /différent/);
  assert.throws(() => track(db, "agent:invalide'"), /Auteur/);
});

test("Le bilan public sépare les agents et les humains sans exposer de pseudonyme", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  track(db, "agent:prive");
  db.exec(
    "insert into people(id,name,normalized,source,facts) values('A','A','a','test','[]');update people set death='1900'",
  );
  undo(db, 2, "humain:anonyme");
  const result = contributors(db, true);
  assert.equal(result.length, 2);
  assert.equal(result.find((c) => c.author === "Agents").cards, 1);
  assert.equal(result.find((c) => c.author === "Humains").undos, 1);
  assert.ok(!JSON.stringify(result).includes("prive"));
});
