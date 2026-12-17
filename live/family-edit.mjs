// Private family graph · agent writes and owner verdicts. Pure functions: the
// caller decrypts the rows, applies one change and seals the result again.
// Writing follows docs/saisie.md: only an agent writes, every write carries a
// typed source. A personal testimony is written at once and flagged « pièce à
// trouver »; any other source stays « à vérifier » until the owner confirms or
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
// Source types of docs/saisie.md. Each has its own minimal fields and a
// reliability level shown with it. No type is refused for lacking a document:
// a personal testimony is written at once and flagged « pièce à trouver ».
export const SOURCE_TYPES = {
  acte: {
    label: "Acte ou archive",
    level: "primaire",
    fields: { commune: 200, acte: 160, cote: 200, consulted: 10 },
  },
  wikidata: {
    label: "Wikidata",
    level: "secondaire",
    fields: { qid: 20, revision: 20, consulted: 10 },
  },
  presse: {
    label: "Presse",
    level: "secondaire",
    fields: { journal: 200, parution: 10 },
    oneOf: ["page", "url"],
  },
  web: {
    label: "Page web ou annuaire",
    level: "secondaire",
    fields: { url: 600, consulted: 10 },
  },
  base: {
    label: "Base de données publique",
    level: "secondaire",
    fields: { base: 120, record: 200, consulted: 10 },
  },
  arbre: {
    label: "Arbre en ligne",
    level: "indice",
    fields: { url: 600, author: 160, consulted: 10 },
  },
  photo: {
    label: "Photo ou publication",
    level: "indice",
    fields: { date: 10, caption: 600 },
    oneOf: ["url", "file"],
  },
  temoignage: {
    label: "Témoignage",
    level: "témoignage",
    fields: { declarant: 120, date: 10 },
  },
};
export const LEVELS = {
  primaire: "Source primaire",
  secondaire: "Source secondaire",
  indice: "Indice",
  "témoignage": "Témoignage",
};
const NAMES = {
  commune: "commune", acte: "type d’acte", cote: "cote ou vue",
  consulted: "date de consultation", qid: "identifiant Wikidata",
  revision: "révision", journal: "titre du journal", parution: "date de parution",
  page: "page", url: "lien", base: "nom de la base", record: "identifiant de l’enregistrement",
  author: "auteur de l’arbre", date: "date", caption: "légende", file: "fichier",
  declarant: "personne qui déclare",
};
const today = (now) => new Date(now).toISOString().slice(0, 10);
export function sourceLabel(s) {
  const at = s.consulted ? " · consulté le " + s.consulted : "";
  switch (s.type) {
    case "acte": return s.acte + " · " + s.commune + " · " + s.cote + at;
    case "wikidata": return "Wikidata " + s.qid + " · révision " + s.revision + at;
    case "presse": return s.journal + " · " + s.parution + (s.page ? " · p. " + s.page : "");
    case "web": return (s.ref ? s.ref + " · " : "") + s.url + at;
    case "base": return s.base + " · " + s.record + at;
    case "arbre": return "Arbre de " + s.author + " · " + s.url + at;
    case "photo": return "Photo du " + s.date + " · " + s.caption;
    case "temoignage": return "Témoignage de " + s.declarant + " · " + s.date;
  }
  return "";
}
// Normalise one source. Required: the fields of its type. Advised, never
// required: the useful passage. Returns type, level and a readable label.
export function protocolSource(s, now = Date.now()) {
  if (!s || typeof s !== "object" || Array.isArray(s))
    throw Error(
      "Source requise · type : " + Object.keys(SOURCE_TYPES).join(", "),
    );
  const type = s.type === "témoignage" ? "temoignage" : s.type;
  const spec = SOURCE_TYPES[type];
  if (!spec)
    throw Error(
      "Type de source attendu : " + Object.keys(SOURCE_TYPES).join(", "),
    );
  const out = { type, level: spec.level };
  const input = { ...s };
  if (type === "temoignage") {
    input.declarant ??= "Victor";
    input.date ??= today(now);
  }
  for (const [key, max] of Object.entries(spec.fields))
    out[key] = need(input[key], max, NAMES[key] || key);
  for (const key of ["page", "file", "ref", "url"])
    if (!(key in spec.fields)) {
      const v = clean(input[key], key === "url" ? 600 : 200, NAMES[key] || key);
      if (v) out[key] = v;
    }
  if (spec.oneOf && !spec.oneOf.some((k) => out[k]))
    throw Error(
      "Champ requis · " + spec.oneOf.map((k) => NAMES[k]).join(" ou "),
    );
  const passage = clean(input.passage, 1000, "passage utile");
  if (passage) out.passage = passage;
  if (out.url && !/^https:\/\/\S+$/.test(out.url))
    throw Error("Lien HTTPS attendu");
  if (out.qid && !/^Q[1-9]\d*$/.test(out.qid))
    throw Error("Identifiant Wikidata attendu, par exemple Q42");
  if (out.revision && !/^\d+$/.test(out.revision))
    throw Error("Révision Wikidata attendue en chiffres");
  for (const key of ["consulted"])
    if (out[key]) {
      if (!DAY.test(out[key])) throw Error("Date de consultation attendue AAAA-MM-JJ");
      if (out[key] > today(now)) throw Error("La date de consultation est dans le futur");
    }
  for (const key of ["parution", "date"])
    if (out[key]) {
      if (!DATE.test(out[key]))
        throw Error("Date attendue AAAA, AAAA-MM ou AAAA-MM-JJ · " + NAMES[key]);
      if (out[key] > today(now).slice(0, out[key].length))
        throw Error("Date dans le futur · " + NAMES[key]);
    }
  out.label = sourceLabel(out);
  return out;
}
const sourceText = (s) => s.label;
const research = (title, source) => ({
  title,
  ...(source.passage ? { detail: source.passage } : {}),
  ref:
    source.level === "témoignage"
      ? source.label + " · pièce à trouver"
      : LEVELS[source.level] + " · " + source.label,
  ...(source.url ? { url: source.url } : {}),
});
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
const declare = (row, entry, task) => {
  row.testimonies = [...(row.testimonies || []), { ...entry, task }];
  row.tasks = [...(row.tasks || []), task];
};
const agentName = (a) => clean(a, 60, "agent") || "agent";
export const FIELD_LABELS = {
  name: "Nom affiché", given: "Prénoms", family: "Nom de famille",
  maiden: "Nom de naissance", birth: "Naissance", place: "Lieu de naissance",
  death: "Décès", deathPlace: "Lieu de décès", occupation: "Profession",
  role: "Rôle de parent", label: "Place dans la famille", note: "Note",
};
const LINK_LABELS = {
  parent: "le lien de parent avec", sibling: "la fratrie avec",
  partner: "l’union avec", spouse: "le mariage avec", twin: "la gémellité avec",
};
// Wording of a declared link: always « selon », never « attesté ».
export const declared = (s) => "Selon " + s.declarant + " · pièce à trouver";

