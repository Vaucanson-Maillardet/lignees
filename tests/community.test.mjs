import { track } from "../live/journal.mjs";
import { contributors } from "../live/metrics.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { init, ingest, plan, initVisibility } from "../live/collect.mjs";
function verifyExamples(db) {
  initVisibility(db);
  db.exec(
    "insert into visibility_proofs(id,source,basis) select id,source,'https://fr.wikipedia.org/wiki/Exemple' from people",
  );
}
import { snapshot, checkExclusions } from "../live/publish.mjs";
import {
  campaignKey,
  edition,
  lotPlan,
  report,
  parseReservation,
  receipt,
  reservation,
} from "../live/campaign.mjs";
import { readdirSync } from "node:fs";
test("Lots versionnés et réservations strictes", () => {
  assert.throws(() => parseReservation("@test active extra"));
  assert.equal(parseReservation("@test active").owner, "@test");
  assert.throws(() => reservation("../1"));
  const active = new Set();
  for (const [version, total] of [
    ["atlas-2026-12-15", 367],
    ["atlas-2e618eeb079b", 382],
    ["atlas-28aecf54745d", 397],
    ["atlas-37c09417c72c", 2],
    ["atlas-6063f338b9c3", 3],
    ["atlas-07455089c2e9", 2],
    ["atlas-167a941cfe11", 14],
  ]) {
    for (const f of readdirSync(
      new URL("../campagnes/" + version + "/", import.meta.url),
    )) {
      if (f === "README.md") continue;
      assert.match(f, /^[1-9]\d*\.txt$/);
      const lot = Number(f.split(".")[0]);
      assert.ok(lot <= total);
      const claim = reservation(lot, version);
      assert.ok(claim);
      if (claim.state === "active") {
        const owner = claim.owner.toLowerCase();
        assert.ok(!active.has(owner), "Un seul lot actif par compte");
        active.add(owner);
      }
    }
  }
});
test("Projection publique, ordre familial et reprise bornée sans réseau", () => {
  const src = init(":memory:"),
    out = init(":memory:");
  try {
    track(src, "agent:confidentiel");
    src.exec(
      "create table frontier(source,id,seq);delete from queue;insert into protected_people values('Q8','secret');insert into review values('Q9','identity','secret');insert into queue values('Q1','done',0,null),('Q8','pending',1,'Q1'),('Q9','pending',1,'Q1'),('Q2','pending',1,'Q1');insert into frontier values('wikidata','Q2',42)",
    );
    src
      .prepare(
        "insert into people(id,name,normalized,source,facts) values('Q1','Exemple','exemple',?,?)",
      )
      .run(
        "https://www.wikidata.org/w/index.php?oldid=123",
        JSON.stringify([
          {
            source: "https://www.wikidata.org/w/index.php?oldid=123#Q1$abc",
            qualifiers: { P1: [{ id: "Q8" }] },
            private: "secret",
          },
        ]),
      );
    for (let i = 10; i < 110; i++)
      src.prepare("insert into queue(id,priority) values(?,9)").run("Q" + i);
    const verified = init(":memory:");
    try {
      for (const { id } of src
        .prepare("select id from queue where state='pending'")
        .iterate()) {
        verified
          .prepare(
            "insert into people(id,name,normalized,source,facts) values(?, 'Test','test','https://www.wikidata.org/w/index.php?oldid=123','[]')",
          )
          .run(id);
        verified
          .prepare("insert into queue(id,state) values(?,'done')")
          .run(id);
      }
      verified.exec(
        "insert into people(id,name,normalized,source,facts) values('Q1','Exemple','exemple','https://www.wikidata.org/w/index.php?oldid=123','[]')",
      );
      verifyExamples(verified);
      assert.equal(snapshot(src, out, verified).pending, 101);
    } finally {
      verified.close();
    }

    assert.doesNotMatch(
      out.prepare("select facts from people").get().facts,
      /secret|Q8/,
    );
    assert.equal(contributors(out)[0].author, "Agents");
    assert.equal(contributors(out)[0].cards, 1);
    assert.equal(
      out
        .prepare("select count(*) n from sqlite_master where name='edit_log'")
        .get().n,
      0,
    );
    assert.equal(report(out).remaining, 101);
    assert.equal(report(out).campaign, campaignKey(out));
    assert.throws(() => reservation(1, "../escape"), /Campagne/);
    const work = lotPlan(out, 1);
    assert.equal(work.next().id, "Q2");
    assert.throws(() => receipt(out, 1));
    out.exec(
      "update queue set state='done' where id in (select id from campaign where lot=1)",
    );
    assert.equal(work.next(), null);
    assert.deepEqual(receipt(out, 1).evidence, []);
    assert.equal(receipt(out, 1).campaign, edition(out));
    out.exec("UPDATE campaign SET lot=22 WHERE position=1");
    assert.throws(() => edition(out), /pistes/);
    out.exec("UPDATE campaign SET lot=1 WHERE position=1");
    assert.equal(receipt(out, 1).processed, 20);
    assert.equal(lotPlan(out, 2).next().id, "Q29");
    assert.equal(lotPlan(out, 6).next().id, "Q109");
    assert.throws(() => lotPlan(out, 7));
  } finally {
    src.close();
    out.close();
  }
});
import { branchPicks } from "../live/branches.mjs";
test("Un pont entre îlots passe avant la quantité, sans rapprochement automatique", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  db.exec(`insert into people(id,name,normalized,source,facts) values('A','A','a','test','[]'),('B','B','b','test','[]'),('C','C','c','test','[]');
 insert into links values('A','B','parent',null,'test','[]');
 insert into queue(id) values('X'),('Y'),('Z'),('K');
 insert into edges(a,b,source) values('X','A','1'),('X','B','2'),('A','X','3'),('Y','B','4'),('Z','A','5'),('Z','C','6'),('K','B','7'),('K','C','8');
 insert into protected_people values('K','test');`);
  const picks = branchPicks(db, true);
  assert.deepEqual(
    picks.map((r) => [r.id, r.bridges, r.pending]),
    [
      ["A", 1, 2],
      ["C", 1, 1],
      ["B", 0, 2],
    ],
  );
  assert.equal(db.prepare("select count(*) n from links").get().n, 1);
  assert.ok(!JSON.stringify(picks).includes("K"));
  db.exec("insert into links values('B','C','spouse',null,'test','[]')");
  assert.ok(branchPicks(db, true).every((p) => !p.bridges));
});

