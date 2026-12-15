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

test("Les diagonales des jumeaux ne coupent ni carte ni branche, quel que soit l’ordre SVG", () => {
  const path = (d) => '<path fill="none" stroke="green" d="' + d + '"/>';
  const group = (d) => '<g data-parents="2">' + path(d) + "</g>";
  const arm = group("M0 0 L200 100");
  for (const n of [0, 64]) {
    const nodes = Array.from({ length: n }, (_, i) => ({
      x: i * 212,
      y: 1000,
    }));
    for (const d of [
      "M100 -10 V120",
      "M0 100 L200 0",
      "M40 20 L120 60",
      "M100 54 V80",
    ]) {
      assert.equal(clearDrawing({ nodes, svg: group(d) + arm }), false, d);
      assert.equal(clearDrawing({ nodes, svg: arm + group(d) }), false, d);
    }
    const free = group("M10 80 H100");
    assert(clearDrawing({ nodes, svg: free + arm }));
    assert(clearDrawing({ nodes, svg: arm + free }));
    assert(clearDrawing({ nodes: nodes.concat({ x: 0, y: 100 }), svg: arm }));
    assert(!clearDrawing({ nodes: nodes.concat({ x: 100, y: 50 }), svg: arm }));
    assert(
      clearDrawing({
        nodes,
        svg: group("M0 0 V10 M0 10 L100 70 M0 10 L-100 70"),
      }),
    );
    assert(!clearDrawing({ nodes, svg: group("M0 0 L200 100 M100 0 V100") }));
    assert(
      !clearDrawing({ nodes, svg: group("M0 0 H200") + path("M100 4 V100") }),
    );
  }
});

test("Seuls les traits réels et les fourches de jumeaux atteignant une carte la relient", () => {
  const nodes = [-106, 106, 318, 530].map((x) => ({ x, y: 250 }));
  const svg =
    '<path fill="none" stroke="green" d="M-106 202 L0 140 L106 202 M318 250 V250 M530 125 V250"/>';
  const attached = new Set();
  assert(clearDrawing({ nodes, svg }, false, attached));
  assert.deepEqual([...attached], [nodes[0], nodes[1], nodes[3]]);
});

test("La lignée directe en gras traverse la fourche sans épaissir les collatéraux", () => {
  const { forestLayout, highlightLineage } = runInNewContext(
    src + "\n({forestLayout,highlightLineage})",
    { isParent: (e) => e.kind === "parent" },
  );
  const people = ["p", "a", "b", "c"].map((id, i) => ({
    id,
    name: id,
    birth: ["1800", "1830", "1830", "1833"][i],
  }));
  const links = ["a", "b", "c"].map((to) => ({
    from: "p",
    to,
    kind: "parent",
  }));
  links.push({ from: "a", to: "b", kind: "twin" });
  const model = { people, links };
  const layout = forestLayout(model, true);
  const c = layout.components[0];
  assert.match(c.svg, /Gémellité/);
  assert(clearDrawing(c));
  const arms = () =>
    [
      ...c.lit.matchAll(
        /<path [^>]+stroke-width="4.4"[^>]+ L([-\d.]+) [-\d.]+"/g,
      ),
    ].map((m) => Number(m[1]));
  highlightLineage(layout, model, "a");
  assert.deepEqual(arms(), [c.nodes.find((n) => n.p.id === "a").x]);
  highlightLineage(layout, model, "p");
  assert.equal(arms().length, 2);
  highlightLineage(layout, model, "c");
  assert.equal(arms().length, 0);
  assert.match(c.lit, /stroke-width="4.4"/);
});

test("Deux foyers intercalés retrouvent leurs liens en conservant les rangs de naissance", () => {
  const { routeOverview, regroupLeaves } = runInNewContext(
    src + "\n({routeOverview,regroupLeaves})",
    { isParent: (e) => e.kind === "parent" },
  );
  const nodes = [
    ["p", 106, 0],
    ["q", 530, 0],
    ["a", 0, 250],
    ["b", 212, 250],
    ["c", 424, 250],
    ["d", 636, 250],
  ].map(([id, x, y]) => ({ p: { id }, x, y }));
  const links = [
    ["p", "a"],
    ["p", "c"],
    ["q", "b"],
    ["q", "d"],
  ].map(([from, to]) => ({ from, to, kind: "parent" }));
  const component = { nodes, svg: routeOverview(nodes, links, "p") };
  assert(nodes.some((n) => n.p.hiddenIds?.length));
  const improved = regroupLeaves(component, links, "p");
  assert(improved);
  const attached = new Set();
  assert(clearDrawing(improved, false, attached));
  assert.equal(attached.size, 6);
  assert.deepEqual(
    [...improved.nodes]
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((n) => n.p.id),
    ["p", "q", "a", "c", "b", "d"],
  );
  assert.deepEqual(
    nodes.map((n) => n.x),
    [106, 530, 0, 212, 424, 636],
  );
  assert.equal(
    regroupLeaves(
      component,
      [...links, { from: "b", to: "c", kind: "sibling" }],
      "p",
    ),
    undefined,
  );
  assert.equal(
    regroupLeaves(
      component,
      [...links, { from: "a", to: "b", kind: "spouse" }],
      "p",
    ),
    undefined,
  );
});

