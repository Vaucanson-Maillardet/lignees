import { test } from "node:test";
import assert from "node:assert/strict";
import { init, ingest, initVisibility } from "../live/collect.mjs";
import { orderedPlan } from "../live/ordered.mjs";
import { profileWork, religionFacts, labelEntity } from "../live/profile.mjs";
import { snapshot } from "../live/publish.mjs";
import { identityDetails } from "../live/identity.mjs";

test("Une redirection de libellé doit être univoque, sans raccourci par un homonyme", () => {
  const redirect = { from: "Q901", to: "Q902" };
  const final = {
    id: "Q902",
    lastrevid: 100,
    labels: { fr: { value: "Exemple" } },
  };
  assert.equal(labelEntity("Q901", { Q902: final }), undefined);
  assert.equal(labelEntity("Q901", { Q902: final }, [redirect]), final);
  assert.equal(
    labelEntity("Q901", { Q901: { ...final, redirects: redirect } }).id,
    "Q902",
  );
  assert.equal(
    labelEntity("Q901", { Q902: final }, [
      redirect,
      { from: "Q901", to: "Q903" },
    ]),
    undefined,
  );
  assert.equal(
    labelEntity(
      "Q901",
      { Q902: { ...final, redirects: { from: "Q902", to: "Q903" } } },
      [redirect],
    ),
    undefined,
  );
});

test("Le nom de jeune fille exige une mention explicite ou un patronyme et un nom de naissance concordants", () => {
  const person = { name: "Jeanne Martin née du Val", source: "notice" };
  const sex = { kind: "gender", target: "Q6581072" };
  const facts = [sex];
  identityDetails(person, facts);
  assert.equal(person.headingName, "Jeanne Martin");
  assert.equal(facts.at(-1).value, "du Val");
  assert.equal(facts.at(-1).source, "notice");
  assert.equal(facts.at(-1).kind, "maiden");
  for (const name of [
    "Jeanne Martin",
    "Jeanne Martin née à Belrive",
    "Jeanne Martin née en mai",
    "Jeanne Martin née le 4 mars",
  ]) {
    const row = [sex, { kind: "family", value: "Martin", source: "patronyme" }];
    identityDetails({ name, source: "notice" }, row);
    assert.ok(!row.some((f) => f.kind === "maiden"));
  }
  const row = [
    sex,
    { kind: "given", value: "Jeanne", source: "prénom" },
    { kind: "birthName", value: "Jeanne du Val", source: "naissance" },
    { kind: "family", value: "du Val", source: "nom" },
    {
      kind: "family",
      value: "Martin",
      source: "autre",
      qualifiers: { P3831: [{ id: "Q28418670" }] },
    },
  ];
  identityDetails({ name: "Jeanne Martin" }, row);
  assert.equal(row[3].kind, "maiden");
  assert.equal(row[3].birthNameSource, "naissance");
  assert.equal(row[4].kind, "family");
  const original = {
    kind: "family",
    value: "du Val",
    source: "nom",
    qualifiers: { P3831: [{ id: "Q1376230" }] },
  };
  const marked = [sex, { ...original }];
  identityDetails(person, marked);
  assert.equal(marked.length, 2);
  assert.equal(marked[1].kind, "maiden");
  const ambiguous = [
    sex,
    { kind: "gender", target: "Q6581097" },
    { ...original },
  ];
  identityDetails(person, ambiguous);
  assert.equal(ambiguous[2].kind, "family");
});

const claim = (id, value) => ({
  id: "Q101$" + id,
  rank: "normal",
  mainsnak: { datavalue: { value } },
});
const affiliation = {
  ...claim("faith", { id: "Q200" }),
  qualifiers: {
    P580: [
      { datavalue: { value: { time: "+1860-00-00T00:00:00Z", precision: 9 } } },
    ],
  },
  references: [
    {
      hash: "ref",
      snaks: { P248: [{ datavalue: { value: { id: "Q900" } } }] },
    },
  ],
};
const entity = {
  id: "Q101",
  lastrevid: 123,
  labels: { fr: { value: "Exemple" } },
  claims: {
    P31: [claim("person", { id: "Q5" })],
    P140: [affiliation],
    P570: [claim("d", { time: "+1900-00-00T00:00:00Z", precision: 9 })],
  },
};

