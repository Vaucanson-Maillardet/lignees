import { track } from "./journal.mjs";
import { consistentHistory, historicalBasis, oldest } from "./historical.mjs";
import { publicGoal } from "./eligibility.mjs";
import { lotPlan, reservation, edition } from "./campaign.mjs";
import { traversal, familyOrder } from "./traversal.mjs";
import { orderedPlan, familyGroups } from "./ordered.mjs";
import { profileWork, religionFacts } from "./profile.mjs";
import { existsSync, statfsSync } from "node:fs";
import { foreignScript } from "./translit.mjs";
import { randomUUID } from "node:crypto";
import { cpus, freemem, totalmem, setPriority, constants } from "node:os";
import { consistentDate } from "./date.mjs";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
const fields = {
  P569: ["birth", "Naissance"],
  P570: ["death", "Décès"],
  P19: ["birthPlace", "Lieu de naissance"],
  P20: ["deathPlace", "Lieu de décès"],
  P551: ["residence", "Résidence"],
  P119: ["burial", "Sépulture"],
  P106: ["occupation", "Profession"],
  P27: ["country", "Citoyenneté"],
  P69: ["education", "Formation"],
  P227: ["gnd", "GND"],
  P735: ["given", "Prénom"],
  P734: ["family", "Patronyme"],
  P1477: ["birthName", "Nom de naissance"],
  P18: ["commons", "Référence Commons"],
  P21: ["gender", "Genre"],
  P39: ["office", "Fonction"],
  P937: ["workPlace", "Lieu de travail"],
  P1412: ["language", "Langue"],
  P742: ["alias", "Pseudonyme"],
  P509: ["cause", "Cause du décès"],
  P97: ["title", "Titre"],
  P1636: ["baptism", "Baptême"],
};
const family = {
  P22: ["parent", "father"],
  P25: ["parent", "mother"],
  P40: ["parent", null],
  P26: ["spouse", null],
  P3373: ["sibling", null],
};
const val = (c) => c?.datavalue?.value;
const active = (c) => c.rank !== "deprecated";
const claim = (c) => val(c.mainsnak);
// Libellé affiché : le français, sinon une forme en alphabet latin. L’écriture
// d’origine (souvent le libellé « mul ») ne sert qu’à défaut ; elle est alors
// translittérée à l’affichage, l’original restant dans la fiche complète.
const labelOrder = ["fr", "mul", "en", "de", "es", "it", "pt", "nl"];
const name = (e) => {
  const all = [
    ...labelOrder.map((lang) => e.labels?.[lang]?.value),
    ...Object.values(e.labels || {}).map((l) => l?.value),
  ].filter(Boolean);
  return all.find((text) => !foreignScript(text)) || all[0];
};
const iso = (v) =>
  v?.time
    ?.split("T")[0]
    .replace(/^\+/, "")
    .split("T")[0]
    .slice(0, v.precision >= 11 ? undefined : v.precision === 10 ? -3 : -6);
const normalize = (s) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const seeds =
  "Q8023 Q7186 Q937 Q7259 Q1001 Q11575 Q762 Q1339 Q5593 Q9441 Q9458 Q76 Q38111 Q8016 Q254 Q5582 Q1043 Q5816 Q1047 Q692 Q868 Q859 Q3044 Q35332 Q43616 Q7231 Q12706 Q1394 Q1048 Q1035 Q1022 Q1282 Q11641 Q40662 Q360 Q91 Q288 Q303 Q103 Q1511 Q7207 Q9049 Q8682 Q7184 Q19660 Q7187 Q658 Q7243 Q5879 Q170581".split(
    " ",
  );
