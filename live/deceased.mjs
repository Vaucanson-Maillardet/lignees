// Every person found goes into the one shared atlas, ancestor or not.
// A person proven dead, or born more than 100 years ago, is public. Anyone
// else is kept in the same base under a lock: only an anonymous card and its
// connections reach a public edition. Trees rebuild as people are added.
//
// Write path for research agents: `node live/deceased.mjs BASE LOT.json`
// checks a lot without writing; add `--apply` to write it. See docs/defunts.md.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { protocolSource } from "./family-edit.mjs";
import { initVisibility } from "./collect.mjs";

export const localId = /^L[0-9a-f]{12}$/;
export const localRevision = /^lignees:L[0-9a-f]{12}@[0-9a-f]{12}$/;
export const localStatement = /^lignees:L[0-9a-f]{12}#[0-9a-f]{12}$/;
export const CONFIDENCE = ["proven", "probable", "hypothesis"];
export const LOCAL_BASES = ["death", "birth100", "attested"];
// Oldest verified human age. A person mentioned in a document dated earlier
// than this is dead for certain, whatever their role in the document.
export const LONGEVITY = 123;
const KINDS = {
  birth: "Naissance",
  baptism: "Baptême",
  death: "Décès",
  burial: "Inhumation",
  occupation: "Profession",
  residence: "Résidence",
  title: "Titre ou fonction",
  sex: "Sexe",
  mention: "Mention",
  alias: "Autre graphie",
};
const DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const APPROX = ["vers", "avant", "après"];
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);
export const normalize = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9' -]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const text = (v, max, field) => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > max || /[\u0000-\u001f]/.test(v))
    throw Error("Champ invalide · " + field);
  if (/@|https?:|file:/i.test(v))
    throw Error("Lien ou adresse interdit · " + field);
  return v.trim() || undefined;
};
const year = (d) => Number(d.slice(0, 4));

// The public part of a source: never a declarant's name, a caption or a
// copied passage. Those may name living people and stay in the local base.
export function publicCitation(s) {
  const c = { type: s.type, level: s.level };
  if (s.type === "temoignage")
    c.label = "Témoignage familial · pièce à trouver";
  else if (s.type === "photo")
    c.label = "Photo" + (s.date ? " du " + s.date : "");
  else if (s.type === "arbre")
    c.label =
      "Arbre en ligne" + (s.consulted ? " · consulté le " + s.consulted : "");
  else c.label = s.label;
  // A testimony or a photo never carries a link: it may point to a living
  // person's private page.
  if (s.url && !["photo", "temoignage"].includes(s.type)) c.url = s.url;
  return c;
}
// A source already checked by the family protocol, carried over as written.
const LEVEL = {
  primaire: "acte",
  secondaire: "base",
  indice: "arbre",
  témoignage: "temoignage",
};
function migratedSource(raw) {
  if (!LEVEL[raw.level]) throw Error("Niveau de source inconnu · " + raw.level);
  const label = String(raw.label ?? "")
    .slice(0, 300)
    .trim();
  if (!label || /[\u0000-\u001f]/.test(label))
    throw Error("Source sans libellé");
  const url = raw.url && /^https:\/\/\S+$/.test(raw.url) ? raw.url : undefined;
  return {
    type: LEVEL[raw.level],
    level: raw.level,
    label,
    ...(url ? { url } : {}),
  };
}
// Indices and testimonies never prove a fact alone.
function cap(confidence, sources) {
  if (!CONFIDENCE.includes(confidence))
    throw Error("Confiance attendue : " + CONFIDENCE.join(", "));
  if (
    confidence === "proven" &&
    !sources.some((s) => ["primaire", "secondaire"].includes(s.level))
  )
    return "probable";
  return confidence;
}
function cite(ids, sources, field) {
  if (!Array.isArray(ids) || !ids.length)
    throw Error("Source requise · " + field);
  return ids.map((id) => {
    const s = sources.get(id);
    if (!s) throw Error("Source inconnue · " + id);
    return s;
  });
}
function fact(raw, kind, sources, field) {
  if (!KINDS[kind]) throw Error("Type de fait inconnu · " + kind);
  const used = cite(raw.sources, sources, field);
  const f = {
    kind,
    label: KINDS[kind],
    rank: "normal",
    confidence: cap(raw.confidence ?? "probable", used),
    citations: used.map(publicCitation),
    sourceIds: raw.sources.slice(),
  };
  if (raw.date !== undefined) {
    if (!DATE.test(raw.date) || raw.date > new Date().toISOString())
      throw Error("Date attendue AAAA, AAAA-MM ou AAAA-MM-JJ · " + field);
    f.date = raw.date;
  }
  if (raw.approx !== undefined) {
    if (!APPROX.includes(raw.approx) || !f.date)
      throw Error("Précision de date attendue : " + APPROX.join(", "));
    f.approx = raw.approx;
  }
  const value = text(raw.value, 300, field);
  if (value) f.value = value;
  const place = text(raw.place, 200, field + " · lieu");
  if (place) f.place = { label: place };
  if (!f.value && !f.date && !f.place && kind !== "death")
    throw Error("Fait vide · " + field);
  if (!f.value) f.value = f.date ?? f.place?.label ?? "";
  return f;
}
const key = (f) =>
  JSON.stringify([f.kind, f.date, f.approx, f.value, f.place?.label]);
const trusted = (f) => f.confidence !== "hypothesis";
// The latest possible year of a dated fact.
const latest = (f) => (f.approx === "vers" ? year(f.date) + 5 : year(f.date));

