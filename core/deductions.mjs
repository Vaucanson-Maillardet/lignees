import { interval, validate } from "./model.mjs";

// Chronological reasoning on a graph already accepted by validate().
// Nothing here is a proof: deductions are reported, never written back.
//
// Hard limits describe what is physically impossible. Breaking one with
// declared dates is an error. Soft limits describe what is usual. Breaking
// one is a warning, and they only serve to estimate missing dates.
export const LIMITS = {
  hard: { parentMin: 5, motherMax: Infinity, parentMax: Infinity, life: 123 },
  soft: { parentMin: 14, motherMax: 55, parentMax: 80, life: 105 },
};
export const LIVING_THRESHOLD = 100;
// A public figure, or a person with a Wikidata item, is never padlocked.
export const publicFigure = (p) =>
  p.publicFigure === true || /^wikidata:Q\d+$/i.test(p.external ?? "");
export const CONFIDENCE = ["proven", "probable", "hypothesis"];

const year = (date, end) => Math.floor(interval(date)[end ? 1 : 0] / 10000);

function chronology(data, limits, now) {
  const names = new Map(data.people.map((p) => [p.id, p.name]));
  const vars = new Map();
  const variable = (person, kind) => {
    const key = person + ":" + kind;
    if (!vars.has(key))
      vars.set(key, {
        person,
        kind,
        lo: -Infinity,
        hi: now,
        why: { lo: null, hi: null },
        declared: false,
      });
    return vars.get(key);
  };
  for (const p of data.people) {
    variable(p.id, "birth");
    variable(p.id, "death");
  }
  // Contradictory sources are kept: the declared range is their union.
  const hull = new Map();
  for (const f of data.facts)
    if (["birth", "death"].includes(f.kind) && f.date !== undefined) {
      const key = f.person + ":" + f.kind;
      const [lo, hi] = hull.get(key) ?? [Infinity, -Infinity];
      hull.set(key, [
        Math.min(lo, year(f.date)),
        Math.max(hi, year(f.date, true)),
      ]);
    }
  for (const [key, [lo, hi]] of hull) {
    const v = vars.get(key);
    Object.assign(v, { lo, hi, declared: true });
    v.why = { lo: "date déclarée", hi: "date déclarée" };
  }
  // Each constraint reads: a >= b + k.
  const constraints = [];
  const add = (a, b, k, why) => constraints.push({ a, b, k, why });
  for (const p of data.people) {
    const birth = variable(p.id, "birth"),
      death = variable(p.id, "death");
    add(death, birth, 0, "naissance de la personne");
    add(birth, death, -limits.life, `durée de vie de ${limits.life} ans`);
  }
  for (const l of data.links) {
    // A hypothesis may be wrong: it can raise a warning, never an error.
    if (limits === LIMITS.hard && l.confidence === "hypothesis") continue;
    if (l.kind === "parent") {
      const parent = variable(l.from, "birth"),
        child = variable(l.to, "birth"),
        end = variable(l.from, "death");
      const who = names.get(l.to);
      add(child, parent, limits.parentMin, `enfant ${who}`);
      const max = l.role === "mother" ? limits.motherMax : limits.parentMax;
      if (Number.isFinite(max)) add(parent, child, -max, `enfant ${who}`);
      // A mother is alive at the birth, a father up to a year before it.
      add(end, child, l.role === "mother" ? 0 : -1, `enfant ${who}`);
    }
    if (l.kind === "twin") {
      const a = variable(l.from, "birth"),
        b = variable(l.to, "birth"),
        gap = limits === LIMITS.hard ? -1 : 0;
      add(a, b, gap, `jumeau ou jumelle ${names.get(l.to)}`);
      add(b, a, gap, `jumeau ou jumelle ${names.get(l.from)}`);
    }
  }
  const conflicts = new Set();
  for (let round = 0, changed = true; changed && round <= vars.size; round++) {
    changed = false;
    for (const { a, b, k, why } of constraints) {
      if (b.lo + k > a.lo) {
        a.lo = b.lo + k;
        a.why.lo = why;
        changed = true;
      }
      if (a.hi - k < b.hi) {
        b.hi = a.hi - k;
        b.why.hi = why;
        changed = true;
      }
      for (const v of [a, b])
        if (v.lo > v.hi) {
          conflicts.add(v);
          // Stop tightening a contradiction so propagation always ends.
          v.lo = v.hi;
        }
    }
  }
  return { vars, conflicts };
}

const span = (v) =>
  v.lo === -Infinity
    ? `au plus tard en ${v.hi}`
    : v.lo === v.hi
      ? `en ${v.lo}`
      : `entre ${v.lo} et ${v.hi}`;
const label = { birth: "Naissance", death: "Décès" };
const estimated = { birth: "Naissance estimée", death: "Décès estimé" };

