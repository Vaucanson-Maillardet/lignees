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