// Why a person may be shown with name and dates, or null under a lock.
export function localBasis(facts, now = new Date()) {
  const y = now.getUTCFullYear();
  if (facts.some((f) => f.kind === "death" && trusted(f))) return "death";
  if (
    facts.some(
      (f) =>
        ["birth", "baptism"].includes(f.kind) &&
        trusted(f) &&
        f.date &&
        f.approx !== "après" &&
        latest(f) <= y - 100,
    )
  )
    return "birth100";
  if (
    facts.some(
      (f) =>
        trusted(f) &&
        f.date &&
        f.approx !== "après" &&
        latest(f) <= y - LONGEVITY,
    )
  )
    return "attested";
  return null;
}
// Places of residence are published only for people known to be dead.
export const localPlacesAllowed = (facts) =>
  ["death", "attested"].includes(localBasis(facts));

function best(facts, kind) {
  const order = (f) => CONFIDENCE.indexOf(f.confidence);
  return (
    facts
      .filter((f) => f.kind === kind && trusted(f) && f.date && !f.approx)
      // At equal confidence, the most precise date wins (1926-09-25 over 1926).
      .sort((a, b) => order(a) - order(b) || b.date.length - a.date.length)[0]
      ?.date
  );
}

// Identifier given by importLot to a new card: exported so a converter can
// name the identifier an earlier lot gave to the same person.
export const localIdFor = (name, birth, rawFirstSource) =>
  "L" +
  hash(
    [normalize(name), birth ?? "", hash(JSON.stringify(rawFirstSource))].join(
      "|",
    ),
  );
export function initLocal(db) {
  initVisibility(db);
  db.exec(`CREATE TABLE IF NOT EXISTS local_sources(
    id TEXT PRIMARY KEY, data TEXT NOT NULL, added INTEGER NOT NULL DEFAULT (unixepoch()));
  CREATE TABLE IF NOT EXISTS locked_people(
    id TEXT PRIMARY KEY, name TEXT NOT NULL, normalized TEXT NOT NULL, facts TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS locked_name ON locked_people(normalized);
  CREATE TABLE IF NOT EXISTS local_log(
    seq INTEGER PRIMARY KEY, at INTEGER NOT NULL DEFAULT (unixepoch()),
    agent TEXT NOT NULL, id TEXT NOT NULL, action TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS local_missions(
    id TEXT PRIMARY KEY, label TEXT, filiation TEXT, action TEXT,
    updated INTEGER NOT NULL DEFAULT (unixepoch()));
  CREATE TABLE IF NOT EXISTS local_agents(
    agent TEXT PRIMARY KEY, mission TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS local_lots(
    seq INTEGER PRIMARY KEY, at INTEGER NOT NULL DEFAULT (unixepoch()),
    agent TEXT NOT NULL, mission TEXT, action TEXT, summary TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS local_lots_mission ON local_lots(mission, seq)`);
}

// A research mission follows one line of descent. An agent named
// agent:recherche-magaud-doranges works for the mission « magaud » unless a
// lot or --mission ties it to another one.
export const missionOf = (agent) =>
  /^agent:recherche-([a-z0-9]+)/i.exec(agent ?? "")?.[1].toLowerCase() ?? null;
const MISSION_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
function missionFields(raw, agent) {
  const m = typeof raw === "string" ? { id: raw } : (raw ?? {});
  if (typeof m !== "object") throw Error("Mission invalide");
  const id = text(m.id, 40, "mission") ?? missionOf(agent) ?? null;
  if (id !== null && !MISSION_ID.test(id))
    throw Error(
      "Identifiant de mission attendu : minuscules, chiffres, tirets",
    );
  return {
    id,
    label: text(m.label, 80, "nom de l'agent") ?? null,
    filiation: text(m.filiation, 200, "filiation") ?? null,
    action: text(m.action, 200, "action") ?? null,
  };
}
// Record or update a mission: who follows it, which line, what it does now.
// Fields left out keep their stored value.
export function setMission(db, raw, agents = []) {
  initLocal(db);
  const m = missionFields(raw);
  if (!m.id) throw Error("Identifiant de mission requis");
  db.prepare(
    `insert into local_missions(id,label,filiation,action) values(?,?,?,?)
     on conflict(id) do update set label=coalesce(excluded.label,label),
       filiation=coalesce(excluded.filiation,filiation),
       action=coalesce(excluded.action,action), updated=unixepoch()`,
  ).run(m.id, m.label, m.filiation, m.action);
  for (const a of agents) {
    if (!text(a, 80, "agent")) continue;
    db.prepare(
      "insert or replace into local_agents(agent,mission) values(?,?)",
    ).run(a, m.id);
  }
  return db.prepare("select * from local_missions where id=?").get(m.id);
}

function nameOf(p) {
  const name =
    text(p.name, 160, "nom") ??
    [text(p.given, 120, "prénoms"), text(p.family, 120, "nom de famille")]
      .filter(Boolean)
      .join(" ");
  if (!name) throw Error("Nom requis");
  return name;
}
function variants(p, name) {
  const v = new Set([normalize(name)]);
  if (p.given && p.family) {
    v.add(normalize(p.family + " " + p.given));
    v.add(normalize(p.given + " " + p.family));
  }
  if (p.maiden && p.given) v.add(normalize(p.given + " " + p.maiden));
  return [...v];
}
// Possible years of a dated fact: « avant 1748 » is compatible with 1735.
function range(f) {
  if (!f) return null;
  const y = year(f.date);
  if (f.approx === "vers") return [y - 10, y + 10];
  if (f.approx === "avant") return [-Infinity, y];
  if (f.approx === "après") return [y, Infinity];
  return [y, y];
}
function span(facts) {
  const y = (k) => facts.find((f) => f.kind === k && f.date && trusted(f));
  return [y("birth") ?? y("baptism"), y("death") ?? y("burial")].map(range);
}
const compatible = (a, b) =>
  a.every(
    (v, i) => !v || !b[i] || (v[0] - 2 <= b[i][1] && b[i][0] - 2 <= v[1]),
  );
// Name key for homonyms: accents, hyphens, apostrophes and order ignored.
export const nameKey = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");

