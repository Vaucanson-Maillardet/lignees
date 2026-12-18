import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { init } from "../live/collect.mjs";
import { importLot, localBasis, removeRelation } from "../live/deceased.mjs";
import { visibility, excluded } from "../live/eligibility.mjs";

const now = Date.parse("2026-12-17T00:00:00Z");
const lot = () => ({
  agent: "agent:test",
  sources: {
    a1: {
      type: "acte",
      commune: "Val-des-Pins",
      acte: "Acte de naissance",
      cote: "AD99 1E 2 vue 3",
      consulted: "2026-12-01",
      passage: "Jeanne Lorme fille de Paul Lorme",
    },
    t1: {
      type: "temoignage",
      declarant: "Camille Fictive",
      date: "2026-12-01",
    },
  },
  people: [
    {
      key: "jeanne",
      given: "Jeanne",
      family: "Lorme",
      birth: {
        date: "1842-03",
        place: "Val-des-Pins",
        confidence: "proven",
        sources: ["a1"],
      },
    },
    {
      key: "paul",
      name: "Paul Lorme",
      mentions: [
        {
          date: "1842-03",
          value: "père déclarant",
          confidence: "proven",
          sources: ["a1"],
        },
      ],
    },
    {
      key: "vivant",
      name: "Alex Fictif",
      birth: { date: "1990", confidence: "probable", sources: ["t1"] },
    },
  ],
  links: [
    {
      kind: "parent",
      parent: "paul",
      child: "jeanne",
      role: "father",
      confidence: "proven",
      sources: ["a1"],
    },
    {
      kind: "parent",
      parent: "jeanne",
      child: "vivant",
      confidence: "hypothesis",
      sources: ["t1"],
    },
    {
      kind: "sibling",
      a: "paul",
      b: "vivant",
      confidence: "probable",
      sources: ["t1"],
    },
  ],
});

test("Défunts hors Wikidata : publics, vivants sous cadenas, liens sûrs", () => {
  const db = init(":memory:");
  const dry = importLot(db, lot(), { now });
  assert.equal(dry.applied, false);
  assert.equal(db.prepare("select count(*) n from people").get().n, 0);
  const r = importLot(db, lot(), { apply: true, now });
  assert.equal(r.public.length, 2);
  assert.equal(r.locked.length, 1);
  assert.equal(r.links, 1);
  assert.equal(r.lockedLinks, 1);
  const people = db
    .prepare("select id,name,birth,facts from people order by name")
    .all();
  // The owner's base holds every card; the living one is only locked.
  assert.deepEqual(
    people.map((p) => p.name),
    ["Alex Fictif", "Jeanne Lorme", "Paul Lorme"],
  );
  assert.match(people[1].id, /^L[0-9a-f]{12}$/);
  assert.equal(people[1].birth, "1842-03");
  const text = JSON.stringify(db.prepare("select * from people").all());
  assert.ok(!text.includes("fille de") && !text.includes("Camille"));
  const locked = db.prepare("select id from protected_people").all();
  assert.equal(locked.length, 1);
  const proofs = visibility(db, excluded(db));
  assert.equal(proofs.size, 2);
  // Re-import is stable: same ids, nothing duplicated.
  const again = importLot(db, lot(), { apply: true, now });
  assert.equal(again.enriched.length, 3);
  assert.equal(db.prepare("select count(*) n from people").get().n, 3);
});

test("Un homonyme compatible part en révision, distinctFrom le libère", () => {
  const db = init(":memory:");
  importLot(db, lot(), { apply: true, now });
  const other = lot();
  other.sources.a2 = { ...other.sources.a1, cote: "AD99 1E 9 vue 1" };
  other.people = [
    {
      key: "j2",
      name: "Lorme Jeanne",
      given: "Jeanne",
      family: "Lorme",
      death: { date: "1900", confidence: "proven", sources: ["a2"] },
    },
  ];
  other.links = [];
  const r = importLot(db, other, { apply: true, now });
  assert.equal(r.review.length, 1);
  assert.equal(excluded(db).has(r.public[0]), true);
});

