import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Mesure locale de bout en bout, décodage JSON inclus, hors rendu graphique.
// Ne journaliser ni fiche, ni identifiant, ni terme de recherche.
export async function benchmark(port = 43873, runs = 20, seed) {
  async function get(route) {
    const res = await fetch("http://127.0.0.1:" + port + "/api/" + route, {
      signal: AbortSignal.timeout(30000),
      redirect: "error",
    });
    if (!res.ok) throw Error("Mesure interrompue (HTTP " + res.status + ")");
    const data = await res.arrayBuffer();
    return {
      bytes: data.byteLength,
      value: JSON.parse(new TextDecoder().decode(data)),
    };
  }
  const start = (await get("stats")).value;
  if (!start.people) throw Error("La base ne contient encore aucune fiche");
  const recent = (await get("search")).value;
  // Choisir le plus grand voisinage parmi un point de départ et les dix derniers ajouts.
  const graph = (id) =>
    "graph?" + new URLSearchParams({ id, depth: 5, limit: 100 });
  let sample = [];
  for (const { id } of [{id:seed},...recent.slice(0, 10)]) {
    if(!id)continue
    const { value } = await get(graph(id));
    if (value.people.length > sample.length) sample = value.people;
    if (sample.length === 100) break;
  }
  const { id, name } = sample[0];
  const routes = {
    stats: "stats",
    person: "person?" + new URLSearchParams({ id }),
    graph: graph(id),
    search: "search?" + new URLSearchParams({ q: name.slice(0, 4) }),
    map: "map",
    mapPerson: "map?" + new URLSearchParams({ id }),
  };
  if (sample.length > 1)
    routes.path = "path?" + new URLSearchParams({ a: id, b: sample.at(-1).id });
  const round = (n) => Number(n.toFixed(2));
  const results = {};
  for (const [key, route] of Object.entries(routes)) {
    const times = [];
    let bytes, firstMs;
    for (let i = 0; i <= runs; i++) {
      const before = performance.now();
      const result = await get(route);
      const ms = performance.now() - before;
      if (!i) firstMs = round(ms);
      else times.push(ms);
      if (key === "path" && result.value.people.length < 2)
        throw Error("Chemin introuvable pendant la mesure");
      bytes = result.bytes;
    }
    times.sort((a, b) => a - b);
    const percentile = (p) => round(times[Math.ceil(runs * p) - 1]);
    results[key] = {
      firstMs,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      bytes,
    };
  }
  const end = (await get("stats")).value;
  return {
    measuredAt: new Date().toISOString(),
    node: process.version,
    runs,
    people: start.people,
    links: start.links,
    revision: [start.revision, end.revision],
    sampleSize: sample.length,
    results,
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  console.log(JSON.stringify(await benchmark(43873,20,process.argv[2]), null, 2));
