import test from "node:test";
import assert from "node:assert/strict";
import { compile } from "../scripts/compile.mjs";
import { makeGraph } from "../engine/graph.mjs";

const wasm = await compile();
function graph(size, edges) {
  return makeGraph(
    wasm,
    Array.from({ length: size }, (_, id) => ({ id })),
    edges.map(([from, to, kind = "parent"]) => ({ from, to, kind })),
  );
}
test("WAT builds reproducibly without imports", async () => {
  assert.deepEqual(await compile(), wasm);
  assert.deepEqual(
    WebAssembly.Module.imports(new WebAssembly.Module(wasm)),
    [],
  );
});
test("both directions, missing and identical endpoints, isolated vertex", () => {
  const g = graph(4, [
    [0, 1],
    [1, 2],
  ]);
  assert.deepEqual(g.path(2, 0), [2, 1, 0]);
  assert.deepEqual(g.path(1, 1), [1]);
  assert.deepEqual(g.path(1, 3), []);
  assert.throws(() => g.path(-1, 2));
  assert.throws(() => graph(2, [[1, 2]]));
});
test("degree counts ascents and descents, separate from short social paths", () => {
  const g = graph(8, [
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 5],
    [4, 5, "cousin"],
    [5, 6, "spouse"],
    [6, 7, "adoptive"],
  ]);
  assert.deepEqual(g.path(4, 5), [4, 5]);
  assert.deepEqual(g.kinship(4, 5), { degree: 4, ancestors: [0, 1] });
  assert.deepEqual(g.kinship(4, 2), { degree: 1, ancestors: [2] });
  assert.deepEqual(g.kinship(7, 6), { degree: 1, ancestors: [6] });
  assert.equal(g.kinship(4, 6), null);
  assert.equal(g.kinship(4, 4).degree, 0);
});
test("twins keep two identities and an explicit link", () => {
  const g = graph(4, [
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [2, 3, "twin"],
  ]);
  assert.deepEqual(g.path(2, 3), [2, 3]);
  assert.equal(g.kinship(2, 3).degree, 2);
});
test("linear memory grows beyond one page and resets after each search", () => {
  const n = 20000;
  const g = graph(
    n,
    Array.from({ length: n - 1 }, (_, i) => [i, i + 1]),
  );
  assert.equal(g.path(0, n - 1).length, n);
  assert.equal(g.path(n - 1, 10).length, n - 10);
});
test("compare every pair in 24 generated graphs against Floyd-Warshall", () => {
  let seed = 127;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let trial = 0; trial < 24; trial++) {
    const n = 2 + trial,
      edges = [];
    const d = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++)
        if (random() < 0.18) {
          edges.push([i, j]);
          d[i][j] = d[j][i] = 1;
        }
    const g = graph(n, edges);
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const path = g.path(i, j);
        assert.equal(path.length, d[i][j] === Infinity ? 0 : d[i][j] + 1);
        if (path.length) {
          assert.equal(path[0], i);
          assert.equal(path.at(-1), j);
        }
        for (let k = 1; k < path.length; k++)
          assert.equal(d[path[k - 1]][path[k]], 1);
      }
  }
});
test("Double lecture, ordre des parents et cycles", () => {
  const people = [{ id: "A" }, { id: "B" }, { id: "C" }];
  const links = [
    { from: "B", to: "C", kind: "parent" },
    { from: "A", to: "C", kind: "adoptive" },
    { from: "C", to: "B", kind: "parent" },
  ];
  const g = makeGraph(wasm, people.values(), links);
  assert.deepEqual(g.path("B", "A"), ["B", "C", "A"]);
  assert.deepEqual(g.kinship("A", "B"), { degree: 2, ancestors: ["A"] });
  assert.throws(
    () => makeGraph(wasm, people, links.values()),
    /Relations modifiées/,
  );
});
