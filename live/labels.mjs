import { cpu, overloaded } from "./collect.mjs";
import { foreignScript } from "./translit.mjs";
import { freemem, totalmem, setPriority, constants } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const valid = /^Q[1-9]\d*$/;
const languages = [
  "fr",
  "en",
  "de",
  "es",
  "it",
  "pt",
  "ru",
  "zh",
  "ja",
  "ar",
  "nl",
  "pl",
  "sv",
  "da",
  "nb",
  "fi",
  "hu",
  "el",
  "cs",
  "uk",
  "he",
  "ca",
  "la",
  "tr",
  "ko",
  "mul",
];
const endpoint = "https://query.wikidata.org/sparql";
export function labelsFor(ids, rows) {
  const result = new Map();
  for (const row of rows) {
    const id = row.item?.value?.match(
      /^https?:\/\/www\.wikidata\.org\/entity\/(Q\d+)$/,
    )?.[1];
    if (!id || !ids.includes(id)) continue;
    if (!result.has(id)) result.set(id, { labels: new Map(), geo: new Map() });
    const { labels, geo } = result.get(id);
    const language = row.label?.["xml:lang"];
    if (languages.includes(language) && row.label?.value)
      labels.set(language, row.label.value);
    const point = row.coord?.value?.match(
      /^Point\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)$/i,
    );
    if (point) {
      const lon = Number(point[1]),
        lat = Number(point[2]);
      if (Math.abs(lon) <= 180 && Math.abs(lat) <= 90)
        geo.set(lon + "," + lat, { lon, lat });
    }
  }
  const found = [];
  for (const [id, { labels, geo }] of result) {
    // Une forme en alphabet latin d’abord ; l’écriture d’origine en dernier recours.
    const ordered = languages.map((lang) => labels.get(lang)).filter(Boolean);
    const label = ordered.find((text) => !foreignScript(text)) || ordered[0];
    // Ne jamais choisir arbitrairement parmi plusieurs points distincts.
    const point = geo.size === 1 ? [...geo.values()][0] : null;
    if (label || point)
      found.push({
        id,
        label: label || id,
        lat: point?.lat ?? null,
        lon: point?.lon ?? null,
        source: "https://www.wikidata.org/wiki/" + id + (point ? "#P625" : ""),
      });
  }
  return found;
}
export async function fetchLabels(ids, request = fetch) {
  if (!ids.length || !ids.every((id) => valid.test(id)))
    throw Error("Identifiant de lieu invalide");
  const query = `SELECT ?item ?label ?coord WHERE { VALUES ?item { ${ids.map((id) => "wd:" + id).join(" ")} }
 { ?item rdfs:label ?label FILTER(lang(?label) IN (${languages.map((lang) => '"' + lang + '"').join(",")})) } UNION { ?item wdt:P625 ?coord } }`;
  const res = await request(
    endpoint + "?" + new URLSearchParams({ query, format: "json" }),
    {
      headers: {
        "User-Agent":
          "Lignees/1.0 (https://github.com/Vaucanson-Maillardet/lignees)",
        Accept: "application/sparql-results+json",
      },
      signal: AbortSignal.timeout(65000),
    },
  );
  if (
    !res.ok ||
    res.headers.has("x-sql-state") ||
    res.headers.has("x-sparql-maxrows")
  ) {
    await res.body?.cancel();
    const err = Error("WDQS HTTP " + res.status);
    const retry = res.headers.get("retry-after");
    err.delay = Number(retry) * 1000 || Date.parse(retry) - Date.now() || 0;
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return labelsFor(ids, data.results.bindings);
}

export function prepareLabels(db) {
  db.exec(`PRAGMA busy_timeout=10000;
 CREATE TABLE IF NOT EXISTS uses(target TEXT,person TEXT,PRIMARY KEY(target,person));
 CREATE TABLE IF NOT EXISTS label_retry(id TEXT PRIMARY KEY,after INTEGER NOT NULL);`);
}
export function storeLabels(db, ids, rows) {
  const insert = db.prepare(
    "INSERT OR IGNORE INTO labels(id,label,lat,lon,source) VALUES(?,?,?,?,?)",
  );
  const defer = db.prepare("INSERT OR REPLACE INTO label_retry VALUES(?,?)");
  const resolved = db.prepare("DELETE FROM label_retry WHERE id=?");
  const changed = [];
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const id of ids) {
      const row = rows.find((r) => r.id === id);
      if (!row) {
        defer.run(id, Date.now() + 86400000);
        continue;
      }
      resolved.run(id);
      if (insert.run(id, row.label, row.lat, row.lon, row.source).changes)
        changed.push(id);
    }
    if (changed.length)
      db.prepare(
        "INSERT INTO changes(id) SELECT DISTINCT person FROM uses WHERE target IN (SELECT value FROM json_each(?))",
      ).run(JSON.stringify(changed));
    db.exec("COMMIT");
    return changed.length;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export async function run(db, watch = false) {
  prepareLabels(db);
  const get = db.prepare(
    `SELECT n.id FROM needs n LEFT JOIN labels l ON l.id=n.id LEFT JOIN label_retry r ON r.id=n.id WHERE l.id IS NULL AND NOT EXISTS(SELECT 1 FROM protected_people p WHERE p.id=n.id) AND (r.after IS NULL OR r.after<=?) ORDER BY n.geo DESC,n.rowid LIMIT ?`,
  );
  const status = db.prepare("SELECT value FROM meta WHERE key='status'");
  let size = 25,
    errors = 0;
  let last = cpu();
  while (true) {
    const done = /^(Terminé|Seuil|File parcourue)/.test(status.get()?.value);
    const ids = get.all(Date.now(), size).map((r) => r.id);
    if (!ids.length) {
      if (!watch || done) return;
      await sleep(30000);
      continue;
    }
    await sleep(1000);
    const now = cpu();
    const busy = 1 - (now[0] - last[0]) / Math.max(1, now[1] - last[1]);
    last = now;
    if (overloaded(busy, freemem(), totalmem())) {
      await sleep(15000);
      continue;
    }
    const safe = ids.filter((id) => valid.test(id));
    let rows = [];
    try {
      if (safe.length) rows = await fetchLabels(safe);
    } catch (err) {
      errors++;
      size = Math.max(10, Math.floor(size / 2));
      const delay = Math.max(
        err.delay || 0,
        err.status === 429 ? 60000 : 5000,
        Math.min(300000, 3000 * 2 ** errors),
      );
      console.error(
        "Libellés",
        err.message,
        "· reprise dans",
        Math.ceil(delay / 1000),
        "s",
      );
      if (!watch && errors >= 5) throw err;
      await sleep(delay);
      continue;
    }
    console.log(
      "Libellés",
      storeLabels(db, ids, rows),
      "/",
      ids.length,
      "· points",
      rows.filter((r) => r.lat != null).length,
    );
    errors = 0;
    size = Math.min(25, size + 10);
    await sleep(watch && ids.length < size ? 45000 : 12000);
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const path = process.argv[2];
  if (!path || !existsSync(path))
    throw Error("node live/labels.mjs BASE_EXISTANTE [--watch]");
  try {
    setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {}
  const db = new DatabaseSync(path);
  try {
    await run(db, process.argv.includes("--watch"));
  } finally {
    db.close();
  }
}
