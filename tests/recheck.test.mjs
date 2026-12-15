import { test } from "node:test";
import assert from "node:assert/strict";
import { init, plan } from "../live/collect.mjs";
import {
  auditVisibility,
  pendingVisibility,
  recordVisibility,
} from "../live/recheck.mjs";
function fixture(n) {
  const db = init(":memory:");
  const insert = db.prepare(
    "insert into people(id,name,normalized,source,facts) values(?,'Exemple','exemple','https://www.wikidata.org/w/index.php?oldid=123','[]')",
  );
  const queue = db.prepare("insert into queue(id,state) values(?,'done')");
  for (let i = 1; i <= n; i++) {
    insert.run("Q" + i);
    queue.run("Q" + i);
  }
  return db;
}
function entity(id) {
  return {
    id,
    lastrevid: 123,
    claims: { P31: [{ mainsnak: { datavalue: { value: { id: "Q5" } } } }] },
    sitelinks: {
      frwiki: {
        title: "Exemple",
        url: "https://fr.wikipedia.org/wiki/Exemple",
      },
    },
  };
}
test("Le contrôle partage le verrou de collecte et reprend sans modifier la pile", async () => {
  const db = fixture(13);
  try {
    const walk = plan(db, "other");
    const task = walk.next();
    let calls = 0;
    const wait = async (ms) => assert.ok(ms >= 12000);
    const fetch = async (ids) => {
      assert.ok(ids.length <= 10);
      calls++;
      if (calls === 1) throw Object.assign(Error("occupé"), { delay: 65000 });
      return Object.fromEntries(ids.map((id) => [id, entity(id)]));
    };
    await assert.rejects(auditVisibility(db, fetch, wait), /réservée/);
    assert.equal(calls, 0);
    assert.equal(walk.next().seq, task.seq);
    walk.release();
    assert.deepEqual(
      await auditVisibility(db, fetch, async (ms) => assert.ok(ms >= 5000)),
      { checked: 13, recorded: 13, review: 0 },
    );
    assert.equal(calls, 3);
    assert.equal((await auditVisibility(db, fetch, wait)).checked, 0);
    assert.equal(walk.next().seq, task.seq);
  } finally {
    db.close();
  }
});
test("La révision, le statut public et l’identité sont revérifiés après la requête", () => {
  const db = fixture(9);
  try {
    const batch = pendingVisibility(db);
    const replies = Object.fromEntries(batch.map(({ id }) => [id, entity(id)]));
    replies.Q1.lastrevid++;
    replies.Q2.id = "Q3";
    delete replies.Q3.sitelinks;
    delete replies.Q4.claims;
    db.exec(
      "insert into protected_people values('Q5','test');insert into review values('Q6','identity','test');update people set source='test' where id='Q7'",
    );
    db.prepare("update people set facts=? where id='Q8'").run(
      JSON.stringify([{ property: "P937" }]),
    );
    assert.equal(recordVisibility(db, batch, replies), 1);
    assert.equal(db.prepare("select id from visibility_proofs").get().id, "Q9");
    db.exec("create table campaign(id text)");
    assert.throws(() => pendingVisibility(db), /locale/);
  } finally {
    db.close();
  }
});