test("Une preuve de décès lève le cadenas et raccorde les liens", () => {
  const db = init(":memory:");
  const first = importLot(db, lot(), { apply: true, now });
  const id = first.locked[0];
  importLot(
    db,
    {
      agent: "agent:test",
      sources: {
        d: {
          type: "base",
          base: "Insee",
          record: "fictif-1",
          consulted: "2026-12-02",
        },
      },
      people: [
        {
          sameAs: id,
          name: "Alex Fictif",
          death: { date: "2020", confidence: "proven", sources: ["d"] },
        },
      ],
    },
    { apply: true, now },
  );
  assert.equal(
    db.prepare("select count(*) n from protected_people").get().n,
    0,
  );
  assert.equal(db.prepare("select count(*) n from links").get().n, 2);
});

test("Règles de visibilité locales", () => {
  const at = new Date(now);
  assert.equal(
    localBasis([{ kind: "birth", date: "1920", confidence: "proven" }], at),
    "birth100",
  );
  assert.equal(
    localBasis(
      [{ kind: "birth", date: "1925", approx: "vers", confidence: "proven" }],
      at,
    ),
    null,
  );
  assert.equal(
    localBasis([{ kind: "mention", date: "1890", confidence: "probable" }], at),
    "attested",
  );
  assert.equal(
    localBasis([{ kind: "death", confidence: "hypothesis" }], at),
    null,
  );
});

test("L'édition publique reprend les défunts locaux sans exposer les vivants", async () => {
  const { snapshot, checkExclusions } = await import("../live/publish.mjs");
  const db = init(":memory:");
  db.exec("create table frontier(source,id,seq)");
  importLot(db, lot(), { apply: true, now });
  const out = init(":memory:");
  const counts = snapshot(db, out);
  assert.equal(counts.people, 2);
  assert.equal(counts.links, 1);
  checkExclusions(db, out);
  const dump = JSON.stringify(out.prepare("select * from people").all());
  assert.ok(dump.includes("AD99 1E 2 vue 3"));
  assert.ok(
    !dump.includes("Alex") &&
      !dump.includes("Camille") &&
      !dump.includes("fille de"),
  );
});

test("Le fichier famille rejoint la base commune", async () => {
  const { familyToLot } = await import("../live/migrate-family.mjs");
  const db = init(":memory:");
  const rows = [
    {
      name: "Paul Lorme",
      birth: "1850",
      death: "1920",
      research: [{ ref: "Source primaire · Acte fictif", title: "x" }],
    },
    {
      name: "Jeanne Lorme",
      birth: "1880",
      role: "mother",
      research: [
        { ref: "Indice · Arbre de Quelqu’un", url: "https://example.org/a" },
      ],
    },
    { name: "Alex Fictif", birth: "1995" },
  ];
  const links = [
    [0, 1, 0],
    [1, 2, 0],
  ];
  const r = importLot(db, familyToLot({ rows, links }), { apply: true, now });
  assert.equal(r.public.length, 2);
  assert.equal(r.locked.length, 1);
  assert.equal(r.links, 1);
  assert.equal(r.lockedLinks, 1);
  assert.ok(
    !JSON.stringify(db.prepare("select * from people").all()).includes(
      "Quelqu",
    ),
  );
});

test("Le collecteur suit toute personne croisée, pas seulement la famille", async () => {
  const { crossedPeople, ingest } = await import("../live/collect.mjs");
  const human = {
    mainsnak: { datavalue: { value: { id: "Q5" } } },
    rank: "normal",
  };
  const ref = (id) => ({
    mainsnak: { datavalue: { value: { id } } },
    rank: "normal",
  });
  const e = {
    id: "Q100",
    lastrevid: 1,
    labels: { fr: { value: "Personne fictive" } },
    claims: {
      P31: [human],
      P22: [ref("Q101")],
      P1290: [ref("Q102")],
      P802: [ref("Q103")],
      P19: [ref("Q104")],
    },
  };
  assert.deepEqual(crossedPeople(e).sort(), ["Q101", "Q102", "Q103"]);
  const db = init(":memory:");
  ingest(db, e);
  const p = (id) =>
    db.prepare("select priority from queue where id=?").get(id)?.priority;
  assert.equal(p("Q102"), 1);
  assert.equal(p("Q103"), 1);
  assert.equal(p("Q104"), 9);
});

