import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { compile } from "../scripts/compile.mjs";
import { makeGraph } from "../engine/graph.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url));
const bytes = read("engine/layout.wasm");
const module = new WebAssembly.Module(bytes);
const context = {
  fetch: async () => ({ ok: true, arrayBuffer: async () => bytes }),
  document: {},
};
runInNewContext(read("live/web/kernel.js").toString(), context);
const engine = context.Lignees;
assert.equal(await engine.ready, true);

test("Rust · îlots, vrais ponts et coupures indépendantes de la racine", () => {
  const links = [];
  for (let i = 0; i < 32; i++) links.push(i, i + 1, 1);
  links.push(33, 34, 0, 34, 35, 0, 35, 33, 1);
  const a = engine.network(37, new Uint32Array(links));
  assert.equal(a.groups, 2);
  assert.deepEqual(
    [...a.flags],
    [...Array(15).fill(1), 2, 2, ...Array(15).fill(1), 0, 0, 0],
  );
  assert.ok(a.xy.every(Number.isFinite));
  const b = engine.network(
    37,
    new Uint32Array(links.map((v, i) => (i % 3 === 2 ? v : 36 - v))),
  );
  assert.deepEqual([...a.flags], [...b.flags]);
  assert.equal(engine.network(3, new Uint32Array()).groups, 0);
});
test("Rust · projections sans recouvrement et familles centrées", () => {
  const row = engine.space(
    [-100, 0, 320],
    (x) => x,
    (_, i) => i * 212,
  );
  assert.deepEqual([...row], [-156, 0, 56, 212, 320, 424]);
  const result = engine.descent(
    [0, 2, 3],
    [0, 2, 2, 2, 2],
    [2, 3],
    [1, 0, 0, 0],
  );
  assert.equal(result.width, 552);
  assert.deepEqual([...result.x], [-106, 0, -106, 106]);
});
test("Rust · mêmes coordonnées et largeurs que le calcul de référence", () => {
  const source = read("live/web/forest.js").toString() + "\ndescentLayout";
  const people = Array.from({ length: 4096 }, (_, i) => ({ id: String(i) }));
  const links = [];
  for (let i = 0; i < people.length; i += 2) {
    links.push({ from: String(i), to: String(i + 1), kind: "spouse" });
    if (i > 0) {
      const parent = Math.floor((i - 2) / 4) * 2;
      for (const p of [parent, parent + 1])
        links.push({ from: String(p), to: String(i), kind: "parent" });
    }
  }
  const layout = (Lignees) =>
    runInNewContext(source, { isParent: (e) => e.kind === "parent", Lignees })({
      people,
      links,
    }).components[0];
  const a = layout(engine),
    b = layout(null);
  assert.equal(a.w, b.w);
  assert.deepEqual([...a.descent.x], [...b.descent.x]);
});
test("Parenté Rust · recherche croisée sur cycles, alliances et adoptions", async () => {
  const wasm = await compile();
  const engines = [module];
  if (process.env.LIGNEES_NATIVE === "1")
    engines.push(createRequire(import.meta.url)("../dist/kinship.node"));
  const people = Array.from({ length: 65 }, (_, id) => ({ id }));
  const links = people.slice(1, 63).flatMap(({ id }) => [
    { from: id, to: (id * 3 + 1) % 63, kind: "parent" },
    { from: id, to: (id * 7 + 3) % 63, kind: id % 2 ? "spouse" : "adoptive" },
  ]);
  const reference = makeGraph(wasm, people, links);
  for (const driver of engines) {
    const graph = makeGraph(wasm, people, links, driver);
    for (const a of people)
      for (const b of people)
        assert.deepEqual(
          graph.kinship(a.id, b.id),
          reference.kinship(a.id, b.id),
        );
  }
});