test("Une piste devenue privée après la sauvegarde disparaît de la campagne et des références", (t) => {
  const src = init(":memory:"),
    current = init(":memory:"),
    out = init(":memory:");
  t.after(() => {
    src.close();
    current.close();
    out.close();
  });
  src.exec(
    "create table frontier(source,id,seq);delete from queue;insert into queue values('Q1','done',0,null),('Q2','pending',1,'Q1'),('Q3','pending',1,'Q1'),('Q4','pending',1,'Q1')",
  );
  src
    .prepare(
      "insert into people(id,name,normalized,source,facts) values('Q1','Test','test','https://www.wikidata.org/w/index.php?oldid=123',?)",
    )
    .run(
      JSON.stringify([
        {
          source: "https://www.wikidata.org/w/index.php?oldid=123#Q1$abc",
          qualifiers: {
            P1: [{ id: "Q2" }],
            P2: [{ id: "Q5" }],
            P1480: [
              { id: "Q2", "numeric-id": 2 },
              { id: "Q5727902", hidden: "Q5" },
            ],
          },
        },
      ]),
    );
  current.exec(
    "insert into protected_people values('Q2','private');insert into queue values('Q2','pending',1,'Q1'),('Q3','done',1,'Q1'),('Q4','done',1,'Q1');insert into people(id,name,normalized,source,facts) values('Q4','Test','test','https://www.wikidata.org/w/index.php?oldid=123','[]')",
  );
  src.exec("insert into queue values('Q5','pending',1,'Q1')");
  current.exec("insert into queue values('Q5','pending',1,'Q1')");
  const previous = JSON.parse(
    src.prepare("select facts from people").get().facts,
  );
  previous.push({
    kind: "archive",
    source: "https://lobid.org/gnd/1234.json",
    value: "Q2 (GND 4321)",
    property: "hasParent",
    label: "GND · parent · concordance",
  });
  src.prepare("update people set facts=?").run(JSON.stringify(previous));
  current.exec(
    "insert into people(id,name,normalized,source,facts) values('Q1','Test','test','https://www.wikidata.org/w/index.php?oldid=123','[]')",
  );
  verifyExamples(current);
  assert.equal(snapshot(src, out, current).pending, 1);
  assert.doesNotMatch(
    out.prepare("select facts from people").get().facts,
    /Q5\b|numeric-id|hidden/,
  );
  assert.deepEqual(
    JSON.parse(out.prepare("select facts from people").get().facts)[0]
      .qualifiers.P1480,
    [{}, { id: "Q5727902" }],
  );
  assert.equal(checkExclusions(current, out), 1);
  assert.equal(out.prepare("select id from campaign").get().id, "Q4");
  current.exec("update queue set state='pending' where id='Q4'");
  assert.throws(() => checkExclusions(current, out), /refusé/);
  current.exec("update queue set state='done' where id='Q4'");
  current.exec("insert into review values('Q4','identity','test')");
  assert.throws(() => checkExclusions(current, out), /refusé/);
  current.exec("delete from review");
  out.exec("update people set description='Ref Q2'");
  assert.throws(() => checkExclusions(current, out), /refusé/);
});

