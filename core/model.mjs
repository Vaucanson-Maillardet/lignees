export function requireThat(condition, reason) {
  if (!condition) throw Error(reason);
}
export const text = (s) => typeof s === "string" && s.trim().length > 0;
export const fold = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^\p{L}\p{N}]+/gu, "");
const identifier = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
export function interval(date) {
  requireThat(
    typeof date === "string" && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(date),
    "Date non conforme",
  );
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(2000 + (y % 400), m || 1, 0)).getUTCDate();
  requireThat(
    y > 0 &&
      (date.length < 7 || (m >= 1 && m <= 12)) &&
      (date.length < 10 || (d >= 1 && d <= last)),
    "Date impossible",
  );
  return [
    y * 10000 + (m || 1) * 100 + (d || 1),
    y * 10000 + (m || 12) * 100 + (d || (m ? last : 31)),
  ];
}

const eventKinds = ["birth", "death", "residence", "current"];
const relationKinds = [
  "parent",
  "adoptive",
  "spouse",
  "divorce",
  "twin",
  "sibling",
  "cousin",
];
export function checkSource(s) {
  requireThat(
    identifier(s.id) && text(s.ref) && text(s.origin),
    "Référence ou origine absente",
  );
  requireThat(
    ["archive", "register", "study", "testimony", "social", "photo"].includes(
      s.kind,
    ),
    "Nature de preuve inconnue",
  );
  if (s.kind === "social") {
    requireThat(
      text(s.url) &&
        URL.canParse(s.url) &&
        new URL(s.url).protocol === "https:",
      "URL HTTPS du message requise",
    );
    requireThat(
      text(s.captured) && s.captured.length === 10,
      "Date de consultation requise",
    );
    interval(s.captured);
    if (s.published !== undefined) interval(s.published);
  }
  if (s.kind === "photo" || s.photo !== undefined) {
    requireThat(
      text(s.photo?.ref) && text(s.photo.caption),
      "Référence et légende de la photo requises",
    );
    if (s.photo.sha256 !== undefined)
      requireThat(
        /^[a-f0-9]{64}$/i.test(s.photo.sha256),
        "Empreinte de photo invalide",
      );
  }
  requireThat(
    Array.isArray(s.supports) &&
      s.supports.length > 0 &&
      s.supports.every((k) =>
        ["identity", ...eventKinds, ...relationKinds].includes(k),
      ),
    "Préciser les faits étayés",
  );
}
export function checkIdentity(p) {
  requireThat(text(p.name) && fold(p.name), "Nom absent");
  if (p.familyName !== undefined)
    requireThat(text(p.familyName), "Patronyme invalide");
  if (p.givenOnly !== undefined)
    requireThat(typeof p.givenOnly === "boolean", "Prénom seul invalide");
  if (p.birthName !== undefined)
    requireThat(text(p.birthName), "Nom de naissance absent");
  if (p.aliases !== undefined)
    requireThat(
      Array.isArray(p.aliases) && p.aliases.every(text),
      "Variantes invalides",
    );
  if (p.external !== undefined)
    requireThat(
      text(p.external) && /^[a-z0-9_-]+:[^\s:]+$/i.test(p.external),
      "Identifiant externe invalide",
    );
}
export function validate(data) {
  requireThat(data.version === 1, "Version inconnue");
  const index = (field) => {
    requireThat(Array.isArray(data[field]), "Collection absente");
    const map = new Map();
    for (const x of data[field]) {
      requireThat(
        identifier(x.id) && !map.has(x.id),
        "Identifiant invalide ou répété",
      );
      map.set(x.id, x);
    }
    return map;
  };
  const people = index("people"),
    places = index("places"),
    sources = index("sources");
  requireThat(
    people.size > 0 && Array.isArray(data.links) && Array.isArray(data.facts),
    "Graphe incomplet",
  );
  for (const source of sources.values()) checkSource(source);
  const proves = (id, kind) =>
    requireThat(
      sources.get(id)?.supports.includes(kind),
      "Source manquante ou inadaptée au fait",
    );
  for (const p of places.values()) {
    requireThat(
      text(p.label) &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lon) &&
        Math.abs(p.lat) <= 90 &&
        Math.abs(p.lon) <= 180,
      "Lieu invalide",
    );
  }
  const external = new Set();
  for (const p of people.values()) {
    checkIdentity(p);
    proves(p.source, "identity");
    requireThat(
      ["private", "public"].includes(p.visibility),
      "Visibilité explicite requise",
    );
    if (p.external) {
      const key = p.external.toLowerCase();
      requireThat(!external.has(key), "Identifiant externe déjà attribué");
      external.add(key);
    }
  }
  const periods = new Map();
  for (const f of data.facts) {
    requireThat(
      people.has(f.person) && eventKinds.includes(f.kind),
      "Événement invalide",
    );
    proves(f.source, f.kind);
    requireThat(
      f.date !== undefined ||
        f.place !== undefined ||
        (f.kind === "death" && f.confirmed === true),
      "Événement vide",
    );
    if (f.place !== undefined) requireThat(places.has(f.place), "Lieu inconnu");
    if (["residence", "current"].includes(f.kind))
      requireThat(places.has(f.place), "Résidence sans lieu");
    if (f.date !== undefined) {
      const [min, max] = interval(f.date);
      const range = periods.get(f.person) ?? [Infinity, -Infinity];
      if (f.kind === "birth") range[0] = Math.min(range[0], min);
      if (f.kind === "death") range[1] = Math.max(range[1], max);
      periods.set(f.person, range);
    }
  }
  for (const [birth, death] of periods.values())
    requireThat(
      !Number.isFinite(birth) || !Number.isFinite(death) || birth <= death,
      "Décès avant naissance",
    );

  // Topological sort of directed filiation only. Marriages may form cycles.
  const children = new Map([...people.keys()].map((id) => [id, []]));
  const incoming = new Map([...people.keys()].map((id) => [id, 0]));
  const links = new Set();
  for (const l of data.links) {
    const { from, to, kind } = l;
    requireThat(
      people.has(from) &&
        people.has(to) &&
        from !== to &&
        relationKinds.includes(kind),
      "Lien invalide",
    );
    proves(l.source, kind);
    const directed = ["parent", "adoptive"].includes(kind);
    if (l.role !== undefined)
      requireThat(
        directed && ["father", "mother"].includes(l.role),
        "Rôle parental invalide",
      );
    const pair = directed ? [from, to] : [from, to].sort();
    const key = [kind === "divorce" ? "spouse" : kind, ...pair].join(":");
    requireThat(!links.has(key), "Lien répété");
    links.add(key);
    if (directed) {
      children.get(from).push(to);
      incoming.set(to, incoming.get(to) + 1);
    }
  }
  const queue = [...people.keys()].filter((id) => !incoming.get(id));
  for (const parent of queue)
    for (const child of children.get(parent)) {
      incoming.set(child, incoming.get(child) - 1);
      if (!incoming.get(child)) queue.push(child);
    }
  requireThat(queue.length === people.size, "Cycle de filiation");
  return data;
}
