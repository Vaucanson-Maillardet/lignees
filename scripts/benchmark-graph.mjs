import { makeGraph } from "../engine/graph.mjs";
import { compile } from "./compile.mjs";
import assert from "node:assert/strict";
import { freemem } from "node:os";
const n = Number(process.argv[2] || 100000);
if (
  !Number.isSafeInteger(n) ||
  n < 4 ||
  n > 1000000 ||
  freemem() < 1.5 * 2 ** 30
)
  throw Error("Taille ou mémoire disponible insuffisante");
const bytes = await compile();
const people = {
  *[Symbol.iterator]() {
    for (let id = 0; id < n; id++) yield { id: "Q" + id };
  },
};
const links = {
  *[Symbol.iterator]() {
    for (let i = 1; i < n; i++)
      yield { from: "Q" + ((i - 1) >> 1), to: "Q" + i, kind: "parent" };
  },
};
const start = performance.now();
const g = makeGraph(bytes, people, links);
const built = performance.now();
const times = [];
for (let i = 0; i < 20; i++) {
  const a = "Q" + (n - 1 - (i % Math.floor(n / 2)));
  const t = performance.now();
  const path = g.path("Q0", a);
  times.push(performance.now() - t);
  assert.equal(path.length - 1, g.kinship("Q0", a).degree);
  assert.equal(path.at(-1), a);
}
console.log({
  synthetic: true,
  n,
  buildMs: Math.round(built - start),
  pathP95ms: times.sort((a, b) => a - b)[18],
  peakMiB: Math.round(process.resourceUsage().maxRSS / 1024),
});