test("Deux homonymes sans date d'une même source restent deux fiches", () => {
  const db = init(":memory:");
  const l = lot();
  l.people = [
    {
      key: "a",
      name: "Antoine Lorme",
      mentions: [{ date: "1660", approx: "vers", sources: ["a1"] }],
    },
    {
      key: "b",
      name: "Antoine Lorme",
      mentions: [{ date: "1690", approx: "vers", sources: ["a1"] }],
    },
  ];
  l.links = [{ kind: "parent", parent: "a", child: "b", sources: ["a1"] }];
  const r = importLot(db, l, { apply: true, now });
  assert.equal(new Set([...r.public, ...r.locked]).size, 2);
  assert.equal(r.links, 1);
});

test("Les anciennes fiches sous cadenas rejoignent la base du propriétaire", async () => {
  const { initLocal } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  initLocal(db);
  db.prepare("insert into locked_people values(?,?,?,?)").run(
    "L000000000001",
    "Alex Fictif",
    "alex fictif",
    JSON.stringify([{ kind: "birth", date: "1990", confidence: "probable" }]),
  );
  db.prepare("insert into protected_people values(?,?)").run(
    "L000000000001",
    "lignees:L000000000001@000000000000",
  );
  importLot(db, { agent: "agent:test", people: [] }, { apply: true, now });
  assert.equal(db.prepare("select count(*) n from people").get().n, 1);
  assert.equal(db.prepare("select count(*) n from locked_people").get().n, 0);
  assert.equal(db.prepare("select birth from people").get().birth, "1990");
  assert.equal(excluded(db).has("L000000000001"), true);
});

test("Une fois la famille dans l'atlas, le lecteur ne la superpose plus", async (t) => {
  const fs = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { liveServer } = await import("../live/server.mjs");
  const dir = fs.mkdtempSync(join(tmpdir(), "lignees-"));
  const file = join(dir, "atlas.sqlite");
  const db = init(file);
  fs.writeFileSync(
    file + ".family.enc",
    JSON.stringify({ count: 1, links: [], iv: "AAAA", box: "AAAA" }),
  );
  const get = async () => {
    const server = await liveServer(file, 900, {});
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const body = await (
      await fetch("http://127.0.0.1:" + server.address().port + "/api/family")
    ).json();
    await new Promise((r) => {
      server.close(r);
      server.closeAllConnections();
    });
    return body;
  };
  assert.equal((await get()).count, 1);
  importLot(
    db,
    { agent: "agent:test", familyMigration: true, people: [] },
    { apply: true, now },
  );
  db.close();
  assert.equal(await get(), null);
  t.after(() =>
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    }),
  );
});

test("Une note de recherche n'est jamais citée, un lien se retire partout", async () => {
  const { familyToLot } = await import("../live/migrate-family.mjs");
  const { withdrawLink, testimonyLinks } = await import("../live/deceased.mjs");
  const rows = [
    {
      name: "Alex Fictif",
      birth: "1990",
      research: [
        {
          ref: "Témoignage de Quelqu’un · pièce à trouver",
          title: "Témoignage",
        },
        {
          ref: "Piste professionnelle · identité à vérifier",
          url: "https://example.org/piste",
        },
      ],
    },
    {
      name: "Sam Fictif",
      birth: "1992",
      deductions: [{ from: 0, kind: "sibling", reason: "x" }],
    },
  ];
  const converted = familyToLot({ rows, links: [] });
  assert.ok(!JSON.stringify(converted).includes("example.org/piste"));
  assert.equal(converted.links.length, 1);
  const db = init(":memory:");
  const bad = lot();
  bad.sources.w = {
    type: "web",
    url: "https://example.org/erreur",
    consulted: "2026-12-01",
  };
  bad.people[0].birth.sources.push("w");
  bad.links[0].sources.push("w");
  importLot(db, bad, { apply: true, now });
  const r = withdrawLink(db, "https://example.org/erreur", {
    apply: true,
    now,
  });
  assert.equal(r.people, 1);
  assert.equal(r.links, 1);
  const all = JSON.stringify([
    db.prepare("select * from people").all(),
    db.prepare("select * from links").all(),
    db.prepare("select * from local_sources").all(),
  ]);
  assert.ok(!all.includes("example.org/erreur"));
  assert.equal(visibility(db, excluded(db)).size, 2);
  db.prepare("update people set facts=? where name='Paul Lorme'").run(
    JSON.stringify([
      {
        kind: "mention",
        citations: [{ type: "temoignage", url: "https://example.org/t" }],
      },
    ]),
  );
  assert.deepEqual(testimonyLinks(db), ["https://example.org/t"]);
});

