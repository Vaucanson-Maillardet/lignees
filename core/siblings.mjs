// Expand explicit full-sibling groups only in the private reader.
// A known common parent is reused. Missing parents are shared display slots.
export function completeSiblings(data) {
  const people = [...data.people],
    links = [...data.links],
    peers = new Map(),
    parents = new Map();
  function add(map, id, value) {
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(value);
  }
  for (const edge of links) {
    if (["sibling", "twin"].includes(edge.kind) && !edge.half) {
      add(peers, edge.from, edge.to);
      add(peers, edge.to, edge.from);
    }
    if (["parent", "adoptive"].includes(edge.kind)) add(parents, edge.to, edge);
  }
  const seen = new Set(),
    ids = new Set(people.map((p) => p.id));
  for (const start of peers.keys()) {
    if (seen.has(start)) continue;
    const group = new Set([start]);
    for (const id of group) {
      seen.add(id);
      for (const sibling of peers.get(id)) group.add(sibling);
    }
    const existing = [...group].flatMap((id) => parents.get(id) || []);
    if (existing.some((e) => !e.role || e.kind === "adoptive")) continue;
    for (const role of ["father", "mother"]) {
      const known = new Set(
        existing.filter((e) => e.role === role).map((e) => e.from),
      );
      if (known.size > 1) continue;
      let parent = [...known][0];
      if (!parent) {
        const seed = [...group].sort()[0].slice(0, 55);
        parent = "unknown_" + role + "_" + seed;
        while (ids.has(parent)) parent += "_";
        ids.add(parent);
        people.push({
          id: parent,
          name: "?",
          placeholder: role,
          assumed: true,
          visibility: "private",
          note: "Parent commun supposé à partir de la fratrie. Identité à confirmer.",
        });
      }
      for (const child of group) {
        if (existing.some((e) => e.to === child && e.role === role)) continue;
        if (group.has(parent)) continue;
        // Do not infer a link that closes a cycle.
        const ancestors = new Set([parent]);
        for (const id of ancestors)
          for (const edge of parents.get(id) || []) ancestors.add(edge.from);
        if (ancestors.has(child)) continue;
        const edge = {
          from: parent,
          to: child,
          role,
          kind: "parent",
          inferred: true,
        };
        links.push(edge);
        add(parents, child, edge);
      }
    }
  }
  return { ...data, people, links };
}
