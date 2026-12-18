import { gzipSync } from "node:zlib";
import { localAccounts } from "./accounts.mjs";
import { homedir } from "node:os";
import { visibilityTotals } from "./eligibility.mjs";
import { identityDetails, tradition } from "./identity.mjs";
import { branchPicks, branchRows } from "./branches.mjs";
import {
  quality,
  dateIssues,
  support,
  familyIndex,
  sourceNotes,
  qualify,
  annotateFamily,
  gndRelative,
  matchesGndRole,
  compareGndFamily,
} from "./quality.mjs";
import { createHash, randomUUID } from "node:crypto";
import { frenchName, frenchText, needsFrench } from "./french.mjs";
import { latin } from "./translit.mjs";
import { metrics, contributors, treeSummary } from "./metrics.mjs";
import {
  consistentDate,
  dateIndex,
  dateNote,
  dateNotes,
  sharedPeriod,
  normalizeComparisons,
  calendarReview,
} from "./date.mjs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFile, stat } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";
import { compile } from "../scripts/compile.mjs";
import { makeGraph } from "../engine/graph.mjs";
import { missionOf } from "./deceased.mjs";

async function world() {
  const data = JSON.parse(
    await readFile(
      new URL(
        "../node_modules/world-atlas/countries-50m.json",
        import.meta.url,
      ),
    ),
  );
  const round = (_, x) =>
    typeof x === "number" ? Math.round(x * 100) / 100 : x;
  // Un tableau d’anneaux par pays : la fiche colore les pays où la personne a vécu.
  const countries = feature(data, data.objects.countries).features.map(
    ({ geometry: { coordinates: c, type } }) =>
      type === "Polygon" ? c : c.flat(),
  );
  return [
    JSON.stringify(countries.flat(), round),
    JSON.stringify(countries, round),
  ];
}

const fields = "id,name,birth,death,description";
const edges = 'a as "from",b as "to",kind,role,source';
const isStatement = (url) =>
  typeof url === "string" &&
  /^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=\d+#[qQ]\d+\$[\w-]+$/.test(
    url,
  );
const opposite = (e, id) => (e.from === id ? e.to : e.from);
const places = ["birthPlace", "deathPlace", "residence", "burial", "workPlace"];
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function discovery(db, id) {
  const center = db
    .prepare("select id,name,source from people where id=?")
    .get(id);
  if (!center) return null;
  const nodes = new Map();
  function add(a, b, property, source, first = false) {
    const key = a + "-" + b;
    if (!nodes.has(key))
      nodes.set(key, { a, b, first, properties: [], source });
    const n = nodes.get(key);
    if (property && !n.properties.includes(property))
      n.properties.push(property);
  }
  for (const r of db
    .prepare("select origin,id from queue where origin=? or id=?")
    .all(id, id))
    if (r.origin && r.origin !== r.id) add(r.origin, r.id, null, null, true);
  for (const r of db
    .prepare(
      "select a,b,source,evidence from edges where a=? or b=? union all select a,b,source,evidence from links where a=? or b=?",
    )
    .all(id, id, id, id)) {
    for (const { property, source } of [JSON.parse(r.evidence)].flat()) {
      const from = (source || r.source)
        .split("#")[1]
        ?.split("$")[0]
        ?.toUpperCase();
      if (from === r.a || from === r.b)
        add(from, from === r.a ? r.b : r.a, property, source);
    }
  }
  const lookup = db.prepare("select name,source from people where id=?");
  const result = { center, incoming: [], outgoing: [] };
  for (const n of nodes.values()) {
    const incoming = n.b === id,
      other = incoming ? n.a : n.b;
    const person = lookup.get(other);
    if (!person) continue;
    result[incoming ? "incoming" : "outgoing"].push({
      ...n,
      id: other,
      name: person.name,
      source: n.source || (incoming ? person.source : center.source),
    });
  }
  return result;
}

