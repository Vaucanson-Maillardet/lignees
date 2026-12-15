import { consistentDate } from "./date.mjs";
const year = (d) => d?.match(/^-?\d+/)?.[0] * 1;
export function support(f) {
  if (f.rank === "deprecated") return "Contesté";
  if (!f.source) return "Sans source";
  return f.refs?.length ? "Références citées" : "Source seule";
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
    if (
      active.some(
        (f) =>
          f.kind === "archive" &&
          f.label?.endsWith(" · " + label + " · divergence"),
      )
    )
      issues.add("Dates de " + label + " divergentes");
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
    if (l.kind !== "parent" || !l.other) continue;
    const [parent, child] = l.from === p.id ? [p, l.other] : [l.other, p];
    if (
      (parent.birthNote || child.birthNote) &&
      year(parent.birth) > year(child.birth)
    )
      issues.add("Chronologie parent-enfant à vérifier · naissance estimée");
    else if (year(parent.birth) > year(child.birth))
      issues.add("Parent né après son enfant");
    if (
      (parent.deathNote || child.birthNote) &&
      year(parent.death) + 1 < year(child.birth)
    )
      issues.add("Chronologie parent-enfant à vérifier · date estimée");
    else if (year(parent.death) + 1 < year(child.birth))
      issues.add("Enfant né plus d’un an après le décès du parent");
  }
  const missing = checks.filter((c) => !c[1]).map((c) => c[0]);
  return {
    score: Math.round(100 * (1 - missing.length / checks.length)),
    missing,
    issues: [...issues],
  };
}
