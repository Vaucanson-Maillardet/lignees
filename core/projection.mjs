import { randomInt } from "node:crypto";
import { validate } from "./model.mjs";

// Construct a new graph from an allow-list. The reader never gets the raw file.
export function project(data, mode) {
  validate(data);
  if (!["owner", "visitor"].includes(mode)) throw Error("Mode obligatoire");
  const owner = mode === "owner";
  const shuffle = (values) => {
    if (!owner)
      for (let i = values.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [values[i], values[j]] = [values[j], values[i]];
      }
    return values;
  };
  const ordered = shuffle([...data.people]);
  const ids = new Map(ordered.map((p, i) => [p.id, i]));
  const visible = new Set(
    ordered.filter((p) => owner || p.visibility === "public").map((p) => p.id),
  );
  const places = new Map(data.places.map((p) => [p.id, p]));
  const sources = new Map(data.sources.map((s) => [s.id, s]));
  const people = ordered.map((p, id) => {
    if (!visible.has(p.id)) return { id, masked: true };
    const view = { id, name: p.name, birthName: p.birthName };
    if (owner)
      Object.assign(view, {
        note: p.note,
        source: sources.get(p.source).ref,
        private: p.visibility === "private",
      });
    return view;
  });
  const links = [],
    seen = new Set();
  for (const l of data.links) {
    let from = ids.get(l.from),
      to = ids.get(l.to);
    if (!visible.has(l.from) || !visible.has(l.to)) {
      if (from > to) [from, to] = [to, from];
      const key = from + ":" + to;
      if (!seen.has(key)) links.push({ from, to, kind: "link" });
      seen.add(key);
    } else {
      links.push({ from, to, kind: l.kind, inferred: Boolean(l.inferred) });
    }
  }
  const facts = data.facts
    .filter((f) => visible.has(f.person))
    .map((f) => {
      const p = places.get(f.place);
      const view = { person: ids.get(f.person), kind: f.kind, date: f.date };
      if (p) view.place = { label: p.label, lat: p.lat, lon: p.lon };
      if (owner)
        Object.assign(view, {
          note: f.note,
          source: sources.get(f.source).ref,
        });
      return view;
    });
  const first = data.people.find((p) => visible.has(p.id));
  const degree = new Uint32Array(people.length);
  for (const edge of links) {
    degree[edge.from]++;
    degree[edge.to]++;
  }
  const start = first
    ? ids.get(first.id)
    : degree.reduce((best, d, i) => (d > degree[best] ? i : best), 0);
  return { mode, people, links: shuffle(links), facts, start };
}
