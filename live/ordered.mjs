import { createHash } from "node:crypto";
import { traversal } from "./traversal.mjs";

const valid = (id) => /^Q[1-9]\d*$/.test(id);

// Separate stack, shared source lease. A campaign never consumes the generic
// citation queue and never advances the suspended default walk.
export function orderedPlan(db, owner, roots, later = []) {
  if (
    !roots.length ||
    !roots.every(valid) ||
    new Set(roots).size !== roots.length
  )
    throw Error("Racines invalides ou dupliquées");
  const source =
    "wikidata:" + createHash("sha256").update(roots.join(",")).digest("hex");
  if (
    !later.every(
      (batch) => Array.isArray(batch) && batch.length && batch.every(valid),
    )
  )
    throw Error("Liste de racines invalide");
  const queue = [...new Set([...roots, ...later.flat()])];
  const walk = traversal(db, source, owner, "wikidata");
  const stmt = (q) => db.prepare(q);
  const known = stmt("select 1 from visited where source=? and id=?");
  const exists = stmt("select 1 from people where id=?");
  const status = stmt("select state from queue where id=?");
  const unresolved = stmt(
    "select 1 from review where id=? and reason='identity'",
  );
  const add = stmt(
    "insert or ignore into queue(id,priority,origin) values(?,1,?)",
  );
  const adjacent = stmt(`select a,b,kind,role from links where a=? or b=?
    union all select a,b,kind,role from edges where a=? or b=?`);
  let cursor = 0;
  const seed = () => {
    while (cursor < queue.length && known.get(source, queue[cursor])) cursor++;
    return queue[cursor];
  };
  function advance(row, extra = [], review = false) {
    const id = row.id;
    const groups = Array.from({ length: 5 }, () => new Set());
    // Incoming statements can name a mythical, disputed or missing entity.
    // They cannot turn it into a bridge between two real families.
    const pending = review || !!unresolved.get(id);
    for (const e of pending ? [] : adjacent.all(id, id, id, id)) {
      if (
        !["parent", "sibling", "twin", "spouse", "divorce", "partner"].includes(
          e.kind,
        )
      )
        continue;
      const to = e.b === id;
      const rank =
        e.kind === "parent"
          ? to
            ? e.role === "mother"
              ? 1
              : 0
            : 2
          : e.kind === "sibling" || e.kind === "twin"
            ? 3
            : 4;
      groups[rank].add(to ? e.a : e.b);
    }
    // A protected profile has no public facts. Follow only the family
    // references supplied by the adapter, without retaining its raw payload.
    for (const [rank, neighbors] of extra.entries())
      for (const q of neighbors) if (valid(q) && q !== id) groups[rank].add(q);
    const family = groups
      .flatMap((s) => [...s].sort())
      .filter((q) => valid(q) || exists.get(q));
    walk.finish(row, family, pending ? "review" : "done");
  }
  function next() {
    for (let i = 0; i < 32; i++) {
      const row = walk.next(seed);
      if (!row) return null;
      if (exists.get(row.id)) {
        advance(row);
        continue;
      }
      if (!valid(row.id)) {
        advance(row, [], true);
        continue;
      }
      if (!status.get(row.id)) add.run(row.id, row.root);
      return row;
    }
    return false;
  }
  return {
    source,
    next,
    advance,
    release: walk.release,
    reserve: walk.reserve,
  };
}
export function familyGroups(entity) {
  if (
    !entity.claims?.P31?.some(
      (c) =>
        c.rank !== "deprecated" && c.mainsnak?.datavalue?.value?.id === "Q5",
    )
  )
    return [];
  return ["P22", "P25", "P40", "P3373", "P26"].map((prop) =>
    (entity.claims[prop] ?? [])
      .filter((c) => c.rank !== "deprecated" && !c.qualifiers?.P1480)
      .map((c) => c.mainsnak?.datavalue?.value?.id)
      .filter(valid),
  );
}
