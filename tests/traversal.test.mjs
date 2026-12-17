import test from "node:test";
import assert from "node:assert/strict";
import {
  init,
  plan,
  overloaded,
  familyReferences,
  pauseReason,
  reportLoad,
} from "../live/collect.mjs";
test("Charge CPU, réserve absolue et relative de mémoire", () => {
  const gb = 1024 ** 3;
  assert.equal(overloaded(0.2, 4 * gb, 16 * gb), false);
  assert.equal(overloaded(0.7, 4 * gb, 16 * gb), true);
  assert.equal(overloaded(0.2, 0.8 * gb, 4 * gb), true);
  assert.equal(overloaded(0.2, 2 * gb, 16 * gb), true);
});
test("Pause de charge sans réécriture, reprise et respect du collecteur actif", () => {
  const db = init(":memory:");
  try {
    const gb = 1024 ** 3;
    const work = plan(db, "a");
    work.next();
    const report = reportLoad(db, "a");
    const status = () =>
      db.prepare("select value from meta where key='status'").get()?.value;
    const changes = () => db.prepare("select total_changes() n").get().n;
    report(pauseReason(0.7, 4 * gb, 16 * gb));
    assert.equal(status(), "Pause · processeur");
    const before = changes();
    report(pauseReason(0.8, 4 * gb, 16 * gb));
    assert.equal(changes(), before);
    const other = reportLoad(db, "b");
    other("Pause · mémoire");
    other("");
    assert.equal(status(), "Pause · processeur");
    report(pauseReason(0.3, gb, 16 * gb));
    assert.equal(status(), "Pause · mémoire");
    report(pauseReason(0.65, 4 * gb, 16 * gb));
    assert.equal(status(), "Exploration Wikidata");
    work.release();
  } finally {
    db.close();
  }
});
import { traversal } from "../live/traversal.mjs";
test("Ancêtres avant descendants, retour arrière, reprise et arbres indépendants", () => {
  const db = init(":memory:");
  db.exec("DELETE FROM queue");
  for (const id of ["Q11", "Q12", "Q13", "Q14", "Q15", "Q16"])
    db.prepare("insert into queue(id,priority) values(?,1)").run(id);
  for (const [a, b] of [
    ["Q12", "Q11"],
    ["Q13", "Q11"],
    ["Q14", "Q12"],
    ["Q11", "Q15"],
  ])
    db.prepare("insert into edges(a,b,kind,source) values(?,?,'parent',?)").run(
      a,
      b,
      a + b,
    );
  let work = plan(db, "first");
  const order = [];
  for (let i = 0; i < 6; i++) {
    const item = work.next();
    if (i === 2) {
      assert.throws(() => plan(db, "other").next(), /réservée/);
      work.release();
      work = plan(db, "other");
      assert.equal(work.next().seq, item.seq);
    }
    order.push(item.id);
    db.prepare("update queue set state='done' where id=?").run(item.id);
    work.advance(item);
  }
  assert.deepEqual(order, ["Q11", "Q12", "Q14", "Q13", "Q15", "Q16"]);
  assert.equal(work.next(), null);
  assert.equal(
    db.prepare("select count(*) n from walks where state='exhausted'").get().n,
    2,
  );
  db.close();
});
test("Cycle, source indépendante, réservation expirée et branche à revoir", () => {
  const db = init(":memory:");
  const a = traversal(db, "alpha", "a"),
    b = traversal(db, "alpha", "b"),
    c = traversal(db, "beta", "c");
  const row = a.next(() => "root", 100);
  assert.equal(c.next(() => "root", 100).id, "root");
  const resume = b.next(() => null, 281);
  assert.throws(() => a.finish(row, []), /perdue/);
  b.finish(resume, ["child", "child"]);
  b.finish(
    b.next(() => null, 282),
    ["root"],
    "review",
  );
  assert.equal(
    b.next(() => null, 283),
    null,
  );
  assert.equal(
    db.prepare("select state from walks where source='alpha'").get().state,
    "review",
  );
  db.close();
});
test("Débit prudent par défaut et une lecture par seconde au maximum", async () => {
  const { intervalMs } = await import("../live/collect.mjs");
  assert.equal(intervalMs("10"), 6000);
  assert.equal(intervalMs("3"), 20000);
  assert.equal(intervalMs("60"), 1000);
  assert.equal(overloaded(0.7, 2 * 1024 ** 3, 16 * 1024 ** 3, true), false);
  assert.equal(overloaded(0.8, 2 * 1024 ** 3, 16 * 1024 ** 3, true), true);
  for (const value of [undefined, 0, "61", "abc"])
    assert.equal(intervalMs(value), 12000);
});
test("Identité sans décès, visibilité et dates inconnues", async () => {
  const { ingest } = await import("../live/collect.mjs");
  const db = init(":memory:");
  const claim = (value, id) => ({
    id,
    rank: "normal",
    mainsnak: { datavalue: { value } },
  });
  const entry = (id, claims) => ({
    id,
    lastrevid: 15,
    labels: { fr: { value: "Exemple " + id } },
    claims: { P31: [claim({ id: "Q5" }, "type")], ...claims },
  });
  ingest(
    db,
    entry("Q11", {
      P569: [claim({ time: "+1750-00-00T00:00:00Z", precision: 9 }, "old")],
    }),
  );
  ingest(db, entry("Q12", {}));
  ingest(
    db,
    entry("Q13", {
      P570: [
        { id: "death", rank: "normal", mainsnak: { snaktype: "somevalue" } },
      ],
    }),
  );
  assert.equal(
    db.prepare("select count(*) n from people where death is null").get().n,
    2,
  );
  assert.equal(db.prepare("select id from protected_people").get().id, "Q12");
  assert.equal(
    db.prepare("select count(*) n from visibility_proofs where id='Q12'").get()
      .n,
    0,
  );
  const person = entry("Q12", {
    P551: [claim({ id: "Q99" }, "home")],
    P140: [claim({ id: "Q98" }, "faith")],
  });
  for (const url of [
    "https://commons.wikimedia.org/wiki/Example",
    "https://fr.wikipedia.org/wiki/Example",
  ]) {
    ingest(db, {
      ...person,
      sitelinks: { frwiki: { title: "Example", url, badges: ["Q70893996"] } },
    });
    assert.equal(
      db.prepare("select count(*) n from protected_people").get().n,
      1,
    );
  }
  ingest(db, {
    ...person,
    sitelinks: {
      itwiki: {
        title: "Example",
        url: "https://it.wikipedia.org/wiki/Example",
      },
    },
  });
  assert.equal(
    db.prepare("select count(*) n from protected_people").get().n,
    0,
  );
  assert.equal(
    db.prepare("select facts from people where id='Q12'").get().facts,
    "[]",
  );
  assert.equal(
    db.prepare("select birth from people where id='Q13'").get().birth,
    null,
  );
  assert.deepEqual(
    db
      .prepare("select id,basis from visibility_proofs order by id")
      .all()
      .map((row) => [row.id, row.basis]),
    [
      ["Q11", "P569"],
      ["Q12", "https://it.wikipedia.org/wiki/Example"],
      ["Q13", "P570"],
    ],
  );
  assert.equal(
    db
      .prepare(
        "select count(*) n from visibility_proofs v join people p using(id) where v.source=p.source and v.checked>0",
      )
      .get().n,
    3,
  );
  db.close();
});

