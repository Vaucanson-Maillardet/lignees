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
