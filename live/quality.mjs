import { consistentDate } from "./date.mjs";
const year = (d) => d?.match(/^-?\d+/)?.[0] * 1;
export function support(f) {
  if (f.rank === "deprecated") return "Contesté";
  if (!f.source) return "Sans source";
  return f.refs?.length ? "Références citées" : "Source seule";
}
export function dateIssues(active, kind) {
  const issues = new Set();
  const label = kind === "birth" ? "naissance" : "décès";
  if (
    active.some(
      (f) =>
        f.kind === "archive" &&
        f.label?.endsWith(" · " + label + " · divergence"),
    )
  )
    issues.add("Dates de " + label + " divergentes");
  if (
    active.some(
      (f) =>
        f.kind === "archive" &&
        f.label?.endsWith(" · " + label + " · calendrier à vérifier"),
    )
  )
    issues.add("Calendrier de " + label + " à vérifier");
  const dates = active.filter(
    (f) => f.kind === kind && f.time?.precision >= 9 && f.date,
  );
  for (const calendar of new Set(dates.map((f) => f.time.calendarmodel))) {
    const values = dates
      .filter((f) => f.time.calendarmodel === calendar)
      .map((f) => f.date);
    if (values.length && !consistentDate(values))
      issues.add("Dates de " + label + " divergentes");
  }
  return [...issues];
}
export function quality(p) {
  const active = p.facts.filter((f) => f.rank !== "deprecated");
  const checks = [
    ["Identité", p.name],
    ["Naissance", p.birth],
    ["Lieu de naissance", active.some((f) => f.kind === "birthPlace")],
    ["Activité", active.some((f) => ["occupation", "office"].includes(f.kind))],
    ["Famille", p.links.length],
    ["Source", p.source],
  ];
  if (p.death || active.some((f) => f.kind === "death"))
    checks.push(
      ["Décès", p.death],
      ["Lieu de décès", active.some((f) => f.kind === "deathPlace")],
    );
  const issues = new Set();
  if (year(p.birth) > year(p.death))
    issues.add("Décès antérieur à la naissance");
  for (const [kind, label] of [
    ["birth", "naissance"],
    ["death", "décès"],
  ]) {
    for (const issue of dateIssues(active, kind)) issues.add(issue);
    if (
      new Set(
        active
          .filter((f) => f.kind === kind + "Place")
          .map((f) => f.target || f.value),
      ).size > 1
    )
      issues.add("Lieux de " + label + " à comparer");
  }
  for (const l of p.links) {
    for (const message of l.issues ?? []) issues.add(message);
    const issue = chronologyIssue(p, l);
    if (issue) issues.add(issue);
  }
  const missing = checks.filter((c) => !c[1]).map((c) => c[0]);
  return {
    score: Math.round(100 * (1 - missing.length / checks.length)),
    missing,
    issues: [...issues],
  };
}

// A date conflict questions the chronology, not the identity of either person.
export function chronologyIssue(p, l) {
  if (l.kind !== "parent" || !l.other) return;
  const [parent, child] = l.from === p.id ? [p, l.other] : [l.other, p];
  const childYear = year(child.birthGregorian || child.birth);
  const parentYear = year(parent.birthGregorian || parent.birth);
  const deathYear = year(parent.deathGregorian || parent.death);
  if (parentYear > childYear)
    return parent.birthNote || child.birthNote
      ? "Chronologie parent-enfant à vérifier · naissance estimée"
      : "Parent né après son enfant";
  // Historical years have no year zero.
  const span = childYear - deathYear - (deathYear < 0 && childYear > 0 ? 1 : 0);
  if (span > 1)
    return parent.deathNote || child.birthNote
      ? "Chronologie parent-enfant à vérifier · date estimée"
      : "Enfant né plus d’un an après le décès du parent";
}