export function init(file) {
  const db = new DatabaseSync(file);
  db.exec(
    readFileSync(new URL("schema.sql", import.meta.url), "utf8") +
      `
CREATE TABLE IF NOT EXISTS uses(target text,person text,primary key(target,person));
CREATE TABLE IF NOT EXISTS authority(code text primary key,id text);
INSERT OR IGNORE INTO queue(id,priority) VALUES('Q9682',0);`,
  );
  return db;
}
function meta(db, k, v) {
  db.prepare("insert or replace into meta values(?,?)").run(k, String(v));
}
function add(db, id, p, origin) {
  if (!/^Q[1-9]\d*$/.test(id)) return;
  if (
    !db
      .prepare("insert or ignore into queue(id,priority,origin) values(?,?,?)")
      .run(id, p, origin).changes
  ) {
    db.prepare(
      "update queue set priority=min(priority,?) where id=? and state='pending'",
    ).run(p, id);
    db.exec(
      "insert into meta values('duplicates','1') on conflict(key) do update set value=value+1",
    );
  }
}
export function wikipediaArticle(e) {
  return Object.values(e.sitelinks ?? {}).find(
    (link) =>
      link?.title?.trim() &&
      !/[:#]/.test(link.title) &&
      /^https:\/\/[a-z0-9-]+\.wikipedia\.org\/wiki\/[^?#]+$/.test(link.url) &&
      !link.badges?.includes("Q70893996"),
  );
}
export function initVisibility(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS visibility_proofs(
    id TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
    source TEXT NOT NULL, basis TEXT NOT NULL,
    checked INTEGER NOT NULL DEFAULT (unixepoch()))`);
}
export function visibilityProof(e) {
  if (!isHuman(e)) return null;
  const cs = e.claims || {};
  // Identity and public visibility are separate. No calculated year becomes a fact.
  const historic = ["P569", "P1317", "P2031"].find((prop) =>
    (cs[prop] || [])
      .filter(active)
      .map(claim)
      .filter(Boolean)
      .some((v) => {
        const y = Number(iso(v)?.split("-").filter(Boolean)[0]);
        return (
          v.precision >= 9 &&
          y > 0 &&
          (v.time.startsWith("-") || y < new Date().getUTCFullYear() - 130)
        );
      }),
  );
  const knownDead =
    (cs.P570 || []).some((c) => active(c) && claim(c)?.time) ||
    (cs.P570 || []).some(
      (c) =>
        active(c) &&
        c.mainsnak?.snaktype === "somevalue" &&
        !c.qualifiers?.P1480,
    );
  if (knownDead) return "P570";
  if (historic && consistentHistory(e)) return historic;
  return wikipediaArticle(e)?.url ?? null;
}
function isHuman(e) {
  return e.claims?.P31?.some((c) => active(c) && claim(c)?.id === "Q5");
}
export function familyReferences(e) {
  if (!isHuman(e)) return [];
  return ["P22", "P25", "P40", "P3373", "P26"].flatMap((prop) =>
    (e.claims?.[prop] || [])
      .filter((c) => active(c) && !c.qualifiers?.P1480)
      .map((c) => claim(c)?.id)
      .filter((x) => /^Q[1-9]\d*$/.test(x) && x !== e.id),
  );
}
// Properties whose value is a person met in a record without a family tie.
// Victor's rule: nobody is forgotten. These people are collected right after
// the family, not left at the end of the queue; dead ones are public, living
// ones are kept under a lock like any other card.
export const crossedProperties = [
  "P1038",
  "P451",
  "P1327",
  "P802",
  "P1066",
  "P737",
  "P184",
  "P185",
  "P3342",
  "P1775",
  "P3448",
  "P1290",
];
export function crossedPeople(e) {
  if (!isHuman(e)) return [];
  const seen = new Set(familyReferences(e));
  for (const prop of crossedProperties)
    for (const c of e.claims?.[prop] || []) {
      const v = active(c) && claim(c)?.id;
      if (v && /^Q[1-9]\d*$/.test(v) && v !== e.id) seen.add(v);
    }
  return [...seen];
}
export function ingest(db, e, { recheck = false } = {}) {
  const id = e.id,
    cs = e.claims || {},
    source = "https://www.wikidata.org/w/index.php?oldid=" + e.lastrevid;
  const run = (q, ...args) => db.prepare(q).run(...args);
  run("update queue set state='done' where id=?", id);
  const values = (p) => (cs[p] || []).filter(active).map(claim).filter(Boolean);
  if (!isHuman(e)) return;
  const refs = new Map();
  for (const [p, arr] of Object.entries(cs))
    for (const c of arr) {
      for (const snaks of [
        c.qualifiers,
        ...(c.references || []).map((r) => r.snaks),
      ]) {
        for (const list of Object.values(snaks || {}))
          for (const snak of list) {
            const ref = val(snak)?.id;
            if (ref && ref !== id && !refs.has(ref)) refs.set(ref, 9);
          }
      }
      const q = claim(c)?.id;
      if (q && q !== id)
        refs.set(
          q,
          Math.min(
            refs.get(q) ?? 9,
            family[p] || crossedProperties.includes(p)
              ? 1
              : /^P(8000)$/.test(p)
                ? 2
                : 9,
          ),
        );
    }
  if (!recheck) for (const [q, p] of refs) add(db, q, p, id);
  const dates = (p) => [
    ...new Set(
      values(p)
        .filter((v) => v.precision >= 9)
        .map(iso)
        .filter(Boolean),
    ),
  ];
  const births = dates("P569"),
    deaths = dates("P570");
  const birth = consistentDate(births),
    death = consistentDate(deaths);
  if (
    !name(e) ||
    !e.lastrevid ||
    db.prepare("select 1 from people where id=?").get(id)
  )
    return;
  const normalized = normalize(name(e)),
    fingerprint = normalized + "|" + (birth || death || "");
  const gnd = values("P227");
  if (
    db.prepare("select 1 from people where fingerprint=?").get(fingerprint) ||
    gnd.some((x) => db.prepare("select 1 from authority where code=?").get(x))
  ) {
    run("insert or ignore into review values(?,'identity',?)", id, source);
    return;
  }
  const proofOfVisibility = visibilityProof(e) || historicalBasis(db, e);
  if (!proofOfVisibility) {
    run(
      "insert or replace into protected_people(id,source) values(?,?)",
      id,
      source,
    );
    run("insert into changes(id) values(?)", id);
    return;
  }
  run("delete from protected_people where id=?", id);
  const inferred = /^(age|child|ancient|kin):/.test(proofOfVisibility);
  const kin = proofOfVisibility.match(/^kin:(P\d+):(P569|P570):(\d+):(.+)$/);
  const recent = proofOfVisibility.startsWith("https://") || inferred;
  const facts = religionFacts(e, proofOfVisibility);
  for (const { target } of facts) {
    run("insert or ignore into uses values(?,?)", target, id);
    run(
      "insert or ignore into needs select ?,0 where not exists(select 1 from labels where id=?)",
      target,
      target,
    );
  }
  if (inferred)
    facts.push({
      kind: "archive",
      label: "Visibilité",
      value: kin
        ? "Décès présumé · " +
          (kin[1] === "P26"
            ? "conjoint"
            : kin[1] === "P40"
              ? "parent"
              : kin[1] === "P3373"
                ? "membre de la fratrie"
                : "enfant") +
          (kin[2] === "P570" ? " décédé en " : " né en ") +
          kin[3]
        : proofOfVisibility.startsWith("ancient:article:")
          ? "Décès présumé · notice biographique antérieure à 1900"
          : /^ancient:(period|activity):/.test(proofOfVisibility)
            ? "Décès présumé · époque antique documentée"
            : proofOfVisibility.startsWith("ancient:")
              ? "Décès présumé · lien familial direct avec une personne de l’Antiquité"
              : proofOfVisibility.startsWith("child:")
                ? "Décès présumé · naissance d’un enfant antérieure au " +
                  oldest.birth
                : "Décès présumé · naissance antérieure au " + oldest.birth,
      source: kin
        ? kin[4]
        : proofOfVisibility.startsWith("ancient:article:")
          ? proofOfVisibility.slice("ancient:article:".length)
          : proofOfVisibility.startsWith("ancient:")
            ? source
            : oldest.source,
      rank: "normal",
      inferred: true,
    });
  for (const [p, arr] of Object.entries(cs)) {
    if (!fields[p] && !family[p]) continue;
    if (recent && ["P551", "P937"].includes(p)) continue;
    for (const c of arr) {
      const v = claim(c);
      if (!v || !c.id) continue;
      const target = v.id,
        qualifiers = {};
      for (const [key, list] of Object.entries(c.qualifiers || {}))
        qualifiers[key] = list.map(val).filter(Boolean);
      const proof = {
        source: source + "#" + c.id,
        rank: c.rank,
        property: p,
        refs: c.references?.map((r) => r.hash),
        qualifiers: Object.keys(qualifiers).length ? qualifiers : undefined,
      };
      if (family[p]) {
        if (!target || target === id) continue;
        let [kind, role] = family[p],
          a = id,
          b = target;
        if (role || (kind !== "parent" && a > b)) [a, b] = [b, a];
        if (!active(c) || qualifiers.P1480) {
          run(
            "insert or ignore into review values(?,?,?)",
            id,
            c.id,
            proof.source,
          );
          continue;
        }
        if (
          kind === "spouse" &&
          qualifiers.P1534?.some((x) => x.id === "Q93190")
        )
          kind = "divorce";
        run(
          "insert or ignore into edges values(?,?,?,?,?,?)",
          a,
          b,
          kind,
          role,
          proof.source,
          JSON.stringify(proof),
        );
        continue;
      }
      const [kind, label] = fields[p];
      const value =
        target || iso(v) || v.text || (typeof v === "string" ? v : null);
      if (!value) continue;
      facts.push({
        kind,
        label,
        value,
        target,
        ...proof,
        date: iso(v) || iso(qualifiers.P580?.[0]),
        end: iso(qualifiers.P582?.[0]),
        time: v.time ? v : undefined,
      });
      if (target) {
        run("insert or ignore into uses values(?,?)", target, id);
        run(
          "insert or ignore into needs select ?,? where not exists(select 1 from labels where id=?)",
          target,
          Number(["P19", "P20", "P551", "P119", "P937"].includes(p)),
          target,
        );
      }
    }
  }
  run(
    "insert into people(id,name,normalized,birth,death,description,source,facts,fingerprint) values(?,?,?,?,?,?,?,?,?)",
    id,
    name(e),
    normalized,
    birth,
    death,
    e.descriptions?.fr?.value || e.descriptions?.en?.value || "",
    source,
    JSON.stringify(facts),
    fingerprint,
  );
  // Local provenance only. Public editions are rebuilt from an allowlist.
  initVisibility(db);
  run(
    "insert into visibility_proofs(id,source,basis) values(?,?,?)",
    id,
    source,
    proofOfVisibility,
  );
  for (const code of gnd)
    run("insert or ignore into authority values(?,?)", code, id);
  for (const row of db
    .prepare(
      "select edges.* from edges join people x on x.id=a join people y on y.id=b where a=? or b=?",
    )
    .all(id, id)) {
    const { a, b, kind, role, source: url, evidence } = row;
    run(
      "insert into links values(?,?,?,?,?,json_array(json(?))) on conflict(a,b,kind) do update set role=coalesce(links.role,excluded.role), evidence=json_insert(links.evidence,'$[#]',json(?))",
      a,
      b,
      kind,
      role,
      url,
      evidence,
      evidence,
    );
    run("delete from edges where source=?", url);
    run("insert into changes(id) values(?)", a === id ? b : a);
  }
  run("insert into changes(id) values(?)", id);
  return true;
}
export function plan(db, owner = randomUUID()) {
  const source = "wikidata";
  const walk = traversal(db, source, owner);
  const start =
    db.prepare(`select q.id from queue q where (q.state='pending' or exists(select 1 from people p where p.id=q.id))
and not exists(select 1 from visited v where v.source=? and v.id=q.id)
order by case when q.id='Q9682' then -1 when exists(select 1 from people p where p.id=q.id) then 0 else 1 end,q.priority,q.rowid limit 1`);
  const state = db.prepare("select state from queue where id=?");
  const review = db.prepare("select 1 from review where id=? limit 1");
  function advance(row, extra = []) {
    const status = state.get(row.id)?.state;
    walk.finish(
      row,
      [...familyOrder(db, row.id), ...extra],
      status === "done" && !review.get(row.id) ? "done" : "review",
    );
  }
  function next() {
    for (let i = 0; i < 32; i++) {
      const row = walk.next(() => start.get(source)?.id);
      if (!row) return null;
      const status = state.get(row.id)?.state;
      if (!status) add(db, row.id, 1, row.root);
      if (!status || status === "pending") return row;
      advance(row);
    }
    return false;
  }
  return { next, advance, release: walk.release };
}
export function pauseReason(busy, available, total, boosted = false) {
  if (available < Math.max(total * (boosted ? 0.12 : 0.15), 1024 ** 3))
    return "Pause · mémoire";
  if (busy > (boosted ? 0.75 : 0.65)) return "Pause · processeur";
  return "";
}
export function overloaded(...args) {
  return !!pauseReason(...args);
}

export function reportLoad(db, owner) {
  const guard = owner
    ? "not exists(select 1 from leases where source='wikidata' and owner<>? and expires>unixepoch())"
    : "1";
  const update = db.prepare(
    "insert into meta(key,value) select 'status',? where " +
      guard +
      " on conflict(key) do update set value=excluded.value where meta.value<>excluded.value",
  );
  const resume = db.prepare(
    "update meta set value='Exploration Wikidata' where key='status' and value in ('Pause · processeur','Pause · mémoire') and " +
      guard,
  );
  const args = owner ? [owner] : [];
  let previous;
  return (reason) => {
    if (previous === reason) return;
    if (reason) update.run(reason, ...args);
    else resume.run(...args);
    previous = reason;
  };
}
export function cpu() {
  return cpus().reduce(
    ([idle, total], { times }) => [
      idle + times.idle,
      total + Object.values(times).reduce((a, b) => a + b, 0),
    ],
    [0, 0],
  );
}
export function intervalMs(limit) {
  const n = Number(limit);
  return Number.isInteger(n) && n >= 1 && n <= 60
    ? Math.ceil(60000 / n)
    : 12000;
}
// Increase slowly after sustained headroom. A single busy interval throttles
// the following request. This never shortens a caller's minimum interval.
export function adaptivePace(minimum, enabled = false) {
  const baseline = Math.max(minimum, 6000);
  let spacing = enabled ? baseline : minimum,
    quiet = 0;
  return (busy, available, total, failed = false) => {
    if (!enabled) return minimum;
    const free = available / total;
    if (failed || busy >= 0.5 || free < 0.2 || available < 1.5 * 1024 ** 3) {
      quiet = 0;
      spacing = Math.max(baseline, Math.min(12000, spacing * 2));
    } else if (busy >= 0.35 || free < 0.25) {
      quiet = 0;
      spacing = Math.max(spacing, baseline);
    } else if (++quiet >= 5) {
      quiet = 0;
      spacing = Math.max(minimum, Math.ceil(spacing * 0.8));
    }
    return spacing;
  };
}
export function retryDelay(value, now = Date.now()) {
  if (!value) return 0;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - now;
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}
async function cooldown(ms, heartbeat) {
  while (ms > 0) {
    const chunk = Math.min(ms, heartbeat ? 15000 : 3600000);
    await wait(chunk);
    if (heartbeat && !heartbeat()) return;
    ms -= chunk;
  }
}
export function guardOrderedResume(db, work) {
  const saved = db
    .prepare("select value from meta where key='orderedSource'")
    .get()?.value;
  if (saved && saved !== work?.source)
    throw Error("Reprendre avec --ordered et le plan de la campagne en cours");
}
async function collect(file, lot, owner) {
  const ordered = lot === "--ordered" && !!owner;
  if (lot === "--ordered" && !ordered) throw Error("Plan ordonné requis");
  if (ordered && existsSync(owner + ".pause")) return;
  const route = ordered ? JSON.parse(readFileSync(owner, "utf8")) : null;
  const minimum = intervalMs(process.env.LIGNEES_PER_MINUTE);
  const pace = adaptivePace(minimum, process.env.LIGNEES_ADAPTIVE === "1");
  let nextRequest = 0;
  try {
    setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {}
  const db = init(file);
  track(
    db,
    owner && !ordered ? "agent:" + owner.replace(/^@/, "") : "agent:wikidata",
  );
  const total = db.prepare("select count(*) n from people");
  const count = () => total.get().n;
  const verified = lot === "--public-goal" && owner === undefined;
  const distributed = db
    .prepare(
      "select 1 from sqlite_master where type='table' and name='campaign'",
    )
    .get();
  if ((verified || ordered) && !distributed) {
    if (!count()) initVisibility(db);
    if (
      !db
        .prepare(
          "select 1 from sqlite_master where type='table' and name='visibility_proofs'",
        )
        .get()
    )
      throw Error("Contrôler le registre de visibilité avant de reprendre");
  } else if (distributed || lot !== undefined) {
    const claim = distributed && reservation(lot, edition(db));
    if (
      !distributed ||
      !claim ||
      claim.owner !== owner ||
      claim.state !== "active"
    )
      throw Error("Une réservation active sur cette édition est nécessaire");
  }
  const worker = distributed ? null : randomUUID();
  if (!ordered) guardOrderedResume(db);
  let work = ordered
    ? orderedPlan(db, worker, route.roots, route.later)
    : distributed
      ? lotPlan(db, Number(lot))
      : plan(db, worker);
  if (ordered) guardOrderedResume(db, work);
  const report = reportLoad(db, worker);
  const reached = ordered
    ? () => false
    : verified
      ? publicGoal(db)
      : () => count() >= 10000;
  let delay = 15000,
    last = cpu();
  let profiles,
    nextProfile = 0,
    batchLimit = 10;
  try {
    while (!reached()) {
      if (ordered) {
        work.reserve();
        const disk = statfsSync(file);
        if (
          existsSync(owner + ".pause") ||
          disk.bavail * disk.bsize < 2 ** 31
        ) {
          meta(db, "status", "Pause · collecte arrêtée");
          return;
        }
      }
      if (
        !ordered &&
        count() &&
        !db.prepare("select 1 from meta where key='seeds'").get()
      ) {
        for (const q of seeds) add(db, q, 0, "world");
        meta(db, "seeds", 1);
      }
      await wait(1000);
      const cur = cpu(),
        busy = 1 - (cur[0] - last[0]) / Math.max(1, cur[1] - last[1]);
      last = cur;
      const available = freemem(),
        total = totalmem();
      const spacing = pace(busy, available, total);
      const reason = pauseReason(
        busy,
        available,
        total,
        process.env.LIGNEES_BOOST === "1",
      );
      if (reason) {
        report(reason);
        await wait(15000);
        continue;
      }
      if (performance.now() < nextRequest) continue;
      if (ordered && existsSync(owner + ".pause")) continue;
      if (ordered && process.env.LIGNEES_PROFILES === "1")
        profiles ??= profileWork(db, work.source);
      db.exec("begin immediate");
      let task, supplement;
      try {
        task = work.next();
        if (ordered) {
          db.prepare(
            "insert into meta(key,value) values('orderedSource',?) on conflict(key) do update set value=excluded.value where meta.value<>excluded.value",
          ).run(work.source);
        } else db.prepare("delete from meta where key='orderedSource'").run();
        if (ordered && task === null) {
          const updated = JSON.parse(readFileSync(owner, "utf8"));
          if (JSON.stringify(updated.roots) !== JSON.stringify(route.roots))
            throw Error("Les racines de la campagne ont changé");
          work = orderedPlan(db, worker, route.roots, updated.later);
          task = work.next();
        }
        if (profiles && task !== false && (!task || nextProfile <= 0))
          supplement = profiles.next();
        report("");
        db.exec("commit");
      } catch (e) {
        db.exec("rollback");
        throw e;
      }
      if (task === false) continue;
      if (!task && !supplement) {
        const review =
          ordered &&
          db
            .prepare(
              "select 1 from walks where source=? and state='review' limit 1",
            )
            .get(work.source);
        meta(
          db,
          "status",
          ordered
            ? review
              ? "Parcours à vérifier"
              : "Racines parcourues"
            : distributed
              ? "Lot parcouru"
              : "File parcourue",
        );
        return;
      }
      if (supplement?.type === "claims")
        supplement.ids = supplement.ids.slice(0, batchLimit);
      const ids = supplement ? supplement.ids : [task.id];
      let entities, redirects;
      try {
        const url = new URL("https://www.wikidata.org/w/api.php");
        url.search = new URLSearchParams({
          action: "wbgetentities",
          format: "json",
          props:
            supplement?.type === "historical"
              ? "info|labels|descriptions|claims"
              : supplement
                ? "info|" + supplement.type
                : "info|labels|descriptions|claims|sitelinks|sitelinks/urls",
          ids: ids.join("|"),
          ...(supplement?.type === "labels"
            ? {}
            : { languages: "fr|mul|en|de|es|it|ja|zh|ar|ru|pt|nl" }),
          maxlag: 5,
        });
        nextRequest = performance.now() + minimum;
        const r = await fetch(url, {
          headers: {
            "User-Agent":
              "Lignees/0.1 (https://github.com/Vaucanson-Maillardet/lignees)",
          },
          signal: AbortSignal.timeout(90000),
        });
        if (!r.ok) {
          delay = Math.max(delay, retryDelay(r.headers.get("retry-after")));
          throw Error(r.status);
        }
        let body;
        if (supplement && ids.length > 1) {
          const parts = [];
          let bytes = 0;
          for await (const chunk of r.body) {
            if ((bytes += chunk.length) > 6 * 1024 ** 2) {
              batchLimit = Math.max(1, Math.floor(ids.length / 2));
              throw Error("Taille du complément réduite");
            }
            parts.push(chunk);
          }
          body = JSON.parse(Buffer.concat(parts).toString("utf8"));
        } else body = await r.json();
        if (!body.entities) throw Error(body.error?.code);
        if (
          supplement?.type === "claims" &&
          !ids.some((id) => body.entities[id] !== undefined) &&
          !Object.values(body.entities).some((e) => e.missing !== undefined)
        )
          throw Error("Réponse de complément incomplète");
        if (
          ordered &&
          !supplement &&
          !body.entities[task.id] &&
          !Object.values(body.entities).some((e) => e.missing !== undefined)
        )
          throw Error("Réponse incomplète");
        entities = body.entities;
        redirects = body.redirects;
        delay = 15000;
      } catch (err) {
        console.error(
          supplement ? "Complément à reprendre" : "Lecture à reprendre",
          /^(?:[45]\d\d|maxlag|ratelimited|Réponse (?:de complément )?incomplète|Taille du complément réduite)$/.test(
            err.message,
          )
            ? err.message
            : err.name,
        );
        if (supplement) nextProfile = 3;
        meta(db, "status", "Nouvelle tentative Wikidata");
        pace(busy, available, total, true);
        await cooldown(
          Math.max(delay, minimum),
          ordered &&
            (() => {
              work.reserve();
              return !existsSync(owner + ".pause");
            }),
        );
        delay = Math.min(300000, delay * 2);
        continue;
      }
      db.exec("begin immediate");
      try {
        let n = count();
        if (supplement) {
          work.reserve();
          if (supplement.type === "historical") {
            profiles.recheck(supplement, entities[ids[0]], ingest);
            n = count();
          } else profiles.apply(supplement, entities, redirects);
          nextProfile = supplement.type === "labels" ? 1 : 3;
          if (supplement.type === "claims")
            batchLimit = Math.min(10, batchLimit + 1);
        } else {
          nextProfile--;
        }
        for (const id of supplement ? [] : ids) {
          if (reached()) break;
          const e = entities[id];
          if (!e || e.id !== id) {
            if (e?.id) add(db, e.id, 1, id);
            db.prepare("update queue set state='unresolved' where id=?").run(
              id,
            );
            if (ordered) work.advance(task, e?.id ? [[e.id]] : [], true);
            else work.advance(task, e?.id ? [e.id] : []);
            continue;
          }
          if (ordered && ("missing" in e || !e.lastrevid)) {
            db.prepare("update queue set state='unresolved' where id=?").run(
              id,
            );
            work.advance(task, [], true);
            continue;
          }
          if (ingest(db, e)) {
            n++;
            profiles?.register(id);
          }
          if (ordered)
            work.advance(task, familyGroups(e), !isHuman(e) || !name(e));
          else work.advance(task, crossedPeople(e));
        }
        meta(db, "status", "Exploration Wikidata");
        db.exec("commit");
        if (
          !ordered ||
          !work.logged ||
          performance.now() - work.logged > 60000
        ) {
          console.log(n);
          if (ordered) work.logged = performance.now();
        }
      } catch (e) {
        db.exec("rollback");
        throw e;
      }
      await wait(spacing - 1000 + 25);
    }
    meta(
      db,
      "status",
      verified
        ? "10 000 fiches avec justificatif de visibilité · export à contrôler"
        : "Seuil de 10 000 fiches à vérifier",
    );
  } finally {
    work.release();
    db.close();
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await collect(...process.argv.slice(2));
