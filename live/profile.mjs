import { ancientKin, historicalKin } from "./historical.mjs";
const datedRelative = (db, e) => historicalKin(db, e) || ancientKin(db, e.id);
// Enrich only existing cards. Never add a person, a relationship or a traversal task.
const valid = (id) => /^Q[1-9]\d*$/.test(id);
const sourceOf = (e) =>
  "https://www.wikidata.org/w/index.php?oldid=" + e.lastrevid;
const named = new Set(["given", "family", "language", "religion"]);
// Only vocabulary may follow an explicit, single-hop Wikidata redirect.
// The recorded person, the original target and the family stack stay intact.
export function labelEntity(id, entities, redirects = []) {
  const direct = entities[id];
  if (direct?.id === id && !direct.redirects) return direct;
  const choices = new Set();
  for (const link of [
    ...(Array.isArray(redirects) ? redirects : Object.values(redirects ?? {})),
    ...Object.values(entities).map((e) => e?.redirects),
  ]) {
    if (link?.from === id && valid(link.to) && link.to !== id)
      choices.add(link.to);
  }
  if (choices.size !== 1) return;
  const [target] = choices;
  const row = direct?.id === target ? direct : entities[target];
  if (
    row?.id === target &&
    (!row.redirects ||
      (row.redirects.from === id && row.redirects.to === target))
  )
    return row;
}
const date = (v) => {
  const d = v?.time?.split("T")[0].replace(/^\+/, "");
  if (!d || v.precision < 9) return;
  return d.slice(
    0,
    v.precision === 9 ? -6 : v.precision === 10 ? -3 : undefined,
  );
};

export function religionFacts(e, basis) {
  if (!valid(e.id) || !Number.isSafeInteger(e.lastrevid) || !basis) return [];
  const article = /^https:\/\/[a-z0-9-]+\.wikipedia\.org\/wiki\/[^?#\s]+$/.test(
    basis,
  );
  if (
    !article &&
    !/^(?:P570|P569|P1317|P2031)$/.test(basis) &&
    !/^(age|child|ancient|kin):/.test(basis)
  )
    return [];
  const result = [];
  for (const c of e.claims?.P140 ?? []) {
    const target = c.mainsnak?.datavalue?.value?.id;
    if (
      !valid(target) ||
      !["normal", "preferred"].includes(c.rank) ||
      !c.id?.toUpperCase().startsWith(e.id + "$") ||
      !/^[qQ]\d+\$[\w-]+$/.test(c.id) ||
      c.qualifiers?.P1480 ||
      c.qualifiers?.P5102
    )
      continue;
    // For living public figures require a citation beyond the Wikidata statement.
    const refs = (c.references ?? []).filter((r) => r.hash && r.snaks);
    if (
      article &&
      !refs.some((r) =>
        ["P248", "P854"].some((k) =>
          r.snaks[k]?.some((s) => s.datavalue?.value),
        ),
      )
    )
      continue;
    const qualifiers = Object.fromEntries(
      Object.entries(c.qualifiers ?? {}).map(([key, list]) => [
        key,
        list.map((s) => s.datavalue?.value).filter(Boolean),
      ]),
    );
    result.push({
      kind: "religion",
      property: "P140",
      label: "Religion ou conviction",
      target,
      value: target,
      source: sourceOf(e) + "#" + c.id,
      rank: c.rank,
      captured: new Date().toISOString().slice(0, 10),
      refs: refs.map((r) => r.hash),
      qualifiers,
      date: date(qualifiers.P580?.[0]),
      end: date(qualifiers.P582?.[0]),
    });
  }
  return result;
}

