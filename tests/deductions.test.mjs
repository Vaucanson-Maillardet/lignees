import test from "node:test";
import assert from "node:assert/strict";
import { deduce } from "../core/deductions.mjs";

// Fictional families only.
const source = {
  id: "s",
  kind: "register",
  ref: "Registre fictif",
  origin: "fictif",
  supports: ["identity", "birth", "death", "parent", "spouse", "twin"],
};
const person = (id, visibility = "public") => ({
  id,
  name: id[0].toUpperCase() + id.slice(1) + " Fictif",
  visibility,
  source: "s",
});
const fact = (who, kind, date) => ({ person: who, kind, date, source: "s" });
const link = (from, to, kind = "parent", role) => ({
  from,
  to,
  kind,
  source: "s",
  ...(role ? { role } : {}),
});
const graph = (people, facts, links = []) => ({
  version: 1,
  people,
  places: [],
  sources: [source],
  facts,
  links,
});
const run = (data) => deduce(data, { year: 2026 });
const messages = (list) => list.map((x) => x.message).join("\n");

test("a child born before its parent is an error", () => {
  const r = run(
    graph(
      [person("anne"), person("paul")],
      [
        fact("anne", "birth", "1850"),
        fact("anne", "death", "1900"),
        fact("paul", "birth", "1840"),
        fact("paul", "death", "1890"),
      ],
      [link("anne", "paul")],
    ),
  );
  assert.equal(r.errors.length > 0, true);
  assert.match(messages(r.errors), /impossible/);
});

test("a child born after its mother's death is an error", () => {
  const r = run(
    graph(
      [person("anne"), person("paul")],
      [
        fact("anne", "birth", "1820"),
        fact("anne", "death", "1850-03"),
        fact("paul", "birth", "1852"),
        fact("paul", "death", "1900"),
      ],
      [link("anne", "paul", "parent", "mother")],
    ),
  );
  assert.match(messages(r.errors), /impossible/);
});

test("a father may die up to a year before the birth", () => {
  const r = run(
    graph(
      [person("jean"), person("paul")],
      [
        fact("jean", "birth", "1820"),
        fact("jean", "death", "1851"),
        fact("paul", "birth", "1852"),
        fact("paul", "death", "1900"),
      ],
      [link("jean", "paul", "parent", "father")],
    ),
  );
  assert.deepEqual(r.errors, []);
});

test("an unusual parental age is only a warning", () => {
  const r = run(
    graph(
      [person("jean"), person("paul")],
      [
        fact("jean", "birth", "1760"),
        fact("jean", "death", "1850"),
        fact("paul", "birth", "1845"),
        fact("paul", "death", "1900"),
      ],
      [link("jean", "paul", "parent", "father")],
    ),
  );
  assert.deepEqual(r.errors, []);
  assert.match(messages(r.warnings), /inhabituelle/);
});

test("missing dates are estimated from relatives, never recorded", () => {
  const data = graph(
    [person("jean"), person("paul")],
    [fact("paul", "birth", "1850"), fact("paul", "death", "1900")],
    [link("jean", "paul", "parent", "father")],
  );
  const before = JSON.stringify(data);
  const r = run(data);
  assert.match(messages(r.deductions), /Naissance estimée entre 1770 et 1836/);
  assert.match(messages(r.deductions), /enfant Paul Fictif/);
  assert.equal(JSON.stringify(data), before);
  assert.equal(r.status.get("jean"), "presumed");
  assert.deepEqual(r.errors, []);
});

test("a possibly living person must stay under a padlock", () => {
  const people = [person("lea"), person("tom", "private"), person("ines")];
  const r = run(
    graph(people, [fact("lea", "birth", "1980"), fact("tom", "birth", "1985")]),
  );
  assert.equal(r.errors.length, 2);
  assert.match(messages(r.errors), /Lea Fictif|cadenas/);
  assert.equal(
    r.errors.some((e) => e.person === "tom"),
    false,
  );
  assert.equal(r.status.get("ines"), "living");
});

test("a deduced birth only lifts the padlock beyond the longevity record", () => {
  const data = graph(
    [person("jean"), person("paul")],
    [fact("paul", "birth", "1920"), fact("paul", "death", "1990")],
    [link("jean", "paul", "parent", "father")],
  );
  const r = run(data);
  assert.equal(r.status.get("jean"), "living");
  assert.match(messages(r.errors), /possiblement vivante/);
});

test("public figures and Wikidata items are never padlocked", () => {
  const people = [
    { ...person("lea"), external: "wikidata:Q123" },
    { ...person("tom"), publicFigure: true },
  ];
  const r = run(
    graph(people, [fact("lea", "birth", "1980"), fact("tom", "birth", "1985")]),
  );
  assert.deepEqual(r.errors, []);
  assert.equal(r.status.get("lea"), "public");
  assert.equal(r.status.get("tom"), "public");
});

test("a dateless confirmed death lifts the padlock", () => {
  const data = graph([person("ines")], []);
  data.facts.push({
    person: "ines",
    kind: "death",
    confirmed: true,
    source: "s",
  });
  const r = run(data);
  assert.deepEqual(r.errors, []);
  assert.equal(r.status.get("ines"), "deceased");
});

test("twins with distant births are an error", () => {
  const r = run(
    graph(
      [person("anne"), person("rose")],
      [
        fact("anne", "birth", "1850"),
        fact("anne", "death", "1900"),
        fact("rose", "birth", "1853"),
        fact("rose", "death", "1900"),
      ],
      [link("anne", "rose", "twin")],
    ),
  );
  assert.match(messages(r.errors), /impossible/);
});

test("structural doubts and deduced siblings are reported", () => {
  const people = ["pere", "mere", "autre", "anne", "rose"].map((id) =>
    person(id),
  );
  const facts = people.map((p) => ({
    person: p.id,
    kind: "death",
    confirmed: true,
    source: "s",
  }));
  const r = run(
    graph(people, facts, [
      link("pere", "anne", "parent", "father"),
      link("mere", "anne", "parent", "mother"),
      link("pere", "rose", "parent", "father"),
      link("mere", "rose", "parent", "mother"),
      link("autre", "rose", "parent", "father"),
      link("pere", "mere", "spouse"),
      link("anne", "pere", "spouse"),
    ]),
  );
  assert.match(messages(r.warnings), /3 parents/);
  assert.match(messages(r.warnings), /Plusieurs pères/);
  assert.match(messages(r.warnings), /Liens incompatibles/);
  assert.equal(r.deductions.filter((d) => d.kind === "sibling").length, 0);
  const s = run(
    graph(people, facts, [
      link("pere", "anne"),
      link("mere", "anne"),
      link("pere", "rose"),
      link("mere", "rose"),
    ]),
  );
  assert.match(messages(s.deductions), /Fratrie déduite/);
});

test("a hypothetical filiation only raises warnings", () => {
  const data = graph(
    [person("anne"), person("paul")],
    [
      fact("anne", "birth", "1850"),
      fact("anne", "death", "1900"),
      fact("paul", "birth", "1840"),
      fact("paul", "death", "1890"),
    ],
    [{ ...link("anne", "paul"), confidence: "hypothesis" }],
  );
  const r = run(data);
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.length > 0, true);
  data.links[0].confidence = "sûr";
  assert.match(messages(run(data).errors), /confiance inconnu/);
});