import { discovery } from "../live/server.mjs";
test("Réseau documentaire public distinct des liens familiaux", () => {
  const db = init(":memory:");
  db.exec(
    "delete from queue; insert into people(id,name,normalized,source,facts) values('Q1','A','a','s','[]'),('Q2','B','b','s','[]');insert into queue(id,origin) values('Q2','Q1'),('Q3','Q1')",
  );
  assert.deepEqual(
    discovery(db, "Q1").outgoing.map((x) => x.id),
    ["Q2"],
  );
  assert.equal(discovery(db, "Q2").incoming[0].first, true);
  assert.equal(discovery(db, "Q3"), null);
  assert.equal(db.prepare("select count(*) n from links").get().n, 0);
  db.close();
});

test("Une entité hors périmètre ne prolonge pas une branche généalogique", () => {
  const ref = (id) => ({ mainsnak: { datavalue: { value: { id } } } });
  const e = {
    id: "Q100",
    claims: {
      P31: [ref("Q22988604")],
      P40: [
        ref("Q101"),
        ref("Q100"),
        { ...ref("Q102"), qualifiers: { P1480: [{}] } },
      ],
    },
  };
  assert.deepEqual(familyReferences(e), []);
  e.claims.P31.push({ ...ref("Q5"), rank: "deprecated" });
  assert.deepEqual(familyReferences(e), []);
  e.claims.P31.push(ref("Q5"));
  assert.deepEqual(familyReferences(e), ["Q101"]);
});
import { deferLegacy } from "../live/defer-legacy.mjs";
test("Reclassement des pistes anciennes sans perdre les preuves, la réservation ni les autres sources", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  const walk = traversal(db, "wikidata", "worker");
  db.exec(`insert into frontier(source,root,id,depth) values
 ('wikidata','Q1','Q2',1),('wikidata','Q1','Q3',2),('wikidata','Q1','Q3',3),
 ('wikidata','Q1','Q4',1),('archive','Q1','Q5',1),('wikidata','Q1','Q6',2);
 insert into edges(a,b,kind,source) values('Q2','Q1','parent','proof');
 insert into queue(id,priority) values('Q4',1);`);
  const task = walk.next(() => null);
  assert.equal(deferLegacy(db).references, 1);
  assert.equal(db.prepare("select count(*) n from frontier").get().n, 6);
  assert.deepEqual(deferLegacy(db, true), {
    positions: 2,
    references: 1,
    applied: true,
  });
  assert.equal(deferLegacy(db, true).positions, 0);
  assert.equal(
    db.prepare("select priority from queue where id='Q3'").get().priority,
    9,
  );
  assert.equal(db.prepare("select count(*) n from legacy_frontier").get().n, 2);
  assert.equal(
    db.prepare("select count(*) n from frontier where source='archive'").get()
      .n,
    1,
  );
  walk.finish(task, []);
  assert.equal(walk.next(() => null).id, "Q4");
});