function reader(db, wasm, addresses, module) {
  function location(target, label) {
    const data = addresses[target] || {};
    const parts = [label, data.region, data.country]
      .filter(Boolean)
      .map((part) => frenchText(latin(part)));
    return [...new Set(parts)].join(", ");
  }
  function priority(f) {
    const data = addresses[f.target] || {};
    return (
      (f.rank === "deprecated" ? -100 : f.rank === "preferred" ? 10 : 0) +
      (data.address ? 2 : 0) +
      (data.region ? 1 : 0)
    );
  }
  // Choose the statement before looking up coordinates. A map pin cannot
  // substitute a competing location simply because it has a geocode.
  function principalPlace(facts, kind) {
    let primary,
      multiple = false;
    for (const f of facts) {
      if (f.kind !== kind || f.rank === "deprecated") continue;
      if (
        primary &&
        (primary.target || primary.value) !== (f.target || f.value)
      )
        multiple = true;
      if (!primary || priority(f) > priority(primary)) primary = f;
    }
    if (primary && multiple) primary.multiple = true;
    return primary;
  }
  function located(place) {
    return (
      Number.isFinite(place?.lat) &&
      Math.abs(place.lat) <= 90 &&
      Number.isFinite(place?.lon) &&
      Math.abs(place.lon) <= 180
    );
  }
  const cache = new Map();
  function sql(query) {
    if (!cache.has(query)) cache.set(query, db.prepare(query));
    return cache.get(query);
  }
  const notes = dateIndex(db);
  function treeCard(row) {
    resolveDates(row);
    delete row.description;
    return row;
  }
  function resolveDates(row, parsed) {
    const warning = tradition(row?.description);
    if (warning) row.tradition = warning;
    notes.apply(row);
    if (!row || (row.birth && row.death)) return row;
    const facts = parsed
      ? parsed
      : JSON.parse(
          row.facts ??
            sql("SELECT facts FROM people WHERE id=?").get(row.id).facts,
        );
    for (const kind of ["birth", "death"]) {
      row[kind] ??= consistentDate(
        facts
          .filter(
            (f) =>
              f.kind === kind &&
              f.rank !== "deprecated" &&
              f.time?.precision >= 9,
          )
          .map((f) => f.date),
      );
    }
    return row;
  }
  const person = (id) =>
    resolveDates(sql("SELECT " + fields + " FROM people WHERE id=?").get(id));
  let checks,
    checkedRevision,
    cycleChange = 0;
  function lineage() {
    const rev = revision();
    if (checkedRevision !== rev) {
      const updated = familyIndex(db);
      if (
        checks &&
        (checks.cycles.size !== updated.cycles.size ||
          [...checks.cycles].some((key) => !updated.cycles.has(key)))
      )
        cycleChange = rev;
      checks = updated;
      checkedRevision = rev;
    }
    return checks;
  }
  let summaryFor, summary;
  function treeStats() {
    const current = lineage();
    if (current !== summaryFor) {
      summary = treeSummary(db, current);
      for (const row of summary.reviews) {
        const ids = [row.from, row.to];
        if (row.kind !== "parent") ids.sort();
        row.key = createHash("sha256")
          .update(JSON.stringify([row.kind, ...ids]))
          .digest("hex");
        row.partition = parseInt(row.key[0], 16);
      }
      summaryFor = current;
    }
    return summary;
  }
  function reviewCard(id) {
    const row = sql("select id,name from people where id=?").get(id);
    return { id, name: frenchName(row.name) };
  }
  // Only inspect the two cards on each visible row. Never send raw facts.
  function reviewMentions(link) {
    const { from, to } = link;
    const rows = sql(
      "select id,facts from people where id in (?,?)" +
        (supportsLocks
          ? " and not exists(select 1 from protected_people where id=people.id) and not exists(select 1 from review where id=people.id and reason='identity')"
          : ""),
    ).all(from, to);
    if (rows.length !== 2) return [];
    const facts = new Map(rows.map((r) => [r.id, JSON.parse(r.facts)]));
    function code(id) {
      const ids = new Set(
        facts
          .get(id)
          .filter((f) => f.kind === "gnd" && f.rank !== "deprecated")
          .map((f) => f.value),
      );
      return ids.size === 1 ? [...ids][0] : null;
    }
    const result = [];
    for (const [id, other] of [
      [from, to],
      [to, from],
    ]) {
      const own = code(id),
        target = code(other);
      if (
        !own ||
        !target ||
        own === target ||
        ![own, target].every((n) => /^[0-9]{3,14}-?[0-9X]$/.test(n))
      )
        continue;
      for (const f of facts.get(id)) {
        if (
          f.rank === "deprecated" ||
          gndRelative(f) !== other ||
          f.value !== other + " (GND " + target + ")" ||
          f.source !== "https://lobid.org/gnd/" + own + ".json" ||
          !matchesGndRole(link, id, f.property)
        )
          continue;
        result.push({
          id,
          source: f.source,
          property: f.property,
          captured: /^\d{4}-\d{2}-\d{2}$/.test(f.captured)
            ? f.captured
            : undefined,
        });
        break;
      }
    }
    return result;
  }
  function reviewPage(q) {
    const partition = q.has("partition") ? Number(q.get("partition")) : null;
    const start = Number(q.get("offset") ?? 0);
    if (
      (partition !== null &&
        (!Number.isInteger(partition) || partition < 0 || partition > 15)) ||
      !Number.isSafeInteger(start) ||
      start < 0
    )
      return null;
    const all = treeStats().reviews;
    const selected =
      partition === null ? all : all.filter((r) => r.partition === partition);
    const rows = selected.slice(start, start + 10).map((r) => {
      const edge = sql(
        "select source,evidence from links where a=? and b=? and kind=?",
      ).get(r.from, r.to, r.kind);
      const proofs = JSON.parse(edge.evidence || "[]");
      const urls = [
        ...new Set(
          [edge.source, ...proofs.map((v) => v.source)].filter(isStatement),
        ),
      ];
      const notes = sourceNotes(urls, proofs, r.kind);
      return {
        ...r,
        from: reviewCard(r.from),
        to: reviewCard(r.to),
        mentions: reviewMentions(r),
        statements: urls.map((source, i) => ({
          source,
          note: notes?.[i] || undefined,
        })),
      };
    });
    return {
      revision: revision(),
      partition,
      total: selected.length,
      rows,
      nextOffset:
        start + rows.length < selected.length ? start + rows.length : null,
    };
  }
  // Keyset pagination bounds the work even for sparse partitions. Scan IDs
  // first so we never parse unrelated biographies or hold a second index.
  function dateReviews(q) {
    const after = q.get("after") ?? "";
    const partition = q.has("partition") ? Number(q.get("partition")) : null;
    if (
      (after && !/^[a-zA-Z0-9_-]{1,80}$/.test(after)) ||
      (partition !== null &&
        (!Number.isInteger(partition) || partition < 0 || partition > 15))
    )
      return null;
    const scanLimit = partition === null ? 128 : 2048;
    const ids = sql(
      `select id from people p where id>? and not exists(select 1 from protected_people h where h.id=p.id) and not exists(select 1 from review r where r.id=p.id and reason='identity') order by id limit ?`,
    ).all(after, scanLimit + 1);
    const get = sql("select name,birth,death,facts from people where id=?");
    const rows = [];
    let nextAfter = null;
    let examined = 0;
    for (let i = 0; i < Math.min(scanLimit, ids.length); i++) {
      const { id } = ids[i];
      nextAfter = i + 1 < ids.length ? id : null;
      const key = createHash("sha256")
        .update("dates/" + id)
        .digest("hex");
      const part = parseInt(key[0], 16);
      if (partition !== null && partition !== part) continue;
      examined++;
      const p = get.get(id);
      const facts = JSON.parse(p.facts).filter((f) => f.rank !== "deprecated");
      Object.assign(p, dateNotes(facts, p));
      normalizeComparisons(facts, p);
      calendarReview(facts, p);
      const events = [];
      for (const kind of ["birth", "death"]) {
        const issues = dateIssues(facts, kind);
        if (!issues.length) continue;
        const label = kind === "birth" ? "naissance" : "décès";
        const candidates = facts.filter(
          (f) =>
            (f.kind === kind ||
              (f.kind === "archive" &&
                f.label?.includes(" · " + label + " · "))) &&
            typeof f.date === "string" &&
            /^-?\d{4,6}(-\d\d){0,2}$/.test(f.date),
        );
        const statements = candidates.slice(0, 20).map((f) => {
          const source =
            typeof f.source === "string" &&
            (isStatement(f.source) ||
              /^https:\/\/(lobid\.org\/gnd\/[0-9X-]+\.json|data\.bnf\.fr\/ark:\/12148\/cb[0-9]{8}[0-9bcdfghjkmnpqrstvwxz])$/.test(
                f.source,
              ))
              ? f.source
              : undefined;
          const calendar = f.time?.calendarmodel;
          return {
            date: f.date,
            precision: Number.isInteger(f.time?.precision)
              ? f.time.precision
              : undefined,
            calendar: calendar?.endsWith("/Q1985786")
              ? "julien"
              : calendar?.endsWith("/Q1985727")
                ? "grégorien"
                : undefined,
            note:
              dateNote(f) ??
              (f.qualifiers?.P1480?.length ? "Date incertaine" : undefined),
            source,
            captured:
              typeof f.captured === "string" &&
              /^\d{4}-\d\d-\d\d$/.test(f.captured)
                ? f.captured
                : undefined,
          };
        });
        events.push({
          kind,
          issues,
          statements,
          truncated: candidates.length > statements.length,
        });
      }
      if (events.length)
        rows.push({
          id,
          key,
          partition: part,
          name: frenchName(p.name),
          events,
        });
      if (rows.length === 10 || examined === 128) break;
    }
    return { revision: revision(), partition, rows, nextAfter };
  }
  function drawable(links) {
    const current = lineage();
    return links.filter((l) => qualify(current, l));
  }
  const near = (id) =>
    drawable(
      sql("SELECT " + edges + " FROM links WHERE a=? OR b=?").all(id, id),
    );
  const revision = () =>
    sql("SELECT coalesce(max(seq),0) n FROM changes").get().n;
  const count = (query) => sql("SELECT count(*) n FROM " + query).get().n;
  const epoch = randomUUID();
  let progressVersion, progress;
  function orderedProgress(source) {
    if (!source) return;
    const stamp = sql("pragma data_version").get().data_version;
    if (progressVersion === stamp) return progress;
    const active = sql(
      "select root from walks where source=? and state='active' limit 1",
    ).get(source);
    const current =
      active &&
      sql(
        `select
        (select count(*) from visited where source=? and root=?) visits,
        (select count(distinct f.id) from frontier f where f.source=? and f.root=?
          and not exists(select 1 from visited v where v.source=f.source and v.id=f.id)) pending`,
      ).get(source, active.root, source, active.root);
    const hasRegistry = sql(
      "select 1 from sqlite_master where type='table' and name='visibility_proofs'",
    ).get();
    const { rootVisible, ...totals } = hasRegistry
      ? visibilityTotals(db, active?.root)
      : {};
    const root =
      rootVisible && sql("select name from people where id=?").get(active.root);
    progress = {
      ...current,
      ...(root ? { family: frenchName(root.name) } : {}),
      ...totals,
    };
    progressVersion = stamp;
    return progress;
  }
  function stats() {
    const meta = Object.fromEntries(
      sql("SELECT key,value FROM meta")
        .all()
        .map((row) => [row.key, row.value]),
    );
    const people = count("people");
    const unlocked = sql(
      "SELECT 1 FROM sqlite_master WHERE name='protected_people'",
    ).get()
      ? " AND NOT EXISTS(SELECT 1 FROM protected_people h WHERE h.id=p.id)"
      : "";
    // Research agents write through deceased.mjs, not through a Wikidata
    // lease: their recent writes are the activity of an agent-fed base.
    const hasLocalLog = sql(
      "SELECT 1 FROM sqlite_master WHERE name='local_log'",
    ).get();
    const writers = hasLocalLog
      ? sql(
          "SELECT count(DISTINCT agent) n FROM local_log WHERE seq>(SELECT coalesce(max(seq),0)-5000 FROM local_log) AND at>unixepoch()-900",
        ).get().n
      : 0;
    const leases = sql("SELECT 1 FROM sqlite_master WHERE name='leases'").get()
      ? count("leases WHERE expires>unixepoch()")
      : 0;
    let status =
      [
        "Exploration Wikidata",
        "Nouvelle tentative Wikidata",
        "Pause · mémoire",
        "Pause · processeur",
      ].includes(meta.status) &&
      sql("SELECT 1 FROM sqlite_master WHERE name='leases'").get() &&
      !sql(
        "SELECT 1 FROM leases WHERE source='wikidata' AND expires>unixepoch()",
      ).get()
        ? "Pause · collecte arrêtée"
        : meta.status || "En attente";
    // A stopped Wikidata walk is not a pause of the site when agents fill it.
    if (hasLocalLog && !leases && /^Pause ·/.test(status))
      status = writers ? "Ajouts des agents de recherche" : "En attente";
    return {
      people,
      progress: orderedProgress(meta.orderedSource),
      protectedCount: supportsLocks ? count("protected_people") : 0,
      links: count("links"),
      sources: people + count("labels") + Number(meta.extraSources || 0),
      duplicates: Number(meta.duplicates || 0),
      queue: count("queue WHERE state='pending'"),
      last:
        // A card written by a research agent is the newest arrival, even
        // while an ordered Wikidata walk is running.
        // A locked card (living person) is never announced, even to the
        // owner's spectator: the newest public card is shown instead.
        sql(
          "SELECT p.id,p.name FROM (SELECT seq,id FROM changes ORDER BY seq DESC LIMIT 200) c JOIN people p ON p.id=c.id WHERE p.id LIKE 'L%'" +
            unlocked +
            " AND (SELECT id FROM changes ORDER BY seq DESC LIMIT 1) LIKE 'L%' ORDER BY c.seq DESC LIMIT 1",
        ).get() ||
        (meta.orderedSource &&
          sql(
            "SELECT p.id,p.name FROM visited v JOIN people p ON p.id=v.id WHERE v.source=?" +
              unlocked +
              " ORDER BY v.rowid DESC LIMIT 1",
          ).get(meta.orderedSource)) ||
        (sql(
          "SELECT p.id,p.name FROM people p WHERE 1" +
            unlocked +
            " ORDER BY p.rowid DESC LIMIT 1",
        ).get() ??
          null),
      rate: count("people WHERE created>unixepoch()-60"),
      queueRevision: sql(
        "SELECT 1 FROM sqlite_master WHERE name='queue_events'",
      ).get()
        ? sql("SELECT max(seq) n FROM queue_events").get().n
        : 0,
      revision: revision(),
      epoch,
      status,
      target: Number(meta.target || 10000),
      // Active collection leases and research agents that wrote in the last
      // 15 minutes. No owner or source name leaves the server.
      agents: leases + writers,
    };
  }
  // Which agent follows which line of descent, what it did last, its last
  // lot and the people it proved. A card under a lock is counted, never named.
  function missions() {
    const has = (name) =>
      sql("SELECT 1 FROM sqlite_master WHERE name=?").get(name);
    if (!has("local_log")) return { missions: [] };
    const locked = has("protected_people")
      ? "EXISTS(SELECT 1 FROM protected_people h WHERE h.id=p.id)"
      : "0";
    const tied = new Map(
      has("local_agents")
        ? sql("SELECT agent,mission FROM local_agents")
            .all()
            .map((r) => [r.agent, r.mission])
        : [],
    );
    const info = new Map(
      has("local_missions")
        ? sql("SELECT * FROM local_missions")
            .all()
            .map((r) => [r.id, r])
        : [],
    );
    const byMission = new Map();
    for (const r of sql(
      "SELECT agent,max(seq) seq,max(at) at,count(*) n FROM local_log GROUP BY agent",
    ).all()) {
      const id = tied.get(r.agent) ?? missionOf(r.agent);
      if (!id) continue;
      const m = byMission.get(id) ?? { agents: [], seq: 0, at: 0, writes: 0 };
      m.agents.push(r.agent);
      if (r.seq > m.seq) [m.seq, m.at] = [r.seq, r.at];
      m.writes += r.n;
      byMission.set(id, m);
    }
    for (const id of info.keys())
      if (!byMission.has(id))
        byMission.set(id, { agents: [], seq: 0, at: 0, writes: 0 });
    const title = (id) => id.charAt(0).toUpperCase() + id.slice(1);
    const named = (r) =>
      r && {
        id: r.locked ? null : r.id,
        name: r.locked ? null : local({ name: r.name }).name,
        birth: r.locked ? null : r.birth,
        death: r.locked ? null : r.death,
      };
    const out = [];
    for (const [id, m] of byMission) {
      const meta = info.get(id) ?? {};
      const agents = JSON.stringify(m.agents);
      const last = m.seq
        ? sql(
            `SELECT l.action,l.at,p.id,p.name,p.birth,p.death,${locked} locked
             FROM local_log l LEFT JOIN people p ON p.id=l.id WHERE l.seq=?`,
          ).get(m.seq)
        : null;
      const lot = has("local_lots")
        ? sql(
            "SELECT at,action,summary FROM local_lots WHERE mission=? ORDER BY seq DESC LIMIT 1",
          ).get(id)
        : null;
      const lots = has("local_lots")
        ? sql("SELECT count(*) n FROM local_lots WHERE mission=?").get(id).n
        : 0;
      const proven = `FROM people p WHERE p.id IN (SELECT id FROM local_log WHERE agent IN (SELECT value FROM json_each(?))) AND p.facts LIKE '%"confidence":"proven"%'`;
      const counts = sql(
        `SELECT count(*) n, sum(${locked}) hidden ${proven}`,
      ).get(agents);
      const findings = sql(
        `SELECT p.id,p.name,p.birth,p.death,0 locked ${proven} AND NOT ${locked}
         ORDER BY (SELECT max(seq) FROM local_log WHERE id=p.id) DESC LIMIT 8`,
      ).all(agents);
      const cards = sql(
        "SELECT count(DISTINCT id) n FROM local_log WHERE agent IN (SELECT value FROM json_each(?))",
      ).get(agents).n;
      out.push({
        id,
        label: meta.label || "Agent " + title(id),
        filiation: meta.filiation || "Branche " + title(id),
        task: meta.action || null,
        active: m.at > Date.now() / 1000 - 900,
        at: m.at || null,
        last: last
          ? {
              action: last.action,
              at: last.at,
              person: last.id ? named(last) : null,
            }
          : null,
        lot: lot
          ? {
              at: lot.at,
              action: lot.action,
              ...JSON.parse(lot.summary),
            }
          : null,
        lots,
        cards,
        proven: counts.n,
        provenLocked: counts.hidden || 0,
        findings: findings.map(named),
      });
    }
    out.sort((a, b) => b.active - a.active || (b.at ?? 0) - (a.at ?? 0));
    return { missions: out };
  }
  function graph(id, depth, limit) {
    const seen = new Map(),
      links = [];
    if (person(id)) seen.set(id, 0);
    let truncated = false;
    for (const [key, d] of seen) {
      for (const edge of near(key)) {
        const other = opposite(edge, key);
        if (!seen.has(other)) {
          if (d >= depth || seen.size >= limit) {
            truncated = true;
            continue;
          }
          seen.set(other, d + 1);
        }
        if (edge.from === key) links.push(edge);
      }
    }
    return { people: Array.from(seen.keys(), person), links, truncated };
  }
  function detail(id) {
    const row = sql(
      "SELECT " + fields + ",source,facts FROM people WHERE id=?",
    ).get(id);
    if (!row) return null;
    row.originalName = row.name;
    row.descriptionFr = frenchText(row.description);
    let facts = JSON.parse(row.facts);
    if (supportsLocks) {
      const hidden = new Set(
        sql(
          "select id from protected_people union select id from review where reason='identity'",
        )
          .all()
          .map((r) => r.id),
      );
      facts = facts.filter((f) => !hidden.has(gndRelative(f)));
      for (const f of facts)
        if (f.qualifiers)
          for (const [prop, list] of Object.entries(f.qualifiers))
            if (list.some((v) => hidden.has(v?.id))) delete f.qualifiers[prop];
    }
    for (const f of facts) {
      if (!f.target) continue;
      const label = sql(
        "SELECT label,lat,lon,source FROM labels WHERE id=?",
      ).get(f.target);
      if (label) {
        f.value = label.label || f.value;
        if (
          [
            "office",
            "occupation",
            "country",
            "language",
            "religion",
            "cause",
            "education",
            "workPlace",
            "religion",
            "title",
          ].includes(f.kind)
        )
          f.valueFr = frenchText(f.value);
        f.labelSource = label.source;
        if (places.includes(f.kind))
          f.place = {
            ...label,
            label: location(f.target, label.label),
            address: addresses[f.target]?.address,
          };
      } else f.value = person(f.target)?.name || f.value;
    }
    identityDetails(row, facts);
    if (
      needsFrench(row.descriptionFr) &&
      !/^monarch of /i.test(row.descriptionFr)
    ) {
      const roles = facts
        .filter(
          (f) =>
            f.kind === "occupation" &&
            f.rank !== "deprecated" &&
            f.valueFr &&
            !needsFrench(f.valueFr) &&
            !/^Q\d+$/.test(f.valueFr),
        )
        .map((f) => f.valueFr);
      row.descriptionFr = [...new Set(roles)].slice(0, 2).join(" · ");
      row.noticeSource = true;
    }
    for (const kind of ["birthPlace", "deathPlace"]) {
      const primary = principalPlace(facts, kind);
      for (const f of facts) if (f.kind === kind) f.alternative = f !== primary;
    }
    const profile = {
      ...resolveDates(row, facts),
      facts,
      links: sql("SELECT " + edges + ",evidence FROM links WHERE a=? OR b=?")
        .all(id, id)
        .map(({ evidence, ...e }) => {
          const proofs = JSON.parse(evidence || "[]");
          const sources = [
            ...new Set([
              e.source,
              ...proofs.map((v) => v.source).filter(isStatement),
            ]),
          ];
          return {
            ...e,
            sources,
            sourceNotes: sourceNotes(sources, proofs, e.kind),
            other: person(opposite(e, id)),
          };
        }),
    };
    annotateFamily(profile, lineage());
    compareGndFamily(profile, lineage());
    normalizeComparisons(facts, profile);
    calendarReview(facts, profile);
    for (const f of facts) {
      f.support = support(f);
      f.dateNote = dateNote(f);
    }
    return { ...profile, quality: quality(profile) };
  }
  let index, version;
  function path(a, b) {
    if (!person(a) || !person(b))
      return { people: [], links: [], kinship: null };
    const rev = revision();
    if (version !== rev) {
      const pairs = sql('SELECT a as "from",b as "to",kind FROM links');
      const current = lineage();
      // Both passes share the request snapshot.
      index = makeGraph(
        wasm,
        sql("SELECT id FROM people").iterate(),
        {
          *[Symbol.iterator]() {
            for (const link of pairs.iterate())
              if (qualify(current, link)) yield link;
          },
        },
        module,
      );
      version = rev;
    }
    const ids = index.path(a, b);
    const kinship = index.kinship(a, b);
    return {
      people: ids.map(person),
      links: ids
        .slice(1)
        .map((id, i) => near(id).find((e) => opposite(e, id) === ids[i])),
      kinship,
      common: (kinship?.ancestors ?? [])
        .filter((id) => id !== a && id !== b)
        .map(person),
    };
  }
  let latestMap, mapVersion;
  function eventsFor(id, geographic) {
    const rev = revision();
    if (geographic && !id && rev === mapVersion) return latestMap;
    const rows = sql(
      "SELECT id,name,birth,death,facts FROM people" +
        (id ? " WHERE id=?" : geographic ? " ORDER BY rowid DESC" : ""),
    ).iterate(...(id ? [id] : []));
    const lookup = sql("SELECT label,lat,lon,source FROM labels WHERE id=?");
    const labels = new Map(),
      entries = [];
    for (const row of rows) {
      const facts = JSON.parse(row.facts);
      const { name, id: personId, birth, death } = resolveDates(row, facts);
      function add(kind, date, f, period) {
        let place = f?.place;
        if (f?.target) {
          if (!labels.has(f.target)) labels.set(f.target, lookup.get(f.target));
          place = labels.get(f.target);
        }
        if (geographic && (!f?.target || !located(place))) return;
        if (!geographic && !date && !period && !place?.label) return;
        const item = {
          id: personId,
          name,
          kind,
          date: date || null,
          label: place?.label ? location(f?.target, place.label) : "",
        };
        if (period) item.period = period;
        if (f?.multiple) item.multiple = true;
        if (geographic)
          Object.assign(item, {
            target: f.target,
            lat: place.lat,
            lon: place.lon,
            rank: f.rank ?? null,
            source: f.source ?? null,
            placeSource: place.source ?? null,
          });
        entries.push(item);
      }
      for (const [kind, date] of [
        ["birthPlace", birth],
        ["deathPlace", death],
      ]) {
        const f = principalPlace(facts, kind);
        const key = kind === "birthPlace" ? "birth" : "death";
        const period =
          !date && row[key + "Period"] ? sharedPeriod(facts, key) : undefined;
        add(kind, period ? null : date || f?.date, f, period);
      }
      for (const f of facts)
        if (
          (f.kind === "burial" ||
            f.kind === "residence" ||
            f.kind === "workPlace") &&
          f.rank !== "deprecated"
        )
          add(f.kind, f.date, f);
    }
    if (geographic && !id) {
      latestMap = entries;
      mapVersion = rev;
    }
    return entries;
  }
  const supportsLocks = !!sql(
    "select 1 from sqlite_master where type='table' and name='protected_people'",
  ).get();
  // Only public neighbours are considered here. This changes an anonymous
  // caption, never eligibility, traversal, or the contents of the card.
  const pendingIdentity = `exists(select 1 from review r where r.id=h.id and r.reason='identity')
    or exists(select 1 from edges ed
      join people ref on ref.id=case when ed.a=h.id then ed.b else ed.a end
      where (ed.a=h.id or ed.b=h.id) and ed.a<>ed.b
        and ed.kind in ('parent','spouse','divorce','sibling')
        and (ref.birth<'1700' or ref.death<'1800')
        and not exists(select 1 from protected_people other where other.id=ref.id))`;
  const tokens = new Map();
  function withLocks(data, catalog, partial = false) {
    if (!supportsLocks) return data;
    const people = catalog ? data : data.people;
    const visible = new Set(people.map((p) => p.id));
    const hidden = new Map();
    const pending = new Set();
    for (const { id, ambiguous } of sql(
      `select h.id,(${pendingIdentity}) ambiguous from protected_people h where h.id not in (select id from people)`,
    ).all()) {
      if (!tokens.has(id)) tokens.set(id, "lock-" + randomUUID());
      hidden.set(id, tokens.get(id));
      if (ambiguous) pending.add(tokens.get(id));
    }
    if (!hidden.size) return data;
    const isPublic = (id) =>
      visible.has(id) ||
      (partial && !!sql("SELECT 1 FROM people WHERE id=?").get(id));
    const linked = new Set(),
      seen = new Set();
    const edges = sql(
      "select a,b,kind from edges where a in (select id from protected_people) or b in (select id from protected_people)",
    ).all();
    for (const { a, b, kind } of edges) {
      if (a === b || !["parent", "sibling", "spouse", "divorce"].includes(kind))
        continue;
      const from = hidden.get(a) || (isPublic(a) ? a : null),
        to = hidden.get(b) || (isPublic(b) ? b : null);
      if (!from || !to) continue;
      const key =
        kind +
        "|" +
        (kind === "parent" ? [from, to] : [from, to].sort()).join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      linked.add(from);
      linked.add(to);
      if (!catalog) data.links.push({ from, to, kind });
    }
    if (catalog) for (const p of people) if (linked.has(p.id)) p.isolated = 0;
    const cards = Array.from(hidden.values(), (id) => ({
      id,
      masked: true,
      ...(pending.has(id)
        ? { name: "Identité à vérifier", pendingIdentity: true }
        : { name: "Fiche privée" }),
      isolated: !linked.has(id),
    }));
    cards.sort((a, b) => a.id.localeCompare(b.id));
    people.push(...cards);
    return data;
  }
  const displayNames = new Map();
  function local(row) {
    notes.apply(row);
    if (!row?.name) return row;
    if (row.description && !row.tradition) {
      const warning = tradition(row.description);
      if (warning) row.tradition = warning;
    }
    if (!displayNames.has(row.name)) {
      if (displayNames.size > 20000) displayNames.clear();
      displayNames.set(row.name, frenchName(row.name));
    }
    row.name = displayNames.get(row.name);
    return row;
  }
  // Serve a consistent graph and its events from the same SQLite snapshot.
  // Never send a removed or protected identifier, even as a deletion marker.
  function changesSince(q, rev) {
    const since = Number(q.get("since"));
    lineage();
    const valid =
      since >= cycleChange &&
      q.get("epoch") === epoch &&
      q.has("since") &&
      Number.isSafeInteger(since) &&
      since >= 0 &&
      since <= rev &&
      rev - since <= 512;
    const ids = valid
      ? sql(
          "SELECT DISTINCT id FROM changes WHERE seq>? ORDER BY seq LIMIT 129",
        )
          .all(since)
          .map((r) => r.id)
      : [];
    const json = JSON.stringify(ids);
    return { valid, ids, json };
  }
  function sync(q) {
    const rev = revision();
    notes.refresh(rev);
    const view = ["map", "history"].includes(q.get("view"))
      ? q.get("view")
      : "";
    const { valid, ids, json } = changesSince(q, rev);
    const people =
      valid && ids.length <= 128
        ? sql(
            "SELECT id,name,birth,death,description FROM people WHERE id IN (SELECT value FROM json_each(?)) ORDER BY rowid",
          )
            .all(json)
            .map(treeCard)
            .map(local)
        : [];
    const reset = !valid || people.length !== ids.length;
    const graph = reset
      ? api("/api/forest", new URLSearchParams({ masked: "1" }))
      : {
          people,
          links: sql(
            'SELECT a as "from",b as "to",kind,role FROM links WHERE a IN (SELECT value FROM json_each(?)) OR b IN (SELECT value FROM json_each(?)) ORDER BY rowid',
          ).all(json, json),
        };
    if (!reset) {
      graph.links = drawable(graph.links);
      withLocks(graph, false, true);
    }
    // Only anonymous, per-session tokens participate in the lock signature.
    const maskedEdge = (e) =>
      e.from.startsWith("lock-") || e.to.startsWith("lock-");
    const locks = createHash("sha256")
      .update(
        JSON.stringify([
          graph.people.filter((p) => p.masked),
          graph.links.filter(maskedEdge),
        ]),
      )
      .digest("base64url");
    const sameLocks = !reset && locks === q.get("locks");
    if (sameLocks) {
      graph.people = graph.people.filter((p) => !p.masked);
      graph.links = graph.links.filter((e) => !maskedEdge(e));
    }
    const fullEvents = !!view && (reset || q.get("previous") !== view);
    const events = !view
      ? undefined
      : fullEvents
        ? api("/api/" + view, new URLSearchParams())
        : ids.flatMap((id) => api("/api/" + view, new URLSearchParams({ id })));
    return {
      ...graph,
      epoch,
      revision: rev,
      reset,
      view,
      events,
      fullEvents,
      locks,
      sameLocks,
    };
  }
  function api(route, q) {
    if (route === "/api/sync") return sync(q);
    if (
      [
        "/api/forest",
        "/api/catalog",
        "/api/graph",
        "/api/person",
        "/api/path",
        "/api/map",
        "/api/search",
        "/api/history",
      ].includes(route)
    )
      notes.refresh(revision());
    const data = rawApi(route, q);
    if (
      q.get("masked") === "1" &&
      ["/api/catalog", "/api/forest"].includes(route)
    )
      withLocks(data, route === "/api/catalog");
    if (Array.isArray(data)) data.forEach(local);
    else if (data) {
      local(data);
      local(data.last);
      local(data.center);
      for (const rows of [
        data.people,
        data.incoming,
        data.outgoing,
        data.events,
        data.top,
      ])
        if (Array.isArray(rows)) rows.forEach(local);
      if (route === "/api/person") for (const e of data.links) local(e.other);
    }
    return data;
  }
  let aliases, aliasesRev;
  let picks, picksVersion;
  function rawApi(route, q) {
    const id = q.get("id");
    const bounded = (key, max, n) =>
      Math.max(1, Math.min(max, Number.parseInt(q.get(key), 10) || n));
    switch (route) {
      case "/api/network": {
        const rev = revision();
        const { valid, ids, json } = changesSince(q, rev);
        const current = lineage();
        let people =
          valid && ids.length <= 128
            ? sql(
                "select id,name from people where id in (select value from json_each(?)) order by rowid",
              ).all(json)
            : [];
        const reset = !valid || people.length !== ids.length;
        if (reset)
          people = sql("select id,name from people order by rowid").all();
        const mentions =
          "select q.origin,q.id,'mention' from queue q join people p on p.id=q.origin join people t on t.id=q.id where q.origin<>q.id";
        const links = reset
          ? sql("select a,b,kind from links union all " + mentions).all()
          : !ids.length
            ? []
            : sql(
                "with touched as (select value from json_each(?)) select a,b,kind from links where a in touched or b in touched union all " +
                  mentions +
                  " and (q.origin in touched or q.id in touched)",
              ).all(json);
        for (const row of links) {
          if (row.kind === "mention") continue;
          const link = { from: row.a, to: row.b, kind: row.kind };
          if (!qualify(current, link))
            row.review = link.doubt || "Boucle de filiation";
        }
        return { people, links, revision: rev, epoch, reset };
      }
      case "/api/web":
        return discovery(db, id);
      case "/api/stats":
        return stats();
      case "/api/agents":
        return missions();
      case "/api/contributors":
        return contributors(db);
      case "/api/date-reviews":
        return dateReviews(q);
      case "/api/reviews":
        return reviewPage(q);
      case "/api/metrics": {
        const summary = treeStats(),
          relations = q.get("kind") === "links";
        const result = metrics(
          db,
          relations,
          summary,
          q.get("masked") === "1"
            ? withLocks({ people: [], links: [] }, false, true)
            : undefined,
        );
        if (relations && q.has("reviewOffset")) {
          const size = 10;
          const page = Math.min(
            Math.max(
              0,
              Math.floor((Number(q.get("reviewOffset")) || 0) / size),
            ),
            Math.max(0, Math.ceil(summary.excluded / size) - 1),
          );
          const offset = page * size;
          result.review = {
            offset,
            size,
            rows: reviewPage(new URLSearchParams({ offset })).rows,
          };
        }
        return result;
      }
      case "/api/campaign": {
        if (
          !sql(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='campaign'",
          ).get()
        )
          return { campaign: null, lots: [], nextOffset: null };
        const campaign =
          sql("SELECT value FROM meta WHERE key='campaign'").get()?.value ??
          "atlas-2026-12-15";
        if (!/^atlas-(?:2026-12-15|[0-9a-f]{12})$/.test(campaign)) return null;
        const offset = Math.max(
          0,
          Math.min(10000000, Number.parseInt(q.get("offset"), 10) || 0),
        );
        const lots = sql(
          "SELECT c.lot,count(*) total,sum(q.state='pending') pending,sum(q.state='unresolved') unresolved FROM campaign c JOIN queue q USING(id) GROUP BY c.lot ORDER BY c.lot LIMIT 21 OFFSET ?",
        ).all(offset);
        return {
          campaign,
          lots: lots.slice(0, 20),
          nextOffset: lots.length === 21 ? offset + 20 : null,
        };
      }
      case "/api/branches": {
        const version = sql("pragma data_version").get().data_version;
        if (!picks || version !== picksVersion) {
          picks = branchRows(db, lineage());
          picksVersion = version;
        }
        return branchPicks(db, q.get("sort") === "potential", picks).map(
          (row) => ({ ...row }),
        );
      }
      case "/api/queue-history": {
        if (
          !sql(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='queue_events'",
          ).get()
        )
          return { samples: [], events: [] };
        const before = Number(q.get("before")) || Number.MAX_SAFE_INTEGER;
        const rows = sql(`SELECT e.seq,e.at,e.actor,e.delta,e.total,p.name,
         CASE WHEN e.actor='system:legacy' THEN 'Pistes reclassées'
         WHEN e.actor IS NULL THEN 'Ajout sans origine renseignée'
         WHEN p.id IS NOT NULL THEN NULL
         WHEN EXISTS(SELECT 1 FROM review WHERE id=e.actor AND reason='identity') THEN 'Identité à vérifier'
         ${supportsLocks ? `WHEN EXISTS(SELECT 1 FROM protected_people h WHERE h.id=e.actor AND (${pendingIdentity})) THEN 'Identité à vérifier'
         WHEN EXISTS(SELECT 1 FROM protected_people WHERE id=e.actor) THEN 'Fiche privée'` : ""}
         WHEN EXISTS(SELECT 1 FROM queue WHERE id=e.actor AND state='unresolved') THEN 'Référence non résolue'
         ELSE 'Référence sans fiche' END AS reason
         FROM queue_events e LEFT JOIN people p ON p.id=e.actor
         WHERE e.seq<? ORDER BY e.seq DESC LIMIT 2001`).all(before);
        const events = [];
        for (const r of rows) {
          let event = events.at(-1);
          if (!event || event.key !== r.actor || event.at - r.at > 1) {
            if (events.length === 200) break;
            event = {
              at: r.at,
              total: r.total,
              key: r.actor,
              id: r.name ? r.actor : null,
              name: r.name,
              reason: r.reason,
              added: 0,
              removed: 0,
            };
            events.push(event);
          }
          if (r.delta > 0) event.added++;
          else event.removed++;
          event.first = r.seq;
        }
        const oldest = events.at(-1)?.first;
        return {
          samples: sql("SELECT at,total FROM queue_samples ORDER BY at").all(),
          events: events.map(({ key, ...item }) => item),
          before: oldest > 1 ? oldest : null,
        };
      }
      case "/api/exploration": {
        const initialized = !!sql(
          "SELECT 1 FROM sqlite_master WHERE type='table' AND name='walks'",
        ).get();
        if (!initialized)
          return { initialized, trees: [], totals: [], nextOffset: null };
        const offset = Math.max(0, Number.parseInt(q.get("offset"), 10) || 0);
        const trees = sql(`SELECT w.source,w.root,w.state,w.updated,
        EXISTS(SELECT 1 FROM leases l WHERE l.expires>unixepoch() AND w.state='active'
          AND w.source=CASE WHEN l.source='wikidata'
            THEN coalesce((SELECT value FROM meta WHERE key='orderedSource'),l.source)
            ELSE l.source END) AS reserved
        FROM walks w ORDER BY w.state='active' DESC,w.updated DESC,w.source,w.root LIMIT 21 OFFSET ?`).all(
          offset,
        );
        return {
          initialized,
          trees: trees.slice(0, 20),
          nextOffset: trees.length > 20 ? offset + 20 : null,
          totals: sql(
            "SELECT source,state,count(*) AS trees FROM walks GROUP BY source,state",
          ).all(),
        };
      }
      case "/api/history":
        return eventsFor(id, false);
      case "/api/forest":
        return {
          people: sql("SELECT id,name,birth,death,description FROM people ORDER BY rowid")
            .all()
            .map(treeCard),
          links: drawable(
            sql('SELECT a as "from",b as "to",kind,role FROM links').all(),
          ),
        };
      case "/api/catalog": {
        const { linked } = treeStats();
        return sql("SELECT " + fields + " FROM people ORDER BY normalized,id")
          .all()
          .map((row) => {
            row.isolated = Number(!linked.has(row.id));
            return resolveDates(row);
          });
      }
      case "/api/person":
        return detail(id);
      case "/api/graph":
        return graph(id, bounded("depth", 12, 2), bounded("limit", 500, 100));
      case "/api/map":
        return eventsFor(id, true);
      case "/api/path":
        return path(q.get("a"), q.get("b"));
      case "/api/search": {
        const term = normalize((q.get("q") || "").slice(0, 160));
        if (!term)
          return sql(
            "SELECT " + fields + " FROM people ORDER BY rowid DESC LIMIT 30",
          ).all();
        if (aliasesRev !== revision()) {
          aliasesRev = revision();
          aliases = sql("select id,name from people")
            .all()
            .flatMap((p) => {
              const fr = frenchName(p.name);
              return fr !== p.name ? [{ id: p.id, key: normalize(fr) }] : [];
            });
        }
        const extra = aliases
          .filter((a) => a.key.includes(term))
          .slice(0, 30)
          .map((a) => a.id);

        return sql(
          "SELECT " +
            fields +
            ` FROM people WHERE id=? OR id in (select value from json_each(?)) OR rowid IN
            (SELECT rowid FROM people INDEXED BY person_name
             WHERE instr(normalized,?)>0 ORDER BY normalized=? DESC,normalized LIMIT 30)
            ORDER BY id=? DESC, normalized=? DESC,normalized LIMIT 30`,
        ).all(
          term.toUpperCase(),
          JSON.stringify(extra),
          term,
          term,
          term.toUpperCase(),
          term,
        );
      }
    }
  }
  function batch(since) {
    const current = stats();
    local(current.last);
    const changed =
      since == null
        ? []
        : sql(
            "SELECT DISTINCT id FROM changes WHERE seq>? AND seq<=? and exists(select 1 from people p where p.id=changes.id)",
          )
            .all(since, current.revision)
            .map((r) => r.id);
    return { ...current, changed };
  }
  return { api, batch };
}

