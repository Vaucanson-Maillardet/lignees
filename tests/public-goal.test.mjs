import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { init, initVisibility } from "../live/collect.mjs";
import { publicCount, publicGoal } from "../live/eligibility.mjs";
import { snapshot } from "../live/publish.mjs";

test("La collecte compte les mêmes justificatifs que la projection publique", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lignees-goal-"));
  const file = join(dir, "test.sqlite");
  const db = init(file),
    second = new DatabaseSync(file),
    out = init(":memory:");
  t.after(() => {
    second.close();
    db.close();
    out.close();
    rmSync(dir, { recursive: true, force: true });
  });
  initVisibility(db);
  const reached = publicGoal(db, 2);
  db.exec(`create table frontier(source,id,seq);
    insert into people(id,name,normalized,source,facts)
    select 'Q'||value,'Test'||value,'test'||value,'https://www.wikidata.org/w/index.php?oldid='||value,'[]' from json_each('[1,2,3,4,5,6]');
    insert into visibility_proofs(id,source,basis) select id,source,'P570' from people where id!='Q6';
    insert into protected_people values('Q1','test');
    insert into review values('Q2','identity','test');
    update visibility_proofs set basis='inconnu' where id='Q3';
    update visibility_proofs set source='ancienne' where id='Q4';`);
  assert.equal(reached(), false);
  assert.equal(publicCount(db), 1);
  second.exec(
    "insert into visibility_proofs(id,source,basis) select id,source,'P569' from people where id='Q6'",
  );
  assert.equal(reached(), true);
  assert.equal(snapshot(db, out).people, publicCount(db));
  db.exec("delete from visibility_proofs where id='Q6'");
  assert.equal(reached(), false);
  assert.throws(() => publicGoal(out), /locale/);
});

test("Dix mille fiches locales ne suffisent pas si une preuve manque", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  const reached = publicGoal(db);
  db.exec(`with recursive seq(n) as (values(1) union all select n+1 from seq where n<10000)
    insert into people(id,name,normalized,source,facts)
    select 'Q'||n,'Test'||n,'test'||n,'https://www.wikidata.org/w/index.php?oldid='||n,'[]' from seq;
    insert into visibility_proofs(id,source,basis) select id,source,'P570' from people where id!='Q1';`);
  assert.equal(reached(), false);
  db.exec(
    "insert into visibility_proofs(id,source,basis) select id,source,'P569' from people where id='Q1'",
  );
  assert.equal(reached(), true);
  assert.equal(reached(), true);
});
