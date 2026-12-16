// Private family graph · agent writes and owner verdicts. Pure functions: the
// caller decrypts the rows, applies one change and seals the result again.
// Writing follows docs/saisie.md: only an agent proposes, every proposal
// carries its source and stays « à vérifier » until the owner confirms or
// dismisses it. The owner never types data, he only decides.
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
const FACTS = [...Object.keys(TEXT), "birth", "death", "role"];
const DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const VERIFY = "Vérifier cette fiche ajoutée par un agent";
const clean = (v, max, field) => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string") throw Error("Champ invalide · " + field);
  const s = v.trim();
  if (!s) return undefined;
  if (s.length > max || /[\u0000-\u001f\u007f]/.test(s))
    throw Error("Champ trop long ou invalide · " + field);
  return s;
};
const need = (v, max, field) => {
  const s = clean(v, max, field);
  if (!s) throw Error("Champ requis · " + field);
  return s;
};
const index = (rows, i, field = "fiche") => {
  if (!Number.isInteger(i) || i < 0 || i >= rows.length)
    throw Error("Fiche introuvable · " + field);
  return i;
};
// Protocol source: reference, cote or view, useful passage, consultation day.
export function protocolSource(s, now = Date.now()) {
  if (!s || typeof s !== "object" || Array.isArray(s))
    throw Error(
      "Source requise · référence, cote ou vue, passage utile et date de consultation",
    );
  const out = {
    ref: need(s.ref, 200, "référence de la source"),
    cote: need(s.cote, 200, "cote ou vue"),
    passage: need(s.passage, 1000, "passage utile"),
    consulted: need(s.consulted, 10, "date de consultation"),
  };
  if (!DAY.test(out.consulted))
    throw Error("Date de consultation attendue AAAA-MM-JJ");
  if (out.consulted > new Date(now).toISOString().slice(0, 10))
    throw Error("La date de consultation est dans le futur");
  const url = clean(s.url, 600, "lien");
  if (url) {
    if (!/^https:\/\/\S+$/.test(url)) throw Error("Lien HTTPS attendu");
    out.url = url;
  }
  return out;
}
const sourceText = (s) => s.ref + " · " + s.cote + " · consulté le " + s.consulted;
const fold = (s) =>
  (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const fullName = (r) =>
  fold([r.given, r.family].filter(Boolean).join(" ") || r.name);
const year = (d) => (d ? d.slice(0, 4) : "");
// Probable homonyms: same folded name, and no birth year telling them apart.
export function homonyms(rows, fields) {
  const name = fullName(fields),
    born = year(fields.birth);
  return rows
    .map((r, i) => [r, i])
    .filter(
      ([r]) =>
        (fullName(r) === name || (fields.maiden && fold(r.maiden) === fold(fields.maiden) && fold(r.given) === fold(fields.given))) &&
        (!born || !r.birth || year(r.birth) === born),
    )
    .map(([, i]) => i);
}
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
      // Keep the precision given by the source: year, month or day.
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
let counter = 0;
const proposalId = (now) =>
  now.toString(36) + "-" + (++counter).toString(36).padStart(3, "0");
const propose = (row, entry) => {
  row.proposals = [...(row.proposals || []), entry];
};
const agentName = (a) => clean(a, 60, "agent") || "agent";

// An agent proposes. Nothing it writes is ever confirmed here.
export function applyAgentEdit(state, change, now = Date.now(), agent = "agent") {
  const rows = structuredClone(state.rows),
    links = state.links.map((e) => [...e]);
  if (!change || typeof change !== "object")
    throw Error("Modification invalide");
  const by = agentName(agent);
  const source = protocolSource(change.source, now);
  const base = () => ({ id: proposalId(now), at: now, agent: by, source });
  if (change.op === "person") {
    if (change.index === undefined || change.index === null) {
      if (rows.length >= 10000) throw Error("Limite de fiches atteinte");
      const added = person(change.fields);
      const identifier = clean(change.identifier, 200, "identifiant");
      const twins = homonyms(rows, added);
      if (twins.length && !identifier)
        throw Error(
          "Homonyme probable · fiche " +
            twins.join(", ") +
            ". Compléter cette fiche ou fournir un identifiant qui distingue les deux personnes.",
        );
      added.addedAt = now;
      added.addedByAgent = true;
      if (identifier) added.identifier = identifier;
      added.tasks = [...added.tasks, VERIFY];
      added.research = [
        ...(added.research || []),
        { title: "Source de la fiche", detail: source.passage, ref: sourceText(source), ...(source.url ? { url: source.url } : {}) },
      ];
      propose(added, { ...base(), type: "person" });
      rows.push(added);
      return { rows, links, index: rows.length - 1 };
    }
    const i = index(rows, change.index);
    const before = rows[i];
    const after = person(change.fields, before);
    const changed = FACTS.filter((f) => before[f] !== after[f]);
    if (!changed.length) throw Error("Aucun fait nouveau");
    rows[i] = after;
    for (const field of changed)
      propose(rows[i], {
        ...base(),
        type: "fact",
        field,
        value: after[field],
        previous: before[field],
      });
    return { rows, links, index: i };
  }
  if (change.op === "link") {
    if (change.action && change.action !== "add")
      throw Error("Un agent peut seulement proposer un lien");
    const a = index(rows, change.from, "de"),
      b = index(rows, change.to, "vers"),
      k = KINDS.indexOf(change.kind);
    if (k < 0) throw Error("Type de lien invalide");
    if (a === b) throw Error("Un lien relie deux fiches différentes");
    const same = (e) =>
      e[2] === k &&
      ((e[0] === a && e[1] === b) || (k !== 0 && e[0] === b && e[1] === a));
    if (links.some(same)) throw Error("Ce lien existe déjà");
    if (k === 0 && ancestor(links, b, a))
      throw Error("Ce lien créerait une boucle d’ascendance");
    if (k === 0 && links.filter((e) => e[2] === 0 && e[1] === b).length >= 2)
      throw Error("Cette fiche a déjà deux parents");
    rows[b].proofByPerson = {
      ...rows[b].proofByPerson,
      [a]: "À vérifier · " + sourceText(source) + " · " + source.passage,
    };
    propose(rows[b], { ...base(), type: "link", from: a, kind: KINDS[k] });
    links.push([a, b, k]);
    return { rows, links, index: b };
  }
  if (change.op === "source") {
    const i = index(rows, change.index);
    const title = need(change.title, 160, "titre");
    const id = proposalId(now);
    rows[i].research = [
      ...(rows[i].research || []),
      {
        id,
        title,
        detail: source.passage,
        ref: sourceText(source),
        ...(source.url ? { url: source.url } : {}),
      },
    ];
    propose(rows[i], { ...base(), id, type: "source", title });
    return { rows, links, index: i };
  }
  throw Error("Modification inconnue");
}

// Remove one row and shift every index that points past it.
function dropRow(rows, links, i) {
  const shift = (x) => (x > i ? x - 1 : x);
  const kept = links
    .filter(([a, b]) => a !== i && b !== i)
    .map(([a, b, k]) => [shift(a), shift(b), k]);
  const out = rows.filter((_, j) => j !== i);
  for (const r of out) {
    if (r.proofByPerson) {
      const next = {};
      for (const [from, v] of Object.entries(r.proofByPerson))
        if (+from !== i) next[shift(+from)] = v;
      r.proofByPerson = next;
    }
    if (r.proposals)
      r.proposals = r.proposals
        .filter((p) => !(p.type === "link" && p.from === i))
        .map((p) => (p.type === "link" ? { ...p, from: shift(p.from) } : p));
    for (const key of ["adoptiveFrom", "godfathers"])
      if (Array.isArray(r[key]))
        r[key] = r[key].filter((x) => x !== i).map(shift);
  }
  return { rows: out, links: kept };
}

// The owner decides on one proposal: confirm or dismiss. No data entry.
export function applyVerdict(state, verdict) {
  let rows = structuredClone(state.rows),
    links = state.links.map((e) => [...e]);
  if (!verdict || typeof verdict !== "object") throw Error("Décision invalide");
  const i = index(rows, verdict.index);
  if (!["confirm", "reject"].includes(verdict.decision))
    throw Error("Décision attendue · confirmer ou écarter");
  const list = rows[i].proposals || [];
  const at = list.findIndex((p) => p.id === verdict.proposal);
  if (at < 0) throw Error("Proposition introuvable");
  const p = list[at];
  rows[i].proposals = list.filter((_, j) => j !== at);
  if (!rows[i].proposals.length) delete rows[i].proposals;
  if (verdict.decision === "confirm") {
    if (p.type === "person") {
      rows[i].tasks = (rows[i].tasks || []).filter((t) => t !== VERIFY);
      delete rows[i].addedByAgent;
    }
    if (p.type === "link" && rows[i].proofByPerson?.[p.from])
      rows[i].proofByPerson[p.from] = rows[i].proofByPerson[p.from].replace(
        /^À vérifier · /,
        "",
      );
    return { rows, links, index: i };
  }
  if (p.type === "person") {
    ({ rows, links } = dropRow(rows, links, i));
    return { rows, links, index: Math.max(0, Math.min(i, rows.length - 1)) };
  }
  if (p.type === "link") {
    const k = KINDS.indexOf(p.kind);
    links = links.filter(
      (e) =>
        !(
          e[2] === k &&
          ((e[0] === p.from && e[1] === i) ||
            (k !== 0 && e[0] === i && e[1] === p.from))
        ),
    );
    if (rows[i].proofByPerson) delete rows[i].proofByPerson[p.from];
  }
  if (p.type === "fact" && rows[i][p.field] === p.value) {
    if (p.previous === undefined) delete rows[i][p.field];
    else rows[i][p.field] = p.previous;
  }
  if (p.type === "source")
    rows[i].research = (rows[i].research || []).filter((r) => r.id !== p.id);
  return { rows, links, index: i };
}
