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
test("Périodes sans année inventée et déclarations incertaines", () => {
  const birth = { kind: "birth", date: "-1500", time: { precision: 6 } };
  const death = { kind: "death", date: "1856", time: { precision: 8 } };
  assert.deepEqual(dateNotes([birth], {}), {
    birthPeriod: "2e millénaire av. J.-C.",
  });
  assert.deepEqual(dateNotes([death], {}), { deathPeriod: "Années 1850" });
  assert.deepEqual(dateNotes([death], { death: "1854" }), {});
  for (const other of [
    { ...death, time: { precision: 9 } },
    { ...death, time: { precision: 8, after: 1 } },
    { ...death, qualifiers: { P1480: [{ id: "Q5727902" }] } },
    { ...death, date: "0000" },
  ])
    assert.deepEqual(dateNotes([death, other], {}), {});
});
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
import { julianToGregorian } from "../live/date.mjs";
test("Calendriers · siècles non bissextiles grégoriens, changement d’année et précision", () => {
  for (const [date, result] of [
    ["1582-10-05", "1582-10-15"],
    ["1600-02-29", "1600-03-10"],
    ["1700-02-29", "1700-03-11"],
    ["1700-03-01", "1700-03-12"],
    ["1868-03-16", "1868-03-28"],
    ["1900-02-29", "1900-03-13"],
    ["1908-12-30", "1909-01-12"],
    ["2000-03-01", "2000-03-14"],
  ])
    assert.equal(julianToGregorian(date), result);
  for (const value of [
    "1701-02-29",
    "1700-02-30",
    "1800",
    "1700-01",
    "1582-10-04",
    "-0050-03-01",
    "1900-13-01",
    "9999-12-30",
  ])
    assert.equal(julianToGregorian(value), undefined);
  const p = { birth: "1868-03-16" };
  const f = {
    date: p.birth,
    kind: "birth",
    time: {
      precision: 11,
      calendarmodel: "http://www.wikidata.org/entity/Q1985786",
    },
  };
  assert.equal(dateNotes([f], p).birthGregorian, "1868-03-28");
  for (const v of [
    { ...f, time: { ...f.time, before: 1 } },
    { ...f, qualifiers: { P1480: [{ id: "Q5727902" }] } },
    { ...f, rank: "deprecated" },
    { ...f, time: { ...f.time, precision: 10 } },
  ])
    assert.equal(dateNotes([v], p).birthGregorian, undefined);
  assert.equal(
    dateNotes(
      [
        f,
        {
          ...f,
          time: {
            precision: 11,
            calendarmodel: "http://www.wikidata.org/entity/Q1985727",
          },
        },
      ],
      p,
    ).birthGregorian,
    undefined,
  );
});
import { chronologyIssue } from "../live/quality.mjs";
test("Le contrôle parent-enfant utilise les années comparables et respecte l’absence d’an zéro", () => {
  const issue = (death, birth, deathGregorian) =>
    chronologyIssue(
      { id: "x", death, deathGregorian },
      { kind: "parent", from: "x", other: { birth } },
    );
  assert.equal(issue("-0001", "0001"), undefined);
  assert.ok(issue("-0001", "0002"));
  assert.equal(issue("1908-12-30", "1910", "1909-01-12"), undefined);
  assert.equal(issue(null, "1909"), undefined);
});
test("Deux jours attestés équivalents permettent une lecture commune sans choisir une date incertaine", () => {
  const birth = (date, model) => ({
    kind: "birth",
    date,
    time: {
      precision: 11,
      calendarmodel: "http://www.wikidata.org/entity/" + model,
    },
  });
  const a = birth("1908-12-30", "Q1985786"),
    b = birth("1909-01-12", "Q1985727");
  const pair = { birth: b.date, birthJulian: a.date };
  assert.deepEqual(dateNotes([a, b], {}), pair);
  assert.deepEqual(
    dateNotes([b, a, b, { ...a, rank: "deprecated", date: "1908-12-29" }], {}),
    pair,
  );
  for (const other of [
    { ...b, date: "1909-01-13" },
    { ...b, rank: "deprecated" },
    { ...b, time: { ...b.time, after: 1 } },
    { ...b, time: { ...b.time, precision: 10 } },
    { ...b, time: { precision: 11 } },
    { ...b, qualifiers: { P1480: [{}] } },
    { ...b, qualifiers: {} },
  ])
    assert.deepEqual(dateNotes([a, other], {}), {});
  assert.deepEqual(dateNotes([a, b, { ...b, date: "1909-01-13" }], {}), {});
  assert.deepEqual(dateNotes([a, b], { birth: "1908" }), {});
});
