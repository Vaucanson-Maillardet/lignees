import { quality } from "../live/quality.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { init } from "../live/collect.mjs";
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
