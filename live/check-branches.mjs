import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const { clearBranch, clearDrawing, forestLayout, packForest } = runInNewContext(
  [
    source("../ui/geometry.js"),
    source("web/forest.js"),
    "({clearBranch,clearDrawing,forestLayout,packForest})",
  ].join("\n"),
  { isParent: (l) => ["parent", "adoptive"].includes(l.kind) },
);
const model = await (await fetch("http://127.0.0.1:43873/api/forest")).json();
const layout = forestLayout(model);
const positions = new Map(
  layout.components.flatMap((c) => c.nodes.map((n) => [n.p.id, n])),
);
const groups = new Map();
for (const e of model.links.filter((e) => e.kind === "parent")) {
  const parent = positions.get(e.from),
    child = positions.get(e.to);
  assert(parent.y < child.y);
  const key = e.from + "/" + child.y;
  if (!groups.has(key)) groups.set(key, []);
  if (child.p.birth) groups.get(key).push(child);
}
for (const kids of groups.values()) {
  const dates = kids.sort((a, b) => a.x - b.x).map((n) => n.p.birth);
  const order = (d) => [Number(d.match(/^-?\d+/)[0]), d.padEnd(10, "9")];
  assert.deepEqual(
    dates,
    [...dates].sort(
      (a, b) =>
        order(a)[0] - order(b)[0] || order(a)[1].localeCompare(order(b)[1]),
    ),
  );
}
for (const aspect of [1.5, 0.9]) {
  const { points } = packForest(layout, aspect);
  assert.equal(points.size, model.people.length);
  const cells = new Set();
  for (const { x, y } of points.values()) {
    assert(Number.isFinite(x + y));
    assert(!cells.has([x, y].join()));
    cells.add([x, y].join());
  }
}
let count = 0,
  max = 0,
  min = Infinity;
for (const p of model.people) {
  const { components, loose } = clearBranch(model, p.id);
  if (components.length) {
    const c = components[0];
    assert(clearDrawing(c));
    assert(c.nodes.some((n) => n.p.id === p.id));
    const ids = new Set(c.nodes.map((n) => n.p.id));
    assert.equal(ids.size, c.nodes.length);
    const positions = new Set(c.nodes.map((n) => [n.x, n.y].join()));
    assert.equal(positions.size, c.nodes.length);
    min = Math.min(min, c.nodes.length);
    max = Math.max(max, c.nodes.length);
  } else assert.equal(loose[0].id, p.id);
  if (++count % 250 === 0) console.log(count);
}
console.log({ count, min, max, isolated: layout.loose.length });
