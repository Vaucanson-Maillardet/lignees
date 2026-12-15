import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { strict as assert } from "node:assert";
import { freemem, totalmem, constants, setPriority } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { cpu, overloaded } from "./collect.mjs";

// Synthetic, connected, binary descent. No database or remote requests.
// Measures the graph and message only, not the renderer or worker scheduling.
const n = Number(process.argv[2] ?? 100000);
if (!Number.isSafeInteger(n) || n < 2 || n > 1000000)
  throw Error("Entre 2 et 1 000 000 fiches");
try {
  setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
} catch {}
const a = cpu();
await wait(1000);
const b = cpu();
if (
  overloaded(
    1 - (b[0] - a[0]) / Math.max(1, b[1] - a[1]),
    freemem() - n * 440,
    totalmem(),
  )
)
  throw Error("Mesure reportée pour préserver les ressources");
const { syncIndex, mergeGraph, graphMessage, applyStep } = runInNewContext(
  readFileSync(new URL("web/forest.js", import.meta.url), "utf8") +
    "\n({syncIndex,mergeGraph,graphMessage,applyStep})",
);
const person = (i) => ({ id: "s" + i, name: "Exemple " + i });
const people = Array.from({ length: n }, (_, i) => person(i));
const relation = (i, p) => ({
  from: people[(i - 1) >> 1].id,
  to: p.id,
  kind: "parent",
});
const links = Array.from({ length: n - 1 }, (_, i) =>
  relation(i + 1, people[i + 1]),
);
const model = { people, links, revision: 1, epoch: "test" };
const fresh = person(n);
const before = performance.now();
const index = syncIndex(model);
const start = performance.now();
const updated = mergeGraph(model, {
  people: [fresh],
  links: [relation(n, fresh)],
  sameLocks: true,
  revision: 2,
  epoch: "test",
});
const message = structuredClone(graphMessage(model, updated, fresh.id));
const copy = message.edits.reduce(applyStep, model);
const end = performance.now();
assert.equal(copy.people.length, n + 1);
assert.equal(copy.links.length, n);
assert.equal(copy.links.at(-1).to, fresh.id);
assert.equal(copy.links.at(-1).from, people[(n - 1) >> 1].id);
assert.equal(copy.people.at(-1).id, fresh.id);
assert.equal(model.links.length, n - 1);
assert.equal(model.people.length, n);
console.log({
  people: n,
  links: n - 1,
  indexMs: Math.round(start - before),
  indexArrayBytes: index.rows.byteLength + index.offsets.byteLength,
  updateMs: Number((end - start).toFixed(2)),
  messageJsonBytes: Buffer.byteLength(JSON.stringify(message)),
  peakProcessMiB: Math.round(process.resourceUsage().maxRSS / 1024),
});
