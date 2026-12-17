import { test } from "node:test";
import assert from "node:assert/strict";
import { init, initVisibility } from "../live/collect.mjs";
import { orderedAudit } from "../live/ordered-audit.mjs";
import { orderedPlan } from "../live/ordered.mjs";

test("Le bilan écarte les dossiers fragiles des deux côtés d’un rapprochement et ne révèle aucun identifiant", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  const roots = ["Q121", "Q122"];
  const work = orderedPlan(db, "test", roots);
  db.prepare("insert into meta values('orderedSource',?)").run(work.source);
  assert.throws(
    () => orderedAudit(db, { roots: roots.toReversed() }),
    /différent/,
  );
  for (let n = 121; n <= 129; n++) {
    const id = "Q" + n,
      source = "https://www.wikidata.org/w/index.php?oldid=" + n;
    db.prepare(
      "insert into people(id,name,normalized,source,facts) values(?,?,?,?,?)",
    ).run(id, "Fictif " + n, "f" + n, source, "[]");
    db.prepare(
      "insert into visibility_proofs(id,source,basis) values(?,?,?)",
    ).run(id, source, n === 125 ? "kin:P26" : "P570");
    if (n === 123)
      db.prepare("insert into review values(?,'identity',?)").run(id, source);
    if (n < 129)
      db.prepare("insert into visited values(?,?,?,'done')").run(
        work.source,
        id,
        roots[n % 2],
      );
  }
  db.prepare("insert into visited values(?,?,?,'review')").run(
    work.source,
    "Q120",
    roots[0],
  );
  const audit = orderedAudit(db, { roots });
  for (const p of db.prepare("select id, name, source from people").iterate()) {
    const facts = [{ kind: "birth", source: p.source + "#" + p.id + "$a" }];
    if (p.id === "Q129")
      facts.push({
        kind: "alias",
        value: "Fictif 121",
        source: p.source + "#" + p.id + "$b",
      });
    if (p.id === "Q124") {
      facts[0].localOnly = true;
      facts[0].reviewOf = facts[0].source;
    }
    if (p.id === "Q128") facts[0].source = "autre";
    if (p.id === "Q122") p.description = "ancêtre mythique de la cité fictive";
    const links = p.id === "Q126" ? [{ source: "test", evidence: "[]" }] : [];
    audit.observe(
      { ...p, birth: p.id === "Q121" ? "1730" : "1730-11-18", facts, links },
      p.id === "Q127" ? ["Dates divergentes"] : [],
    );
  }
  const result = audit.report();
  assert.deepEqual(result.atlas, {
    visits: 9,
    reviewVisits: 1,
    visible: 9,
    supported: 7,
    issues: 3,
    possibleDuplicates: 2,
    missingEvidence: 3,
    candidates: 0,
  });
  assert.equal(result.families.length, 2);
  assert.equal(result.families[0].candidates, 0);
  assert.equal(result.families[0].reviewVisits, 1);
  assert.equal(result.families[1].possibleDuplicates, 1);
  assert.doesNotMatch(JSON.stringify(result), /Q12|1730|Fictif|wikidata/);
  assert.deepEqual(audit.report(), result);
});
