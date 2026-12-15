import { track } from "../live/journal.mjs";
import { contributors } from "../live/metrics.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { init } from "../live/collect.mjs";
import { snapshot } from "../live/publish.mjs";
import {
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
  for (const f of readdirSync(
    new URL("../campagnes/atlas-2026-12-15/", import.meta.url),
  )) {
    if (f === "README.md") continue;
    assert.match(f, /^[1-9]\d*\.txt$/);
    const lot = Number(f.split(".")[0]);
    assert.ok(lot <= 367);
    assert.ok(reservation(lot));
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
    assert.equal(snapshot(src, out).pending, 101);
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
    const work = lotPlan(out, 1);
    assert.equal(work.next().id, "Q2");
    assert.throws(() => receipt(out, 1));
    out.exec(
      "update queue set state='done' where id in (select id from campaign where lot=1)",
    );
    assert.equal(work.next(), null);
    assert.deepEqual(receipt(out, 1).evidence, []);
    assert.equal(lotPlan(out, 2).next().id, "Q109");
    assert.throws(() => lotPlan(out, 3));
  } finally {
    src.close();
    out.close();
  }
});
