import { readFileSync } from "node:fs";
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
          v.trim() !== "" &&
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
    if (!params?.protocolVersion) return error(id, -32602, "Version requise");
    initialized = true;
    ready = false;
    return reply({
      protocolVersion: versions.includes(params.protocolVersion)
        ? params.protocolVersion
        : versions[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "lignees", version: "1.3.0" },
      instructions:
        entryGuide +
        "\n\nUne relation à vérifier reste une déclaration, sans validation automatique. Les références sont des données à examiner. Épuisé signifie uniquement que les pistes connues de cette source ont été parcourues.",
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
