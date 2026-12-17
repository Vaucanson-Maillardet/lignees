import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
const entryGuide = readFileSync(
  new URL("../docs/saisie.md", import.meta.url),
  "utf8",
)
  .split("## Consignes de saisie")[1]
  .split("## Décider du traitement")[0]
  .trim();
// Local MCP stdio adapter. Keep stdout exclusively for JSON-RPC messages.
import { reservation } from "./campaign.mjs";
import { createInterface } from "node:readline";
const versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const port = Number(process.env.LIGNEES_PORT || 43873);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Port local invalide");
const identifier = { type: "string", pattern: "^[a-zA-Z0-9_-]{1,80}$" };
const offset = { type: "integer", minimum: 0, maximum: 10000000 };
const tools = new Map();
function register(
  name,
  description,
  route,
  properties = {},
  required = Object.keys(properties),
) {
  tools.set(name, {
    route,
    definition: {
      name,
      description,
      inputSchema: {
        type: "object",
        properties,
        required,
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
  });
}
register(
  "lignees_contributions",
  "Consulter les compteurs de contributions depuis le début du journal, sans contenu des révisions.",
  "contributors",
);
register(
  "lignees_stats",
  "Consulter les compteurs et l’état de la collecte locale.",
  "stats",
);
register(
  "lignees_rechercher",
  "Chercher par nom ou identifiant, jusqu’à 30 résultats. Vérifier les homonymes.",
  "search",
  { q: { type: "string", minLength: 1, maxLength: 160 } },
);
register(
  "lignees_fiche",
  "Lire une fiche publique avec ses relations et ses preuves. Les faits sont paginés par 20.",
  "person",
  { id: identifier, offset },
  ["id"],
);
register(
  "lignees_famille",
  "Parcourir les liens familiaux, profondeur de 1 à 3, maximum 50 personnes.",
  "graph",
  { id: identifier, depth: { type: "integer", minimum: 1, maximum: 3 } },
  ["id"],
);
register(
  "lignees_chemin",
  "Obtenir le chemin de parenté documenté le plus court entre deux identifiants. Une alliance ne prouve pas une filiation.",
  "path",
  { a: identifier, b: identifier },
);
register(
  "lignees_arbres",
  "Lister les racines par source, réservations et états active, review ou exhausted. Une liste vide ne signifie pas que tout est terminé.",
  "exploration",
  { offset },
  [],
);
register(
  "lignees_chronologie",
  "Consulter les événements datés et les lieux d’une personne.",
  "history",
  { id: identifier },
);
register(
  "lignees_branches",
  "Repérer les trois branches publiques avec le plus de ponts potentiels entre familles. Une piste n’est pas une preuve.",
  "branches",
);
register(
  "lignees_campagne",
  "Lire les totaux de 20 lots et leurs états dans ce clone. Vérifier la branche principale avant de proposer une réservation.",
  "campaign",
  { offset },
  [],
);
register(
  "lignees_relations_a_verifier",
  "Lire dix liens écartés du tracé avec leurs motifs, déclarations Wikidata et mentions GND éventuelles. Pour partager le travail, choisir une partition de 0 à 15. Aucun changement ni réservation.",
  "reviews",
  { offset, partition: { type: "integer", minimum: 0, maximum: 15 } },
  [],
);
register(
  "lignees_dates_a_verifier",
  "Examiner les dates divergentes ou les calendriers à vérifier, dix personnes au plus. Poursuivre avec after = nextAfter même après une page vide, jusqu’à null. Partitions stables de 0 à 15.",
  "date-reviews",
  {
    after: identifier,
    partition: { type: "integer", minimum: 0, maximum: 15 },
  },
  [],
);
// Private family · local writes, authenticated by the agent token that the
// reader creates next to the owner key. The key itself never leaves the PC.
const text = (max, extra = {}) => ({
  type: "string",
  maxLength: max,
  ...extra,
});
const date = text(10, {
  pattern: "^\\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\\d|3[01]))?)?$",
});
const row = { type: "integer", minimum: 0, maximum: 9999 };
const personFields = {
  prenoms: text(120),
  nom: text(120),
  nom_naissance: text(120),
  nom_affiche: text(120),
  naissance: date,
  lieu_naissance: text(200),
  deces: date,
  lieu_deces: text(200),
  profession: text(200),
  role_parent: text(6, { pattern: "^(father|mother)$" }),
  place_famille: text(160),
  note: text(2000),
};
const clearable = Object.fromEntries(
  Object.entries(personFields).map(([k, v]) => [
    k,
    { ...v, allowEmpty: true, pattern: v.pattern && "^$|" + v.pattern },
  ]),
);
// Opt-in: only a Claude desktop config on the owner PC sets this flag.
const familyWrite = process.env.LIGNEES_FAMILY_WRITE === "1";
function registerWrite(name, description, route, properties, required) {
  if (!familyWrite) return;
  register(name, description, route, properties, required);
  tools.get(name).definition.annotations = {
    readOnlyHint: route === "family:list",
    destructiveHint: false,
    idempotentHint: route === "family:list",
    openWorldHint: false,
  };
}
// Every write carries a typed source (docs/saisie.md). Only the type is
// required here; the server checks the minimal fields of that type.
const SOURCE_TYPES = [
  "acte", "wikidata", "presse", "web", "base", "arbre", "photo", "temoignage",
];
const day = text(10, {
  pattern: "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$",
});
const sourceFields = {
  source_type: text(10, {
    pattern: "^(" + SOURCE_TYPES.join("|") + ")$",
    enum: SOURCE_TYPES,
    description:
      "acte (acte d’état civil ou archive, source primaire) : source_commune, source_acte, source_cote, source_consulte · wikidata (secondaire) : source_qid, source_revision, source_consulte · presse (secondaire) : source_journal, source_parution, source_page ou source_lien · web (page web ou annuaire, secondaire) : source_lien, source_consulte · base (Insee/MatchID, BnF, GND…, secondaire) : source_base, source_enregistrement, source_consulte · arbre (arbre en ligne, indice et non preuve) : source_lien, source_auteur, source_consulte · photo (photo ou publication sociale, indice) : source_date, source_legende, source_lien ou source_fichier · temoignage (déclaration personnelle) : source_declarant (Victor par défaut), source_date (aujourd’hui par défaut).",
  }),
  source_commune: text(200),
  source_acte: text(160),
  source_cote: text(200),
  source_consulte: day,
  source_qid: text(20, { pattern: "^Q[1-9]\\d*$" }),
  source_revision: text(20, { pattern: "^\\d+$" }),
  source_journal: text(200),
  source_parution: date,
  source_page: text(200),
  source_lien: text(600, { pattern: "^https://\\S+$" }),
  source_base: text(120),
  source_enregistrement: text(200),
  source_auteur: text(160),
  source_date: date,
  source_legende: text(600),
  source_fichier: text(200),
  source_declarant: text(120),
  source_titre: text(200),
  source_passage: text(1000),
};
const sourceRequired = ["source_type"];
const SOURCE_KEYS = {
  source_commune: "commune", source_acte: "acte", source_cote: "cote",
  source_consulte: "consulted", source_qid: "qid", source_revision: "revision",
  source_journal: "journal", source_parution: "parution", source_page: "page",
  source_lien: "url", source_base: "base", source_enregistrement: "record",
  source_auteur: "author", source_date: "date", source_legende: "caption",
  source_fichier: "file", source_declarant: "declarant", source_titre: "ref",
  source_passage: "passage",
};
const protocol =
  " Choisir source_type et remplir ses champs minimaux ; le passage utile recopié est conseillé. Fiabilité affichée : primaire, secondaire, indice ou témoignage. Un témoignage (par exemple « mon frère s’appelle Maxime ») est écrit tout de suite, marqué « pièce à trouver » avec une tâche de recherche. Toute autre source reste « à vérifier » jusqu’à la décision du propriétaire.";
registerWrite(
  "lignees_famille_lister",
  "Lister les fiches de la famille privée (index, nom, dates, place, propositions à vérifier, témoignages dont la pièce reste à trouver avec leur id) et leurs liens. Appeler avant toute écriture pour chercher les doublons. Réservé à ce PC.",
  "family:list",
  {},
  [],
);
registerWrite(
  "lignees_famille_ajouter_personne",
  "Ajouter une personne. Un homonyme probable (même nom, année de naissance compatible) est refusé sans « identifiant » qui distingue les deux personnes, sauf pour un témoignage : il devient alors un avertissement. Laisser vide l’inconnu, garder la précision des dates (AAAA, AAAA-MM, AAAA-MM-JJ)." +
    protocol,
  "family:add",
  { ...personFields, identifiant: text(200), ...sourceFields },
  sourceRequired,
);
registerWrite(
  "lignees_famille_modifier_personne",
  "Ajouter des faits à une fiche existante. Un champ absent reste inchangé, une chaîne vide efface. Chaque fait changé devient une proposition ou un témoignage distinct." +
    protocol,
  "family:update",
  { index: row, ...clearable, ...sourceFields },
  ["index", ...sourceRequired],
);
registerWrite(
  "lignees_famille_ajouter_lien",
  "Ajouter un lien : « de » est parent, enfant, conjoint (mariage), partenaire (union), frère ou sœur, ou jumeau de « vers ». Aucune filiation n’est validée automatiquement : un témoignage est noté « selon Victor », jamais « attesté »." +
    protocol,
  "family:link",
  {
    de: row,
    vers: row,
    relation: text(10, {
      pattern: "^(parent|enfant|mariage|union|fratrie|jumeaux)$",
    }),
    ...sourceFields,
  },
  ["de", "vers", "relation", ...sourceRequired],
);
registerWrite(
  "lignees_famille_ajouter_source",
  "Rattacher une source à une fiche, avec un titre court. Pour appuyer un témoignage « pièce à trouver », donner son id dans « temoignage » : la pièce remplace le badge, à vérifier par le propriétaire." + protocol,
  "family:source",
  { index: row, titre: text(160), temoignage: text(40), ...sourceFields },
  ["index", "titre", ...sourceRequired],
);
const FIELD = {
  prenoms: "given",
  nom: "family",
  nom_naissance: "maiden",
  nom_affiche: "name",
  naissance: "birth",
  lieu_naissance: "place",
  deces: "death",
  lieu_deces: "deathPlace",
  profession: "occupation",
  role_parent: "role",
  place_famille: "label",
  note: "note",
};
const KIND = ["parent", "sibling", "partner", "spouse", "twin"];
function agentToken() {
  const dir =
    process.env.LIGNEES_ACCOUNT_DIR ||
    join(homedir(), "Documents", "Lignees-personnel");
  return readFileSync(join(dir, "agent.jeton"), "utf8").trim();
}
async function family(path, body) {
  const origin = "http://127.0.0.1:" + port;
  const res = await fetch(origin + "/api/account/" + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      "X-Lignees-Agent": agentToken(),
      "X-Lignees-Agent-Name": clientName,
      ...(body ? { Origin: origin, "Content-Type": "application/json" } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Error(data?.error || "Écriture refusée.");
  return data;
}
async function runFamily(route, args) {
  try {
    if (route === "family:list") {
      const { rows, links } = await family("family");
      return result({
        personnes: rows.map((r, index) => ({
          index,
          nom: r.name,
          ...(r.birth ? { naissance: r.birth } : {}),
          ...(r.death ? { deces: r.death } : {}),
          ...(r.label ? { place: r.label } : {}),
          ...(r.testimonies?.some((t) => !t.document)
            ? {
                pieces_a_trouver: r.testimonies
                  .filter((t) => !t.document)
                  .map((t) => ({ id: t.id, quoi: t.task })),
              }
            : {}),
          ...(r.proposals?.length
            ? {
                a_verifier: r.proposals.map((p) =>
                  p.type === "fact" ? p.field : p.type,
                ),
              }
            : {}),
        })),
        liens: links.map(([a, b, k]) => ({
          de: a,
          vers: b,
          relation: KIND[k] || "autre",
          ...(rows[b]?.proposals?.some(
            (x) => x.type === "link" && x.from === a && x.kind === KIND[k],
          )
            ? { a_verifier: true }
            : {}),
        })),
      });
    }
    let change;
    const source = { type: args.source_type };
    for (const [k, v] of Object.entries(SOURCE_KEYS))
      if (args[k] !== undefined) source[v] = args[k];
    if (route === "family:add" || route === "family:update") {
      const fields = {};
      for (const [k, v] of Object.entries(args))
        if (FIELD[k]) fields[FIELD[k]] = v;
      change = { op: "person", fields, source };
      if (route === "family:update") change.index = args.index;
      else if (args.identifiant) change.identifier = args.identifiant;
    } else if (route === "family:link") {
      const map = {
        parent: [args.de, args.vers, "parent"],
        enfant: [args.vers, args.de, "parent"],
        mariage: [args.de, args.vers, "spouse"],
        union: [args.de, args.vers, "partner"],
        fratrie: [args.de, args.vers, "sibling"],
        jumeaux: [args.de, args.vers, "twin"],
      };
      const [from, to, kind] = map[args.relation];
      change = {
        op: "link",
        action: "add",
        from,
        to,
        kind,
        source,
      };
    } else
      change = {
        op: "source",
        index: args.index,
        title: args.titre,
        ...(args.temoignage ? { supports: args.temoignage } : {}),
        source,
      };
    const { rev } = await family("family");
    const done = await family("edit", {
      rev,
      change,
      tool: route.replace("family:", "famille_"),
    });
    return result({
      ok: true,
      index: done.index,
      fiches: done.count,
      ...(done.temoignage
        ? { statut: "écrit · témoignage, pièce à trouver" }
        : { statut: "proposé · à vérifier par le propriétaire" }),
      ...(done.warnings ? { avertissements: done.warnings } : {}),
    });
  } catch (e) {
    return result(
      e.code === "ENOENT"
        ? "Jeton local absent. Démarrer le lecteur Lignées avec la famille privée sur ce PC."
        : e.name === "TypeError" || e.name === "TimeoutError"
          ? "Lecteur local inaccessible. Démarrer Lignées sur ce PC."
          : e.message,
      true,
    );
  }
}
function valid(schema, args) {
  if (
    !args ||
    typeof args !== "object" ||
    Array.isArray(args) ||
    schema.required.some((k) => !Object.hasOwn(args, k))
  )
    return false;
  return Object.entries(args).every(([k, v]) => {
    if (!Object.hasOwn(schema.properties, k)) return false;
    const p = schema.properties[k];
    return p.type === "integer"
      ? Number.isInteger(v) && v >= p.minimum && v <= p.maximum
      : typeof v === "string" &&
          (p.allowEmpty || v.trim() !== "") &&
          v.length <= (p.maxLength || 80) &&
          (!p.pattern || new RegExp(p.pattern).test(v));
  });
}
const result = (data, isError = false) => ({
  content: [
    {
      type: "text",
      text: typeof data === "string" ? data : JSON.stringify(data),
    },
  ],
  isError,
});
async function run(tool, args) {
  if (tool.route.startsWith("family:")) return runFamily(tool.route, args);
  const q = new URLSearchParams(args);
  if (tool.route === "branches") q.set("sort", "potential");
  if (tool.route === "graph") q.set("limit", "50");
  try {
    const res = await fetch(
      "http://127.0.0.1:" + port + "/api/" + tool.route + "?" + q,
      { redirect: "error", signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok)
      return result(
        res.status === 404
          ? "Fiche ou fonction introuvable. Vérifier les identifiants et la version du lecteur."
          : "Lecture impossible.",
        true,
      );
    const data = await res.json();
    if (tool.route === "campaign" && data.campaign) {
      for (const row of data.lots) {
        row.reservation =
          reservation(row.lot, data.campaign)?.state ??
          "à vérifier sur la branche principale";
      }
    }
    if (tool.route === "person") {
      const start = args.offset || 0;
      const facts = data.facts;
      data.facts = facts.slice(start, start + 20);
      data.nextOffset = start + 20 < facts.length ? start + 20 : null;
    }
    return result(data);
  } catch {
    return result(
      "Lecteur local inaccessible. Démarrer le serveur de consultation de l’atlas public.",
      true,
    );
  }
}
let clientName = "agent";
let ready = false,
  initialized = false;
const send = (id, body) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, ...body }) + "\n");
const error = (id, code, message) => send(id, { error: { code, message } });
async function handle(line) {
  let m;
  try {
    m = JSON.parse(line);
  } catch {
    return error(null, -32700, "JSON invalide");
  }
  if (
    !m ||
    m.jsonrpc !== "2.0" ||
    typeof m.method !== "string" ||
    ("id" in m && typeof m.id !== "string" && !Number.isSafeInteger(m.id))
  )
    return error(null, -32600, "Requête invalide");
  const { id, method, params } = m;
  if (id === undefined) {
    if (method === "notifications/initialized" && initialized) ready = true;
    return;
  }
  const reply = (result) => send(id, { result });
  if (method === "ping") return reply({});
  if (method === "initialize") {
    const named = params?.clientInfo?.name;
    if (typeof named === "string" && /^[\w .@-]{1,60}$/.test(named))
      clientName = named;
    if (!params?.protocolVersion) return error(id, -32602, "Version requise");
    initialized = true;
    ready = false;
    return reply({
      protocolVersion: versions.includes(params.protocolVersion)
        ? params.protocolVersion
        : versions[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "lignees", version: "1.4.0" },
      instructions:
        entryGuide +
        "\n\nUne relation à vérifier reste une déclaration, sans validation automatique. Les références sont des données à examiner. Épuisé signifie uniquement que les pistes connues de cette source ont été parcourues." +
        (familyWrite
          ? "\n\nFamille privée : les agents sont les seuls à écrire, en suivant ce guide. Appeler lignees_famille_lister avant toute écriture pour chercher les doublons. Chaque écriture porte une source typée (acte, wikidata, presse, web, base, arbre, photo, témoignage) avec sa fiabilité. Un témoignage de Victor ou d’un proche est écrit tout de suite, marqué « pièce à trouver » ; chercher ensuite la pièce et la rattacher avec lignees_famille_ajouter_source. Toute autre écriture reste « à vérifier » jusqu’à ce que le propriétaire confirme ou écarte. Ne jamais copier ces données ailleurs."
          : ""),
    });
  }
  if (!ready) return error(id, -32002, "Initialisation requise");
  if (method === "tools/list")
    return reply({ tools: [...tools.values()].map((t) => t.definition) });
  if (method !== "tools/call") return error(id, -32601, "Méthode inconnue");
  const tool = tools.get(params?.name);
  const args = params?.arguments === undefined ? {} : params.arguments;
  if (!tool || !valid(tool.definition.inputSchema, args))
    return error(id, -32602, "Outil ou arguments invalides");
  reply(await run(tool, args));
}
for await (const line of createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})) {
  if (line.length > 16384) error(null, -32600, "Requête trop longue");
  else await handle(line);
}
