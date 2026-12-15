export function branchScores(db, allowed = null, pending = null) {
  const roots = new Map();
  function root(id) {
    let v = id;
    while (roots.has(v) && roots.get(v) !== v) v = roots.get(v);
    while (id !== v) {
      const next = roots.get(id);
      roots.set(id, v);
      id = next;
    }
    return v;
  }
  for (const { a, b } of db.prepare("select a,b from links").iterate()) {
    if (allowed && (!allowed.has(a) || !allowed.has(b))) continue;
    const left = root(a),
      right = root(b);
    if (left !== right) roots.set(left, right);
  }
  const scores = new Map();
  let previous,
    group = [];
  function flush() {
    if (!group.length) return;
    const components = new Set(group.map((p) => root(p.id)));
    for (const { id, name } of group) {
      const row = scores.get(id) || { id, name, pending: 0, bridges: 0 };
      row.pending++;
      if (components.size > 1) row.bridges++;
      scores.set(id, row);
    }
    group = [];
  }
  for (const r of db
    .prepare(
      `with candidates as (select b target,a id from edges union select a,b from edges)
 select c.id,p.name,c.target from candidates c cross join people p on p.id=c.id
 cross join queue q on q.id=c.target where q.state='pending'
 and not exists(select 1 from review where id=c.target)
 and not exists(select 1 from protected_people where id=c.target)
 order by c.target`,
    )
    .iterate()) {
    if (allowed && (!allowed.has(r.id) || !pending.has(r.target))) continue;
    if (previous !== r.target) flush();
    previous = r.target;
    group.push(r);
  }
  flush();
  return [...scores.values()];
}
export function branchPicks(db, ranked) {
  const hasSummary = db
    .prepare("select 1 from sqlite_master where name='branch_totals'")
    .get();
  const rows = hasSummary
    ? db
        .prepare(
          "select id,name,pending,bridges from branch_totals join people using(id)",
        )
        .all()
    : branchScores(db);
  if (ranked)
    rows.sort(
      (a, b) =>
        b.bridges - a.bridges ||
        b.pending - a.pending ||
        a.name.localeCompare(b.name, "fr") ||
        a.id.localeCompare(b.id),
    );
  else {
    if (!rows.length)
      return db
        .prepare(
          "select id,name,0 pending,0 bridges from people where exists(select 1 from links where a=people.id or b=people.id) order by random() limit 3",
        )
        .all();
    for (let i = 0; i < Math.min(rows.length, 3); i++) {
      const j = i + Math.floor(Math.random() * (rows.length - i));
      [rows[i], rows[j]] = [rows[j], rows[i]];
    }
  }
  return rows.slice(0, 3);
}
