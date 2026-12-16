import test from "node:test";
import assert from "node:assert/strict";
import { init, ingest, initVisibility } from "../live/collect.mjs";
import { publicCount } from "../live/eligibility.mjs";
import { orderedPlan } from "../live/ordered.mjs";
import { profileWork } from "../live/profile.mjs";

const date = (year) => ({ time: year + "-00-00T00:00:00Z", precision: 9 });
function entity(id, data) {
  const claims = {};
  for (const [property, values] of Object.entries({
    P31: [{ id: "Q5" }],
    ...data,
  })) {
    claims[property] = values.map((value, i) => ({
      id: id + "$" + property + i,
      rank: "normal",
      mainsnak: { datavalue: { value } },
    }));
  }
  return { id, lastrevid: 42, labels: { fr: { value: id } }, claims };
}
test("Un conjoint médiéval déjà visité est réexaminé sur la même révision sans réouvrir la pile", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  const work = orderedPlan(db, "test", ["Q301", "Q302"]);
  const partner = entity("Q301", { P26: [{ id: "Q302" }] });
  const anchor = entity("Q302", {
    P570: [date("+1420")],
    P26: [{ id: "Q301" }],
  });
  const task = work.next();
  ingest(db, partner);
  work.advance(task, [[], [], [], [], ["Q302"]]);
  const other = work.next();
  ingest(db, anchor);
  work.advance(other, [[], [], [], [], ["Q301"]]);
  const profile = profileWork(db, work.source);
  const request = profile.next();
  assert.equal(request.type, "historical");
  assert.deepEqual(request.ids, ["Q301"]);
  profile.recheck(request, { ...partner, lastrevid: 43 }, ingest);
  assert.ok(
    db.prepare("select id from protected_people where id='Q301'").get(),
  );
  profile.recheck(request, partner, ingest);
  assert.equal(work.next(), null);
  assert.equal(db.prepare("select count(*) n from visited").get().n, 2);
  const p = db.prepare("select * from people where id='Q301'").get();
  assert.equal(p.death, null);
  const inference = JSON.parse(p.facts).find((f) => f.inferred);
  assert.match(inference.value, /conjoint décédé en 1420/);
  assert.ok(inference.source.endsWith("#Q302$P5700"));
  assert.equal(
    db.prepare("select count(*) n from links where kind='spouse'").get().n,
    1,
  );
  assert.equal(publicCount(db), 1);
});
test("Une date antique arrivée après la visite déclenche un contrôle limité au parcours", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  const work = orderedPlan(db, "test", ["Q501"]);
  const task = work.next();
  const partner = entity("Q501", {});
  ingest(db, partner);
  work.advance(task, []);
  ingest(db, entity("Q502", {}));
  ingest(
    db,
    entity("Q503", {
      P570: [date("-0081")],
      P26: [{ id: "Q501" }, { id: "Q502" }],
    }),
  );
  const profile = profileWork(db, work.source);
  const request = profile.next();
  assert.equal(request.type, "historical");
  assert.deepEqual(request.ids, ["Q501"]);
  profile.recheck(request, partner, ingest);
  assert.notEqual(profile.next()?.type, "historical");
  assert.ok(
    db.prepare("select id from protected_people where id='Q502'").get(),
  );
  assert.equal(
    db.prepare("select death from people where id='Q501'").get().death,
    null,
  );
  assert.equal(publicCount(db), 1);
});

test("La présomption historique refuse une date récente, un lien contesté, une identité douteuse ou une propagation", (t) => {
  for (const mode of [
    "récent",
    "contestation",
    "identité",
    "moderne",
    "propagation",
    "conflit",
    "enfant",
  ]) {
    const db = init(":memory:");
    t.after(() => db.close());
    const anchor = entity("Q401", {
      P570:
        mode === "conflit"
          ? [date("+1433"), date("+1434")]
          : [date(mode === "moderne" ? "+1980" : "+1433")],
      [mode === "enfant" ? "P25" : "P26"]: [{ id: "Q402" }],
    });
    if (mode === "contestation")
      anchor.claims.P26[0].qualifiers = {
        P5102: [{ datavalue: { value: { id: "Q18912752" } } }],
      };
    ingest(db, anchor);
    if (mode === "identité")
      db.exec("insert into review values('Q402','identity','test')");
    const person = entity(
      "Q402",
      mode === "récent" ? { P569: [date("+2001")] } : { P40: [{ id: "Q403" }] },
    );
    const ok = mode === "propagation" || mode === "enfant";
    assert.equal(!!ingest(db, person), ok, mode);
    assert.equal(ingest(db, entity("Q403", {})), undefined);
  }
});

