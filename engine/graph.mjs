// Only projected facts may participate in layout. Hidden birthdays are absent.
// Sort dated records before undated ones. Equal dates keep the local card order.
export function birthOrder(people, facts) {
  const keys = new Map(people.map(({ id }, i) => [id, { key: "", i }]));
  for (const { person, kind, date } of facts) {
    if (kind !== "birth" || !date) continue;
    const record = keys.get(person);
    if (!record.key) record.key = date;
  }
  const rank = (date) =>
    date ? date + "-99-99".slice(0, 10 - date.length) : "9999-99-99";
  return (a, b) => {
    const x = keys.get(a),
      y = keys.get(b);
    return rank(x.key).localeCompare(rank(y.key)) || x.i - y.i;
  };
}

// This file is also embedded in the offline reader. No network or filesystem.
export function makeGraph(bytes, people, links) {
  const { memory, search } = new WebAssembly.Instance(
    new WebAssembly.Module(bytes),
  ).exports;
  const ids = people.map((p) => p.id);
  const index = new Map(ids.map((id, i) => [id, i]));
  const n = ids.length;
  if (index.size !== n) throw Error("Identifiant en double");
  function number(id) {
    if (!index.has(id)) throw Error("Identifiant inconnu");
    return index.get(id);
  }
  const adjacent = Array.from({ length: n }, () => []);
  const parents = new Map(ids.map((id) => [id, []]));
  for (const { from, to, kind } of links) {
    const a = number(from),
      b = number(to);
    adjacent[a].push(b);
    adjacent[b].push(a);
    if (kind === "parent" || kind === "adoptive") parents.get(to).push(from);
  }
  const edges = n + 1,
    prev = edges + 2 * links.length,
    queue = prev + n;
  const size = 4 * (queue + n);
  if (size >= 2 ** 32)
    throw Error("Graphe trop grand pour cette version locale");
  const more = Math.ceil((size - memory.buffer.byteLength) / 65536);
  if (more > 0) memory.grow(more);
  const words = new Uint32Array(memory.buffer);
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    words[i] = cursor;
    words.set(adjacent[i], edges + cursor);
    cursor += adjacent[i].length;
  }
  words[n] = cursor;

  function path(a, b) {
    const start = number(a),
      end = number(b);
    if (!search(n, edges * 4, prev * 4, queue * 4, start, end)) return [];
    const result = [];
    for (let v = end; v !== start; v = words[prev + v]) result.push(ids[v]);
    return [...result, a].reverse();
  }
  function ancestry(start) {
    number(start);
    const dist = new Map([[start, 0]]);
    for (const [v, steps] of dist) {
      for (const p of parents.get(v)) if (!dist.has(p)) dist.set(p, steps + 1);
    }
    return dist;
  }
  // An alliance or a reported cousinship is not a degree of descent.
  function kinship(a, b) {
    const x = ancestry(a),
      y = ancestry(b);
    let degree = Infinity,
      ancestors = [];
    for (const [id, dx] of x) {
      if (!y.has(id)) continue;
      const d = dx + y.get(id);
      if (d < degree) {
        degree = d;
        ancestors = [];
      }
      if (d === degree) ancestors.push(id);
    }
    return ancestors.length ? { degree, ancestors } : null;
  }
  return { path, kinship };
}
