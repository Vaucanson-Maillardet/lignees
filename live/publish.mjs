import { excluded, visibility } from "./eligibility.mjs";
import { dateVocabulary, dateNotes } from "./date.mjs";
import { campaignKey } from "./campaign.mjs";
import { familyIndex, relationVocabulary, gndRelative } from "./quality.mjs";
import { branchScores } from "./branches.mjs";
import { contributors } from "./metrics.mjs";
import { DatabaseSync } from "node:sqlite";
import { historicBasis, privatePlace } from "./visibility.mjs";
import { init } from "./collect.mjs";
import {
  localId,
  localRevision,
  localStatement,
  localPlacesAllowed,
} from "./deceased.mjs";
import { pathToFileURL } from "node:url";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

const lotSize = 20;
const qid = /^Q[1-9][0-9]*$/;
const revision = /^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=\d+$/;
const statement =
  /^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=\d+#[qQ]\d+\$[\w-]+$/;
const bnf =
  /^https:\/\/data\.bnf\.fr\/ark:\/12148\/cb[0-9]{8}[0-9bcdfghjkmnpqrstvwxz]$/;
const gnd = /^https:\/\/lobid\.org\/gnd\/[0-9X-]+\.json$/;
function requireSafe(ok) {
  if (!ok) throw Error("Contrôle de publication refusé");
}
function insert(db, table, keys) {
  const put = db.prepare(
    "insert into " +
      table +
      "(" +
      keys +
      ") values(" +
      keys.split(",").map(() => "?") +
      ")",
  );
  return (row) => put.run(...keys.split(",").map((k) => row[k] ?? null));
}
function publicLeads(current, proofs) {
  const validated = new Set();
  for (const { id, source } of current
    .prepare(
      "select p.id,p.source from people p join queue q using(id) where q.state='done' and not exists(select 1 from review r where r.id=p.id)",
    )
    .iterate())
    if (proofs.get(id) === source) validated.add(id);
  return validated;
}
// The collection may have classified new private identities since a backup.
// Check all public columns, including nested facts, free text and queue IDs.
export function checkExclusions(current, out) {
  const blocked = excluded(current);
  const proofs = visibility(current, blocked);
  for (const person of out
    .prepare("select id,source,facts from people")
    .iterate()) {
    requireSafe(proofs.get(person.id) === person.source);
    const facts = JSON.parse(person.facts);
    if (facts.some(privatePlace))
      requireSafe(
        localId.test(person.id)
          ? localPlacesAllowed(facts)
          : historicBasis(person, facts),
      );
  }
  const validated = publicLeads(current, proofs);
  for (const { id } of out
    .prepare(
      "select id from campaign union select id from queue where state='pending'",
    )
    .iterate())
    requireSafe(validated.has(id));
  for (const { name } of out
    .prepare(
      "select name from sqlite_master where type='table' and name not like 'sqlite_%'",
    )
    .iterate()) {
    requireSafe(/^[a-zA-Z_]+$/.test(name));
    for (const row of out.prepare('select * from "' + name + '"').iterate()) {
      for (const field of Object.values(row)) {
        if (typeof field !== "string") continue;
        for (const m of field.matchAll(/Q[0-9]+/gi))
          requireSafe(!blocked.has(m[0].toUpperCase()));
        for (const m of field.matchAll(/L[0-9a-f]{12}/g))
          requireSafe(!blocked.has(m[0]));
      }
    }
  }
  return blocked.size;
}
export function snapshot(src, out, current = src) {
  const rows = (q) => src.prepare(q).iterate();
  const blocked = excluded(src);
  // A raw frontier can include unclassified living people. Publish only
  // leads independently reproducible from a newer public classification.
  if (current !== src) for (const id of excluded(current)) blocked.add(id);
  const proofs = visibility(current, blocked);
  for (const { id, source } of rows("select id,source from people"))
    if (proofs.get(id) !== source) blocked.add(id);
  const validated = publicLeads(current, proofs);
  const knownTypes = new Set(Object.values(relationVocabulary).flat());
  const safe = (id) => (qid.test(id) || localId.test(id)) && !blocked.has(id);
  // Cards from archives, Insee, online trees or testimonies. Only typed
  // public citations are copied: no passage, declarant or caption.
  const citations = (list) =>
    (Array.isArray(list) ? list : []).map(({ type, level, label, url }) => {
      requireSafe(
        typeof label === "string" &&
          !/@|file:/i.test(label) &&
          (url === undefined || /^https:\/\/\S+$/.test(url)),
      );
      return {
        type,
        level,
        label,
        url: ["photo", "temoignage"].includes(type) ? undefined : url,
      };
    });
  const place = (p) =>
    typeof p?.label === "string" && !/@|https?:|file:/i.test(p.label)
      ? { label: p.label }
      : undefined;
  function publicQualifiers(q) {
    if (!q) return;
    const result = {};
    for (const [key, values] of Object.entries(q)) {
      if (!Array.isArray(values)) continue;
      const keep = [];
      for (const value of values) {
        const id = value?.id;
        // Only copy controlled vocabulary as an ID. Do not retain nested metadata.
        if (
          id &&
          !blocked.has(id) &&
          ((key === "P1480" && dateVocabulary.has(id)) || knownTypes.has(id))
        ) {
          keep.push({ id });
        } else if (
          !(JSON.stringify(value).match(/Q[0-9]+/gi) || []).some(
            (ref) =>
              blocked.has(ref.toUpperCase()) ||
              !validated.has(ref.toUpperCase()),
          )
        ) {
          keep.push(value);
        } else if (key === "P1480") {
          keep.push({});
        }
      }
      if (keep.length) result[key] = keep;
    }
    return Object.keys(result).length ? result : undefined;
  }
  const ids = new Set(),
    targets = new Set();
  const person = insert(
    out,
    "people",
    "id,name,normalized,birth,death,description,source,facts,fingerprint,created",
  );
  const link = insert(out, "links", "a,b,kind,role,source,evidence");
  const label = insert(out, "labels", "id,label,lat,lon,source");
  const usage = out.prepare("insert or ignore into uses values(?,?)");
  const authority = out.prepare("insert or ignore into authority values(?,?)");
  out.exec(
    "delete from queue;create table campaign(position integer primary key,id text unique,lot integer);create index by_lot on campaign(lot,position)",
  );
  for (const p of rows(
    "select id,name,normalized,birth,death,description,source,facts,fingerprint,created from people order by rowid",
  )) {
    if (blocked.has(p.id)) continue;
    const local = localId.test(p.id);
    requireSafe(
      safe(p.id) &&
        (local
          ? localRevision.test(p.source) &&
            p.source.startsWith("lignees:" + p.id + "@")
          : revision.test(p.source)) &&
        p.name &&
        !/@|https?:|file:/i.test(p.name + p.description),
    );
    const facts = [];
    const original = JSON.parse(p.facts);
    const placesAllowed = local
      ? localPlacesAllowed(original)
      : historicBasis(p, original);
    for (const raw of original) {
      if (local) {
        if (raw.kind === "religion" || (!placesAllowed && privatePlace(raw)))
          continue;
        requireSafe(localStatement.test(raw.source));
        const { kind, label, value, rank, source, date, approx, confidence } =
          raw;
        facts.push({
          kind,
          label,
          value,
          rank,
          source,
          date,
          approx,
          confidence,
          place: place(raw.place),
          citations: citations(raw.citations),
        });
        continue;
      }
      if (raw.localOnly || raw.kind === "religion" || raw.property === "P140")
        continue;
      if (!placesAllowed && privatePlace(raw)) continue;
      const {
        kind,
        label,
        value,
        target,
        rank,
        source,
        property,
        date,
        end,
        time,
        captured,
        refs,
        qualifiers,
      } = raw;
      requireSafe(
        statement.test(source) ||
          (kind === "archive" &&
            (gnd.test(source) ||
              (bnf.test(source) && /^\d{4}-\d{2}-\d{2}$/.test(captured)))),
      );
      const relative = gndRelative(raw);
      if (relative && blocked.has(relative)) continue;
      if (target && !safe(target)) continue;
      if (target) {
        targets.add(target);
        usage.run(target, p.id);
      }
      if (kind === "gnd") authority.run(value, p.id);
      facts.push({
        kind,
        label: relative ? label.replace(/concordance$/, "mention") : label,
        value,
        target,
        rank,
        source,
        property,
        date,
        end,
        time,
        captured,
        refs,
        qualifiers: publicQualifiers(qualifiers),
      });
    }
    requireSafe(
      JSON.stringify(dateNotes(facts, p)) ===
        JSON.stringify(dateNotes(original, p)),
    );
    person({ ...p, facts: JSON.stringify(facts) });
    ids.add(p.id);
  }
  requireSafe(ids.size > 0);
  out.exec(
    "create table contribution_totals(author text primary key,cards integer,links integer,edits integer,undos integer,firstAt integer,lastAt integer)",
  );
  const addSummary = insert(
    out,
    "contribution_totals",
    "author,cards,links,edits,undos,firstAt,lastAt",
  );
  for (const summary of contributors(src, true)) addSummary(summary);
  for (const l of rows("select a,b,kind,role,source,evidence from links")) {
    if (!ids.has(l.a) || !ids.has(l.b)) continue;
    requireSafe(
      (statement.test(l.source) || localStatement.test(l.source)) &&
        ["parent", "sibling", "spouse", "divorce"].includes(l.kind),
    );
    const proofs = JSON.parse(l.evidence).map(
      ({ source, rank, property, refs, qualifiers, confidence, date }) => {
        if (localStatement.test(source))
          return {
            source,
            confidence,
            date,
            citations: citations(
              JSON.parse(l.evidence).find((e) => e.source === source)
                ?.citations,
            ),
          };
        requireSafe(statement.test(source));
        return {
          source,
          rank,
          property,
          refs,
          qualifiers: publicQualifiers(qualifiers),
        };
      },
    );
    requireSafe(proofs.length);
    link({ ...l, evidence: JSON.stringify(proofs) });
  }
  for (const r of rows("select id,label,lat,lon,source from labels")) {
    if (
      targets.has(r.id) &&
      safe(r.id) &&
      ["", "#P625"].some(
        (suffix) =>
          r.source === "https://www.wikidata.org/wiki/" + r.id + suffix,
      )
    )
      label(r);
  }
  const done = out.prepare("insert into queue values(?,'done',1,?)");
  for (const r of rows("select id,origin from queue where state='done'"))
    if (ids.has(r.id)) done.run(r.id, ids.has(r.origin) ? r.origin : null);
  const add = out.prepare("insert into campaign values(?,?,?)");
  const pending = out.prepare("insert into queue(id,priority) values(?,?)");
  const queued = new Set();
  let pos = 0;
  for (const r of rows(`select q.id,q.priority from queue q left join
 (select id,max(seq) seq from frontier where source='wikidata' group by id) f on f.id=q.id
 where q.state='pending' and not exists(select 1 from review r where r.id=q.id)
 order by case when q.priority=1 and f.seq is not null then 0 when q.priority=1 then 1 when q.priority=2 then 2 when q.priority=0 then 3 else 4 end,f.seq desc,q.rowid`)) {
    if (!safe(r.id) || ids.has(r.id) || !validated.has(r.id)) continue;
    requireSafe([0, 1, 2, 9].includes(r.priority));
    pending.run(r.id, r.priority);
    queued.add(r.id);
    add.run(++pos, r.id, Math.ceil(pos / lotSize));
  }
  out.exec(
    "create table branch_totals(id text primary key,pending integer,bridges integer)",
  );
  const summarize = insert(out, "branch_totals", "id,pending,bridges");
  for (const row of branchScores(src, ids, queued, familyIndex(out)))
    summarize(row);
  out.exec(
    "delete from link_counts;insert into link_counts(at,total) select unixepoch(),count(*) from links;delete from queue_events; delete from queue_samples;insert into queue_samples select unixepoch(),count(*) from campaign;insert into meta values('status','Instantané public'),('seeds','1');insert into changes select rowid,id from people;",
  );
  const campaign = campaignKey(out);
  out
    .prepare("INSERT INTO meta(key,value) VALUES ('campaign',?)")
    .run(campaign);
  requireSafe(!out.prepare("pragma foreign_key_check").get());
  return {
    campaign,
    people: ids.size,
    links: out.prepare("select count(*) n from links").get().n,
    labels: out.prepare("select count(*) n from labels").get().n,
    pending: pos,
    lots: Math.ceil(pos / lotSize),
  };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [input, dir, live] = process.argv.slice(2);
  if (input === "--check") {
    if (!live || !dir)
      throw Error("Indiquer le dossier de publication et la base active");
    const current = new DatabaseSync(live, { readOnly: true }),
      out = new DatabaseSync(join(dir, "atlas.sqlite"), { readOnly: true });
    try {
      console.log(
        "Identifiants exclus contrôlés",
        checkExclusions(current, out),
      );
    } finally {
      out.close();
      current.close();
    }
    process.exit(0);
  }
  if (!input || !dir || resolve(dir).startsWith(process.cwd()))
    throw Error("Indiquer la base publique puis un nouveau dossier externe");
  mkdirSync(dir);
  const src = new DatabaseSync(input, { readOnly: true }),
    current = live ? new DatabaseSync(live, { readOnly: true }) : src,
    out = init(join(dir, "atlas.sqlite"));
  try {
    src.exec("begin");
    out.exec("begin");
    const counts = snapshot(src, out, current);
    out.exec(
      "commit; pragma wal_checkpoint(truncate);pragma journal_mode=delete;vacuum",
    );
    checkExclusions(current, out);
    const csv =
      [
        "lot,position,wikidata",
        ...out
          .prepare("select * from campaign order by position")
          .all()
          .map((r) => [r.lot, r.position, r.id].join(",")),
      ].join("\n") + "\n";
    writeFileSync(join(dir, "pistes.csv"), csv);
    writeFileSync(
      join(dir, "SOURCES.md"),
      "# Sources de Lignées\n\nWikidata et GND (CC0).\n\nLes métadonnées de la Bibliothèque nationale de France (BnF) sont réutilisées sous [Licence Ouverte](https://data.bnf.fr/licence). Conserver le lien vers chaque notice (source) et la date de récupération (captured) lors de toute réutilisation.\n",
    );
    console.log(counts);
  } finally {
    if (current !== src) current.close();
    src.close();
    out.close();
  }
  writeFileSync(
    join(dir, "SHA256SUMS"),
    ["atlas.sqlite", "pistes.csv", "SOURCES.md"]
      .map(
        (f) =>
          createHash("sha256")
            .update(readFileSync(join(dir, f)))
            .digest("hex") +
          "  " +
          f +
          "\n",
      )
      .join(""),
  );
}