// Read every row of the lot, check it, then write it in one transaction.
// Without apply, the transaction is rolled back: nothing changes.
export function importLot(db, lot, { apply = false, now = Date.now() } = {}) {
  if (db.prepare("select 1 from sqlite_master where name='campaign'").get())
    throw Error("Base de collecte locale requise, pas une édition publique");
  if (!lot || typeof lot !== "object") throw Error("Lot invalide");
  const agent = text(lot.agent, 80, "agent");
  if (!agent) throw Error("Agent requis, par exemple agent:recherche-magaud");
  const mission = missionFields(lot.mission, agent);
  const lotAction = text(lot.action, 200, "action du lot") ?? null;
  const sources = new Map();
  for (const [id, raw] of Object.entries(lot.sources ?? {})) {
    if (!/^[\w-]{1,40}$/.test(id))
      throw Error("Identifiant de source invalide");
    sources.set(id, {
      ...(raw?.migrated ? migratedSource(raw) : protocolSource(raw, now)),
      key: hash(JSON.stringify(raw)),
    });
  }
  const report = {
    public: [],
    locked: [],
    enriched: [],
    review: [],
    existing: [],
    links: 0,
    lockedLinks: 0,
    // Links already known whose level rose with this lot.
    raised: [],
    mission: mission.id,
    proven: 0,
    provenLinks: 0,
  };
  initLocal(db);
  const sql = (q) => db.prepare(q);
  const keys = new Map();
  // Local cards by name key, to catch « Jean-Baptiste Bélisson » against
  // « Jean Baptiste Belisson ».
  const byName = new Map();
  const index = (id, name) => {
    const k = nameKey(name);
    if (!byName.has(k)) byName.set(k, new Set());
    byName.get(k).add(id);
  };
  for (const row of db
    .prepare("select id,name from people where id like 'L%'")
    .iterate())
    index(row.id, row.name);
  const taken = new Set();
  const children = new Set();
  db.exec("begin immediate");
  try {
    ownerView(db);
    for (const [i, s] of sources)
      sql("insert or ignore into local_sources(id,data) values(?,?)").run(
        s.key,
        JSON.stringify({ ...s, agent, ref: i }),
      );
    for (const [n, p] of (lot.people ?? []).entries()) {
      const field = "personne " + (p.key ?? n + 1);
      if (p.key !== undefined && !/^[\w-]{1,40}$/.test(p.key))
        throw Error("Clé invalide · " + field);
      const name = nameOf(p);
      const facts = [];
      for (const kind of ["birth", "baptism", "death", "burial", "sex"])
        if (p[kind])
          facts.push(fact(p[kind], kind, sources, field + " · " + kind));
      for (const [j, f] of (p.facts ?? []).entries())
        facts.push(fact(f, f.kind, sources, field + " · fait " + (j + 1)));
      for (const [j, f] of (p.mentions ?? []).entries())
        facts.push(
          fact(f, "mention", sources, field + " · mention " + (j + 1)),
        );
      if (!facts.length) throw Error("Au moins un fait sourcé · " + field);
      if (facts.some((f) => f.confidence === "proven")) report.proven++;
      // A person already in the atlas through Wikidata is linked, not copied.
      if (p.wikidata !== undefined) {
        if (!/^Q[1-9]\d*$/.test(p.wikidata))
          throw Error("Identifiant Wikidata invalide");
        if (sql("select 1 from people where id=?").get(p.wikidata)) {
          keys.set(p.key, p.wikidata);
          report.existing.push(p.wikidata);
          continue;
        }
      }
      const first = facts[0].sourceIds[0];
      let id =
        p.sameAs ??
        "L" +
          hash(
            [
              normalize(name),
              best(facts, "birth") ?? "",
              sources.get(first).key,
            ].join("|"),
          );
      // Two homonyms of one lot with the same first source (no dates) must
      // not share a card: the second one gets its lot key in its identity.
      // Ids of people without such a twin stay unchanged.
      // A card created by an earlier lot under another first source keeps
      // its identifier: the caller names it in aliases.
      const alias = !p.sameAs
        ? (p.aliases ?? []).find(
            (a) =>
              localId.test(a) && sql("select 1 from people where id=?").get(a),
          )
        : undefined;
      if (alias) id = alias;
      else if (!p.sameAs && taken.has(id))
        id = "L" + hash([id, p.key ?? n, ...facts.map(key)].join("|"));
      taken.add(id);
      if (!localId.test(id))
        throw Error("sameAs attend un identifiant local · " + field);
      const prior = sql("select name,facts from people where id=?").get(id);
      if (p.sameAs && !prior) throw Error("Fiche introuvable · " + p.sameAs);
      const merged = prior ? JSON.parse(prior.facts) : [];
      const seen = new Set(merged.map(key));
      let added = 0;
      for (const f of facts)
        if (!seen.has(key(f))) {
          seen.add(key(f));
          merged.push(f);
          added++;
        }
      const display = prior?.name ?? name;
      // Anti-duplicate: same name (any order), compatible years, other card.
      const distinct = new Set(p.distinctFrom ?? []);
      const forms = variants(p, display);
      const marks = forms.map(() => "?").join(",");
      const found = new Map(
        sql(
          `select id,facts from people where normalized in (${marks}) and id<>?`,
        )
          .all(...forms, id)
          .map((o) => [o.id, o]),
      );
      const facts$of = sql("select id,facts from people where id=?");
      for (const k of new Set(
        [display, ...forms, p.maiden && p.given ? p.given + " " + p.maiden : ""]
          .filter(Boolean)
          .map(nameKey),
      ))
        for (const other of byName.get(k) ?? [])
          if (other !== id && !found.has(other)) {
            const o = facts$of.get(other);
            if (o) found.set(other, o);
          }
      const twins = [...found.values()].filter(
        (o) =>
          !distinct.has(o.id) &&
          compatible(span(merged), span(JSON.parse(o.facts))),
      );
      for (const f of merged) f.source ??= "lignees:" + id + "#" + hash(key(f));
      const facts$ = JSON.stringify(merged);
      const source = "lignees:" + id + "@" + hash(display + facts$);
      const basis = localBasis(merged, new Date(now));
      keys.set(p.key ?? String(n + 1), id);
      index(id, display);
      // Added facts never remove a basis: a public card never goes back.
      // Everyone is a card in the one base. The owner's local site shows all
      // of them; a lock only hides a card from public editions (publish.mjs).
      sql("delete from visibility_proofs where id=?").run(id);
      {
        const birth = best(merged, "birth") ?? null,
          death = best(merged, "death") ?? null;
        const normalized = normalize(display);
        sql(
          `insert into people(id,name,normalized,birth,death,description,source,facts,fingerprint) values(?,?,?,?,?,?,?,?,?)
          on conflict(id) do update set name=excluded.name,normalized=excluded.normalized,birth=excluded.birth,death=excluded.death,
          description=excluded.description,source=excluded.source,facts=excluded.facts,fingerprint=excluded.fingerprint`,
        ).run(
          id,
          display,
          normalized,
          birth,
          death,
          merged.find((f) => f.kind === "occupation" && trusted(f))?.value ??
            "",
          source,
          facts$,
          normalized + "|" + (birth || death || ""),
        );
      }
      if (basis) {
        sql("insert into visibility_proofs(id,source,basis) values(?,?,?)").run(
          id,
          source,
          basis,
        );
        sql("delete from protected_people where id=?").run(id);
      } else
        sql(
          "insert or replace into protected_people(id,source) values(?,?)",
        ).run(id, source);
      if (twins.length) {
        sql("insert or ignore into review values(?,'identity',?)").run(
          id,
          source,
        );
        report.review.push({
          id,
          name: display,
          candidates: twins.map((t) => t.id),
        });
      } else if (p.distinctFrom || p.sameAs)
        sql("delete from review where id=? and reason='identity'").run(id);
      sql("insert into changes(id) values(?)").run(id);
      sql("insert into local_log(agent,id,action) values(?,?,?)").run(
        agent,
        id,
        prior ? "enrichie +" + added : basis ? "publique" : "cadenas",
      );
      if (prior) report.enriched.push(id);
      else (basis ? report.public : report.locked).push(id);
    }
    const ref = (k) => {
      const id = keys.get(k) ?? k;
      if (!localId.test(id) && !/^Q[1-9]\d*$/.test(id))
        throw Error("Personne inconnue dans un lien · " + k);
      return id;
    };
    for (const [j, l] of (lot.links ?? []).entries()) {
      const field = "lien " + (j + 1);
      let a,
        b,
        kind = l.kind,
        role = null;
      if (kind === "parent") {
        [a, b] = [ref(l.parent), ref(l.child)];
        children.add(b);
        if (l.role !== undefined && !["father", "mother"].includes(l.role))
          throw Error("Rôle attendu father ou mother · " + field);
        role = l.role ?? null;
      } else if (["spouse", "divorce", "sibling"].includes(kind)) {
        [a, b] = [ref(l.a), ref(l.b)].sort();
      } else throw Error("Lien attendu : parent, spouse, divorce ou sibling");
      if (a === b) throw Error("Lien vers soi-même · " + field);
      const used = cite(l.sources, sources, field);
      const confidence = cap(l.confidence ?? "probable", used);
      // A hypothesis is listed with the person, never drawn as a relation.
      if (confidence === "hypothesis") continue;
      if (confidence === "proven") report.provenLinks++;
      const url =
        "lignees:" +
        (localId.test(a) ? a : b) +
        "#" +
        hash([a, b, kind].join("|"));
      const evidence = {
        source: url,
        confidence,
        citations: used.map(publicCitation),
      };
      if (l.date && DATE.test(l.date)) evidence.date = l.date;
      const both =
        sql("select count(*) n from people where id in (?,?)").get(a, b).n ===
        2;
      if (both) {
        if (
          sql("select count(*) n from protected_people where id in (?,?)").get(
            a,
            b,
          ).n
        )
          report.lockedLinks++;
        else report.links++;
        const prior = sql(
          "select role,evidence from links where a=? and b=? and kind=?",
        ).get(a, b, kind);
        if (prior) {
          // The same relation read again in another document: keep the new
          // proof and raise the level instead of ignoring it.
          const m = mergeEvidence(prior.evidence, [evidence]);
          if (m.changed || (role && !prior.role))
            sql(
              "update links set role=coalesce(role,?),evidence=? where a=? and b=? and kind=?",
            ).run(role, m.evidence, a, b, kind);
          if (m.raised) report.raised.push({ a, b, kind, ...m.raised });
        } else
          sql("insert into links values(?,?,?,?,?,json_array(json(?)))").run(
            a,
            b,
            kind,
            role,
            url,
            JSON.stringify(evidence),
          );
      } else {
        const pending = sql(
          "select role,evidence from edges where source=?",
        ).get(url);
        let stored = JSON.stringify(evidence);
        if (pending?.evidence) {
          const m = mergeEvidence("[" + pending.evidence + "]", [evidence]);
          stored = JSON.stringify(JSON.parse(m.evidence)[0]);
          if (m.raised) report.raised.push({ a, b, kind, ...m.raised });
        }
        sql("insert or replace into edges values(?,?,?,?,?,?)").run(
          a,
          b,
          kind,
          role ?? pending?.role ?? null,
          url,
          stored,
        );
        report.lockedLinks++;
      }
    }
    // A child with more than two parents, or two fathers or two mothers,
    // is usually a duplicate parent: say so in the report.
    report.warnings = [];
    for (const { b, n, roles } of sql(
      `select b,count(*) n,group_concat(coalesce(role,'')) roles from links
       where kind='parent' and b in (select value from json_each(?)) group by b`,
    ).all(JSON.stringify([...keys.values(), ...children]))) {
      const r = roles.split(",").filter(Boolean);
      if (n > 2 || new Set(r).size < r.length)
        report.warnings.push({ child: b, parents: n });
    }
    settle(db);
    // Each lot says which agent and which line of descent it comes from.
    if (mission.id) {
      setMission(db, mission, [agent]);
      sql(
        "insert into local_lots(agent,mission,action,summary) values(?,?,?,?)",
      ).run(
        agent,
        mission.id,
        lotAction,
        JSON.stringify({
          public: report.public.length,
          locked: report.locked.length,
          enriched: report.enriched.length,
          links: report.links + report.lockedLinks,
          proven: report.proven,
          provenLinks: report.provenLinks,
        }),
      );
    }
    // The family file now lives in the atlas: the reader stops overlaying it.
    if (lot.familyMigration === true)
      sql(
        "insert or replace into meta(key,value) values('family_migrated',?)",
      ).run(new Date(now).toISOString().slice(0, 10));
    db.exec(apply ? "commit" : "rollback");
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
  report.applied = apply;
  return report;
}
// Earlier versions kept locked cards apart: bring them into the one base.
export function ownerView(db) {
  for (const row of db.prepare("select * from locked_people").all()) {
    const source = db
      .prepare("select source from protected_people where id=?")
      .get(row.id)?.source;
    db.prepare(
      "insert or ignore into people(id,name,normalized,birth,death,description,source,facts,fingerprint) values(?,?,?,null,null,'',?,?,?)",
    ).run(
      row.id,
      row.name,
      row.normalized,
      source ?? "lignees:" + row.id + "@" + hash(row.name + row.facts),
      row.facts,
      row.normalized + "|",
    );
    db.prepare("delete from locked_people where id=?").run(row.id);
  }
  // Keep the date columns of every local card in step with its facts
  // (cards brought back from the lock, older choices of the best date).
  for (const row of db
    .prepare(
      "select id,normalized,birth,death,facts from people where id like 'L%'",
    )
    .all()) {
    const facts = JSON.parse(row.facts);
    const birth = best(facts, "birth") ?? null,
      death = best(facts, "death") ?? null;
    if (birth !== row.birth || death !== row.death)
      db.prepare(
        "update people set birth=?,death=?,fingerprint=? where id=?",
      ).run(
        birth,
        death,
        row.normalized + "|" + (birth || death || ""),
        row.id,
      );
  }
  settle(db);
}
// Strongest level among the local proofs of a link (Wikidata claims carry none).
const levelOf = (list) =>
  list
    .map((e) => CONFIDENCE.indexOf(e.confidence))
    .filter((i) => i >= 0)
    .sort((x, y) => x - y)
    .map((i) => CONFIDENCE[i])[0];
// Two documents may prove the same relation. Every citation is kept and the
// level only goes up: a new proof is never dropped because the link exists.
export function mergeEvidence(stored, entries) {
  const list = JSON.parse(stored || "[]");
  const before = JSON.stringify(list);
  const from = levelOf(list);
  for (const e of entries) {
    const old = list.find((x) => x.source === e.source);
    if (!old) {
      list.push(e);
      continue;
    }
    const seen = new Set((old.citations ?? []).map((c) => JSON.stringify(c)));
    for (const c of e.citations ?? [])
      if (!seen.has(JSON.stringify(c))) {
        seen.add(JSON.stringify(c));
        (old.citations ??= []).push(c);
      }
    const rank = (c) => {
      const i = CONFIDENCE.indexOf(c);
      return i < 0 ? CONFIDENCE.length : i;
    };
    if (e.confidence && rank(e.confidence) < rank(old.confidence))
      old.confidence = e.confidence;
    if (!old.date && e.date) old.date = e.date;
  }
  const to = levelOf(list);
  const evidence = JSON.stringify(list);
  return {
    evidence,
    changed: evidence !== before,
    raised: from && to && from !== to ? { from, to } : null,
  };
}
// A pending local link becomes a relation once both cards exist.
export function settle(db) {
  for (const e of db
    .prepare(
      "select e.* from edges e join people x on x.id=e.a join people y on y.id=e.b where e.source like 'lignees:%'",
    )
    .all()) {
    const prior = db
      .prepare("select evidence from links where a=? and b=? and kind=?")
      .get(e.a, e.b, e.kind);
    if (prior) {
      const m = mergeEvidence(prior.evidence, [JSON.parse(e.evidence)]);
      if (m.changed)
        db.prepare(
          "update links set role=coalesce(role,?),evidence=? where a=? and b=? and kind=?",
        ).run(e.role, m.evidence, e.a, e.b, e.kind);
    } else
      db.prepare("insert into links values(?,?,?,?,?,json_array(json(?)))").run(
        e.a,
        e.b,
        e.kind,
        e.role,
        e.source,
        e.evidence,
      );
    db.prepare("delete from edges where source=?").run(e.source);
  }
}

// Withdraw every citation carrying this link (a wrong or private page):
// from facts, link evidence and the local source register. A fact left
// without any citation is removed; revisions and proofs follow.
export function withdrawLink(
  db,
  url,
  { apply = false, now = Date.now(), only } = {},
) {
  if (!/^https:\/\/\S+$/.test(url)) throw Error("Lien HTTPS attendu");
  if (only !== undefined && !localId.test(only))
    throw Error("Identifiant de fiche attendu, par exemple L0123456789ab");
  initLocal(db);
  const report = { people: 0, links: 0, sources: 0, applied: apply };
  const bad = (c) => c?.url === url;
  db.exec("begin immediate");
  try {
    for (const p of db
      .prepare(
        "select id,name,facts from people where id like 'L%' and instr(facts,?) and (? is null or id=?)",
      )
      .all(url, only ?? null, only ?? null)) {
      const facts = [];
      for (const f of JSON.parse(p.facts)) {
        const citations = (f.citations ?? []).filter((c) => !bad(c));
        if (f.citations?.length && !citations.length) continue;
        facts.push({ ...f, citations });
      }
      const facts$ = JSON.stringify(facts);
      const source = "lignees:" + p.id + "@" + hash(p.name + facts$);
      const basis = localBasis(facts, new Date(now));
      db.prepare("update people set facts=?,source=? where id=?").run(
        facts$,
        source,
        p.id,
      );
      db.prepare("delete from visibility_proofs where id=?").run(p.id);
      if (basis) {
        db.prepare(
          "insert into visibility_proofs(id,source,basis) values(?,?,?)",
        ).run(p.id, source, basis);
        db.prepare("delete from protected_people where id=?").run(p.id);
      } else
        db.prepare(
          "insert or replace into protected_people(id,source) values(?,?)",
        ).run(p.id, source);
      db.prepare("insert into changes(id) values(?)").run(p.id);
      report.people++;
    }
    for (const table of ["links", "edges"])
      for (const l of db
        .prepare(
          `select rowid,evidence from ${table} where instr(evidence,?) and (? is null or a=? or b=?)`,
        )
        .all(url, only ?? null, only ?? null, only ?? null)) {
        const raw = JSON.parse(l.evidence);
        const list = (Array.isArray(raw) ? raw : [raw]).map((e) => ({
          ...e,
          citations: (e.citations ?? []).filter((c) => !bad(c)),
        }));
        db.prepare(`update ${table} set evidence=? where rowid=?`).run(
          JSON.stringify(Array.isArray(raw) ? list : list[0]),
          l.rowid,
        );
        report.links++;
      }
    // Withdrawn for one card only: the source stays true for the others.
    if (only === undefined)
      report.sources = Number(
        db.prepare("delete from local_sources where instr(data,?)").run(url)
          .changes,
      );
    db.exec(apply ? "commit" : "rollback");
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
  return report;
}

// Merge two local cards of the same person, only on the owner's decision
// (never automatically). The kept card receives the facts, the relations
// and an alias for the removed identifier.
// Lower the confidence of one fact, for instance a birth date read in a
// marriage record when the birth record itself gives another day. Both
// stay on the card; the date columns follow the strongest one.
export function demoteFact(
  db,
  id,
  kind,
  date,
  confidence = "probable",
  { apply = false, now = Date.now() } = {},
) {
  if (!localId.test(id)) throw Error("Identifiant local attendu");
  if (!CONFIDENCE.includes(confidence))
    throw Error("Confiance attendue : " + CONFIDENCE.join(", "));
  initLocal(db);
  db.exec("begin immediate");
  try {
    const p = db.prepare("select name,facts from people where id=?").get(id);
    if (!p) throw Error("Fiche introuvable");
    let changed = 0;
    const facts = JSON.parse(p.facts).map((f) => {
      if (f.kind !== kind || f.date !== date) return f;
      changed++;
      return { ...f, confidence };
    });
    if (!changed) throw Error("Fait introuvable · " + kind + " " + date);
    const facts$ = JSON.stringify(facts);
    const source = "lignees:" + id + "@" + hash(p.name + facts$);
    const birth = best(facts, "birth") ?? null,
      death = best(facts, "death") ?? null;
    const normalized = normalize(p.name);
    db.prepare(
      "update people set facts=?,source=?,birth=?,death=?,fingerprint=? where id=?",
    ).run(
      facts$,
      source,
      birth,
      death,
      normalized + "|" + (birth || death || ""),
      id,
    );
    db.prepare("delete from visibility_proofs where id=?").run(id);
    const basis = localBasis(facts, new Date(now));
    if (basis) {
      db.prepare(
        "insert into visibility_proofs(id,source,basis) values(?,?,?)",
      ).run(id, source, basis);
      db.prepare("delete from protected_people where id=?").run(id);
    } else
      db.prepare(
        "insert or replace into protected_people(id,source) values(?,?)",
      ).run(id, source);
    db.prepare("insert into changes(id) values(?)").run(id);
    db.prepare("insert into local_log(agent,id,action) values(?,?,?)").run(
      "proprietaire",
      id,
      kind + " " + date + " → " + confidence,
    );
    db.exec(apply ? "commit" : "rollback");
    return { changed, birth, death, applied: apply };
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
// Remove one relation on the owner's decision, for instance a parent taken
// from an online tree when a record names another father. A relation that
// rests on a record (primary source) is kept unless force is given.
export function removeRelation(
  db,
  a,
  b,
  kind,
  { apply = false, force = false } = {},
) {
  if (!localId.test(a) || !localId.test(b))
    throw Error("Identifiants locaux attendus");
  if (!["parent", "spouse", "divorce", "sibling"].includes(kind))
    throw Error("Lien attendu : parent, spouse, divorce ou sibling");
  if (kind !== "parent") [a, b] = [a, b].sort();
  initLocal(db);
  db.exec("begin immediate");
  try {
    const row = db
      .prepare("select role,evidence from links where a=? and b=? and kind=?")
      .get(a, b, kind);
    if (!row) throw Error("Lien introuvable · " + a + " " + kind + " " + b);
    const raw = JSON.parse(row.evidence);
    const primary = (Array.isArray(raw) ? raw : [raw]).some((e) =>
      (e.citations ?? []).some((c) => c.level === "primaire"),
    );
    if (primary && !force)
      throw Error("Lien appuyé sur un acte : ajouter --force pour le retirer");
    db.prepare("delete from links where a=? and b=? and kind=?").run(
      a,
      b,
      kind,
    );
    for (const id of [a, b])
      db.prepare("insert into changes(id) values(?)").run(id);
    db.prepare("insert into local_log(agent,id,action) values(?,?,?)").run(
      "proprietaire",
      a,
      "lien retiré · " + kind + " " + b,
    );
    db.exec(apply ? "commit" : "rollback");
    return { removed: 1, role: row.role, primary, applied: apply };
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
// Correct the name of a card (a misread surname). The former reading stays
// on the card as « Autre graphie ».
export function renameCard(db, id, name, { apply = false } = {}) {
  if (!localId.test(id)) throw Error("Identifiant local attendu");
  const clean = text(name, 160, "nom");
  if (!clean) throw Error("Nom requis");
  db.exec("begin immediate");
  try {
    const p = db
      .prepare("select name,birth,death,facts from people where id=?")
      .get(id);
    if (!p) throw Error("Fiche introuvable");
    const facts = JSON.parse(p.facts);
    const alias = {
      kind: "alias",
      label: KINDS.alias,
      rank: "normal",
      confidence: "probable",
      citations: [],
      value: p.name,
    };
    alias.source = "lignees:" + id + "#" + hash(key(alias));
    if (!facts.some((f) => key(f) === key(alias))) facts.push(alias);
    const facts$ = JSON.stringify(facts);
    const source = "lignees:" + id + "@" + hash(clean + facts$);
    const normalized = normalize(clean);
    db.prepare(
      "update people set name=?,normalized=?,fingerprint=?,facts=?,source=? where id=?",
    ).run(
      clean,
      normalized,
      normalized + "|" + (p.birth || p.death || ""),
      facts$,
      source,
      id,
    );
    db.prepare("update visibility_proofs set source=? where id=?").run(
      source,
      id,
    );
    db.prepare("update protected_people set source=? where id=?").run(
      source,
      id,
    );
    db.prepare("insert into changes(id) values(?)").run(id);
    db.exec(apply ? "commit" : "rollback");
    return { from: p.name, to: clean, applied: apply };
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
export function mergeCards(
  db,
  keep,
  drop,
  { apply = false, now = Date.now() } = {},
) {
  if (!localId.test(keep) || !localId.test(drop) || keep === drop)
    throw Error("Deux identifiants locaux différents attendus");
  initLocal(db);
  const report = { facts: 0, links: 0, applied: apply };
  db.exec("begin immediate");
  try {
    const a = db.prepare("select name,facts from people where id=?").get(keep);
    const b = db.prepare("select facts from people where id=?").get(drop);
    if (!a || !b) throw Error("Fiche introuvable");
    const merged = JSON.parse(a.facts);
    const seen = new Set(merged.map(key));
    for (const f of JSON.parse(b.facts))
      if (!seen.has(key(f))) {
        seen.add(key(f));
        merged.push({ ...f, source: "lignees:" + keep + "#" + hash(key(f)) });
        report.facts++;
      }
    for (const table of ["links", "edges"])
      for (const l of db
        .prepare(`select rowid,* from ${table} where a=? or b=?`)
        .all(drop, drop)) {
        let x = l.a === drop ? keep : l.a,
          y = l.b === drop ? keep : l.b;
        if (x === y) {
          db.prepare(`delete from ${table} where rowid=?`).run(l.rowid);
          continue;
        }
        if (l.kind !== "parent" && x > y) [x, y] = [y, x];
        const exists =
          table === "links" &&
          db
            .prepare("select 1 from links where a=? and b=? and kind=?")
            .get(x, y, l.kind);
        if (exists) {
          // Keep the dropped card's proofs on the surviving link.
          const kept = db
            .prepare("select evidence from links where a=? and b=? and kind=?")
            .get(x, y, l.kind);
          const m = mergeEvidence(kept.evidence, JSON.parse(l.evidence));
          if (m.changed)
            db.prepare(
              "update links set evidence=? where a=? and b=? and kind=?",
            ).run(m.evidence, x, y, l.kind);
          db.prepare(`delete from ${table} where rowid=?`).run(l.rowid);
        } else
          db.prepare(`update ${table} set a=?,b=? where rowid=?`).run(
            x,
            y,
            l.rowid,
          );
        report.links++;
      }
    const facts$ = JSON.stringify(merged);
    const source = "lignees:" + keep + "@" + hash(a.name + facts$);
    const birth = best(merged, "birth") ?? null,
      death = best(merged, "death") ?? null;
    const normalized = normalize(a.name);
    db.prepare(
      "update people set facts=?,source=?,birth=?,death=?,fingerprint=? where id=?",
    ).run(
      facts$,
      source,
      birth,
      death,
      normalized + "|" + (birth || death || ""),
      keep,
    );
    for (const t of ["visibility_proofs", "protected_people", "review"])
      db.prepare(`delete from ${t} where id in (?,?)`).run(keep, drop);
    db.prepare("delete from people where id=?").run(drop);
    db.prepare("insert or replace into aliases(alias,id) values(?,?)").run(
      drop,
      keep,
    );
    const basis = localBasis(merged, new Date(now));
    if (basis)
      db.prepare(
        "insert into visibility_proofs(id,source,basis) values(?,?,?)",
      ).run(keep, source, basis);
    else
      db.prepare("insert into protected_people(id,source) values(?,?)").run(
        keep,
        source,
      );
    db.prepare("insert into changes(id) values(?)").run(keep);
    db.prepare("insert into local_log(agent,id,action) values(?,?,?)").run(
      "proprietaire",
      keep,
      "fusion de " + drop,
    );
    db.exec(apply ? "commit" : "rollback");
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
  return report;
}
// Earlier migrations kept a link on testimonies. List them, so each one
// can be withdrawn with withdrawLink.
export function testimonyLinks(db) {
  const urls = new Set();
  const scan = (text) => {
    for (const c of JSON.parse(text).flatMap((x) => x.citations ?? []))
      if (["temoignage", "photo"].includes(c.type) && c.url) urls.add(c.url);
  };
  for (const p of db
    .prepare("select facts from people where id like 'L%'")
    .iterate())
    scan(p.facts);
  for (const table of ["links", "edges"])
    for (const l of db
      .prepare(`select evidence from ${table} where source like 'lignees:%'`)
      .iterate()) {
      const raw = JSON.parse(l.evidence);
      scan(JSON.stringify(Array.isArray(raw) ? raw : [raw]));
    }
  return [...urls];
}

// The owner's own card: the reader opens the tree there, on this computer only.
// Never copied to a public edition (publish.mjs rebuilds its meta table).
export function setOwnerCard(db, id, { apply = false } = {}) {
  const row = db.prepare("select id,name from people where id=?").get(id);
  if (!row) throw Error("Fiche introuvable : " + id);
  if (apply)
    db.prepare(
      "insert into meta(key,value) values('owner_card',?) on conflict(key) do update set value=excluded.value",
    ).run(id);
  return (
    (apply ? "Fiche d'accueil" : "Contrôle sans écriture") +
    ` · ${row.name} (${id})`
  );
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--ma-fiche"
) {
  const [, , file, , id, flag] = process.argv;
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000");
    console.log(setOwnerCard(db, id, { apply: flag === "--apply" }));
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--renommer"
) {
  const [, , file, , id, name, flag] = process.argv;
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    console.log(renameCard(db, id, name, { apply: flag === "--apply" }));
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--retrograder-fait"
) {
  const [, , file, , id, kind, date, ...rest] = process.argv;
  const level = rest.find((x) => CONFIDENCE.includes(x)) ?? "probable";
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    console.log(
      demoteFact(db, id, kind, date, level, {
        apply: rest.includes("--apply"),
      }),
    );
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--mission"
) {
  // node live/deceased.mjs BASE --mission ID [--nom "Agent Magaud"]
  //   [--filiation "…"] [--action "…"] [--agents agent:a,agent:b] [--apply]
  const [, , file, , id, ...rest] = process.argv;
  const opt = (k) => {
    const i = rest.indexOf(k);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    db.exec("begin immediate");
    const m = setMission(
      db,
      {
        id,
        label: opt("--nom"),
        filiation: opt("--filiation"),
        action: opt("--action"),
      },
      (opt("--agents") ?? "").split(",").filter(Boolean),
    );
    db.exec(rest.includes("--apply") ? "commit" : "rollback");
    console.log(
      (rest.includes("--apply") ? "Écrit" : "Contrôle sans écriture") +
        " · " +
        JSON.stringify(m),
    );
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--fusionner"
) {
  const [, , file, , keep, drop, flag] = process.argv;
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    console.log(mergeCards(db, keep, drop, { apply: flag === "--apply" }));
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--liens-temoignages"
) {
  const db = new DatabaseSync(process.argv[2], { readOnly: true });
  try {
    for (const url of testimonyLinks(db)) console.log(url);
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--liens-a-relever"
) {
  // Links an earlier version left at a lower level although a lot proved
  // them: each lot is replayed without writing, and the links it would
  // raise are listed. Re-apply the lot with --apply to raise them.
  const [, , file, , ...lots] = process.argv;
  if (!lots.length)
    throw Error("node live/deceased.mjs BASE --liens-a-relever LOT.json…");
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    for (const f of lots) {
      const r = importLot(db, JSON.parse(readFileSync(f, "utf8")));
      console.log(`${f} · ${r.raised.length} liens à relever`);
      for (const l of r.raised)
        console.log(`  ${l.a} ${l.kind} ${l.b} : ${l.from} → ${l.to}`);
    }
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--retirer-relation"
) {
  // node live/deceased.mjs BASE --retirer-relation A B parent|spouse|… [--force] [--apply]
  const [, , file, , a, b, kind, ...rest] = process.argv;
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    console.log(
      removeRelation(db, a, b, kind, {
        apply: rest.includes("--apply"),
        force: rest.includes("--force"),
      }),
    );
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  process.argv[3] === "--retirer-lien"
) {
  const [, , file, , url, ...rest] = process.argv;
  const at = rest.indexOf("--fiche");
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    console.log(
      withdrawLink(db, url, {
        apply: rest.includes("--apply"),
        only: at >= 0 ? rest[at + 1] : undefined,
      }),
    );
  } finally {
    db.close();
  }
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [, , file, lotFile, flag] = process.argv;
  if (!file || !existsSync(file) || !lotFile || (flag && flag !== "--apply"))
    throw Error("node live/deceased.mjs BASE_LOCALE LOT.json [--apply]");
  const db = new DatabaseSync(file);
  try {
    db.exec("pragma busy_timeout=10000;pragma foreign_keys=on");
    const lot = JSON.parse(readFileSync(lotFile, "utf8"));
    const r = importLot(db, lot, { apply: flag === "--apply" });
    console.log(
      (r.applied ? "Écrit" : "Contrôle sans écriture") +
        (r.mission ? ` · mission ${r.mission}` : "") +
        ` · ${r.public.length} publiques · ${r.locked.length} sous cadenas · ${r.enriched.length} enrichies · ${r.existing.length} déjà dans Wikidata · ${r.links} liens · ${r.lockedLinks} liens en attente`,
    );
    for (const d of r.review)
      console.log(
        `Doublon possible · ${d.name} (${d.id}) ~ ${d.candidates.join(", ")}`,
      );
    for (const w of r.warnings ?? [])
      console.log(`Parents en trop · ${w.child} a ${w.parents} parents`);
    for (const l of r.raised)
      console.log(
        `Lien relevé · ${l.a} ${l.kind} ${l.b} : ${l.from} → ${l.to}`,
      );
  } finally {
    db.close();
  }
}
