// Owner edits of the private family graph. Pure functions: the caller
// decrypts the rows, applies one change and seals the result again.
export const KINDS = ["parent", "sibling", "partner", "spouse", "twin"];
const TEXT = {
  name: 120,
  given: 120,
  family: 120,
  maiden: 120,
  label: 160,
  note: 2000,
  place: 200,
  deathPlace: 200,
  occupation: 200,
};
const DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const clean = (v, max, field) => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string") throw Error("Champ invalide · " + field);
  const s = v.trim();
  if (!s) return undefined;
  if (s.length > max || /[\u0000-\u001f\u007f]/.test(s))
    throw Error("Champ trop long ou invalide · " + field);
  return s;
};
const index = (rows, i, field = "fiche") => {
  if (!Number.isInteger(i) || i < 0 || i >= rows.length)
    throw Error("Fiche introuvable · " + field);
  return i;
};
function person(fields, previous = {}) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    throw Error("Fiche invalide");
  const next = { ...previous };
  for (const [key, max] of Object.entries(TEXT))
    if (key in fields) {
      const v = clean(fields[key], max, key);
      if (v === undefined) delete next[key];
      else next[key] = v;
    }
  for (const key of ["birth", "death"])
    if (key in fields) {
      const v = clean(fields[key], 10, key);
      if (v !== undefined && !DATE.test(v))
        throw Error("Date attendue AAAA, AAAA-MM ou AAAA-MM-JJ · " + key);
      if (v === undefined) delete next[key];
      else next[key] = v;
    }
  if ("role" in fields) {
    if (![undefined, null, "", "father", "mother"].includes(fields.role))
      throw Error("Rôle parental invalide");
    if (fields.role) next.role = fields.role;
    else delete next.role;
  }
  if (
    next.birth &&
    next.death &&
    next.death < next.birth.slice(0, next.death.length)
  )
    throw Error("Le décès précède la naissance");
  if (!next.name) {
    const full = [next.given, next.family].filter(Boolean).join(" ");
    if (!full) throw Error("Nom ou prénoms requis");
    next.name = full;
  }
  next.label ??= "";
  next.note ??= "";
  next.tasks ??= [];
  return next;
}
function ancestor(links, a, b) {
  // True when b is reachable from a through children: then b→a would loop.
  const seen = new Set(),
    stack = [a];
  while (stack.length) {
    const x = stack.pop();
    if (x === b) return true;
    if (seen.has(x)) continue;
    seen.add(x);
    for (const [p, c, k] of links) if (k === 0 && p === x) stack.push(c);
  }
  return false;
}
export function applyEdit(
  state,
  change,
  now = Date.now(),
  { agent = false } = {},
) {
  const rows = structuredClone(state.rows),
    links = state.links.map((e) => [...e]);
  if (!change || typeof change !== "object")
    throw Error("Modification invalide");
  if (change.op === "person") {
    if (change.index === undefined || change.index === null) {
      if (rows.length >= 10000) throw Error("Limite de fiches atteinte");
      const added = { ...person(change.fields), addedAt: now };
      if (agent) {
        added.addedByAgent = true;
        added.tasks = [
          ...added.tasks,
          "Vérifier cette fiche ajoutée par un agent",
        ];
      }
      rows.push(added);
      return { rows, links, index: rows.length - 1 };
    }
    const i = index(rows, change.index);
    rows[i] = person(change.fields, rows[i]);
    return { rows, links, index: i };
  }
  if (change.op === "link") {
    const a = index(rows, change.from, "de"),
      b = index(rows, change.to, "vers"),
      k = KINDS.indexOf(change.kind);
    if (k < 0) throw Error("Type de lien invalide");
    if (a === b) throw Error("Un lien relie deux fiches différentes");
    const same = (e) =>
      e[2] === k &&
      ((e[0] === a && e[1] === b) || (k !== 0 && e[0] === b && e[1] === a));
    if (change.action === "remove") {
      const n = links.length;
      const kept = links.filter((e) => !same(e));
      if (kept.length === n) throw Error("Lien introuvable");
      if (rows[b].proofByPerson) delete rows[b].proofByPerson[a];
      if (rows[b].agentLinks)
        rows[b].agentLinks = rows[b].agentLinks.filter(
          (x) => !(x.from === a && x.kind === KINDS[k]),
        );
      return { rows, links: kept, index: b };
    }
    if (change.action !== "add") throw Error("Action invalide");
    const marked = (rows[b].agentLinks || []).findIndex(
      (x) => x.from === a && x.kind === KINDS[k],
    );
    if (links.some(same)) {
      // The owner confirms a link that an agent proposed earlier.
      if (!agent && marked >= 0) {
        rows[b].agentLinks.splice(marked, 1);
        const proof = clean(change.proof, 500, "source du lien");
        if (proof)
          rows[b].proofByPerson = { ...rows[b].proofByPerson, [a]: proof };
        return { rows, links, index: b };
      }
      throw Error("Ce lien existe déjà");
    }
    if (k === 0 && ancestor(links, b, a))
      throw Error("Ce lien créerait une boucle d’ascendance");
    if (k === 0 && links.filter((e) => e[2] === 0 && e[1] === b).length >= 2)
      throw Error("Cette fiche a déjà deux parents");
    const proof = clean(change.proof, 500, "source du lien");
    if (agent && !proof) throw Error("Source du lien requise pour un agent");
    if (proof)
      rows[b].proofByPerson = {
        ...rows[b].proofByPerson,
        [a]: agent ? "À vérifier · " + proof : proof,
      };
    if (agent)
      rows[b].agentLinks = [
        ...(rows[b].agentLinks || []),
        { from: a, kind: KINDS[k], at: now },
      ];
    links.push([a, b, k]);
    return { rows, links, index: b };
  }
  if (change.op === "source") {
    const i = index(rows, change.index),
      s = change.source || {};
    const title = clean(s.title, 160, "titre"),
      detail = clean(s.detail, 2000, "détail"),
      ref = clean(s.ref, 200, "référence"),
      url = clean(s.url, 600, "lien");
    if (!title || !detail) throw Error("Titre et détail de la source requis");
    if (url && !/^https:\/\/[^\s]+$/.test(url))
      throw Error("Lien HTTPS attendu");
    rows[i].research = [
      ...(rows[i].research || []),
      { title, detail, ...(ref ? { ref } : {}), ...(url ? { url } : {}) },
    ];
    return { rows, links, index: i };
  }
  throw Error("Modification inconnue");
}