test("Cadence adaptative · accélération progressive et ralentissement immédiat", async () => {
  const { adaptivePace, retryDelay } = await import("../live/collect.mjs");
  const gb = 1024 ** 3;
  const rate = adaptivePace(2000, true);
  for (let i = 0; i < 4; i++) assert.equal(rate(0.05, 6 * gb, 16 * gb), 6000);
  assert.equal(rate(0.05, 6 * gb, 16 * gb), 4800);
  for (let i = 0; i < 50; i++) assert(rate(0.05, 6 * gb, 16 * gb) >= 2000);
  assert.equal(rate(0.05, 6 * gb, 16 * gb), 2000);
  assert.equal(rate(0.4, 6 * gb, 16 * gb), 6000);
  assert.equal(rate(0.01, 2 * gb, 16 * gb), 12000);
  assert.equal(rate(0.01, 6 * gb, 16 * gb, true), 12000);
  assert.equal(adaptivePace(60000, true)(0.9, 6 * gb, 16 * gb), 60000);
  assert.equal(adaptivePace(3000)(0.5, 6 * gb, 16 * gb), 3000);
  assert.equal(retryDelay("90"), 90000);
  assert.equal(retryDelay("Thu, 01 Jan 1970 00:01:30 GMT", 5000), 85000);
  assert.equal(retryDelay("invalid"), 0);
});
