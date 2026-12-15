import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { publicReader } from "./public.mjs";

export async function checkEdition(dir) {
  const server = await publicReader(dir);
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    async function get(path, type = "application/json") {
      const response = await fetch(base + path, {
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      if (
        response.status !== 200 ||
        response.headers.get("content-type")?.split(";")[0] !== type
      )
        throw Error("Réponse incorrecte pour " + path.split("?")[0]);
      if (type === "application/json") return response.json();
      if (!(await response.text()).trim())
        throw Error("Ressource vide " + path);
    }
    await get("/", "text/html");
    await get("/reader.mjs", "text/javascript");
    await get("/style.css", "text/css");
    const stats = await get("/api/stats");
    if (
      stats.protectedCount !== 0 ||
      !stats.people ||
      stats.status !== "Instantané public"
    )
      throw Error("Population publique invalide");
    const forest = await get("/api/forest?masked=1");
    const ids = new Set(forest.people.map((p) => p.id));
    if (
      ids.size !== stats.people ||
      forest.people.length !== ids.size ||
      forest.people.some((p) => !p.id || p.masked) ||
      forest.links.some((l) => !ids.has(l.from) || !ids.has(l.to))
    )
      throw Error("Arbre incomplet ou carte protégée");
    const network = await get("/api/network");
    if (
      !network.reset ||
      network.people.length !== ids.size ||
      network.links.some((l) => !ids.has(l.a) || !ids.has(l.b)) ||
      network.people.some((p) => !ids.delete(p.id))
    )
      throw Error("Réseau incohérent");
    const family = network.links.filter((l) => l.kind !== "mention");
    if (family.length !== stats.links)
      throw Error("Nombre de relations incohérent");
    const expected = new Set(
      family
        .filter((l) => !l.review)
        .map((l) => JSON.stringify([l.a, l.b, l.kind])),
    );
    for (const link of forest.links)
      if (!expected.delete(JSON.stringify([link.from, link.to, link.kind])))
        throw Error("Lien inattendu dans l’arbre");
    if (expected.size) throw Error("Lien absent de l’arbre");
    const delta = await get(
      "/api/network?" +
        new URLSearchParams({ since: network.revision, epoch: network.epoch }),
    );
    if (delta.reset || delta.people.length || delta.links.length)
      throw Error("Synchronisation de l’édition instable");
    return {
      personnes: stats.people,
      relations: stats.links,
      aVerifier: family.length - forest.links.length,
      liensArbre: forest.links.length,
      memoireMio: Math.ceil(process.memoryUsage().rss / 1048576),
    };
  } finally {
    if (server.listening) {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    }
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  console.log(
    await checkEdition(fileURLToPath(new URL("../data/", import.meta.url))),
  );
