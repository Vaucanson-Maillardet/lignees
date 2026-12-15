import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const src = ["../ui/geometry.js", "../live/web/forest.js"]
  .map((p) => readFileSync(new URL(p, import.meta.url), "utf8"))
  .join("\n");
const { clearBranch, clearDrawing, sameNeighborhood } = runInNewContext(
  src + "\n({clearBranch,clearDrawing,sameNeighborhood})",
  { isParent: (e) => e.kind === "parent" },
);
test("Un ancêtre à deux profondeurs ne coupe pas les branches des grands-parents", () => {
  const people = Array.from({ length: 14 }, (_, i) => ({
    id: String(i),
    name: "Exemple " + i,
  }));
  const links = [
    [1, 0],
    [2, 0],
    [1, 7],
    [2, 7],
    [3, 1],
    [4, 1],
    [5, 2],
    [6, 2],
    [8, 3],
    [9, 3],
    [10, 4],
    [11, 4],
    [8, 10],
    [9, 10],
    [12, 5],
    [13, 5],
  ].map(([a, b]) => ({ from: String(a), to: String(b), kind: "parent" }));
  const model = { people, links };
  const layout = clearBranch(model, "0");
  const c = layout.components[0];
  assert(clearDrawing(c));
  const at = (i) => c.nodes.find((n) => n.p.id === String(i));
  for (const [i, p, q] of [
    [0, 1, 2],
    [1, 3, 4],
    [2, 5, 6],
  ]) {
    const child = at(i);
    assert.equal(at(p).y, child.y - 250);
    assert.equal(at(q).y, child.y - 250);
    const union = (at(p).x + at(q).x) / 2;
    const trunk = "M" + union + " " + at(p).y + " V";
    assert(
      c.svg
        .split("</g>")
        .some(
          (g) =>
            g.includes(trunk) &&
            g.includes("M" + child.x + " ") &&
            g.includes(" V" + child.y + '"'),
        ),
      "Filiation manquante " + i,
    );
  }
  assert(
    sameNeighborhood(
      model,
      { people: [...people, { id: "other" }], links },
      layout,
    ),
  );
  assert(
    !sameNeighborhood(
      model,
      { people, links: [...links, { from: "1", to: "other", kind: "parent" }] },
      layout,
    ),
  );
});
test("Deux branches avec neuf enfants communs restent reliées au foyer initial", () => {
  const people = Array.from({ length: 17 }, (_, i) => ({
    id: String(i),
    name: "Exemple " + i,
    birth: String(1700 + i),
  }));
  const links = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 4],
    [2, 5],
    [3, 6],
    [5, 7],
    ...Array.from({ length: 9 }, (_, i) => [
      [4, i + 8],
      [6, i + 8],
    ]).flat(),
  ].map(([a, b]) => ({ from: String(a), to: String(b), kind: "parent" }));
  const layout = clearBranch({ people, links }, "0");
  const c = layout.components[0];
  assert.equal(c.nodes.length, people.length);
  assert(clearDrawing(c));
  for (const n of c.nodes)
    if (n.p.id !== "0") {
      assert(
        c.svg.includes("M" + n.x + " " + (n.y - 125) + " V" + n.y + '"'),
        n.p.id,
      );
    }
  assert.equal(layout.deferred.length, 9);
  assert.equal(new Set(layout.deferred.map((e) => e.to)).size, 9);
});