// An agent writes. A testimony goes in at once and asks for a document; any
// other source stays a proposal « à vérifier » until the owner decides.
export function applyAgentEdit(state, change, now = Date.now(), agent = "agent") {
  const rows = structuredClone(state.rows),
    links = state.links.map((e) => [...e]);
  if (!change || typeof change !== "object")
    throw Error("Modification invalide");
  const by = agentName(agent);
  const source = protocolSource(change.source, now);
  const testimony = source.type === "temoignage";
  const warnings = [];
  const base = () => ({ id: proposalId(now), at: now, agent: by, source });
  const done = (index) => ({ rows, links, index, warnings, source, testimony });
  if (change.op === "person") {
    if (change.index === undefined || change.index === null) {
      if (rows.length >= 10000) throw Error("Limite de fiches atteinte");
      const added = person(change.fields);
      const identifier = clean(change.identifier, 200, "identifiant");
      const twins = homonyms(rows, added);
      if (twins.length && !identifier) {
        const message =
          "Homonyme probable · fiche " +
          twins.join(", ") +
          ". Vérifier qu’il ne s’agit pas de la même personne.";
        // A testimony is never blocked: the homonym becomes a warning.
        if (!testimony)
          throw Error(
            message.replace(
              ". Vérifier",
              ". Compléter cette fiche ou fournir un identifiant qui distingue les deux personnes. Vérifier",
            ),
          );
        warnings.push(message);
      }
      added.addedAt = now;
      if (identifier) added.identifier = identifier;
      added.research = [
        ...(added.research || []),
        research(testimony ? "Témoignage" : "Source de la fiche", source),
      ];
      if (testimony) {
        added.declaredBy = source.declarant;
        declare(
          added,
          { ...base(), target: { type: "person" } },
          "Trouver une pièce pour la fiche de " + added.name,
        );
      } else {
        added.addedByAgent = true;
        added.tasks = [...added.tasks, VERIFY];
        propose(added, { ...base(), type: "person" });
      }
      rows.push(added);
      return done(rows.length - 1);
    }
    const i = index(rows, change.index);
    const before = rows[i];
    const after = person(change.fields, before);
    const changed = FACTS.filter((f) => before[f] !== after[f]);
    if (!changed.length) throw Error("Aucun fait nouveau");
    rows[i] = after;
    for (const field of changed)
      if (testimony)
        declare(
          rows[i],
          {
            ...base(),
            target: { type: "fact", field },
            value: after[field],
            previous: before[field],
          },
          "Trouver une pièce pour " +
            (FIELD_LABELS[field] || field).toLowerCase() +
            " de " + after.name +
            (after[field] === undefined ? "" : " (" + after[field] + ")"),
        );
      else
        propose(rows[i], {
          ...base(),
          type: "fact",
          field,
          value: after[field],
          previous: before[field],
        });
    return done(i);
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
    if (testimony) {
      rows[b].proofByPerson = { ...rows[b].proofByPerson, [a]: declared(source) };
      declare(
        rows[b],
        { ...base(), target: { type: "link", from: a, kind: KINDS[k] } },
        "Trouver une pièce pour " + LINK_LABELS[KINDS[k]] + " " + rows[a].name,
      );
    } else {
      rows[b].proofByPerson = {
        ...rows[b].proofByPerson,
        [a]:
          "À vérifier · " + LEVELS[source.level] + " · " + sourceText(source) +
          (source.passage ? " · " + source.passage : ""),
      };
      propose(rows[b], { ...base(), type: "link", from: a, kind: KINDS[k] });
    }
    links.push([a, b, k]);
    return done(b);
  }
  if (change.op === "source") {
    const i = index(rows, change.index);
    const title = need(change.title, 160, "titre");
    const id = proposalId(now);
    const supports = clean(change.supports, 40, "témoignage appuyé");
    const t = supports && (rows[i].testimonies || []).find((x) => x.id === supports);
    if (supports && !t) throw Error("Témoignage introuvable sur cette fiche");
    if (t && testimony)
      throw Error("Un témoignage s’appuie sur une pièce, pas sur un autre témoignage");
    rows[i].research = [...(rows[i].research || []), { id, ...research(title, source) }];
    if (testimony) {
      declare(
        rows[i],
        { ...base(), id, target: { type: "source" }, title },
        "Trouver une pièce pour « " + title + " »",
      );
      return done(i);
    }
    const entry = { ...base(), id, type: "source", title };
    if (t) {
      // The document replaces the « pièce à trouver » badge, pending review.
      entry.supports = t.id;
      entry.previousProof =
        t.target.type === "link" ? rows[i].proofByPerson?.[t.target.from] : undefined;
      t.document = { id, level: source.level, label: source.label };
      rows[i].tasks = (rows[i].tasks || []).filter((x) => x !== t.task);
      if (t.target.type === "link")
        rows[i].proofByPerson = {
          ...rows[i].proofByPerson,
          [t.target.from]:
            "Selon " + t.source.declarant + " · pièce proposée · " +
            LEVELS[source.level] + " · " + source.label,
        };
    }
    propose(rows[i], entry);
    return done(i);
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
    if (r.testimonies)
      r.testimonies = r.testimonies
        .filter((t) => !(t.target.type === "link" && t.target.from === i))
        .map((t) =>
          t.target.type === "link"
            ? { ...t, target: { ...t.target, from: shift(t.target.from) } }
            : t,
        );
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
    if (p.type === "source" && p.supports) {
      const t = (rows[i].testimonies || []).find((x) => x.id === p.supports);
      if (t?.document) t.document.confirmed = true;
      if (t?.target.type === "link")
        rows[i].proofByPerson = {
          ...rows[i].proofByPerson,
          [t.target.from]:
            "Selon " + t.source.declarant + " · " + LEVELS[p.source.level] + " · " + p.source.label,
        };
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
  if (p.type === "source") {
    rows[i].research = (rows[i].research || []).filter((r) => r.id !== p.id);
    const t = p.supports && (rows[i].testimonies || []).find((x) => x.id === p.supports);
    if (t) {
      // Back to the plain testimony: the document is still to be found.
      delete t.document;
      rows[i].tasks = [...(rows[i].tasks || []), t.task];
      if (t.target.type === "link" && p.previousProof)
        rows[i].proofByPerson = { ...rows[i].proofByPerson, [t.target.from]: p.previousProof };
    }
  }
  return { rows, links, index: i };
}
