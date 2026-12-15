import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setTimeout as wait } from "node:timers/promises";
import { cpu, overloaded } from "./collect.mjs";
import { freemem, totalmem, setPriority, constants } from "node:os";
try {
  setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
} catch {}
const { clearBranch, clearDrawing, requiredBranch, branchIndex } =
  runInNewContext(
    ["../ui/geometry.js", "web/forest.js"]
      .map((x) => readFileSync(new URL(x, import.meta.url), "utf8"))
      .join("\n") + "\n({clearBranch,clearDrawing,requiredBranch,branchIndex})",
    { isParent: (e) => ["parent", "adoptive"].includes(e.kind) },
  );
const model = await (
  await fetch("http://127.0.0.1:43873/api/forest?masked=1")
).json();
const { edges } = branchIndex(model);
const list = model.people.filter((p) => !p.masked && edges.get(p.id).length);
const size =
  process.argv[2] === "all" ? list.length : Number(process.argv[2] || 60);
if (!Number.isSafeInteger(size) || size <= 0) throw Error("Taille invalide");
const totals = {
  checked: 0,
  missing: 0,
  crossed: 0,
  detached: 0,
  withoutDetail: 0,
  slow: 0,
};
let last = cpu(),
  delay = 160;
for (let i = 0; i < Math.min(size, list.length); i++) {
  await wait(delay);
  const now = cpu();
  const busy = 1 - (now[0] - last[0]) / Math.max(1, now[1] - last[1]);
  last = now;
  if (overloaded(busy, freemem(), totalmem())) {
    await wait(3000);
    i--;
    continue;
  }
  const p = list[Math.floor((i * list.length) / Math.min(size, list.length))];
  const failures = totals.missing + totals.crossed + totals.withoutDetail;
  const t = performance.now(),
    g = clearBranch(model, p.id),
    c = g.components[0];
  totals.checked++;
  if (performance.now() - t > 1000) totals.slow++;
  const must = requiredBranch(edges, p.id);
  if (!c) {
    if (must.size > 1) {
      totals.missing++;
      console.log("Branche absente", p.id);
    }
    continue;
  }
  const ids = new Set(c.nodes.map((n) => n.p.id));
  if (c.nodes.length !== ids.size || [...must].some((id) => !ids.has(id)))
    totals.missing++;
  if (!clearDrawing(c)) totals.crossed++;
  const segments = new Set();
  for (const m of c.svg.matchAll(/<path fill="none" [^>]+?d="([^"]+)"\/>/g)) {
    let x, y;
    for (const [, cmd, a, b] of m[1].matchAll(
      /([MVHL])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g,
    )) {
      x = cmd === "V" ? x : +a;
      y = cmd === "H" ? y : cmd === "V" ? +a : +b;
      segments.add(x + "," + y);
    }
  }
  for (const n of c.nodes.filter((n) => !segments.has(n.x + "," + n.y))) {
    totals.detached++;
    if (!g.deferred?.some((l) => l.to === n.p.id || l.from === n.p.id))
      totals.withoutDetail++;
  }
  if (totals.missing + totals.crossed + totals.withoutDetail > failures)
    console.log("À vérifier", p.id);
  delay = Math.max(160, Math.ceil((performance.now() - t) * 4));
  if (totals.checked % 100 === 0) console.log(totals);
}
console.log(totals);
if (totals.missing || totals.crossed || totals.withoutDetail)
  process.exitCode = 1;
