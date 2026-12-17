import { readFile } from "node:fs/promises";
import { deduce, LIVING_THRESHOLD } from "../core/deductions.mjs";

const usage =
  "Usage : node scripts/validate.mjs FICHIER.json [...] [--json] [--annee AAAA] [--seuil-vivant ANS]";
const args = process.argv.slice(2);
const options = { livingThreshold: LIVING_THRESHOLD };
const files = [];
let json = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--json") json = true;
  else if (args[i] === "--annee") options.year = Number(args[++i]);
  else if (args[i] === "--seuil-vivant")
    options.livingThreshold = Number(args[++i]);
  else files.push(args[i]);
}
if (
  !files.length ||
  (options.year !== undefined && !Number.isInteger(options.year)) ||
  !Number.isInteger(options.livingThreshold)
) {
  console.error(usage);
  process.exit(2);
}

const reports = [];
for (const file of files) {
  let report;
  try {
    report = deduce(JSON.parse(await readFile(file, "utf8")), options);
  } catch (error) {
    report = {
      errors: [{ message: `Format refusé : ${error.message}` }],
      warnings: [],
      deductions: [],
    };
  }
  reports.push({ file, ...report, status: undefined });
}

if (json) console.log(JSON.stringify(reports, null, 2));
else
  for (const r of reports) {
    console.log(`\n${r.file}`);
    for (const [title, list, mark] of [
      ["Erreurs", r.errors, "✗"],
      ["Avertissements", r.warnings, "!"],
      ["Déductions (non enregistrées)", r.deductions, "→"],
    ]) {
      if (!list.length) continue;
      console.log(`  ${title} : ${list.length}`);
      for (const item of list)
        console.log(
          `    ${mark} ${item.name ? item.name + " — " : ""}${item.message}`,
        );
    }
    if (!r.errors.length && !r.warnings.length)
      console.log("  Aucune erreur ni avertissement.");
  }
if (reports.some((r) => r.errors.length)) process.exitCode = 1;