test("Une conviction exige une déclaration explicite et reste locale", (t) => {
  const db = init(":memory:"),
    out = init(":memory:");
  t.after(() => {
    db.close();
    out.close();
  });
  orderedPlan(db, "test", ["Q101"]);
  assert.ok(ingest(db, entity));
  const [f] = JSON.parse(db.prepare("select facts from people").get().facts);
  assert.equal(f.kind, "religion");
  assert.equal(f.date, "1860");
  assert.deepEqual(f.refs, ["ref"]);
  assert.ok(f.source.endsWith("oldid=123#Q101$faith"));
  db.exec(
    `update people set facts=json_insert(facts,'$[#]',json('{"kind":"archive","localOnly":true,"value":"Étude fictive","source":"https://example.invalid/archive"}'))`,
  );
  snapshot(db, out);
  assert.doesNotMatch(
    out.prepare("select facts from people").get().facts,
    /P140|religion|Q200|Étude fictive/,
  );
  const article = "https://fr.wikipedia.org/wiki/Exemple";
  assert.equal(religionFacts(entity, article).length, 1);
  for (const change of [
    { rank: "deprecated" },
    { id: "Q102$faith" },
    { references: [] },
    { qualifiers: { P5102: [{}] } },
    { mainsnak: { snaktype: "novalue" } },
  ])
    assert.deepEqual(
      religionFacts(
        { ...entity, claims: { P140: [{ ...affiliation, ...change }] } },
        article,
      ),
      [],
    );
  assert.deepEqual(religionFacts(entity, null), []);
  assert.deepEqual(
    religionFacts({ ...entity, claims: { P26: [affiliation] } }, "P570"),
    [],
  );
});
test("Les compléments respectent la révision, la confidentialité, la pile et les libellés existants", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  const work = orderedPlan(db, "test", ["Q101", "Q102"]);
  const task = work.next();
  const { P140, ...claims } = entity.claims;
  assert.ok(
    ingest(db, {
      ...entity,
      claims: { ...claims, P735: [claim("name", { id: "Q300" })] },
    }),
  );
  work.advance(task);
  const saved = work.next();
  const profiles = profileWork(db, work.source);
  const label = {
    id: "Q300",
    labels: { fr: { value: "Prénom fictif" } },
    lastrevid: 321,
  };
  assert.deepEqual(profiles.next(), { type: "labels", ids: ["Q300"] });
  profiles.apply(profiles.next(), { Q300: label });
  const before = profiles.next();
  assert.deepEqual(before, { type: "claims", ids: ["Q101"] });
  db.exec("insert into review values('Q101','identity','test')");
  assert.equal(profiles.next(), null);
  profiles.apply(before, { Q101: entity });
  db.exec("delete from review");
  profiles.apply(before, { Q101: { ...entity, lastrevid: 222 } });
  assert.equal(
    db.prepare("select state from profile_checks").get().state,
    "review",
  );
  assert.doesNotMatch(
    db.prepare("select facts from people").get().facts,
    /P140/,
  );
  db.exec("delete from profile_checks");
  profiles.apply(profiles.next(), { Q101: entity });
  profiles.apply(before, { Q101: entity });
  assert.deepEqual(profiles.next(), { type: "labels", ids: ["Q200"] });
  profiles.apply(profiles.next(), { Q200: { ...label, id: "Q200" } });
  assert.equal(profiles.next(), null);
  assert.equal(
    JSON.parse(db.prepare("select facts from people").get().facts).filter(
      (f) => f.property === "P140",
    ).length,
    1,
  );
  assert.equal(
    db.prepare("select label from labels where id='Q300'").get().label,
    "Prénom fictif",
  );
  assert.deepEqual(work.next(), saved);
});