test("Une nouvelle migration retrouve les fiches de la première", async () => {
  const { familyToLot } = await import("../live/migrate-family.mjs");
  const db = init(":memory:");
  const rows = [
    {
      name: "Alex Fictif",
      birth: "1990",
      research: [
        { ref: "Piste · identité à vérifier", url: "https://example.org/p" },
        { ref: "Témoignage de Quelqu’un · pièce à trouver" },
      ],
    },
  ];
  // As the first migration wrote it: every entry cited, notes included.
  const first = importLot(
    db,
    {
      agent: "agent:migration-famille",
      sources: {
        r0_0: {
          migrated: true,
          level: "témoignage",
          label: "identité à vérifier",
          url: "https://example.org/p",
        },
      },
      people: [
        {
          key: "f0",
          name: "Alex Fictif",
          birth: { date: "1990", confidence: "probable", sources: ["r0_0"] },
        },
      ],
    },
    { apply: true, now },
  );
  const again = importLot(db, familyToLot({ rows, links: [] }), {
    apply: true,
    now,
  });
  assert.deepEqual(again.enriched, first.locked);
  assert.equal(again.review.length, 0);
  assert.equal(db.prepare("select count(*) n from people").get().n, 1);
});

test("Retirer un lien d'une seule fiche", async () => {
  const { withdrawLink } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  const l = lot();
  l.sources.w = {
    type: "web",
    url: "https://example.org/w",
    consulted: "2026-12-01",
  };
  l.people[0].birth.sources.push("w");
  l.people[1].mentions[0].sources.push("w");
  const r = importLot(db, l, { apply: true, now });
  const jeanne = db
    .prepare("select id from people where name='Jeanne Lorme'")
    .get().id;
  withdrawLink(db, "https://example.org/w", { apply: true, now, only: jeanne });
  const facts = (name) =>
    db.prepare("select facts from people where name=?").get(name).facts;
  assert.ok(!facts("Jeanne Lorme").includes("example.org/w"));
  assert.ok(facts("Paul Lorme").includes("example.org/w"));
  assert.ok(r.public.length);
});

test("Fusionner deux fiches sur décision du propriétaire", async () => {
  const { mergeCards } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  const l = lot();
  l.sources.i = {
    type: "base",
    base: "Insee",
    record: "fictif-2",
    consulted: "2026-12-02",
  };
  l.people.push({
    key: "j2",
    name: "Jeanne Marie Lorme",
    birth: { date: "1842-03-07", confidence: "proven", sources: ["i"] },
    death: { date: "1910-01-02", confidence: "proven", sources: ["i"] },
  });
  importLot(db, l, { apply: true, now });
  const id = (n) => db.prepare("select id from people where name=?").get(n).id;
  const keep = id("Jeanne Lorme"),
    drop = id("Jeanne Marie Lorme");
  const r = mergeCards(db, keep, drop, { apply: true, now });
  assert.equal(r.facts, 2);
  const row = db.prepare("select birth,death from people where id=?").get(keep);
  assert.equal(row.death, "1910-01-02");
  assert.equal(
    db.prepare("select count(*) n from people where id=?").get(drop).n,
    0,
  );
  assert.equal(
    db.prepare("select id from aliases where alias=?").get(drop).id,
    keep,
  );
  assert.equal(
    db.prepare("select count(*) n from links where a=? or b=?").get(keep, keep)
      .n,
    1,
  );
  assert.equal(visibility(db, excluded(db)).has(keep), true);
});

test("Le spectateur suit une fiche écrite par un agent", async (t) => {
  const fs = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { liveServer } = await import("../live/server.mjs");
  const dir = fs.mkdtempSync(join(tmpdir(), "lignees-"));
  t.after(() =>
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    }),
  );
  const file = join(dir, "atlas.sqlite");
  const db = init(file);
  const { traversal } = await import("../live/traversal.mjs");
  traversal(db, "wikidata", "x").release();
  db.exec("insert into meta values('orderedSource','wikidata')");
  importLot(db, lot(), { apply: true, now });
  const newest = db
    .prepare(
      "select c.id from changes c join people p using(id) where c.id not in (select id from protected_people) order by seq desc limit 1",
    )
    .get().id;
  db.close();
  const server = await liveServer(file, 900, {});
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const stats = await (
    await fetch("http://127.0.0.1:" + server.address().port + "/api/stats")
  ).json();
  await new Promise((r) => {
    server.close(r);
    server.closeAllConnections();
  });
  assert.equal(stats.last.id, newest);
});

