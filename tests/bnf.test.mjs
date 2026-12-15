import { quality } from "../live/quality.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { init, initVisibility } from "../live/collect.mjs";
import { track } from "../live/journal.mjs";
import { compare, collectBatch } from "../live/bnf.mjs";
import { snapshot } from "../live/publish.mjs";
const id = "Q999999991",
  other = "Q999999992";
const row = {
  person: { value: "http://www.wikidata.org/entity/" + id },
  bnf: { value: "12345678b" },
  viaf: { value: "123" },
};
const record = {
  subject: { value: "http://data.bnf.fr/ark:/12148/cb12345678b#about" },
  same: { value: "http://viaf.org/viaf/123" },
  birth: { value: "1811" },
  death: { value: "1900-02-29" },
};
test("BnF · identité incertaine, VIAF différent et date impossible", () => {
  assert.equal(
    compare(
      [id],
      [row],
      [{ ...record, same: { value: "http://viaf.org/viaf/124" } }],
    ).size,
    0,
  );
  assert.equal(
    compare(
      [id, other],
      [
        row,
        {
          ...row,
          person: { value: "http://www.wikidata.org/entity/" + other },
        },
      ],
      [record],
    ).size,
    0,
  );
  assert.equal(
    compare([id], [row, { ...row, bnf: { value: "12345678c" } }], [record])
      .size,
    0,
  );
  assert.equal(
    compare(
      [id, other],
      [
        row,
        {
          ...row,
          person: { value: "http://www.wikidata.org/entity/" + other },
          bnf: { value: "87654321b" },
        },
      ],
      [record],
    ).size,
    0,
  );
  assert.equal(
    compare([id], [row, { ...row, viaf: { value: "456" } }], [record]).size,
    0,
  );
  assert.equal(compare([id], [row], [record]).get(id).dates.size, 1);
});
test("BnF · reprise, protection, historique, divergence et export", async (t) => {
  const db = init(":memory:"),
    out = init(":memory:");
  t.after(() => {
    db.close();
    out.close();
  });
  for (const q of [id, other])
    db.prepare(
      "INSERT INTO people(id,name,normalized,birth,source,facts) VALUES(?,'Test','test','1810','https://www.wikidata.org/w/index.php?oldid=123','[]')",
    ).run(q);
  db.prepare("INSERT INTO protected_people VALUES(?,'test')").run(other);
  track(db, "agent:bnf");
  const run = () =>
    collectBatch(db, [id, other], async (url, q) => {
      assert.ok(!q.includes(other));
      return url.includes("wikidata") ? [row] : [record];
    });
  await assert.rejects(
    collectBatch(db, [id], async () => {
      throw Error("Interruption");
    }),
  );
  assert.equal((await run()).added, 1);
  assert.equal((await run()).added, 0);
  assert.equal(
    db.prepare("select count(*) n from edit_log where kind='faits'").get().n,
    1,
  );
  db.exec("create table frontier(source,id,seq)");
  initVisibility(db);
  db.exec(
    "insert into visibility_proofs(id,source,basis) select id,source,'P569' from people",
  );
  snapshot(db, out);
  const person = out.prepare("SELECT * FROM people").get();
  assert.equal(person.birth, "1810");
  const [fact] = JSON.parse(person.facts);
  assert.equal(fact.label, "BnF · naissance · divergence");
  assert.equal(fact.date, "1811");
  assert.ok(
    quality({ ...person, facts: [fact], links: [] }).issues.includes(
      "Dates de naissance divergentes",
    ),
  );
  assert.match(fact.captured, /^\d{4}-\d{2}-\d{2}$/);
});
test("BnF · temporisation du fournisseur et refus des réponses partielles", async () => {
  const { fetchBindings } = await import("../live/bnf.mjs");
  const responses = [
    new Response("", { status: 429, headers: { "Retry-After": "120" } }),
    Response.json(
      { results: { bindings: [{}] } },
      { headers: { "X-SQL-State": "S1T00" } },
    ),
    Response.json({ results: { bindings: [] } }),
  ];
  const delays = [];
  const uri = new URL("https://example.invalid/");
  assert.deepEqual(
    await fetchBindings(
      uri,
      async () => responses.shift(),
      async (ms) => delays.push(ms),
    ),
    [],
  );
  assert.deepEqual(delays, [120000, 60000]);
  await assert.rejects(
    fetchBindings(
      uri,
      async () => new Response("", { status: 403 }),
      async () => assert.fail(),
    ),
    /403/,
  );
});

test("BnF · une notice sans date reste consultable avec sa provenance", async (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  db.prepare(
    "insert into people(id,name,normalized,source,facts) values(?,'Exemple','exemple','source','[]')",
  ).run(id);
  const request = async (service) =>
    service.includes("wikidata")
      ? [row]
      : [{ subject: record.subject, same: record.same }];
  assert.equal((await collectBatch(db, [id], request)).added, 1);
  assert.equal((await collectBatch(db, [id], request)).added, 0);
  const p = db.prepare("select * from people").get();
  assert.equal(p.birth, null);
  assert.equal(p.death, null);
  const facts = JSON.parse(p.facts);
  assert.equal(facts.length, 1);
  assert.equal(facts[0].date, undefined);
  assert.match(facts[0].value, /VIAF 123/);
  assert.match(facts[0].source, /cb12345678b$/);
  assert.match(facts[0].captured, /^\d{4}-\d{2}-\d{2}$/);
});

test("BnF · restauration locale sans doublon, sans date inventée et sans fiche protégée", async (t) => {
  const { recoverNotices, batchCursor } = await import("../live/bnf.mjs");
  const db = init(":memory:");
  t.after(() => db.close());
  db.exec(
    "create table bnf_checked(id text primary key,checked integer,code text,viaf text)",
  );
  const insert = db.prepare(
    "insert into people(id,name,normalized,source,facts) values(?,'Exemple','exemple','source','[]')",
  );
  for (let i = 1; i <= 47; i++) insert.run("p" + i);
  const record = db.prepare("insert into bnf_checked values(?,1609459200,?,?)");
  for (let i = 1; i <= 6; i++)
    record.run("p" + i, "1234567" + i + "b", String(i));
  db.exec(
    "insert into protected_people values('p2','s');insert into review values('p3','identity','s');update bnf_checked set viaf='4' where id='p5';update bnf_checked set code='invalid' where id='p6'",
  );
  track(db, "agent:bnf");
  assert.equal(recoverNotices(db), 1);
  assert.equal(recoverNotices(db), 0);
  const rows = db
    .prepare("select id,facts from people where facts<>'[]'")
    .all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "p1");
  assert.equal(JSON.parse(rows[0].facts)[0].captured, "2021-01-01");
  assert.equal(db.prepare("select count(*) n from changes").get().n, 1);
  assert.equal(
    db.prepare("select value from meta where key='extraSources'").get().value,
    "1",
  );
  db.exec("update bnf_checked set checked=unixepoch()");
  const next = batchCursor(db);
  insert.run("p48");
  assert.equal(next().length, 40);
  assert.deepEqual(next(), ["p47"]);
  assert.deepEqual(next(), []);
});
