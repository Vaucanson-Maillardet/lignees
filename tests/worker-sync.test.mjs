import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const src = readFileSync(
  new URL("../live/web/forest.js", import.meta.url),
  "utf8",
);
const { mergeGraph, mergeSnapshot, graphMessage, applyStep, sameNeighborhood } =
  runInNewContext(
    src +
      "\n({mergeGraph,mergeSnapshot,graphMessage,applyStep,sameNeighborhood})",
  );
const lock = { id: "lock-1", name: "Fiche privée", masked: true };
const link = (from, to, kind = "parent") => ({ from, to, kind });
const person = (id) => ({ id, name: "Exemple " + id });
function initial() {
  return {
    epoch: "e",
    revision: 1,
    people: [person("a"), person("b"), person("c"), lock],
    links: [link("a", "b"), link("a", "lock-1"), link("b", "c", "sibling")],
  };
}
function patch(people, links, revision = 2) {
  return {
    epoch: "e",
    revision,
    sameLocks: true,
    people,
    links,
    events: [{ name: "Hors arbre" }],
  };
}
function replay(old, next) {
  const msg = structuredClone(graphMessage(old, next, "a"));
  assert.ok(!msg.model);
  assert.doesNotMatch(JSON.stringify(msg), /Hors arbre|lock-1/);
  const worker = msg.edits.reduce(applyStep, structuredClone(old));
  assert.deepEqual(
    structuredClone(worker.people),
    structuredClone(next.people),
  );
  assert.deepEqual(structuredClone(worker.links), structuredClone(next.links));
}
test("Deux révisions et suppression d’un lien pendant le calcul, sans renvoyer les cartes privées", () => {
  const a = initial();
  const before = JSON.stringify(a);
  const b = mergeGraph(a, patch([person("d")], [link("c", "d")]));
  const c = mergeGraph(
    b,
    patch(
      [{ ...person("b"), birth: "1900" }],
      [{ ...link("a", "b"), role: "mother" }],
      3,
    ),
  );
  const d = mergeGraph(c, patch([person("e")], [link("d", "e")], 4));
  assert.equal(JSON.stringify(a), before);
  assert.deepEqual(
    [...d.people].map((p) => p.id),
    ["a", "b", "c", "d", "e", "lock-1"],
  );
  assert.equal(d.links.length, 4);
  assert.equal(d.links[0].role, "mother");
  replay(a, d);
  replay(b, d);
  replay(c, d);
  const view = { components: [], loose: [a.people[0]] };
  assert.equal(sameNeighborhood(a, b, view), true);
  assert.equal(sameNeighborhood(a, d, view), false);
  assert.equal(mergeGraph(d, patch([person("e")], [link("d", "e")], 5)), d);
});
test("Verrous, réinitialisation et historique dépassé déclenchent un transfert complet", () => {
  const a = initial();
  const pub = mergeGraph(a, { ...patch([], []), sameLocks: false });
  assert.ok(graphMessage(a, pub, "a").model);
  assert.ok(!JSON.stringify(pub).includes("lock-1"));
  const reset = mergeGraph(pub, {
    ...patch([person("x")], []),
    reset: true,
    epoch: "other",
  });
  assert.ok(graphMessage(pub, reset, "x").model);
  let g = a;
  for (let i = 0; i < 17; i++)
    g = mergeGraph(g, patch([person("n" + i)], [], i + 2));
  assert.ok(graphMessage(a, g, "a").model);
  const other = mergeGraph(a, patch([person("else")], []));
  assert.ok(graphMessage(g, other, "a").model);
});
test("Le résultat incrémental garde exactement l’ordre des cartes et liens du calcul complet", () => {
  let g = initial();
  for (let i = 0; i < 64; i++) {
    const id = "n" + i,
      previous = i ? "n" + (i - 1) : "b";
    const change = patch(
      [person(id), person(previous)],
      [link(previous, id), link("a", id)],
      i + 2,
    );
    const expected = mergeSnapshot(g, change);
    const next = mergeGraph(g, change);
    assert.equal(JSON.stringify(expected), JSON.stringify(next));
    replay(g, next);
    g = next;
  }
});
test("Un changement sur une fiche ajoutée actualise les deux extrémités, y compris derrière un verrou", () => {
  const a = initial();
  const b = mergeGraph(a, patch([person("n")], [link("c", "n")]));
  const c = mergeGraph(
    b,
    patch(
      [{ ...person("n"), name: "Nom corrigé" }],
      [{ ...link("c", "n"), role: "father" }],
      3,
    ),
  );
  assert.equal(c.people.at(-2).name, "Nom corrigé");
  assert.equal(c.people.at(-1), lock);
  assert.equal(c.links.at(-1).role, "father");
  const d = mergeGraph(c, patch([person("a")], [link("a", "b")], 4));
  assert.equal(c, d);
  replay(a, c);
  const masked = { ...lock, id: "lock-2" };
  const e = mergeGraph(c, {
    ...patch([masked], [link("a", "lock-2")], 5),
    sameLocks: false,
  });
  assert.ok(graphMessage(c, e, "a").model);
  assert.doesNotMatch(JSON.stringify(e), /lock-1/);
  const f = mergeGraph(e, patch([person("z")], [link("z", "n")], 6));
  assert.equal(f.people.at(-1), masked);
  assert.equal(f.links.at(-1).to, "n");
  replay(e, f);
});