export function deduce(input, options = {}) {
  const data = validate(structuredClone(input));
  const now = options.year ?? new Date().getUTCFullYear();
  const threshold = options.livingThreshold ?? LIVING_THRESHOLD;
  const names = new Map(data.people.map((p) => [p.id, p.name]));
  const errors = [],
    warnings = [],
    deductions = [];
  const issue = (list, person, message) =>
    list.push({ person, name: names.get(person), message });

  for (const x of [...data.people, ...data.links])
    if (x.confidence !== undefined && !CONFIDENCE.includes(x.confidence))
      issue(
        errors,
        x.id ?? x.to,
        `Niveau de confiance inconnu « ${x.confidence} » : ${CONFIDENCE.join(", ")}`,
      );
  const hard = chronology(data, LIMITS.hard, now);
  for (const v of hard.conflicts)
    issue(
      errors,
      v.person,
      `${label[v.kind]} impossible : ${v.why.lo} contredit ${v.why.hi}`,
    );
  const soft = chronology(data, LIMITS.soft, now);
  for (const v of soft.conflicts)
    if (![...hard.conflicts].some((h) => h.person === v.person))
      issue(
        warnings,
        v.person,
        `${label[v.kind]} inhabituelle : ${v.why.lo} et ${v.why.hi}, vérifier les sources`,
      );
  for (const v of soft.vars.values()) {
    if (v.declared || soft.conflicts.has(v)) continue;
    if (v.lo === -Infinity && v.hi === now) continue;
    if (v.kind === "death" && v.hi === now) {
      if (v.lo !== -Infinity && v.why.lo !== "naissance de la personne")
        deductions.push({
          person: v.person,
          name: names.get(v.person),
          kind: "alive",
          message: `En vie au moins jusqu’en ${v.lo} (${v.why.lo})`,
        });
      continue;
    }
    deductions.push({
      person: v.person,
      name: names.get(v.person),
      kind: v.kind,
      message: `${estimated[v.kind]} ${span(v)} (${[v.why.lo, v.why.hi].filter((w) => w && w !== "date déclarée").join(", ")})`,
    });
  }

  // Structural readings. They suggest, they never create a link.
  const parents = new Map(),
    pairs = new Map();
  for (const l of data.links) {
    const key = [l.from, l.to].sort().join(":");
    if (!pairs.has(key)) pairs.set(key, new Set());
    pairs.get(key).add(l.kind === "divorce" ? "spouse" : l.kind);
    if (l.kind === "parent") {
      if (!parents.has(l.to)) parents.set(l.to, []);
      parents.get(l.to).push(l);
    }
  }
  for (const [child, list] of parents) {
    if (list.length > 2)
      issue(warnings, child, `${list.length} parents biologiques déclarés`);
    for (const role of ["father", "mother"])
      if (list.filter((l) => l.role === role).length > 1)
        issue(
          warnings,
          child,
          role === "father" ? "Plusieurs pères" : "Plusieurs mères",
        );
  }
  for (const [key, kinds] of pairs) {
    const [a, b] = key.split(":");
    const blood = ["parent", "sibling", "twin"].filter((k) => kinds.has(k));
    if (blood.length > 1 || (blood.length && kinds.has("spouse")))
      issue(
        warnings,
        a,
        `Liens incompatibles avec ${names.get(b)} : ${[...kinds].join(", ")}`,
      );
  }
  const siblings = new Map();
  for (const [child, list] of parents) {
    if (list.length !== 2) continue;
    const key = list
      .map((l) => l.from)
      .sort()
      .join(":");
    if (!siblings.has(key)) siblings.set(key, []);
    siblings.get(key).push(child);
  }
  for (const group of siblings.values())
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const key = [group[i], group[j]].sort().join(":");
        if (!pairs.get(key)?.has("sibling") && !pairs.get(key)?.has("twin"))
          deductions.push({
            person: group[i],
            name: names.get(group[i]),
            kind: "sibling",
            message: `Fratrie déduite avec ${names.get(group[j])} : mêmes deux parents`,
          });
      }

  // Living status. Doubt keeps the padlock. A declared birth older than the
  // threshold suffices. A deduced birth must exceed the longevity record:
  // a mere presumption never publishes a record on its own.
  const dead = new Set(
    data.facts.filter((f) => f.kind === "death").map((f) => f.person),
  );
  const status = new Map();
  for (const p of data.people) {
    const birth = hard.vars.get(p.id + ":birth");
    const state = dead.has(p.id)
      ? "deceased"
      : publicFigure(p)
        ? "public"
        : birth.declared && birth.hi <= now - threshold
          ? "historical"
          : !birth.declared && birth.hi < now - LIMITS.hard.life
            ? "presumed"
            : "living";
    status.set(p.id, state);
    if (state === "presumed")
      deductions.push({
        person: p.id,
        name: p.name,
        kind: "deceased",
        message: `Née ou né au plus tard en ${birth.hi} (${birth.why.hi}) : au-delà du record de longévité, décès certain`,
      });
    if (state === "living" && p.visibility === "public")
      issue(
        errors,
        p.id,
        `Personne possiblement vivante marquée publique : passer « visibility » à « private » pour l’afficher sous cadenas, sourcer un décès, ou indiquer sa fiche Wikidata (« external »: « wikidata:Q… ») si c’est une personnalité publique`,
      );
  }
  return { errors, warnings, deductions, status };
}
