import test from "node:test";
import assert from "node:assert/strict";
import { init, plan, guardOrderedResume } from "../live/collect.mjs";
import { orderedPlan, familyGroups } from "../live/ordered.mjs";
test("Une campagne ordonnée ne redémarre jamais sur les mentions ou un autre plan", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  guardOrderedResume(db);
  const work = orderedPlan(db, "a", ["Q101", "Q102"]);
  db.prepare("insert into meta values('orderedSource',?)").run(work.source);
  assert.throws(() => guardOrderedResume(db), /--ordered/);
  assert.throws(
    () => guardOrderedResume(db, orderedPlan(db, "b", ["Q102", "Q101"])),
    /--ordered/,
  );
  guardOrderedResume(db, orderedPlan(db, "b", ["Q101", "Q102"], [["Q103"]]));
  assert.equal(db.prepare("select count(*) n from leases").get().n, 0);
});
test("La pile ordonnée épuise les branches avant de changer de racine et reprend après interruption", () => {
  const db = init(":memory:");
  const old = plan(db, "old");
  const saved = old.next();
  old.release();
  const roots = ["Q101", "Q102"];
  let work = orderedPlan(db, "first", roots);
  assert.equal(work.next().id, "Q101");
  assert.throws(() => old.next(), /réservée/);
  work.advance(work.next(), [["Q103"], ["Q104"], ["Q105"], ["Q106"], ["Q107"]]);
  const father = work.next();
  assert.equal(father.id, "Q103");
  work.advance(father, [["Q108"], [], ["Q101"]]);
  work.release();
  work = orderedPlan(db, "second", roots);
  for (const id of ["Q108", "Q104", "Q105", "Q106", "Q107", "Q102"]) {
    const next = work.next();
    assert.equal(next.id, id);
    assert.equal(next.root, id === "Q102" ? id : "Q101");
    work.advance(next, [["Q103"]]);
  }
  assert.equal(work.next(), null);
  work.release();
  assert.deepEqual(old.next(), saved);
  db.close();
});
test("Une entité non humaine ne relie pas deux familles par les déclarations de ses voisins", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  db.exec(`insert into edges values
    ('Q302','Q301','parent','father','source-1','{}'),
    ('Q302','Q303','parent','father','source-2','{}'),
    ('Q301','Q304','mention',null,'source-3','{}')`);
  const work = orderedPlan(db, "test", ["Q301", "Q305"]);
  work.advance(work.next());
  const next = work.next();
  assert.equal(next.id, "Q302");
  const family = familyGroups({
    claims: {
      P31: [{ mainsnak: { datavalue: { value: { id: "Q900" } } } }],
      P22: [{ mainsnak: { datavalue: { value: { id: "Q307" } } } }],
    },
  });
  assert.deepEqual(family, []);
  work.advance(next, family, true);
  assert.equal(work.next().id, "Q305");
  assert.equal(db.prepare("select count(*) n from edges").get().n, 3);
  assert.equal(
    db.prepare("select state from visited where id='Q302'").get().state,
    "review",
  );
});

test("Une fiche déjà importée conserve ses branches, y compris derrière une référence protégée", () => {
  const db = init(":memory:");
  db.exec(
    "insert into people(id,name,normalized,facts,source) values('Q101','Alpha','alpha','[]','test');insert into protected_people values('Q103','test');insert into edges values('Q103','Q101','parent','father','test','{}');insert into queue(id,state) values('Q103','done')",
  );
  const work = orderedPlan(db, "test", ["Q101", "Q102"]);
  const row = work.next();
  assert.equal(row.id, "Q103");
  const claim = (id) => ({ mainsnak: { datavalue: { value: { id } } } });
  work.advance(
    row,
    familyGroups({
      claims: {
        P31: [claim("Q5")],
        P22: [claim("Q109")],
        P25: [{ ...claim("Q110"), rank: "deprecated" }],
        P40: [claim("Q101")],
        P50: [claim("Q111")],
      },
    }),
  );
  assert.equal(work.next().id, "Q109");
  work.advance(work.next(), [], true);
  assert.equal(work.next().id, "Q102");
  assert.equal(
    db
      .prepare("select state from walks where source=? and root='Q101'")
      .get(work.source).state,
    "review",
  );
  db.close();
});