// Allow only known vocabulary. No raw qualifier or third-party identifier
// leaves the evidence store via this projection.
export const relationVocabulary = {
  adoption: ["Q20746725", "Q20746728", "Q61740757", "Q61740758", "Q130320631"],
  foster: ["Q20747105", "Q2793701"],
  biological: ["Q66363652", "Q110262280"],
  legal: ["Q66363656"],
  step: ["Q4346792"],
  possibleFather: ["Q21152551"],
  socialSibling: ["Q108709553"],
  disputed: ["Q18912752", "Q104378399"],
  hypothesis: [
    "Q41719",
    "Q18603603",
    "Q30230067",
    "Q18122778",
    "Q32188232",
    "Q13649246",
  ],
};
export function describeEvidence(raw, kind) {
  const tags = new Set();
  let doubt;
  for (const proof of raw) {
    const q = proof.qualifiers;
    const has = (property, key) =>
      Array.isArray(q?.[property]) &&
      q[property].some((x) => relationVocabulary[key].includes(x?.id));
    if (has("P5102", "disputed")) doubt = "Lien contesté";
    else if (
      has("P5102", "hypothesis") ||
      (kind === "parent" && has("P1039", "possibleFather"))
    )
      doubt ??= "Lien hypothétique";
    if (kind === "parent") {
      for (const [key, label] of [
        ["adoption", "adoption"],
        ["biological", "filiation biologique"],
        ["legal", "filiation légale"],
        ["foster", "famille d’accueil"],
        ["step", "famille recomposée"],
      ])
        if (has("P1039", key)) tags.add(label);
    } else if (kind === "sibling" && has("P1039", "socialSibling"))
      tags.add("fratrie non biologique");
  }
  if (tags.size || doubt) return { tags: [...tags], doubt };
}
export function sourceNotes(sources, proofs, kind) {
  const notes = sources.map((url) => {
    const info = describeEvidence(
      proofs.filter((p) => p.source === url),
      kind,
    );
    return info ? [...info.tags, info.doubt].filter(Boolean).join(" · ") : "";
  });
  return notes.some(Boolean) ? notes : undefined;
}
const relationKey = (a, b, kind) => JSON.stringify([a, b, kind]);
export function familyIndex(db) {
  return lineageChecks(
    db
      .prepare(
        "select a,b,role,kind,case when instr(evidence,'P5102') or instr(evidence,'P1039') then evidence end as proof from links where kind='parent' or instr(evidence,'P5102') or instr(evidence,'P1039')",
      )
      .iterate(),
  );
}
export function qualify(checks, l) {
  const info = checks.details.get(relationKey(l.from, l.to, l.kind));
  if (info?.tags.length) l.tags = info.tags;
  if (info?.doubt) l.doubt = info.doubt;
  return !info?.doubt && !cyclic(checks, l);
}