import { relationVocabulary as vocab } from "../live/quality.mjs";
test("Les ponts ignorent les cycles et les filiations contestées, même déclarées deux fois", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  const proof = JSON.stringify({
    qualifiers: { P5102: [{ id: vocab.disputed[0] }] },
  });
  db.exec(`insert into people(id,name,normalized,source,facts) values('A','A','a','test','[]'),('B','B','b','test','[]');
 insert into links values('A','B','parent',null,'test','[${proof}]');
 insert into queue(id) values('X');
 insert into edges(a,b,kind,source) values('X','A','parent','1'),('X','B','parent','2');`);
  assert.deepEqual(
    branchPicks(db, true).map((x) => x.bridges),
    [1, 1],
  );
  db.exec(
    `insert into edges(a,b,kind,source,evidence) values('X','A','parent','3','${proof}')`,
  );
  assert.deepEqual(
    branchPicks(db, true).map((x) => [x.id, x.bridges]),
    [["B", 0]],
  );
  db.exec(
    "delete from edges where source='3'; update links set evidence='[]';insert into links values('B','A','parent',null,'test','[]')",
  );
  assert.deepEqual(
    branchPicks(db, true).map((x) => x.bridges),
    [1, 1],
  );
  db.exec("delete from queue");
  assert.deepEqual(branchPicks(db, false), []);
  db.exec(
    "delete from links where a='B';insert into protected_people values('A','test')",
  );
  assert.deepEqual(branchPicks(db, false), []);
});

test("Export et contrôle exigent une preuve par révision, y compris pour les pistes", (t) => {
  const src = init(":memory:"),
    current = init(":memory:"),
    out = init(":memory:");
  t.after(() => {
    src.close();
    current.close();
    out.close();
  });
  src.exec("create table frontier(source,id,seq);delete from queue");
  const base = "https://www.wikidata.org/w/index.php?oldid=";
  for (let i = 1; i <= 7; i++) {
    const id = "Q" + i;
    for (const db of [src, current]) {
      const pending = db === src && i > 5;
      db.prepare("insert into queue(id,state,priority) values(?,?,1)").run(
        id,
        pending ? "pending" : "done",
      );
      if (!pending)
        db.prepare(
          "insert into people(id,name,normalized,source,facts) values(?,'Test','test',?,'[]')",
        ).run(id, base + (db === current && i === 2 ? 11 : 10));
    }
  }
  src.exec("insert into links values('Q1','Q2','parent',null,'source','[]')");
  verifyExamples(current);
  current.exec(
    "delete from visibility_proofs where id in ('Q3','Q6');update visibility_proofs set basis='https://fr.wikipedia.org.exemple.test/wiki/Test' where id='Q4';update visibility_proofs set checked=0 where id='Q5'",
  );
  const summary = snapshot(src, out, current);
  assert.deepEqual([summary.people, summary.links, summary.pending], [1, 0, 1]);
  assert.equal(out.prepare("select id from campaign").get().id, "Q7");
  assert.equal(out.prepare("select id from people").get().id, "Q1");
  checkExclusions(current, out);
  out.prepare("update people set source=?").run(base + 12);
  assert.throws(() => checkExclusions(current, out), /refusé/);
  out.prepare("update people set source=?").run(base + 10);
  current.exec("delete from visibility_proofs where id='Q7'");
  assert.throws(() => checkExclusions(current, out), /refusé/);
  current.exec("drop table visibility_proofs");
  assert.throws(() => checkExclusions(current, out), /refusé/);
});
test("La preuve de visibilité est locale et absente du lecteur distribué", () => {
  const src = init(":memory:");
  const out = init(":memory:");
  try {
    plan(src);
    const url = "https://fr.wikipedia.org/wiki/Exemple";
    ingest(src, {
      id: "Q11",
      lastrevid: 15,
      labels: { fr: { value: "Exemple" } },
      claims: { P31: [{ mainsnak: { datavalue: { value: { id: "Q5" } } } }] },
      sitelinks: { frwiki: { title: "Exemple", url } },
    });
    assert.equal(
      src.prepare("select basis from visibility_proofs").get().basis,
      url,
    );
    assert.equal(snapshot(src, out).people, 1);
    assert.equal(
      out
        .prepare("select 1 from sqlite_master where name='visibility_proofs'")
        .get(),
      undefined,
    );
    assert.equal(out.prepare("select facts from people").get().facts, "[]");
  } finally {
    src.close();
    out.close();
  }
});

