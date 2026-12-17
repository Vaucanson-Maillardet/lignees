import test from "node:test";
import assert from "node:assert/strict";
import { init, ingest } from "../live/collect.mjs";
import { olderThanRecord } from "../live/historical.mjs";
import { publicCount } from "../live/eligibility.mjs";
const time = (d, precision = 11) => ({
  time: "+" + d + "T00:00:00Z",
  precision,
  calendarmodel: "http://www.wikidata.org/entity/Q1985727",
});
test("Le jour du record, les dates partielles et les incertitudes restent protégés", () => {
  assert.equal(olderThanRecord(time("1910-09-25")), true);
  for (const value of [
    time("1910-09-26"),
    time("1910-09-00", 10),
    time("1910-00-00", 9),
    time("1910-02-31"),
    { ...time("1902-01-01"), after: 1 },
    time("2020-01-01"),
  ])
    assert.equal(olderThanRecord(value), false);
  assert.equal(olderThanRecord(time("1910-08-00", 10)), true);
});
const claim = (id, value) => ({
  id: id + "$test",
  rank: "normal",
  mainsnak: { datavalue: { value } },
});
const person = (id, claims) => ({
  id,
  lastrevid: 123,
  labels: { fr: { value: id } },
  claims: { P31: [claim(id, { id: "Q5" })], ...claims },
});
test("Antiquité : année ou siècle négatif, proche sans dates et homonyme moderne", () => {
  const bc = { time: "-0076-00-00T00:00:00Z", precision: 9 };
  assert.ok(olderThanRecord(bc));
  assert.ok(olderThanRecord({ ...bc, precision: 7 }));
  assert.equal(
    olderThanRecord({ ...bc, time: "-0000-00-00T00:00:00Z" }),
    false,
  );
  const db = init(":memory:");
  ingest(
    db,
    person("Q201", {
      P569: [claim("Q201", bc)],
      P26: [claim("Q201", { id: "Q202" })],
      P22: [claim("Q201", { id: "Q203" })],
    }),
  );
  assert.equal(ingest(db, person("Q202", {})), true);
  assert.equal(
    ingest(db, person("Q203", { P569: [claim("Q203", time("2001-01-01"))] })),
    undefined,
  );
  assert.equal(
    ingest(db, person("Q204", { P2348: [claim("Q204", { id: "Q17167" })] })),
    true,
  );
  assert.equal(
    db.prepare("select death from people where id='Q202'").get().death,
    null,
  );
  assert.equal(publicCount(db), 1);
  db.close();
});
test("Un parent historique devient visible localement sans inventer un décès ni l'exporter", () => {
  const db = init(":memory:");
  ingest(
    db,
    person("Q101", {
      P569: [claim("Q101", time("1880-02-01"))],
      P22: [claim("Q101", { id: "Q102" })],
      P25: [
        {
          ...claim("Q101", { id: "Q103" }),
          qualifiers: { P1039: [claim("Q101", { id: "Q20746725" })] },
        },
      ],
    }),
  );
  assert.equal(ingest(db, person("Q102", {})), true);
  assert.equal(ingest(db, person("Q103", {})), undefined);
  const p = db.prepare("select * from people where id='Q102'").get();
  assert.equal(p.death, null);
  assert.equal(p.birth, null);
  assert.ok(JSON.parse(p.facts).some((f) => f.inferred));
  assert.equal(publicCount(db), 1);
  db.close();
});