export function profileWork(db, source) {
  if (db.prepare("select 1 from sqlite_master where name='campaign'").get())
    throw Error("Base de collecte locale requise");
  db.exec(`create table if not exists profile_checks(id text primary key, source text, state text, checked integer);
    create table if not exists profile_label_checks(id text primary key, resolved text, checked integer);
    create table if not exists profile_labels(id text primary key, priority integer, retry integer default 0,
      revision integer, checked integer);`);
  const known = db.prepare(
    "select 1 from labels where id=? and label is not null and label<>id and label<>''",
  );
  const need = db.prepare(`insert into profile_labels(id,priority) values(?,?)
    on conflict(id) do update set priority=min(priority,excluded.priority) where priority>excluded.priority`);
  const mark = db.prepare(
    "insert or replace into profile_checks values(?,?,?,unixepoch())",
  );
  const visible = `not exists(select 1 from protected_people where id=p.id)
    and not exists(select 1 from review where id=p.id and reason='identity')`;
  const prior =
    db.prepare(`select distinct p.id,p.facts,exists(select 1 from visited where source=? and id=p.id) as active
    from needs n join uses u on u.target=n.id join people p on p.id=u.person
    left join labels l on n.id=l.id
    where (l.label is null or l.label=n.id or l.label='') and ${visible}`);
  function remember(facts, active) {
    for (const f of facts)
      if (
        named.has(f.kind) &&
        valid(f.target) &&
        f.rank !== "deprecated" &&
        !known.get(f.target)
      )
        need.run(f.target, f.kind === "religion" ? 0 : active ? 1 : 2);
  }
  db.exec("begin immediate");
  try {
    for (const row of prior.all(source))
      remember(JSON.parse(row.facts), row.active);
    db.exec("commit");
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
  const labels =
    db.prepare(`select n.id from profile_labels n where n.checked is null and (n.retry<=unixepoch()
      or not exists(select 1 from profile_label_checks where id=n.id))
    and not exists(select 1 from protected_people where id=n.id)
    and not exists(select 1 from review where id=n.id and reason='identity')
    order by priority,rowid limit 25`);
  const candidates =
    db.prepare(`select p.id,length(cast(p.facts as blob)) as bytes from people p
    join visibility_proofs v on p.id=v.id and p.source=v.source and v.checked between 1 and unixepoch()
    left join visited x on p.id=x.id and x.source=?
    where ${visible} and p.id glob 'Q[1-9]*'
    and not exists(select 1 from profile_checks c where p.id=c.id and p.source=c.source)
    order by x.id is null,x.rowid,p.rowid desc limit 10`);
  const person = db.prepare(`select p.id,p.source,p.facts,v.basis from people p
    join visibility_proofs v on p.id=v.id and p.source=v.source and v.checked between 1 and unixepoch()
    where p.id=? and ${visible}`);
  let nameBatches = 0;
  const protectedRows = db.prepare(`select h.id,h.source,count(*) as anchors
    from visited v join protected_people h on h.id=v.id
    join edges e on h.id=e.a or h.id=e.b
    join people p on p.id=case when e.a=h.id then e.b else e.a end
    where v.source=? and (p.death<'1800' or p.birth<'1700')
    and not exists(select 1 from review r where r.id=h.id and r.reason='identity')
    and not exists(select 1 from profile_checks c where c.id=h.id and c.source=h.source and c.state<>'review')
    group by h.id order by anchors desc,h.id`);
  function recheck(task, e, ingest) {
    const row = db
      .prepare(
        "select id,source from protected_people where id=? and source=? and not exists(select 1 from review where id=? and reason='identity')",
      )
      .get(task.ids[0], task.revision, task.ids[0]);
    if (!row) return;
    if (e?.id !== row.id || sourceOf(e) !== row.source)
      return mark.run(row.id, row.source, "historical-revision");
    if (!datedRelative(db, e))
      return mark.run(row.id, row.source, "historical-conflict");
    if (!ingest(db, e, { recheck: true }))
      return mark.run(row.id, row.source, "historical-review");
    register(row.id);
  }
  function next() {
    for (const row of protectedRows.all(source))
      if (valid(row.id) && datedRelative(db, row))
        return { type: "historical", ids: [row.id], revision: row.source };
    const keys = labels
      .all()
      .map((r) => r.id)
      .filter(valid);
    if (keys.length && nameBatches < 2) return { type: "labels", ids: keys };
    const ids = [];
    let bytes = 0;
    for (const row of candidates.all(source)) {
      if (!valid(row.id)) continue;
      if (ids.length && bytes + row.bytes > 160000) break;
      bytes += row.bytes;
      ids.push(row.id);
    }
    return ids.length
      ? { type: "claims", ids }
      : keys.length
        ? { type: "labels", ids: keys }
        : null;
  }
  const changed = db.prepare("insert into changes(id) values(?)");
  function register(id) {
    const p = person.get(id);
    if (!p) return;
    const facts = JSON.parse(p.facts);
    remember(facts, true);
    mark.run(
      id,
      p.source,
      facts.some((f) => f.kind === "religion") ? "recorded" : "none",
    );
  }
  function apply(task, entities, redirects) {
    const updates = new Set();
    for (const id of task.ids) {
      const e =
        task.type === "labels"
          ? labelEntity(id, entities, redirects)
          : entities[id];
      const exact =
        e &&
        e.id === id &&
        Number.isSafeInteger(e.lastrevid) &&
        e.lastrevid > 0;
      if (task.type === "labels") {
        const label = [
          "fr",
          "mul",
          "en",
          "de",
          "es",
          "it",
          "ja",
          "zh",
          "ar",
          "ru",
          "pt",
          "nl",
          ...Object.keys(e?.labels ?? {}).sort(),
        ]
          .map((k) => e?.labels?.[k]?.value?.trim())
          .find((t) => t && !valid(t));
        const safe =
          e &&
          valid(e.id) &&
          Number.isSafeInteger(e.lastrevid) &&
          e.lastrevid > 0 &&
          !db
            .prepare(
              "select id from protected_people where id=? union all select id from review where id=? and reason='identity' union all select id from people where id=?",
            )
            .get(e.id, e.id, e.id);
        db.prepare(
          "insert or replace into profile_label_checks values(?,?,unixepoch())",
        ).run(id, safe ? e.id : null);
        if (!label || !safe) {
          db.prepare(
            "update profile_labels set retry=unixepoch()+86400 where id=?",
          ).run(id);
          continue;
        }
        db.prepare(
          `insert into labels(id,label,source) values(?,?,?) on conflict(id) do update set
          label=excluded.label where labels.label is null or labels.label=labels.id or labels.label=''`,
        ).run(id, label, "https://www.wikidata.org/wiki/" + id);
        db.prepare(
          "update profile_labels set revision=?,checked=unixepoch() where id=?",
        ).run(e.lastrevid, id);
        for (const row of db
          .prepare("select person from uses where target=?")
          .iterate(id))
          updates.add(row.person);
        continue;
      }
      const p = person.get(id);
      if (!p) continue;
      if (
        !exact ||
        p.source !== sourceOf(e) ||
        !e.claims?.P31?.some(
          (c) =>
            c.rank !== "deprecated" &&
            c.mainsnak?.datavalue?.value?.id === "Q5",
        )
      ) {
        mark.run(id, p.source, "review");
        continue;
      }
      const facts = JSON.parse(p.facts);
      const fresh = religionFacts(e, p.basis).filter(
        (f) => !facts.some((g) => g.source === f.source),
      );
      if (fresh.length) {
        db.prepare("update people set facts=? where id=? and source=?").run(
          JSON.stringify([...facts, ...fresh]),
          id,
          p.source,
        );
        for (const f of fresh) {
          db.prepare("insert or ignore into uses values(?,?)").run(
            f.target,
            id,
          );
          if (!known.get(f.target))
            db.prepare("insert or ignore into needs values(?,0)").run(f.target);
        }
        updates.add(id);
      }
      register(id);
    }
    for (const id of updates) changed.run(id);
    nameBatches = task.type === "labels" ? nameBatches + 1 : 0;
  }
  return { next, apply, register, recheck };
}
