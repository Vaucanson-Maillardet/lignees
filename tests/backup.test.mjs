import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init, plan } from "../live/collect.mjs";
import { saveSnapshot } from "../live/backup.mjs";

test("Une sauvegarde reprend la branche en cours sans copier le verrou du processus", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lignees-backup-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const live = init(join(dir, "active.sqlite"));
  const file = join(dir, "backup.sqlite");
  try {
    const a = plan(live, "initial");
    const task = a.next();
    a.advance(task, ["Q42"]);
    const next = a.next();
    await saveSnapshot(live, file);
    assert.throws(() => plan(live, "autre").next(), /réservée/);
    const restored = init(file);
    try {
      const b = plan(restored, "restauration");
      assert.deepEqual(b.next(), next);
      assert.throws(() => plan(restored, "autre").next(), /réservée/);
      assert.equal(
        restored.prepare("select count(*) n from visited").get().n,
        1,
      );
    } finally {
      restored.close();
    }
  } finally {
    live.close();
  }
});

test("Le contrôle de reprise conserve la pile, y compris les entrées déjà traitées", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lignees-probe-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = init(":memory:");
  t.after(() => db.close());
  const work = plan(db, "test");
  const current = work.next();
  work.advance(current, ["Q12", "Q13"]);
  db.exec("insert into queue(id,state) values('Q12','done'),('Q13','pending')");
  const file = join(dir, "resume.sqlite");
  let report;
  await saveSnapshot(db, file, (r) => (report = r));
  assert.deepEqual(report, { mode: "tree", pending: true, depth: 1 });
  const restored = init(file);
  try {
    assert.equal(restored.prepare("select count(*) n from leases").get().n, 0);
    assert.deepEqual(
      restored
        .prepare("select id from frontier order by seq")
        .all()
        .map((r) => r.id),
      ["Q13", "Q12"],
    );
    assert.equal(plan(restored).next().id, "Q13");
    assert.equal(work.next().id, "Q13");
  } finally {
    restored.close();
  }
});
test("Une pile orpheline ne valide pas une sauvegarde de reprise", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lignees-orphan-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = init(":memory:");
  t.after(() => db.close());
  plan(db).next();
  db.exec("delete from walks");
  await assert.rejects(
    saveSnapshot(db, join(dir, "invalid.sqlite")),
    /Branche de reprise/,
  );
});
test("Reprise des lots actifs sans créer de nouvelle exploration", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lignees-lots-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = init(":memory:");
  t.after(() => db.close());
  db.exec(
    "create table campaign(id text,lot integer,position integer);insert into queue(id,state) values('Q12','done'),('Q13','pending');insert into campaign values('Q12',1,1),('Q13',2,2)",
  );
  let report;
  await saveSnapshot(db, join(dir, "lots.sqlite"), (r) => (report = r));
  assert.deepEqual(report, { mode: "campaign", lots: 1 });
});

test("Une collecte concurrente avance sans changer le contenu de la copie en cours", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lignees-wal-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const active = join(dir, "active.sqlite"),
    target = join(dir, "copy.sqlite");
  const writer = init(active);
  const { DatabaseSync } = await import("node:sqlite");
  const reader = new DatabaseSync(active, { readOnly: true });
  try {
    writer.exec(
      "CREATE TABLE payload(body blob);INSERT INTO payload VALUES(zeroblob(5242880))",
    );
    const insert = writer.prepare(
      "insert into people(id,name,normalized,source,facts) values(?, 'Exemple','exemple','source','[]')",
    );
    insert.run("first");
    const saving = saveSnapshot(reader, target);
    insert.run("second");
    assert.equal(await saving, 1);
    assert.equal(reader.prepare("select count(*) n from people").get().n, 2);
    const copy = new DatabaseSync(target, { readOnly: true });
    try {
      assert.deepEqual(
        copy
          .prepare("select id from people")
          .all()
          .map((row) => row.id),
        ["first"],
      );
    } finally {
      copy.close();
    }
  } finally {
    reader.close();
    writer.close();
  }
});
