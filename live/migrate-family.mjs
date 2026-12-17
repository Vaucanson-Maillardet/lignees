// Move the family file into the one shared atlas, as Victor asked: every
// dead person becomes public, every other one stays there under a lock.
// Input: the decrypted { rows, links } returned by /api/account/family.
//   node live/migrate-family.mjs BASE_LOCALE famille.json [--apply]
import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importLot, localIdFor } from "./deceased.mjs";

// The first migration (PR 51) cited every research entry, notes included,
// and named a card after its first one. Recompute that identifier so a new
// run enriches the same card instead of creating a duplicate.
const oldLevel = (ref = "") =>
  ref.startsWith("Source primaire")
    ? "primaire"
    : ref.startsWith("Source secondaire")
      ? "secondaire"
      : ref.startsWith("Indice")
        ? "indice"
        : "témoignage";
function legacyId(r) {
  const x = r.research?.[0];
  const raw = x
    ? {
        migrated: true,
        level: oldLevel(x.ref),
        label: String(x.ref ?? x.title ?? "Source").replace(/^[^·]*· /, ""),
        ...(x.url ? { url: x.url } : {}),
      }
    : { migrated: true, level: "témoignage", label: "Témoignage familial" };
  const birth =
    r.birth && /^\d{4}(-\d\d(-\d\d)?)?$/.test(r.birth) ? r.birth : null;
  return localIdFor(r.name, birth, raw);
}

const KINDS = ["parent", "sibling", "partner", "spouse", "twin"];
const DATE = /^\d{4}(-\d\d(-\d\d)?)?$/;
// Only entries written from a typed source count. A research note (a lead,
// an identity to check) never proves anything and is never cited.
const levelOf = (ref = "") =>
  ref.startsWith("Source primaire")
    ? "primaire"
    : ref.startsWith("Source secondaire")
      ? "secondaire"
      : ref.startsWith("Indice")
        ? "indice"
        : ref.startsWith("Témoignage")
          ? "témoignage"
          : null;

export function familyToLot(
  { rows, links },
  agent = "agent:migration-famille",
) {
  const sources = {};
  const people = rows.map((r, i) => {
    const ids = [];
    for (const [j, x] of (r.research ?? []).entries()) {
      const id = "r" + i + "_" + j;
      const level = levelOf(x.ref);
      if (!level) continue;
      sources[id] = {
        migrated: true,
        level,
        label: String(x.ref ?? x.title ?? "Source").replace(/^[^·]*· /, ""),
        ...(x.url ? { url: x.url } : {}),
      };
      ids.push(id);
    }
    if (!ids.length) {
      sources["t" + i] = {
        migrated: true,
        level: "témoignage",
        label: "Témoignage familial",
      };
      ids.push("t" + i);
    }
    // Everything in the family file is still « à vérifier »: probable at most.
    const at = (date, place) =>
      date && DATE.test(date)
        ? {
            date,
            ...(place ? { place } : {}),
            confidence: "probable",
            sources: ids,
          }
        : place
          ? { place, confidence: "probable", sources: ids }
          : undefined;
    const p = {
      key: "f" + i,
      aliases: [legacyId(r)],
      name: r.name,
      ...(r.given ? { given: r.given } : {}),
      ...(r.family ? { family: r.family } : {}),
      ...(r.maiden ? { maiden: r.maiden } : {}),
    };
    const birth = at(r.birth, r.place);
    const death = at(r.death, r.deathPlace);
    if (birth) p.birth = birth;
    if (death) p.death = death;
    else if (r.death) p.death = { confidence: "probable", sources: ids };
    if (r.occupation)
      p.facts = [
        {
          kind: "occupation",
          value: r.occupation,
          confidence: "probable",
          sources: ids,
        },
      ];
    if (!p.birth && !p.death && !p.facts)
      p.mentions = [
        { value: "Famille de Victor", confidence: "probable", sources: ids },
      ];
    return p;
  });
  const out = [];
  for (const [a, b, k] of links ?? []) {
    const kind = KINDS[k];
    const src =
      people[b].birth?.sources ??
      people[b].death?.sources ??
      people[b].facts?.[0].sources ??
      people[b].mentions[0].sources;
    if (kind === "parent")
      out.push({
        kind,
        parent: "f" + a,
        child: "f" + b,
        ...(rows[a].role ? { role: rows[a].role } : {}),
        confidence: "probable",
        sources: src,
      });
    else if (kind === "sibling" || kind === "twin")
      out.push({
        kind: "sibling",
        a: "f" + a,
        b: "f" + b,
        confidence: "probable",
        sources: src,
      });
    else
      out.push({
        kind: "spouse",
        a: "f" + a,
        b: "f" + b,
        confidence: "probable",
        sources: src,
      });
  }
  // Kin deduced in the family file (« parent commun supposé ») become
  // probable links marked as deduced, never attested ones.
  for (const [b, r] of rows.entries())
    for (const { from: a, kind } of r.deductions ?? []) {
      if (!Number.isInteger(a) || !rows[a] || a === b) continue;
      if (!["parent", "sibling", "spouse"].includes(kind)) continue;
      const src = "d" + b;
      sources[src] ??= {
        migrated: true,
        level: "témoignage",
        label: "Lien déduit dans l’arbre familial · à confirmer",
      };
      out.push(
        kind === "parent"
          ? {
              kind,
              parent: "f" + a,
              child: "f" + b,
              ...(rows[a].role ? { role: rows[a].role } : {}),
              confidence: "probable",
              sources: [src],
            }
          : {
              kind,
              a: "f" + a,
              b: "f" + b,
              confidence: "probable",
              sources: [src],
            },
      );
    }
  return { agent, familyMigration: true, sources, people, links: out };
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [, , file, input, flag] = process.argv;
  if (!file || !existsSync(file) || !input || (flag && flag !== "--apply"))
    throw Error(
      "node live/migrate-family.mjs BASE_LOCALE famille.json [--apply]",
    );
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    const r = importLot(
      db,
      familyToLot(JSON.parse(readFileSync(input, "utf8"))),
      {
        apply: flag === "--apply",
      },
    );
    console.log(
      (r.applied ? "Écrit" : "Contrôle sans écriture") +
        ` · ${r.public.length} publiques · ${r.locked.length} sous cadenas · ${r.enriched.length} enrichies · ${r.links} liens · ${r.lockedLinks} liens en attente · ${r.review.length} doublons possibles`,
    );
  } finally {
    db.close();
  }
}