test("Une date vers une année ne remplace ni ne disqualifie une date indépendante du proche", (t) => {
  for (const mode of ["compatible", "seule", "récente", "divergente"]) {
    const db = init(":memory:");
    t.after(() => db.close());
    const relative = entity("Q601", {
      P569: [date(mode === "récente" ? "+2003" : "+1430")],
      P570: mode === "seule" ? [] : [date("+1490")],
      P25: [{ id: "Q602" }],
    });
    relative.claims.P569[0].qualifiers = {
      P1480: [{ datavalue: { value: { id: "Q5727902" } } }],
    };
    if (mode === "divergente") {
      relative.claims.P570 = ["01", "02"].map((day, i) => ({
        ...relative.claims.P570[0],
        id: "Q601$day" + i,
        mainsnak: {
          datavalue: {
            value: { time: "+1490-01-" + day + "T00:00:00Z", precision: 11 },
          },
        },
      }));
    }
    ingest(db, relative);
    assert.equal(!!ingest(db, entity("Q602", {})), mode === "compatible", mode);
    if (mode === "compatible") {
      const p = db.prepare("select * from people where id='Q602'").get();
      const proof = JSON.parse(p.facts).find((f) => f.inferred);
      assert.match(proof.value, /enfant décédé en 1490/);
      assert.ok(proof.source.endsWith("#Q601$P5700"));
      assert.equal(p.death, null);
    }
  }
});

test("Une naissance médiévale approximative requiert un proche daté compatible", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  ingest(
    db,
    entity("Q701", {
      P570: [date("+0890")],
      P26: ["Q702", "Q703", "Q704", "Q705"].map((id) => ({ id })),
    }),
  );
  for (const [id, year, qualifier] of [
    ["Q702", "+0820", "Q5727902"],
    ["Q703", "+1600", "Q5727902"],
    ["Q704", "+2010", "Q5727902"],
    ["Q705", "+0825", "Q18122778"],
    ["Q706", "+0820", "Q5727902"],
  ]) {
    const person = entity(id, { P569: [date(year)] });
    person.claims.P569[0].qualifiers = {
      P1480: [{ datavalue: { value: { id: qualifier } } }],
    };
    assert.equal(!!ingest(db, person), id === "Q702", id);
  }
  const card = db.prepare("select * from people where id='Q702'").get();
  assert.equal(card.death, null);
  const facts = JSON.parse(card.facts);
  assert.equal(
    facts.find((f) => f.kind === "birth").qualifiers.P1480[0].id,
    "Q5727902",
  );
  assert.match(facts.find((f) => f.inferred).source, /#Q701\$P5700$/);
  assert.equal(publicCount(db), 1);
});

test("Un siècle ancien reste une période sans année de naissance inventée", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  for (const [id, year, precision] of [
    ["Q711", "+0950", 7],
    ["Q712", "+1910", 8],
    ["Q713", "+1850", 7],
  ]) {
    const person = entity(id, { P569: [{ ...date(year), precision }] });
    assert.equal(!!ingest(db, person), id === "Q711");
  }
  const p = db.prepare("select * from people where id='Q711'").get();
  assert.equal(p.birth, null);
  assert.equal(p.death, null);
  assert.equal(publicCount(db), 0);
});

test("Une date récente contradictoire empêche la déduction et la publication historique", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  initVisibility(db);
  const old = date("-0040"),
    recent = date("+2020");
  for (const [i, data] of [
    { P569: [old, recent] },
    { P2348: [{ id: "Q17167" }], P1317: [recent] },
    { P1317: [old], P2031: [recent] },
    { P569: [recent], P2031: [old] },
  ].entries()) {
    assert.equal(ingest(db, entity("Q" + (201 + i), data)), undefined);
  }
  assert.equal(
    db.prepare("select count(*) n from protected_people").get().n,
    4,
  );
  assert.equal(publicCount(db), 0);
});

test("Deux pères concurrents ne deviennent pas visibles par la naissance antique de l’enfant", (t) => {
  const db = init(":memory:");
  t.after(() => db.close());
  ingest(
    db,
    entity("Q301", {
      P569: [date("-0040")],
      P22: [{ id: "Q302" }, { id: "Q303" }],
      P25: [{ id: "Q304" }],
    }),
  );
  assert.equal(ingest(db, entity("Q302", {})), undefined);
  assert.equal(ingest(db, entity("Q303", {})), undefined);
  assert.equal(ingest(db, entity("Q304", {})), true);
  assert.equal(publicCount(db), 1);
});