test("Rétrograder une date lue dans un acte de mariage", async () => {
  const { demoteFact } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  const l = lot();
  l.people[0].birth.date = "1842-03-07";
  l.people[0].facts = [
    {
      kind: "birth",
      date: "1842-03-06",
      confidence: "proven",
      sources: ["a1"],
    },
  ];
  importLot(db, l, { apply: true, now });
  const id = db
    .prepare("select id from people where name='Jeanne Lorme'")
    .get().id;
  const r = demoteFact(db, id, "birth", "1842-03-07", "probable", {
    apply: true,
    now,
  });
  assert.equal(r.birth, "1842-03-06");
  assert.equal(
    db.prepare("select birth from people where id=?").get(id).birth,
    "1842-03-06",
  );
  assert.equal(visibility(db, excluded(db)).has(id), true);
});

test("À confiance égale, la date la plus précise alimente la fiche", async () => {
  const { mergeCards } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  const l = lot();
  l.sources.i = {
    type: "base",
    base: "Insee",
    record: "fictif-3",
    consulted: "2026-12-02",
  };
  l.people = [
    {
      key: "a",
      name: "Maur Fictif",
      birth: { date: "1926", confidence: "probable", sources: ["t1"] },
      death: { date: "2011", confidence: "probable", sources: ["t1"] },
    },
    {
      key: "b",
      name: "Maur Joseph Fictif",
      birth: { date: "1926-09-25", confidence: "probable", sources: ["i"] },
      death: { date: "2011-04-08", confidence: "probable", sources: ["i"] },
    },
  ];
  l.links = [];
  importLot(db, l, { apply: true, now });
  const id = (n) => db.prepare("select id from people where name=?").get(n).id;
  const keep = id("Maur Fictif");
  mergeCards(db, keep, id("Maur Joseph Fictif"), { apply: true, now });
  const row = db.prepare("select birth,death from people where id=?").get(keep);
  assert.deepEqual([row.birth, row.death], ["1926-09-25", "2011-04-08"]);
  // An earlier card with stale columns is repaired by the next lot.
  db.prepare("update people set birth='1926' where id=?").run(keep);
  importLot(db, { agent: "agent:test", people: [] }, { apply: true, now });
  assert.equal(
    db.prepare("select birth from people where id=?").get(keep).birth,
    "1926-09-25",
  );
});

test("Anti-doublon : tirets, accents, dates « avant » et parents en trop", async () => {
  const { renameCard } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  const l = lot();
  l.people = [
    {
      key: "a",
      name: "Jean Baptiste Belisson",
      birth: { date: "1735", confidence: "proven", sources: ["a1"] },
    },
    {
      key: "c",
      name: "Anne Guyon",
      death: { date: "1805", confidence: "proven", sources: ["a1"] },
    },
    {
      key: "k",
      name: "Enfant Fictif",
      birth: { date: "1760", confidence: "proven", sources: ["a1"] },
    },
  ];
  l.links = [
    {
      kind: "parent",
      parent: "a",
      child: "k",
      role: "father",
      sources: ["a1"],
    },
  ];
  const first = importLot(db, l, { apply: true, now });
  const child = first.public[2];
  const second = importLot(
    db,
    {
      agent: "agent:test",
      sources: {
        b: {
          type: "web",
          url: "https://example.org/b",
          consulted: "2026-12-01",
        },
      },
      people: [
        {
          key: "a2",
          name: "Jean-Baptiste Bélisson",
          birth: {
            date: "1748",
            approx: "avant",
            confidence: "probable",
            sources: ["b"],
          },
        },
        {
          key: "c2",
          name: "Guyon Anne",
          death: {
            date: "1828",
            approx: "avant",
            confidence: "probable",
            sources: ["b"],
          },
        },
      ],
      links: [
        { kind: "parent", parent: "a2", child, role: "father", sources: ["b"] },
      ],
    },
    { apply: true, now },
  );
  assert.equal(second.review.length, 2);
  assert.deepEqual(second.warnings, [{ child, parents: 2 }]);
  const id = first.public[1];
  renameCard(db, id, "Anne Terrasse", { apply: true });
  const row = db.prepare("select name,facts from people where id=?").get(id);
  assert.equal(row.name, "Anne Terrasse");
  assert.ok(row.facts.includes("Anne Guyon"));
  assert.equal(visibility(db, excluded(db)).has(id), true);
});