// Only the isolated public edition is immutable. Never key the cache by
// arbitrary user input, or share a delta, a personal view or a live response.
function editionKey(route, q, stamp) {
  if (route === "/api/sync" && q.has("since") && stamp) {
    const view = q.get("view");
    if (
      (view === "map" || view === "history") &&
      q.get("previous") !== view &&
      q.get("since") === String(stamp.revision) &&
      q.get("epoch") === stamp.epoch &&
      q.get("locks") === stamp.locks
    )
      return route + "/events/" + view;
    return null;
  }
  if (route === "/api/sync" && !q.has("since")) {
    const view = q.get("view");
    return route + (view === "map" || view === "history" ? "/" + view : "");
  }
  if (route === "/api/forest")
    return route + (q.get("masked") === "1" ? "/masked" : "");
  if (
    (route === "/api/network" && !q.has("since")) ||
    route === "/world.json" ||
    route === "/countries.json"
  )
    return route;
  if ((route === "/api/map" || route === "/api/history") && !q.has("id"))
    return route;
  return null;
}
function acceptsGzip(header = "") {
  return header
    .split(",")
    .some((item) =>
      /^gzip(?:\s*;\s*q=(?:1(?:\.0{0,3})?|0\.(?=\d*[1-9])\d{1,3}))?$/i.test(
        item.trim(),
      ),
    );
}

