import { familyIndex, qualify, describeEvidence } from "./quality.mjs";
function visiblePeople(db) {
  const eligible = new Map();
  for (const { id, name } of db
    .prepare(
      "select id,name from people where id not in (select id from protected_people union select id from review where reason='identity')",
    )
    .iterate())
    eligible.set(id, name);
  return eligible;
}
export function branchScores(
  db,
  allowed = null,
  pending = null,
  checks = familyIndex(db),
) {
  const eligible = visiblePeople(db);
  const excluded = new Set(
    db
      .prepare("select id from review union select id from protected_people")
      .all()
      .map((row) => row.id),
  );
  const roots = new Map();
  function root(id) {
    let v = id;
    while (roots.has(v) && roots.get(v) !== v) v = roots.get(v);
    while (id !== v) {
      const next = roots.get(id);
      roots.set(id, v);
      id = next;
    }
    return v;
  }
  for (const link of db
    .prepare('select a as "from",b as "to",kind from links')
    .iterate()) {
    const { from: a, to: b } = link;
    if (!qualify(checks, link)) continue;
    if (!eligible.has(a) || !eligible.has(b)) continue;
    if (allowed && (!allowed.has(a) || !allowed.has(b))) continue;
    const left = root(a),
      right = root(b);
    if (left !== right) roots.set(left, right);
  }
  const scores = new Map();
  // Multiple declarations can point to the same person. Keep a single
  // candidate per pair, and apply an explicit doubt to its entire relation.
  const groups = new Map();
  for (const edge of db
    .prepare(
      `select a,b,kind,case when instr(evidence,'P5102') or instr(evidence,'P1039') then evidence end as proof from edges ${pending ? "" : "where exists(select 1 from queue where id=edges.a and state='pending') or exists(select 1 from queue where id=edges.b and state='pending')"}`,
    )
    .iterate()) {
    if (edge.a === edge.b) continue;
    const type = edge.kind;
    for (const [id, target] of [
      [edge.a, edge.b],
      [edge.b, edge.a],
    ]) {
      if (!eligible.has(id) || (allowed && !allowed.has(id))) continue;
      if (
        excluded.has(target) ||
        (pending && !pending.has(target)) ||
        eligible.has(target)
      )
        continue;
      if (!groups.has(target)) groups.set(target, new Map());
      const group = groups.get(target);
      if (!group.has(id)) group.set(id, new Map());
      const kinds = group.get(id);
      const key =
        type === "parent" ? (id === edge.a ? "child" : "parent") : type;
      const disputed =
        edge.proof && describeEvidence([JSON.parse(edge.proof)], type)?.doubt;
      kinds.set(key, !disputed && kinds.get(key) !== false);
    }
  }
  function score(target) {
    const group = groups.get(target);
    if (!group) return;
    const people = [];
    for (const [id, kinds] of group)
      if ([...kinds.values()].includes(true)) people.push(id);
    const components = new Set(people.map(root));
    for (const id of people) {
      const row = scores.get(id) || {
        id,
        name: eligible.get(id),
        pending: 0,
        bridges: 0,
      };
      row.pending++;
      if (components.size > 1) row.bridges++;
      scores.set(id, row);
    }
  }
  for (const id of groups.keys()) score(id);
  return [...scores.values()];
}
export function branchRows(db, checks) {
  const hasSummary = db
    .prepare("select 1 from sqlite_master where name='branch_totals'")
    .get();
  return hasSummary
    ? db
        .prepare(
          "select id,name,pending,bridges from branch_totals join people using(id)",
        )
        .all()
    : branchScores(db, null, null, checks);
}
export function branchPicks(db, ranked, source = branchRows(db)) {
  const rows = source.slice();
  if (ranked)
    rows.sort(
      (a, b) =>
        b.bridges - a.bridges ||
        b.pending - a.pending ||
        a.name.localeCompare(b.name, "fr") ||
        a.id.localeCompare(b.id),
    );
  else {
    if (!rows.length) {
      const checks = familyIndex(db);
      const eligible = visiblePeople(db);
      const connected = new Set();
      for (const link of db
        .prepare('select a as "from",b as "to",kind from links')
        .iterate()) {
        if (
          !eligible.has(link.from) ||
          !eligible.has(link.to) ||
          !qualify(checks, link)
        )
          continue;
        connected.add(link.from);
        connected.add(link.to);
      }
      for (const id of connected)
        rows.push({ id, name: eligible.get(id), pending: 0, bridges: 0 });
    }
    for (let i = 0; i < Math.min(rows.length, 3); i++) {
      const j = i + Math.floor(Math.random() * (rows.length - i));
      [rows[i], rows[j]] = [rows[j], rows[i]];
    }
  }
  return rows.slice(0, 3);
}
