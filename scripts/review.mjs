import { readFile } from "node:fs/promises";
import { review } from "../core/review.mjs";

const read = async (file) => JSON.parse(await readFile(file, "utf8"));
try {
  const [, , graph, candidate] = process.argv;
  if (!graph || !candidate) throw Error();
  console.log(
    JSON.stringify(review(await read(graph), await read(candidate)), null, 2),
  );
} catch {
  console.error(
    "Données invalides. Usage : node scripts/review.mjs graphe.json proposition.json",
  );
  process.exitCode = 1;
}