test("Un lien probable devient prouvé quand un acte arrive ensuite", async () => {
  const { mergeEvidence } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  const first = lot();
  first.links[0] = {
    ...first.links[0],
    confidence: "probable",
    sources: ["t1"],
  };
  importLot(db, first, { apply: true, now });
  const link = () =>
    JSON.parse(
      db.prepare("select evidence from links where kind='parent'").get()
        .evidence,
    );
  assert.equal(link()[0].confidence, "probable");
  // A dry run lists the link to raise and writes nothing.
  const dry = importLot(db, lot(), { now });
  assert.equal(dry.raised.length, 1);
  assert.deepEqual(
    { from: dry.raised[0].from, to: dry.raised[0].to },
    { from: "probable", to: "proven" },
  );
  assert.equal(link()[0].confidence, "probable");
  const r = importLot(db, lot(), { apply: true, now });
  assert.equal(r.raised.length, 1);
  const proof = link();
  assert.equal(proof.length, 1);
  assert.equal(proof[0].confidence, "proven");
  // Both documents stay cited: the testimony and the act.
  assert.deepEqual(proof[0].citations.map((c) => c.type).sort(), [
    "acte",
    "temoignage",
  ]);
  // A weaker reading later never lowers the level, and nothing doubles.
  importLot(db, first, { apply: true, now });
  assert.equal(link()[0].confidence, "proven");
  assert.equal(link()[0].citations.length, 2);
  assert.equal(importLot(db, lot(), { now }).raised.length, 0);
  // Pure helper: unknown proofs are appended, known ones merged.
  const m = mergeEvidence(
    JSON.stringify([{ source: "x", confidence: "probable", citations: [] }]),
    [{ source: "x", confidence: "proven", citations: [{ label: "a" }] }],
  );
  assert.deepEqual(m.raised, { from: "probable", to: "proven" });
});

test("Un lien en attente garde ses preuves et les apporte au raccord", async () => {
  const { settle } = await import("../live/deceased.mjs");
  const db = init(":memory:");
  const first = lot();
  // Q999 is not in the base yet: the link waits among the pending edges.
  first.links = [
    {
      kind: "sibling",
      a: "paul",
      b: "Q999",
      confidence: "probable",
      sources: ["t1"],
    },
  ];
  importLot(db, first, { apply: true, now });
  const again = lot();
  again.links = [{ ...first.links[0], confidence: "proven", sources: ["a1"] }];
  const r = importLot(db, again, { apply: true, now });
  assert.equal(r.raised.length, 1);
  const e = JSON.parse(db.prepare("select evidence from edges").get().evidence);
  assert.equal(e.confidence, "proven");
  assert.equal(e.citations.length, 2);
  db.prepare(
    "insert into people(id,name,normalized,source,facts) values('Q999','Q','q','https://www.wikidata.org/wiki/Q999','[]')",
  ).run();
  settle(db);
  const l = JSON.parse(db.prepare("select evidence from links").get().evidence);
  assert.equal(l[0].confidence, "proven");
  assert.equal(db.prepare("select count(*) n from edges").get().n, 0);
});

test("Retirer une relation : seulement sur décision, un acte exige --force", () => {
  const db = init(":memory:");
  importLot(db, lot(), { apply: true, now });
  const id = (name) =>
    db.prepare("select id from people where name=?").get(name).id;
  const [paul, jeanne, alex] = [
    id("Paul Lorme"),
    id("Jeanne Lorme"),
    id("Alex Fictif"),
  ];
  const count = () => db.prepare("select count(*) n from links").get().n;
  const before = count();
  assert.throws(
    () => removeRelation(db, paul, jeanne, "parent", { apply: true }),
    /acte/,
  );
  assert.equal(
    removeRelation(db, paul, jeanne, "parent", { force: true }).applied,
    false,
  );
  assert.equal(count(), before);
  removeRelation(db, paul, jeanne, "parent", { apply: true, force: true });
  assert.equal(count(), before - 1);
  // A sibling relation is found in either order.
  removeRelation(db, alex, paul, "sibling", { apply: true });
  assert.equal(count(), before - 2);
  assert.throws(() => removeRelation(db, alex, paul, "sibling"), /introuvable/);
});
