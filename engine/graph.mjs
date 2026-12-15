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
export function makeGraph(bytes, people, links, module = null) {
  const { memory, search } = new WebAssembly.Instance(
    new WebAssembly.Module(bytes),
  ).exports;
  const ids = [],
    index = new Map();
  for (const { id } of people) {
    if (index.has(id)) throw Error("Identifiant en double");
    index.set(id, ids.length);
    ids.push(id);
  }
  const n = ids.length;
  function number(id) {
    const i = index.get(id);
    if (i === undefined) throw Error("Identifiant inconnu");
    return i;
  }
  // Two passes over a stable source (array or repeatable SQLite query).
  const degree = new Uint32Array(n + 1),
    offsets = new Uint32Array(n + 1);
  const parentKind = (k) => k === "parent" || k === "adoptive";
  let count = 0;
  for (const { from, to, kind } of links) {
    const a = number(from),
      b = number(to);
    degree[a + 1]++;
    degree[b + 1]++;
    if (parentKind(kind)) offsets[b + 1]++;
    count++;
  }
  const edges = n + 1,
    prev = edges + 2 * count,
    queue = prev + n;
  const size = 4 * (queue + n);
  if (size >= 2 ** 32)
    throw Error("Graphe trop grand pour cette version locale");
  const more = Math.ceil((size - memory.buffer.byteLength) / 65536);
  if (more > 0) memory.grow(more);
  const words = new Uint32Array(memory.buffer);
  for (let i = 1; i <= n; i++) {
    words[i] = words[i - 1] + degree[i];
    offsets[i] += offsets[i - 1];
  }
  const parents = new Uint32Array(offsets[n]);
  // Borrow the search workspace as write cursors until construction ends.
  words.set(words.subarray(0, n), prev);
  words.set(offsets.subarray(0, n), queue);
  for (const { from, to, kind } of links) {
    const a = number(from),
      b = number(to);
    words[edges + words[prev + a]++] = b;
    words[edges + words[prev + b]++] = a;
    if (parentKind(kind)) parents[words[queue + b]++] = a;
  }
  for (let i = 0; i < n; i++) {
    if (words[prev + i] !== words[i + 1] || words[queue + i] !== offsets[i + 1])
      throw Error("Relations modifiées pendant la construction");
  }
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
      const i = number(v);
      for (let j = offsets[i]; j < offsets[i + 1]; j++) {
        const p = ids[parents[j]];
        if (!dist.has(p)) dist.set(p, steps + 1);
      }
    }
    return dist;
  }
  // An alliance or a reported cousinship is not a degree of descent.
  let native;
  function kinship(a, b) {
    if (module) {
      if (!native) {
        const length = 6 * n + parents.length + 2;
        let data, solve;
        if (typeof module === "function") {
          const buffer = new Uint32Array(length + 4);
          buffer[0] = n;
          buffer[1] = parents.length;
          data = buffer.subarray(4);
          solve = (i, j) => {
            buffer[2] = i;
            buffer[3] = j;
            return module(buffer.buffer);
          };
        } else {
          const api = new WebAssembly.Instance(module).exports;
          const ptr = api.reserve(length);
          data = new Uint32Array(api.memory.buffer, ptr, length);
          solve = (i, j) => api.kinship(n, parents.length, i, j);
        }
        data.set(offsets);
        data.set(parents, n + 1);
        native = { solve, result: data.subarray(n * 5 + parents.length + 1) };
      }
      const { solve, result } = native;
      const count = solve(number(a), number(b));
      if (!Number.isInteger(count) || count > n)
        throw Error("Réponse de parenté invalide");
      if (!count) return null;
      return {
        degree: result[0],
        ancestors: Array.from(result.subarray(1, count + 1), (i) => ids[i]),
      };
    }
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
