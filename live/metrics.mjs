import { familyIndex, qualify } from "./quality.mjs";

// Count the same retained edges as the tree. Anonymous edges can connect a
// public card that otherwise has no usable link, without disclosing any ID.
export function treeSummary(db, checks = familyIndex(db)) {
  const linked = new Set();
  let retained = 0;
  const reviews = [];
  for (const l of db
    .prepare('select a as "from",b as "to",kind from links order by rowid')
    .iterate()) {
    if (!qualify(checks, l)) {
      reviews.push({
        from: l.from,
        to: l.to,
        kind: l.kind,
        reason: l.doubt || "Boucle de filiation",
      });
      continue;
    }
    retained++;
    linked.add(l.from);
    linked.add(l.to);
  }
  return { linked, retained, excluded: reviews.length, reviews };
}
export function metrics(
  db,
  relations,
  summary = treeSummary(db),
  locks = { people: [], links: [] },
) {
  const all = (q) => db.prepare(q).all();
  const count = (q) => db.prepare("select count(*) n from " + q).get().n;
  const total = count(relations ? "links" : "people");
  const timeline = relations
    ? count("sqlite_master where type='table' and name='link_counts'")
      ? all(
          "select at,total from link_counts where seq in (select max(seq) from link_counts group by at/60 union select min(seq) from link_counts) order by seq",
        )
      : []
    : all(
        "select max(created) at,sum(count(*)) over(order by created/60) total from people group by created/60 order by at",
      );
  const parts = relations
    ? all("select kind,count(*) n from links group by kind order by n desc")
    : all(
        "select case when birth is not null and death is not null then 'both' when birth is not null then 'birth' when death is not null then 'death' else 'unknown' end kind,count(*) n from people group by 1 order by n desc",
      );
  const top = relations
    ? all(
        "with pairs as (select a id,b other from links union select b,a from links) select p.id,p.name,count(*) n from pairs join people p using(id) group by p.id order by n desc,p.name limit 5",
      )
    : all(
        "select id,name,created from people order by created desc,rowid desc limit 5",
      );
  const { linked, retained, excluded } = summary;
  const anonymous = locks.people.length;
  const other = new Set();
  for (const { from, to } of locks.links) {
    if (!linked.has(from)) other.add(from);
    if (!linked.has(to)) other.add(to);
  }
  const free =
    (relations ? count("people") : total) +
    anonymous -
    linked.size -
    other.size;
  return {
    total,
    free,
    retained,
    excluded,
    anonymous,
    anonymousLinks: locks.links.length,
    parts,
    top,
    timeline,
    contributors: contributors(db),
  };
}

export function contributors(db, anonymous = false) {
  const exists = (name) =>
    db
      .prepare("select 1 from sqlite_master where type='table' and name=?")
      .get(name);
  if (!exists("edit_log"))
    return exists("contribution_totals")
      ? db.prepare("select * from contribution_totals").all()
      : [];
  const group = anonymous
    ? "case when actor like 'humain:%' then 'Humains' else 'Agents' end"
    : "actor";
  return db
    .prepare(
      `select ${group} as author, sum(kind='fiche') cards,sum(kind='lien') links,
 sum(kind in ('dates','faits','preuves') and undo_of is null) edits,count(undo_of) undos,
 min(at) firstAt,max(at) lastAt from edit_log group by 1 order by lastAt desc,author`,
    )
    .all();
}
