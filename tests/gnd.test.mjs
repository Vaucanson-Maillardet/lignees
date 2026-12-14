import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { extract, prepare, collect, reconcile } from "../live/gnd.mjs";

const record = (id) => ({
  type: ["Person"],
  sameAs: [{ id: "http://www.wikidata.org/entity/" + id }],
});
function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../live/schema.sql", import.meta.url), "utf8"));
  prepare(db);
  const insert = db.prepare(
    "INSERT INTO people(id,name,normalized,birth,death,source,facts) VALUES(?,'','','1799','1810','',?)",
  );
  const add = (id, value) =>
    insert.run(id, JSON.stringify([{ kind: "gnd", value }]));
  add("Q90000000001", "90000000001");
  add("Q90000000002", "90000000002");
  const save = (n, item) =>
    db
      .prepare("INSERT OR REPLACE INTO gnd_cache VALUES (?,?,?)")
      .run(n, Date.now(), JSON.stringify(extract(item)));
  save("90000000001", {
    ...record("Q90000000001"),
    dateOfBirth: ["1799-02"],
    dateOfDeath: ["1809", "1810"],
    hasParent: [{ id: "https://d-nb.info/gnd/90000000002" }],
  });
  save("90000000002", record("Q90000000002"));
  const facts = () =>
    JSON.parse(
      db.prepare("SELECT facts FROM people WHERE id='Q90000000001'").get()
        .facts,
    );
  return { db, add, save, facts };
}
test("GND ignore les collectivités et correspondances ambiguës", () => {
  assert.equal(extract({ type: ["Place"] }), null);
  const a = record("Q90000000001");
  a.sameAs.push(...record("Q90000000002").sameAs);
  assert.equal(extract(a), null);
});
test("GND préserve les précisions, divergences, sources et mises à jour successives", async (t) => {
  const { db, facts } = fixture(t);
  assert.equal(reconcile(db), 2);
  assert.equal(facts()[0].kind, "gnd");
  assert.ok(
    facts().some((f) => f.date === "1799-02" && f.label.endsWith("compatible")),
  );
  assert.ok(
    facts().some((f) => f.date === "1809" && f.label.endsWith("divergence")),
  );
  assert.ok(
    facts().some((f) => f.date === "1810" && f.label.endsWith("concordance")),
  );
  assert.ok(!facts().some((f) => f.property));
  db.exec(
    "INSERT INTO links(a,b,kind,source,evidence) VALUES ('Q90000000001','Q90000000002','parent','','')",
  );
  assert.equal(reconcile(db), 0);
  db.exec("UPDATE links SET a=b,b=a");
  assert.equal(reconcile(db), 1);
  assert.equal(
    facts().find((f) => f.property === "hasParent").source,
    "https://lobid.org/gnd/90000000001.json",
  );
  assert.equal(reconcile(db), 0);
  assert.equal(
    db.prepare("SELECT value FROM meta WHERE key='extraSources'").get().value,
    "2",
  );
  assert.equal(db.prepare("SELECT count(*) n FROM changes").get().n, 3);
  db.exec("INSERT INTO meta VALUES('status','Terminé')");
  await collect(db, true, () => assert.fail("cache ignoré"));
});
test("GND rejette les identifiants partagés et les renvois incompatibles", (t) => {
  const { db, add, save } = fixture(t);
  add("Q90000000003", "90000000001");
  save("90000000002", record("Q90000000004"));
  assert.equal(reconcile(db), 0);
});
