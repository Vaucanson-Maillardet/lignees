import { test } from "node:test";
import assert from "node:assert/strict";
import { init } from "../live/collect.mjs";
import { metrics } from "../live/metrics.mjs";
import {
  frenchName,
  frenchText,
  needsFrench,
  cleanDates,
} from "../live/french.mjs";
test("Normaliser les titres et les liens sans traduire un patronyme", () => {
  assert.equal(
    frenchName("Ava, Duchess of Cornwall"),
    "Ava, duchesse de Cornouailles",
  );
  assert.equal(frenchName("Robin King"), "Robin King");
  assert.equal(
    frenchText("German actress (1800–1850)"),
    "Actrice allemande (1800–1850)",
  );
  assert.equal(frenchText("Dutch poet"), "Poète néerlandais");
  assert.equal(frenchText("King of Ireland"), "Roi d’Irlande");
  assert.equal(frenchText("younger sister of Ada"), "Sœur cadette d’Ada");
  assert.equal(frenchText("independent publisher"), "Éditeur indépendant");
  assert.equal(needsFrench("English writer and historian"), true);
  assert.equal(needsFrench("Roi de France"), false);
});
test("Comptages, horodatage et correction réversible sans perte des preuves", () => {
  const db = init(":memory:");
  try {
    const facts = JSON.stringify([
      { kind: "birth", date: "0800", time: { precision: 7 } },
      { kind: "death", date: "0799", time: { precision: 9 } },
    ]);
    db.prepare(
      "insert into people(id,name,normalized,source,facts,birth,death) values('A','A','a','test',?,'0800','0799')",
    ).run(facts);
    db.exec(
      "insert into people(id,name,normalized,source,facts) values('B','B','b','test','[]'),('C','C','c','test','[]');insert into links values('A','B','parent',null,'test','[]')",
    );
    assert.equal(cleanDates(db).changed, 1);
    assert.equal(cleanDates(db).changed, 0);
    assert.equal(
      db.prepare("select facts from people where id='A'").get().facts,
      facts,
    );
    assert.equal(metrics(db, false).free, 1);
    assert.equal(metrics(db, false).timeline.at(-1).total, 3);
    assert.equal(metrics(db, true).timeline.at(-1).total, 1);
    db.exec("delete from links");
    assert.equal(metrics(db, true).timeline.at(-1).total, 0);
  } finally {
    db.close();
  }
});
