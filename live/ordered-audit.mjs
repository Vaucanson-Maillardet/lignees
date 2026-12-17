import { createHash } from "node:crypto";
import { excluded, visibility } from "./eligibility.mjs";
import { tradition } from "./identity.mjs";

// Read-only triage. No identities, dates, source IDs or inferred links in
// the report. A candidate still needs a review of the underlying evidence.
export function orderedAudit(db, plan) {
  const roots = plan?.roots;
  if (
    !Array.isArray(roots) ||
    !roots.length ||
    !roots.every((id) => /^Q[1-9]\d*$/.test(id))
  )
    throw Error("Plan ordonné invalide");
  const source =
    "wikidata:" + createHash("sha256").update(roots.join(",")).digest("hex");
  if (
    db.prepare("select value from meta where key='orderedSource'").get()
      ?.value !== source
  )
    throw Error("Plan différent de la campagne active");
  const proofs = visibility(db, excluded(db));
  const groups = new Map(),
    route = new Map(),
    unresolved = new Set(),
    flags = new Map();
  const names = new Map(),
    revisions = new Map(),
    codes = new Map();
  function group(position) {
    if (!groups.has(position))
      groups.set(position, {
        position,
        visits: 0,
        reviewVisits: 0,
        visible: 0,
        supported: 0,
        missingEvidence: 0,
        issues: 0,
        possibleDuplicates: 0,
        candidates: 0,
      });
    return groups.get(position);
  }
  const positions = new Map(
    [...new Set([...roots, ...(plan.later ?? []).flat()])].map((id, i) => [
      id,
      i + 1,
    ]),
  );
  for (const { id, root, state } of db
    .prepare("select id,root,state from visited where source=?")
    .iterate(source)) {
    const position = positions.get(root);
    if (!position) throw Error("Racine visitée absente du plan");
    route.set(id, position);
    group(position).visits++;
    if (state !== "done") {
      unresolved.add(id);
      group(position).reviewVisits++;
    }
  }
  const all = group(0);
  all.visits = route.size;
  all.reviewVisits = unresolved.size;
  const both = (id, field) => {
    all[field]++;
    if (route.has(id)) group(route.get(id))[field]++;
  };
  function check(map, key, id) {
    if (!key) return;
    const other = map.get(key);
    if (!other) map.set(key, id);
    else if (other !== id) {
      flags.get(other).possibleDuplicates = true;
      flags.get(id).possibleDuplicates = true;
    }
  }
  let summary;
  function observe(p, issues) {
    if (summary) throw Error("Contrôle déjà terminé");
    both(p.id, "visible");
    if (proofs.get(p.id) !== p.source) return;
    const state = {
      issues:
        !!tradition(p.description) ||
        unresolved.has(p.id) ||
        issues.length > 0 ||
        p.facts.some(
          (f) => f.localOnly && f.reviewOf && f.rank !== "deprecated",
        ),
    };
    flags.set(p.id, state);
    const active = p.facts.filter(
      (f) =>
        f.rank !== "deprecated" &&
        !f.inferred &&
        !f.localOnly &&
        f.property !== "P140",
    );
    const statement = (f) =>
      f.source
        ?.toUpperCase()
        .startsWith((p.source + "#" + p.id + "$").toUpperCase()) &&
      !f.qualifiers?.P1480 &&
      !f.qualifiers?.P5102;
    state.missingEvidence =
      !p.name?.trim() ||
      /^Q\d+$/.test(p.name) ||
      !active.some(statement) ||
      active.some((f) => !f.source) ||
      p.links.some((l) => {
        const evidence = JSON.parse(l.evidence);
        return (
          !l.source ||
          !Array.isArray(evidence) ||
          !evidence.length ||
          evidence.some((f) => !f.source) ||
          !evidence.some((f) => f.source === l.source)
        );
      });
    check(revisions, p.source, p.id);
    const variants = new Set([p.name]);
    for (const f of active) {
      if (f.kind === "gnd") check(codes, f.value, p.id);
      if (["birthName", "alias"].includes(f.kind) && f.value)
        variants.add(f.value);
    }
    for (const value of variants) {
      const key = value
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
      if (!key) continue;
      for (const date of ["birth", "death"]) {
        const year = p[date]?.match(/^-?\d{4,}/)?.[0];
        if (year) check(names, date + "|" + key + "|" + year, p.id);
      }
    }
  }
  function report() {
    if (summary) return summary;
    for (const [id, state] of flags) {
      both(id, "supported");
      for (const field of ["missingEvidence", "issues", "possibleDuplicates"])
        if (state[field]) both(id, field);
      if (!Object.values(state).some(Boolean)) both(id, "candidates");
    }
    const { position, ...atlas } = all;
    summary = {
      atlas,
      families: [...groups.values()]
        .filter((g) => g.position)
        .sort((a, b) => a.position - b.position),
    };
    return summary;
  }
  return { observe, report };
}