test("Une génération large conserve l’ordre et les mêmes traits avec ou sans index", () => {
  const load = (code) =>
    runInNewContext(code + "\n({forestLayout,routeOverview})", {
      isParent: (e) => e.kind === "parent",
    });
  const fast = load(src);
  const linear = load(src.replaceAll("nodes.length >= 64", "false"));
  const people = [{ id: "root", name: "R", birth: "1700" }],
    links = [];
  const add = (parent, id, birth) => {
    people.push({ id, name: id, birth: String(birth) });
    links.push({ kind: "parent", from: parent, to: id });
  };
  for (let i = 11; i >= 0; i--) {
    add("root", "p" + i, 1720 + i);
    for (let j = 5; j >= 0; j--) add("p" + i, "c" + i + "_" + j, 1760 + j);
  }
  const { nodes } = fast.forestLayout({ people, links }, true, true)
    .components[0];
  assert.equal(nodes.length, 85);
  const at = new Map(nodes.map((n) => [n.p.id, n]));
  for (let i = 0; i < 12; i++) {
    if (i) assert(at.get("p" + (i - 1)).x < at.get("p" + i).x);
    for (let j = 1; j < 6; j++)
      assert(at.get("c" + i + "_" + (j - 1)).x < at.get("c" + i + "_" + j).x);
  }
  const render = (engine) => {
    const trial = Array.from(nodes, (n) => ({
      x: n.x,
      y: n.y,
      p: { id: n.p.id },
    }));
    const svg = engine.routeOverview(trial, links, "root");
    assert(clearDrawing({ nodes: trial, svg }));
    return { svg, trial };
  };
  const fastResult = render(fast);
  assert.match(fastResult.svg, /data-children="12"/);
  assert.equal(JSON.stringify(fastResult), JSON.stringify(render(linear)));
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
function family(n) {
  const people = Array.from({ length: n }, (_, i) => ({
    id: "s" + i,
    name: "Exemple " + i,
    birth: String(1500 + (i % 4)),
  }));
  const links = [];
  const edge = (a, b, kind) =>
    links.push({ from: people[a].id, to: people[b].id, kind });
  for (let i = 0; i < n; i += 2) {
    edge(i, i + 1, "spouse");
    if (i) {
      const a = Math.floor((i - 2) / 4) * 2;
      edge(a, i, "parent");
      edge(a + 1, i, "parent");
    }
  }
  return { people, links };
}
test("Grande descendance continue, centrée et sans croisement", () => {
  const { descentLayout, descentPaths, forestLayout } = runInNewContext(
    src + "\n({descentLayout,descentPaths,forestLayout})",
    { isParent: (e) => e.kind === "parent" },
  );
  const model = family(4096);
  const layout = forestLayout(model, false, true);
  assert.equal(layout, descentLayout(model));
  const c = layout.components[0];
  assert.equal(c.nodes.length, 4096);
  assert.ok(c.descent);
  assert.equal(
    descentPaths(c, () => false),
    "",
  );
  const attached = new Set();
  assert.ok(clearDrawing(c, false, attached));
  assert.equal(attached.size, 4096);
  const { order, starts, children } = c.descent;
  for (const i of order) {
    const kids = children.subarray(starts[i], starts[i + 1]);
    if (!kids.length) continue;
    assert.equal(
      c.nodes[i].x + c.nodes[c.descent.mate[i]].x,
      c.nodes[kids[0]].x + c.nodes[kids.at(-1)].x,
    );
    assert.ok(c.nodes[kids[0]].p.birth <= c.nodes[kids.at(-1)].p.birth);
  }
  for (const edge of [
    { from: "s2", to: "s5", kind: "spouse" },
    { from: "s4", to: "s0", kind: "parent" },
    { from: "s4", to: "s8", kind: "sibling" },
  ]) {
    assert.ok(!descentLayout({ ...model, links: [...model.links, edge] }));
  }
  assert.ok(!descentLayout({ ...model, links: model.links.slice(0, -1) }));
});
test("Unions multiples, ancêtres communs et découpage sans perte des tracés", () => {
  const {
    forestLayout,
    highlightLineage,
    visiblePaths,
    emphasizePaths,
    packForest,
  } = runInNewContext(
    src +
      "\n({forestLayout,highlightLineage,visiblePaths,emphasizePaths,packForest})",
    { isParent: (e) => e.kind === "parent" },
  );
  const model = family(4096);
  for (let i = 8; i < 4092; i += 94) {
    model.links.push(
      { from: "s" + i, to: "s" + (i + 3), kind: "divorce" },
      {
        from: "s" + (Math.floor((i - 2) / 4) * 2 + 2),
        to: "s" + (i + 1),
        kind: "parent",
      },
    );
  }
  const layout = forestLayout(model, false, true);
  const c = layout.components[0];
  assert.ok(c.ranges.length > 0);
  assert.equal(
    visiblePaths(c, () => true),
    c.svg,
  );
  assert.equal(
    visiblePaths(c, () => false),
    "",
  );
  const packed = packForest(layout, 1.6);
  assert.equal(packed.points.size, model.people.length);
  const root = c.nodes[0];
  const near = (l, r, t, d) =>
    l <= root.x + 600 &&
    r >= root.x - 600 &&
    t <= root.y + 300 &&
    d >= root.y - 300;
  const part = visiblePaths(c, near);
  assert.ok(part.length > 0 && part.length < c.svg.length / 10);
  assert.equal(
    (part.match(/<g /g) || []).length,
    (part.match(/<\/g>/g) || []).length,
  );
  for (const id of ["s0", "s4094"]) {
    highlightLineage(layout, model, id);
    assert.equal(
      visiblePaths(packed.blocks[0].component, () => true),
      emphasizePaths(c.svg, c.lineage),
    );
    assert.equal(visiblePaths(c, near), emphasizePaths(part, c.lineage));
  }
});
test("Les fenêtres par génération conservent les unions, la sélection et tous les effectifs", () => {
  const {
    descentLayout,
    attachDescent,
    descentPaths,
    descentGroups,
    descentWindow,
    descentLineage,
    ringCards,
    packForest,
  } = runInNewContext(
    src +
      "\n({descentLayout,attachDescent,descentPaths,descentGroups,descentWindow,descentLineage,ringCards,packForest})",
    { isParent: (e) => e.kind === "parent" },
  );
  const model = family(8192);
  const layout = structuredClone(descentLayout(model));
  const c = layout.components[0];
  assert.ok(!("nodes" in c) && !("records" in c));
  attachDescent(c, model.people);
  const packed = packForest(layout, 1.2);
  const selected = "s8130";
  assert.equal(packed.points.size, 8192);
  assert.equal(packed.points.get(selected).p.id, selected);
  const { cards, cardRows, x } = c.descent;
  for (let row = 0; row < c.levels; row++) {
    for (let i = cardRows[row] + 1; i < cardRows[row + 1]; i++)
      assert.ok(x[cards[i]] - x[cards[i - 1]] >= 212);
  }
  for (const i of [0, 1, 2, 99, 4051, 8130, 8191]) {
    const n = c.nodes[i];
    const box = {
      left: n.x - 617,
      right: n.x + 123,
      top: n.y - 318,
      bottom: n.y + 25,
    };
    const overlaps = (l, r, t, b) =>
      r >= box.left && l <= box.right && b >= box.top && t <= box.bottom;
    const inside = (v) => overlaps(v.x, v.x, v.y, v.y);
    const clipped = Array.from(descentWindow(c, box), (j) => c.nodes[j]).filter(
      inside,
    );
    assert.deepEqual(
      clipped.map((v) => v.p.id).sort(),
      Array.from(c.nodes.filter(inside), (v) => v.p.id).sort(),
    );
    assert.equal(descentPaths(c, overlaps, box), descentPaths(c, overlaps));
  }
  for (const [X, Y, k] of [
    [640, 350, 0.00015],
    [300, 250, 0.003],
    [320, 450, 0.012],
    [212, 10, 0.01],
  ]) {
    const groups = Array.from(descentGroups(c, X, Y, k, 1280, 800, selected));
    const inside = c.nodes.filter(
      (n) =>
        X + k * (n.x + 90) >= 0 &&
        X + k * (n.x - 90) <= 1280 &&
        Y + k * (n.y - 25 + 53) >= 0 &&
        Y + k * (n.y - 25 - 53) <= 800,
    );
    assert.equal(
      groups.reduce((sum, g) => sum + g.weight, 0),
      inside.length,
    );
    assert.equal(
      groups.some((g) => g.p.id === selected),
      inside.some((g) => g.p.id === selected),
    );
  }
  const direct = descentLineage(c, "s2");
  assert.deepEqual(Array.from(direct.slice(0, 8)), [1, 1, 1, 0, 0, 0, 1, 0]);
  const partner = descentLineage(c, "s3");
  assert.deepEqual(Array.from(partner.slice(0, 8)), [0, 0, 0, 1, 0, 0, 1, 0]);
  assert.equal(
    Array.from(ringCards(c, 0, 15, 1, selected)).filter(
      (n) => n.p.id === selected,
    ).length,
    1,
  );
});