import { recover, historicBasis } from "../live/visibility.mjs";
test("Reprise datée et filtrage indépendant des lieux dans les anciennes éditions", () => {
  const db = init(":memory:"),
    out = init(":memory:");
  try {
    plan(db);
    const source = "https://www.wikidata.org/w/index.php?oldid=123";
    const death = {
      kind: "death",
      property: "P570",
      rank: "normal",
      source: source + "#Q1$abc",
      time: { time: "+1900-00-00T00:00:00Z", precision: 9 },
    };
    const place = {
      kind: "residence",
      property: "P551",
      source: source + "#Q1$pl",
      target: "Q90",
    };
    const p = { id: "Q1", source };
    const birth = {
      ...death,
      kind: "birth",
      property: "P569",
      time: { time: "+1700-00-00T00:00:00Z", precision: 9 },
    };
    assert.equal(historicBasis(p, [birth]), "P569");
    for (const bad of [
      { ...death, rank: "deprecated" },
      { ...death, source: source + "#Q10$abc" },
      { ...death, source: source + "4#Q1$abc" },
      { ...birth, time: { ...birth.time, precision: 7 } },
      { ...birth, time: { ...birth.time, time: "+2000-00-00T00:00:00Z" } },
      { ...death, time: null },
    ])
      assert.equal(historicBasis(p, [bad]), null);
    const add = db.prepare(
      "insert into people(id,name,normalized,source,facts) values(?,?,?,?,?)",
    );
    for (let i = 1; i <= 104; i++) {
      const id = "Q" + i;
      add.run(
        id,
        "Exemple",
        "exemple",
        source,
        JSON.stringify(
          i === 2
            ? [{ ...place, source: source + "#Q2$pl" }]
            : [{ ...death, source: source + "#" + id + "$abc" }, place],
        ),
      );
      db.prepare("insert into queue(id,state) values(?,'done')").run(id);
    }
    db.exec(
      "insert into protected_people values('Q3','test');insert into review values('Q4','identity','test')",
    );
    assert.deepEqual(recover(db), {
      examined: 102,
      historical: 101,
      unresolved: 1,
      inserted: 0,
    });
    assert.equal(recover(db, true).inserted, 101);
    assert.equal(recover(db, true).examined, 1);
    db.exec(
      "insert into visibility_proofs(id,source,basis) select id,source,'https://fr.wikipedia.org/wiki/Exemple' from people where id='Q2'",
    );
    snapshot(db, out);
    assert.throws(() => recover(out, true), /locale/);
    assert.equal(
      out.prepare("select facts from people where id='Q2'").get().facts,
      "[]",
    );
    assert.match(
      out.prepare("select facts from people where id='Q1'").get().facts,
      /P551/,
    );
    assert.equal(checkExclusions(db, out), 2);
    out
      .prepare("update people set facts=? where id='Q2'")
      .run(JSON.stringify([place]));
    assert.throws(() => checkExclusions(db, out), /refusé/);
  } finally {
    db.close();
    out.close();
  }
});
