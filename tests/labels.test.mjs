import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import {
  fetchLabels,
  labelsFor,
  prepareLabels,
  storeLabels,
  run,
} from "../live/labels.mjs";

const binding = (id, lang, value, coordinate) => ({
  item: { value: "http://www.wikidata.org/entity/" + id },
  label: { "xml:lang": lang, value },
  coord: { value: coordinate },
});
test("WDQS privilégie le français, filtre les résultats et ne tranche pas les conflits géographiques", () => {
  const rows = labelsFor(
    ["Q1", "Q2", "Q3"],
    [
      binding("Q1", "en", "Example", "Point(-1.25 0)"),
      binding("Q1", "fr", "Exemple", "Point(-1.25 0)"),
      binding("Q2", "en", "Other", "Point(0 1)"),
      binding("Q2", "en", "Other", "Point(1 0)"),
      binding("Q3", "de", "Beispiel", "Point(20 91)"),
      binding("Q4", "fr", "Exclu", "Point(1 0)"),
    ],
  );
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    id: "Q1",
    label: "Exemple",
    lon: -1.25,
    lat: 0,
    source: "https://www.wikidata.org/wiki/Q1#P625",
  });
  assert.equal(rows[1].lat, null);
  assert.equal(rows[2].lon, null);
});
test("WDQS refuse les identifiants invalides et conserve le délai Retry-After", async () => {
  await assert.rejects(
    fetchLabels(["Q1 }"], () => assert.fail()),
    /invalide/,
  );
  await assert.rejects(
    fetchLabels(
      ["Q1"],
      async () =>
        new Response(null, { status: 429, headers: { "Retry-After": "120" } }),
    ),
    { status: 429, delay: 120000 },
  );
});
test("WDQS émet un seul signal par personne, reprend sans requête inutile et se termine", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../live/schema.sql", import.meta.url), "utf8"));
  prepareLabels(db);
  db.exec(
    "INSERT INTO uses VALUES ('Q1','p1'),('Q2','p1'),('Q1','p2');INSERT INTO needs VALUES ('Q1',1),('Q2',0),('Q3',0);INSERT INTO meta VALUES ('status','Terminé')",
  );
  const ids = ["Q1", "Q2", "Q3"];
  const rows = labelsFor(ids, [
    binding("Q1", "en", "Place", "Point(1 -2)"),
    binding("Q2", "fr", "Métier"),
  ]);
  assert.equal(storeLabels(db, ids, rows), 2);
  assert.equal(storeLabels(db, ids, rows), 0);
  assert.equal(db.prepare("SELECT count(*) n FROM changes").get().n, 2);
  assert.equal(db.prepare("SELECT id FROM label_retry").get().id, "Q3");
  await run(db, true);
});
test("Un lot tronqué ne peut pas valider une coordonnée unique par erreur", async () => {
  await assert.rejects(
    fetchLabels(["Q1"], async () =>
      Response.json(
        { results: { bindings: [binding("Q1", "fr", "Lieu", "Point(0 1)")] } },
        { headers: { "X-SQL-State": "S1T00" } },
      ),
    ),
    /WDQS/,
  );
});
test("Les noms multilingues sont un repli et les libellés français restent prioritaires", () => {
  const rows = labelsFor(
    ["Q1", "Q2"],
    [
      binding("Q1", "mul", "Exemple"),
      binding("Q2", "fr", "Prénom"),
      binding("Q2", "nl", "Voornaam"),
    ],
  );
  assert.deepEqual(
    rows.map((r) => r.label),
    ["Exemple", "Prénom"],
  );
});
