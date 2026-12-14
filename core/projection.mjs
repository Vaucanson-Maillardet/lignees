import { randomInt } from "node:crypto";
import { validate } from "./model.mjs";
import { completeSiblings } from "./siblings.mjs";

// Construct a new graph from an allow-list. The reader never gets the raw file.
export function project(data, mode) {
  validate(data);
  if (!["owner", "visitor"].includes(mode)) throw Error("Mode obligatoire");
  const owner = mode === "owner";
  if (owner) data = completeSiblings(data);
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
  // Resolve only within the visible graph. Never infer a role from a first name.
  const records = new Map(data.people.map((p) => [p.id, p]));
  const lineage = new Map();
  for (const l of data.links)
    if (l.role && visible.has(l.from) && visible.has(l.to)) {
      if (!lineage.has(l.to)) lineage.set(l.to, []);
      lineage.get(l.to).push(l);
    }
  const cache = new Map();
  function surname(p) {
    if (p.placeholder) return {};
    if (cache.has(p.id)) return cache.get(p.id);
    const single = p.givenOnly ?? !p.name.trim().includes(" ");
    const explicit =
      p.familyName ||
      (!single ? p.name.trim().split(/\s+/).at(-1) : p.birthName);
    if (explicit) return { value: explicit };
    for (const role of ["father", "mother"]) {
      const candidates = new Set(
        (lineage.get(p.id) || [])
          .filter((l) => l.role === role)
          .map((l) => surname(records.get(l.from)).value)
          .filter(Boolean),
      );
      if (candidates.size > 1) break;
      if (candidates.size === 1) {
        const answer = { value: [...candidates][0], role };
        cache.set(p.id, answer);
        return answer;
      }
    }
    cache.set(p.id, {});
    return {};
  }
  const people = ordered.map((p, id) => {
    if (!visible.has(p.id)) return { id, masked: true };
    const view = {
      id,
      name: p.placeholder
        ? p.placeholder === "father"
          ? "? Père"
          : "? Mère"
        : p.name,
      birthName: p.birthName,
    };
    const given = p.givenOnly
      ? p.name
      : p.familyName && p.name.endsWith(" " + p.familyName)
        ? p.name.slice(0, -p.familyName.length - 1)
        : "";
    if (given)
      view.name =
        given.trim().replace(/\s+/gu, "-") +
        (p.givenOnly ? "" : " " + p.familyName);
    const result = surname(p);
    if (result.role) {
      view.name += " " + result.value;
      view.inherited = result.role;
    }
    if (owner)
      Object.assign(view, {
        localId: p.id,
        note: p.note,
        source: p.assumed ? "Hypothèse de fratrie" : sources.get(p.source).ref,
        placeholder: p.placeholder,
        assumed: p.assumed,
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
      links.push({
        from,
        to,
        kind: l.kind,
        inferred: Boolean(l.inferred),
        ...(owner && l.role ? { role: l.role } : {}),
        ...(owner && l.viaFrom ? { viaFrom: l.viaFrom } : {}),
        ...(owner && l.viaTo ? { viaTo: l.viaTo } : {}),
      });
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
