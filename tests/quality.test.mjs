import test from "node:test";
import assert from "node:assert/strict";
import { quality, support } from "../live/quality.mjs";
test("Dates partielles, calendriers et filiation avant notre ère", () => {
  const birth = (date, calendarmodel = "A") => ({
    kind: "birth",
    date,
    time: { precision: 9, calendarmodel },
  });
  const p = {
    id: "a",
    birth: "-0050",
    facts: [birth("-0050"), birth("-0050-01"), birth("-0051", "B")],
    links: [{ from: "a", kind: "parent", other: { birth: "-0030" } }],
  };
  assert.deepEqual(quality(p).issues, []);
  assert.ok(!quality(p).missing.includes("Décès"));
  p.facts.push(birth("-0052"));
  p.links[0].other.birth = "-0060";
  p.death = "-0059";
  assert.equal(quality(p).issues.length, 3);
  assert.equal(
    support({ source: "x", refs: ["a"], rank: "deprecated" }),
    "Contesté",
  );
  assert.equal(support({ source: "x", refs: ["a"] }), "Références citées");
});
import { dateNotes } from "../live/date.mjs";
test("Une date estimée reste distincte d’une date exacte ou d’une indication de calendrier", () => {
  const p = { birth: "0755", death: "0822" };
  const fact = (kind, date, id) => ({
    kind,
    date,
    time: { precision: 9 },
    qualifiers: { P1480: [{ id }] },
  });
  const approx = fact("birth", p.birth, "Q5727902");
  assert.deepEqual(
    dateNotes([approx, fact("death", p.death, "Q26877143")], p),
    { birthNote: "Vers" },
  );
  assert.deepEqual(dateNotes([approx, { ...approx, qualifiers: {} }], p), {});
  assert.deepEqual(dateNotes([{ ...approx, rank: "deprecated" }], p), {});
  assert.deepEqual(dateNotes([fact("birth", "0754", "Q5727902")], p), {});
});
