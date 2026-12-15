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
import { normalizeComparisons } from "../live/date.mjs";
test("Recouper des notices sans réécrire leurs dates ou leurs sources", () => {
  const archive = {
    kind: "archive",
    label: "GND · naissance · à comparer",
    value: "1800-03",
    date: "1800-03",
    source: "https://lobid.org/gnd/123.json",
  };
  const facts = [{ ...archive }];
  assert.equal(normalizeComparisons(facts, { birth: "1800" }), 1);
  assert.deepEqual(facts[0], {
    ...archive,
    label: "GND · naissance · compatible",
  });
  assert.equal(normalizeComparisons(facts, { birth: "1800" }), 0);
  normalizeComparisons(facts, { birth: "1800-03" });
  assert.match(facts[0].label, /concordance$/);
  normalizeComparisons(facts, { birth: "1801" });
  assert.match(facts[0].label, /divergence$/);
  normalizeComparisons(facts, { birth: null });
  assert.deepEqual(facts[0], archive);
});
test("Seuls les doublons GND identiques disparaissent", () => {
  const f = {
    kind: "archive",
    source: "https://lobid.org/gnd/123.json",
    label: "GND · décès · concordance",
    value: "1800",
    date: "1800",
  };
  const facts = [
    f,
    { ...f },
    { ...f, captured: "2020-01-01" },
    { ...f, source: "https://lobid.org/gnd/124.json" },
    { ...f, value: "1801", date: "1801" },
  ];
  normalizeComparisons(facts, { death: "1800" });
  assert.equal(facts.length, 4);
  assert.match(facts[3].label, /divergence$/);
  assert.equal(normalizeComparisons(facts, { death: "1800" }), 0);
});

test("GND écarte les dossiers protégés ou ambigus avant la requête et à son retour", async (t) => {
  const { db, facts } = fixture(t);
  db.exec(
    "delete from gnd_cache;insert into review values('Q90000000001','identity','test')",
  );
  const batches = [];
  await collect(db, false, async (numbers) => {
    batches.push(numbers);
    db.exec("insert into protected_people values('Q90000000002','test')");
    return [{ ...record("Q90000000002"), gndIdentifier: numbers[0] }];
  });
  assert.deepEqual(batches, [["90000000002"]]);
  assert.equal(db.prepare("select count(*) n from gnd_cache").get().n, 0);
  assert.equal(facts().length, 1);
});
test("GND garde les collisions même avec un propriétaire protégé", async (t) => {
  const { db, add } = fixture(t);
  add("Q90000000003", "90000000001");
  db.exec(
    "delete from gnd_cache;insert into protected_people values('Q90000000003','test');insert into protected_people values('Q90000000002','test')",
  );
  await collect(db, false, () => assert.fail("aucune requête attendue"));
});