// Two iterative traversals keep deep lineages off the call stack. Only edges
// within a strongly connected component are cyclic, not its descendants.
export function lineageChecks(rows) {
  const details = new Map();
  const vertices = new Map(),
    conflicts = new Map();
  function vertex(id) {
    if (!vertices.has(id))
      vertices.set(id, { id, up: [], down: [], cursor: 0 });
    return vertices.get(id);
  }
  for (const { a, b, role, kind = "parent", proof } of rows) {
    const info = proof && describeEvidence(JSON.parse(proof), kind);
    if (info) details.set(relationKey(a, b, kind), info);
    if (kind !== "parent" || info?.doubt) continue;
    const from = vertex(a),
      to = vertex(b);
    from.down.push(to);
    to.up.push(from);
    if (role === "father" || role === "mother") to[role] = (to[role] || 0) + 1;
  }
  const order = [],
    stack = [];
  for (const root of vertices.values()) {
    if (root.seen) continue;
    root.seen = true;
    stack.push(root);
    while (stack.length) {
      const v = stack.at(-1);
      if (v.cursor === v.down.length) {
        order.push(stack.pop());
        continue;
      }
      const next = v.down[v.cursor++];
      if (!next.seen) {
        next.seen = true;
        stack.push(next);
      }
    }
  }
  let group = 0;
  while (order.length) {
    const root = order.pop();
    if (root.group) continue;
    root.group = ++group;
    stack.push(root);
    while (stack.length) {
      for (const parent of stack.pop().up) {
        if (!parent.group) {
          parent.group = group;
          stack.push(parent);
        }
      }
    }
  }
  const cycles = new Set();
  for (const v of vertices.values()) {
    if (v.up.length > 2 || v.father > 1 || v.mother > 1)
      conflicts.set(v.id, {
        father: v.father > 1,
        mother: v.mother > 1,
        many: v.up.length > 2,
      });
    for (const child of v.down)
      if (v.group === child.group) cycles.add(JSON.stringify([v.id, child.id]));
  }
  return { cycles, conflicts, details };
}
export function cyclic(checks, link) {
  return (
    link.kind === "parent" &&
    checks.cycles.size > 0 &&
    checks.cycles.has(JSON.stringify([link.from, link.to]))
  );
}
export function annotateFamily(p, checks) {
  const kinds = new Map();
  for (const l of p.links) {
    if (!l.other) continue;
    if (!kinds.has(l.other.id)) kinds.set(l.other.id, new Set());
    kinds.get(l.other.id).add(l.kind);
  }
  for (const l of p.links) {
    if (!l.other) continue;
    const issues = [];
    qualify(checks, l);
    if (l.doubt) {
      const label = {
        parent: "Filiation",
        sibling: "Fratrie",
        spouse: "Union",
        divorce: "Rupture",
      }[l.kind];
      issues.push(
        (label
          ? label +
            (l.doubt === "Lien contesté" ? " contestée" : " hypothétique")
          : l.doubt) + " · hors arbre et calcul de parenté",
      );
    }
    const types = kinds.get(l.other.id);
    if (l.kind === "parent") {
      if (cyclic(checks, l))
        issues.push(
          "Boucle de filiation · lien écarté de l’arbre et du calcul de parenté",
        );
      const c = !l.doubt && checks.conflicts.get(l.to);
      if (c?.father && l.role === "father")
        issues.push("Plusieurs pères indiqués");
      else if (c?.mother && l.role === "mother")
        issues.push("Plusieurs mères indiquées");
      else if (c?.many) issues.push("Plus de deux parents indiqués");
      const date = chronologyIssue(p, l);
      if (date) issues.push(date);
    }
    if (
      ["parent", "sibling"].includes(l.kind) &&
      types.has("parent") &&
      types.has("sibling")
    )
      issues.push("Filiation et fratrie indiquées pour la même paire");
    if (issues.length) {
      l.issues = issues;
      l.warning = issues.join(" · ");
    }
  }
}

export function matchesGndRole(link, id, prop) {
  switch (prop) {
    case "hasParent":
      return link.kind === "parent" && link.to === id;
    case "hasChild":
      return link.kind === "parent" && link.from === id;
    case "hasSpouse":
      return link.kind === "spouse" || link.kind === "divorce";
    case "hasSibling":
      return link.kind === "sibling";
    default:
      return false;
  }
}

export function gndRelative(fact) {
  if (
    fact.kind !== "archive" ||
    !fact.property ||
    !fact.source?.startsWith("https://lobid.org/gnd/")
  )
    return;
  return fact.value?.match(/^(Q[1-9]\d*) \(GND [0-9X-]+\)$/)?.[1];
}
// Recheck the direction and the current status. An archived mention never
// resolves a dispute or creates an edge by itself.
export function compareGndFamily(profile, checks) {
  for (const fact of profile.facts) {
    const target = gndRelative(fact);
    if (!target) continue;
    const matches = profile.links.filter(
      (l) =>
        l.other?.id === target && matchesGndRole(l, profile.id, fact.property),
    );
    const status = matches.some((l) => qualify(checks, l) && !l.issues?.length)
      ? "concordance"
      : "à vérifier";
    fact.label = fact.label.replace(
      /(concordance|mention|à vérifier)$/,
      status,
    );
  }
}