export async function liveServer(
  filename,
  interval = 900,
  { edition = false, accountDir = null, localPreview = false } = {},
) {
  const saved = new Map();
  let stamp;
  let bytes = 0;
  const maxBytes = 24 * 1024 * 1024;
  const [wasm, [atlas, countries], notice, layout] = await Promise.all([
    compile(),
    world(),
    readFile(
      new URL("../node_modules/world-atlas/LICENSE", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../engine/layout.wasm", import.meta.url)),
  ]);
  const db = new DatabaseSync(filename, { readOnly: true });
  db.exec("PRAGMA busy_timeout=1000");
  const addresses = await readFile(filename + ".addresses.json", "utf8")
    .then(JSON.parse)
    .catch(() => ({}));
  const engine =
    process.env.LIGNEES_NATIVE === "1"
      ? createRequire(import.meta.url)("../dist/kinship.node")
      : new WebAssembly.Module(layout);
  const { api, batch } = reader(db, wasm, addresses, engine);
  function snapshot(fn) {
    db.exec("BEGIN");
    try {
      return fn();
    } finally {
      db.exec("ROLLBACK");
    }
  }
  const clients = new Set();
  let latest,
    signature,
    priorVersion,
    lastSample = 0;
  const changesVersion = db.prepare("PRAGMA data_version");
  function tick() {
    if (!clients.size) return;
    try {
      const version = changesVersion.get().data_version;
      if (priorVersion === version && Date.now() - lastSample < 15000) return;
      const event = snapshot(() => batch(latest));
      priorVersion = version;
      lastSample = Date.now();
      const { changed, ...stats } = event;
      const next = JSON.stringify(stats);
      if (signature === next) return;
      signature = next;
      latest = event.revision;
      const frame =
        "id: " + latest + "\ndata: " + JSON.stringify(event) + "\n\n";
      for (const client of clients) {
        // A large replay is valid. Only disconnect a persistently blocked reader.
        if (client.writableLength > 1024 * 1024) client.destroy();
        else client.write(frame);
      }
    } catch (error) {
      console.error(error.code);
    }
  }
  const timer = setInterval(tick, interval).unref();
  const assets = new Map([
    ["/kernel.js", "text/javascript"],
    ["/gpu.js", "text/javascript"],
    ["/", "text/html"],
    ["/index.html", "text/html"],
    ["/app.js", "text/javascript"],
    ["/style.css", "text/css"],
  ]);
  const fonts = new Set(
    [
      "literata-latin",
      "literata-latin-ext",
      "source-sans-3-latin",
      "source-sans-3-latin-ext",
    ].map((name) => "/fonts/" + name + "-wght-normal.woff2"),
  );
  const familyMigrated = () => {
    try {
      return !!db
        .prepare("select 1 from meta where key='family_migrated'")
        .get();
    } catch {
      return false;
    }
  };
  const accounts = !edition && accountDir && localAccounts(accountDir, filename+".family.enc", localPreview);
  const server = createServer(async (req, res) => {
    const send = (code, data = "", type = "application/json") => {
      res.writeHead(code, { "Content-Type": type + "; charset=utf-8" });
      res.end(data);
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Referrer-Policy", "no-referrer");
    try {
      const host = "127.0.0.1:" + req.socket.localPort;
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== "http://" + host)
      )
        return send(403);
      res.setHeader("X-Frame-Options","DENY");
      // After the family joined the atlas, the encrypted family copy is frozen:
      // never serve it again, the tree is read from the base.
      if (
        accounts &&
        familyMigrated() &&
        /^\/api\/account\/(private|family)(\?|$)/.test(req.url)
      )
        return send(200, "null");
      if(accounts && req.url.startsWith("/api/account/")){
        if(req.headers["sec-fetch-site"]==="cross-site"&&!req.url.startsWith("/api/account/callback?"))return send(403);
        return await accounts.handle(req,res,send,new URL(req.url,"http://"+host),host);
      }
      if (req.method !== "GET") return send(405);
      const { pathname: route, searchParams: q } = new URL(
        req.url,
        "http://" + host,
      );
      const key = edition && editionKey(route, q, stamp);
      if (fonts.has(route)) {
        const bytes = await readFile(new URL("./web" + route, import.meta.url));
        res.writeHead(200, {
          "Content-Type": "font/woff2",
          "Content-Length": bytes.length,
          "Cache-Control": "public, max-age=604800",
        });
        return res.end(bytes);
      }
      // The owner's own card opens the tree on this computer. A public edition
      // never names it: it may be a living person.
      if (route === "/api/home") {
        if (edition) return send(200, "null");
        const row = db
          .prepare(
            "select p.id,p.name from meta m join people p on p.id=m.value where m.key='owner_card'",
          )
          .get();
        return send(200, JSON.stringify(row ? { id: row.id } : null));
      }
      if (route === "/api/family") {
        if (edition) return send(200, "null");
        // Once the family has joined the atlas, there is one tree: the
        // family file is no longer drawn on top of it as duplicates.
        if (familyMigrated()) return send(200, "null");
        const [family, info] = await Promise.all([
          readFile(filename + ".family.enc", "utf8"),
          stat(filename + ".family.enc"),
        ]).catch(e => { if (e.code !== "ENOENT") throw e; return []; });
        if (!family) return send(200, "null");
        const { count, links, iv, box } = JSON.parse(family);
        if (!Number.isInteger(count) || count < 1 || count > 10000 ||
            !Array.isArray(links) || links.some(edge => !Array.isArray(edge) ||
              edge.length !== 3 || edge.some(n => !Number.isInteger(n) || n < 0) ||
              edge[0] >= count || edge[1] >= count || edge[2] > 5) ||
            ![iv,box].every(v => typeof v === "string" && /^[A-Za-z0-9+/]+=*$/.test(v)))
          return send(500, "null");
        // rev lets an open page notice an agent write and reload the family.
        return send(200, JSON.stringify({ count, links, rev: Math.floor(info.mtimeMs) }));
      }
      if (route === "/layout.wasm") {
        const bytes = layout;
        res.writeHead(200, {
          "Content-Type": "application/wasm",
          "Content-Length": bytes.length,
        });
        return res.end(bytes);
      }
      if (key) {
        let item = saved.get(key);
        if (!item) {
          const fixed =
            route === "/world.json"
              ? atlas
              : route === "/countries.json"
                ? countries
                : null;
          const result = fixed ?? snapshot(() => api(route, q));
          if (route === "/api/sync" && result.reset) {
            const { epoch, revision, locks } = result;
            stamp = { epoch, revision, locks };
          }
          const plain = Buffer.from(fixed ? result : JSON.stringify(result));
          const zipped = gzipSync(plain, { level: 2 });
          item = { plain, zipped };
          const size = plain.length + zipped.length;
          if (bytes + size <= maxBytes) {
            saved.set(key, item);
            bytes += size;
          }
        }
        res.setHeader("Vary", "Accept-Encoding");
        const compress = acceptsGzip(req.headers["accept-encoding"]);
        if (compress) res.setHeader("Content-Encoding", "gzip");
        const body = compress ? item.zipped : item.plain;
        res.setHeader("Content-Length", body.length);
        return send(200, body);
      }
      if (route === "/api/ui" || route === "/reader.mjs") {
        const files = [
          "../ui/geometry.js",
          "./web/forest.js",
          "./web/app.js",
          "./web/style.css",
          "./web/index.html",
          "./web/kernel.js",
          "../engine/layout.wasm",
          "./web/gpu.js",
        ].map((p) => new URL(p, import.meta.url));
        if (route === "/api/ui") {
          if (accounts) files.push(filename + ".family.enc");
          const version = (await Promise.all(files.map((f) => stat(f))))
            .map((s) => s.mtimeMs)
            .join("-") + (accounts && localPreview ? "-preview" : "");
          return send(200, JSON.stringify({ version }));
        }
        const scripts = await Promise.all(
          [files[5], files[7], ...files.slice(0, 3)].map((f) =>
            readFile(f, "utf8"),
          ),
        );
        return send(
          200,
          "export function mount(){\n" + scripts.join("\n") + "\n}",
          "text/javascript",
        );
      }
      if (route === "/geometry.js")
        return send(
          200,
          await readFile(new URL("../ui/geometry.js", import.meta.url), "utf8"),
          "text/javascript",
        );
      if (route === "/forest.js")
        return send(
          200,
          await readFile(new URL("./web/forest.js", import.meta.url), "utf8"),
          "text/javascript",
        );
      if (assets.has(route)) {
        const content = await readFile(
          new URL(
            "./web" + (route === "/" ? "/index.html" : route),
            import.meta.url,
          ),
          "utf8",
        );
        const type = assets.get(route);
        return send(
          200,
          type === "text/html"
            ? content + "\n<!-- world-atlas\n" + notice + "-->"
            : content,
          type,
        );
      }
      if (route === "/world.json") return send(200, atlas);
      if (route === "/countries.json") return send(200, countries);
      if (route === "/api/events") {
        const since = Number(req.headers["last-event-id"]);
        const event = snapshot(() =>
          batch(Number.isSafeInteger(since) ? since : null),
        );
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          Connection: "keep-alive",
        });
        res.write(
          "id: " + event.revision + "\ndata: " + JSON.stringify(event) + "\n\n",
        );
        if (!clients.size) {
          latest = event.revision;
          const { changed, ...stats } = event;
          signature = JSON.stringify(stats);
        }
        clients.add(res);
        res.once("close", () => clients.delete(res));
        return;
      }
      const result = snapshot(() => api(route, q));
      return result == null
        ? send(404, "null")
        : send(200, JSON.stringify(result));
    } catch (error) {
      if (error.code === "ENOENT") return send(404);
      console.error(error.code);
      send(500, "null");
    }
  });
  server.once("close", () => {
    if (accounts) accounts.close();
    clearInterval(timer);
    db.close();
  });
  return server;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (!process.argv[2])
    throw Error("Usage : node live/server.mjs chemin-base-publique");
  const localDir = process.env.LIGNEES_ACCOUNT_DIR || resolve(homedir(),"Documents","Lignees-personnel");
  const configured = await readFile(process.argv[2]+".family.enc").then(()=>true,()=>false);
  const server = await liveServer(process.argv[2],900,{
    accountDir: configured ? localDir : null,
    localPreview: process.argv.includes("--local-family-preview")
  });
  server.listen(43873, "127.0.0.1", () =>
    console.log("http://127.0.0.1:43873/"),
  );
}
