import {
  checkIdentity,
  checkSource,
  fold,
  interval,
  requireThat,
  validate,
} from "./model.mjs";

function variants(person) {
  const values = [person.name, ...(person.aliases ?? [])];
  if (person.birthName)
    values.push(
      person.name.split(/\s+/).slice(0, -1).concat(person.birthName).join(" "),
    );
  return new Set(values.map(fold));
}
function overlaps(d1, d2) {
  if (!d1 || !d2) return false;
  const [a, b] = interval(d1),
    [c, d] = interval(d2);
  return a <= d && c <= b;
}
function enoughEvidence(sources) {
  // A repost, another scan or a cropped photo must keep the original origin.
  const relevant = sources.filter(
    (s) =>
      s.supports.includes("identity") &&
      s.supports.includes("birth") &&
      (s.kind !== "social" || s.photo),
  );
  const documented = relevant.filter((s) =>
    ["register", "study"].includes(s.kind),
  );
  if (relevant.some((s) => s.kind === "archive")) return true;
  return documented.some((a) =>
    relevant.some(
      (b) =>
        a.origin.trim().toLowerCase() !== b.origin.trim().toLowerCase() &&
        a.ref.trim().toLowerCase() !== b.ref.trim().toLowerCase() &&
        (!a.photo?.sha256 ||
          !b.photo?.sha256 ||
          a.photo.sha256.toLowerCase() !== b.photo.sha256.toLowerCase()),
    ),
  );
}

// Only an assessment. No mutation, merge, or automatic publication.
export function review(data, proposal) {
  validate(data);
  checkIdentity(proposal);
  const { birth, place, parents = [], sources = [] } = proposal;
  if (birth !== undefined) interval(birth);
  requireThat(
    Array.isArray(sources) && Array.isArray(parents),
    "Listes requises",
  );
  for (const s of sources) checkSource(s);
  requireThat(
    new Set(sources.map((s) => s.id)).size === sources.length,
    "Preuve répétée",
  );
  requireThat(
    new Set(parents).size === parents.length &&
      parents.every((id) => data.people.some((p) => p.id === id)),
    "Parent inconnu ou répété",
  );
  if (place !== undefined)
    requireThat(
      data.places.some((p) => p.id === place),
      "Lieu inconnu",
    );
  const labels = variants(proposal);
  const matches = [];
  const births = new Map(),
    shared = new Map();
  for (const f of data.facts)
    if (f.kind === "birth") {
      if (!births.has(f.person)) births.set(f.person, []);
      births.get(f.person).push(f);
    }
  for (const l of data.links)
    if (["parent", "adoptive"].includes(l.kind) && parents.includes(l.from)) {
      if (!shared.has(l.to)) shared.set(l.to, new Set());
      shared.get(l.to).add(l.from);
    }
  for (const p of data.people) {
    const external = Boolean(
      proposal.external &&
      proposal.external.toLowerCase() === p.external?.toLowerCase(),
    );
    const name = [...variants(p)].some((label) => labels.has(label));
    const facts = births.get(p.id) ?? [];
    const date = facts.some((f) => overlaps(f.date, birth));
    const exact = birth?.length === 10 && facts.some((f) => f.date === birth);
    const location = Boolean(place && facts.some((f) => f.place === place));
    const count = shared.get(p.id)?.size ?? 0;
    // An identical birthday and identical parents can also describe twins.
    if (external || name || (date && (count || location)) || count >= 2) {
      matches.push({
        id: p.id,
        external,
        name,
        date,
        location,
        sharedParents: count,
        block: external || (name && exact && (count > 0 || location)),
      });
    }
  }
  let decision = "eligible";
  if (!birth || !(place || parents.length) || !enoughEvidence(sources))
    decision = "pending";
  if (matches.length) decision = "review";
  if (matches.some((m) => m.block)) decision = "blocked";
  return { decision, matches };
}