test("Les cases spatiales couvrent toutes les cartes qui touchent les bords", () => {
  const visible = runInNewContext(src + "\nvisiblePoints");
  const layout = {
    points: new Map(
      Array.from({ length: 5000 }, (_, i) => [
        i,
        { x: ((i % 100) - 50) * 200, y: (Math.floor(i / 100) - 25) * 110 },
      ]),
    ),
  };
  for (const [x, y, k] of [
    [90, 53, 1],
    [-300, -220, 2],
    [1024, 1024, 0.5],
    [0, 0, 0.001],
  ]) {
    const found = new Set(visible(layout, x, y, k, 1100, 700));
    for (const p of layout.points.values()) {
      if (
        x + k * (p.x + 90) >= 0 &&
        x + k * (p.x - 90) <= 1100 &&
        y + k * (p.y + 53) >= 0 &&
        y + k * (p.y - 53) <= 700
      )
        assert.ok(found.has(p));
    }
    if (k >= 1) assert.ok(found.size < 500);
  }
});
test("Un enfant à une autre profondeur ne supprime pas le lien vertical de son frère", () => {
  const route = runInNewContext(src + "\nrouteOverview", {
    isParent: (e) => e.kind === "parent",
  });
  const nodes = [
    { p: { id: "a" }, x: 0, y: 0 },
    { p: { id: "b" }, x: 0, y: 250 },
    { p: { id: "c" }, x: 212, y: 0 },
  ];
  const links = ["b", "c"].map((to) => ({ from: "a", to, kind: "parent" }));
  const svg = route(nodes, links, "b");
  assert.ok(clearDrawing({ nodes, svg }));
  assert.match(svg, /M0 125 V250/);
  assert.equal(nodes[0].p.hiddenIds.join(), "c");
  assert.equal(nodes[1].p.hiddenIds, undefined);
  assert.equal(nodes[2].p.hiddenIds.join(), "a");
});
test("Un lien de fratrie documenté contourne une carte intermédiaire sans créer de parent", () => {
  const route = runInNewContext(src + "\nrouteOverview", {
    isParent: (e) => e.kind === "parent",
  });
  const nodes = ["a", "b", "c"].map((id, i) => ({
    p: { id },
    x: i * 212,
    y: 0,
  }));
  const svg = route(nodes, [{ from: "a", to: "c", kind: "sibling" }], "a");
  assert.ok(clearDrawing({ nodes, svg }));
  assert.match(svg, /Fratrie/);
  assert.match(svg, /stroke-dasharray="5 5"/);
  assert.doesNotMatch(svg, /data-parents/);
  assert.ok(nodes.every((n) => !n.p.hiddenIds));
});
test("Une filiation bloquée laisse une seule barre vers les enfants accessibles", () => {
  const route = runInNewContext(src + "\nrouteOverview", {
    isParent: (e) => e.kind === "parent",
  });
  const nodes = [
    ["p", 0, 0],
    ["q", 212, 0],
    ["a", 0, 250],
    ["b", 212, 250],
    ["c", 424, 250],
  ].map(([id, x, y]) => ({ p: { id }, x, y }));
  const links = [
    ["q", "b"],
    ["p", "a"],
    ["p", "c"],
  ].map(([from, to]) => ({ from, to, kind: "parent" }));
  const svg = route(nodes, links, "b");
  assert.ok(clearDrawing({ nodes, svg }));
  assert.match(svg, /M0 125 V250/);
  assert.equal(nodes[0].p.hiddenIds.join(), "c");
  assert.equal(nodes[4].p.hiddenIds.join(), "p");
  assert.equal((svg.match(/data-parents/g) || []).length, 2);
});
test("Un tassement sur la rangée des enfants conserve l’ordre et la place des cartes voisines", () => {
  const space = runInNewContext(src + "\nspaceRows");
  const nodes = [
    [-500, 250],
    [676.3125, 250],
    [819.25, 250],
    [819.25, 0],
    [1031.25, 250],
  ].map(([x, y]) => ({ x, y }));
  space(nodes);
  assert.ok(clearDrawing({ nodes, svg: "" }));
  assert.equal(nodes[0].x, -500);
  assert.equal(nodes[3].x, 819.25);
  assert.equal(nodes[2].x - nodes[1].x, 212);
  assert.equal(nodes[4].x - nodes[2].x, 212);
});

test("Les contrôles spatiaux couvrent les frontières de cases et les longues branches", () => {
  const nodes = Array.from({ length: 64 }, (_, i) => ({ x: i * 210, y: 1000 }));
  const path = (d) =>
    '<g data-parents=""><path fill="none" stroke="green" d="' + d + '"/></g>';
  const check = (svg, extra = []) =>
    clearDrawing({ nodes: nodes.concat(extra), svg });
  assert.equal(check(path("M-100000 249 H100000")), true);
  assert.equal(
    check(path("M-100000 249 H100000") + path("M421 251 V300")),
    false,
  );
  assert.equal(
    check(path("M-100000 249 H100000") + path("M421 256 V300")),
    true,
  );
  assert.equal(check(path("M-421 -260 V-250"), [{ x: -419, y: -249 }]), false);
  assert.equal(
    check("", [
      { x: -1, y: -1 },
      { x: 1, y: 1 },
    ]),
    false,
  );
  assert.equal(check(path("M419 249 H420") + path("M421 251 V260")), false);
  assert.equal(
    check(path("M421 251 V260") + path("M-100000 249 H100000")),
    false,
  );
});
