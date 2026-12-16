// The source adapter supplies its own identity namespace and adjacency list.
// Calls to next and finish belong inside short BEGIN IMMEDIATE transactions.
export function traversal(db, source, owner, leaseSource = source) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS walks(source TEXT,root TEXT,state TEXT,updated INTEGER,PRIMARY KEY(source,root));
 CREATE TABLE IF NOT EXISTS frontier(seq INTEGER PRIMARY KEY,source TEXT,root TEXT,id TEXT,depth INTEGER);
 CREATE INDEX IF NOT EXISTS frontier_top ON frontier(source,seq);
 CREATE TABLE IF NOT EXISTS visited(source TEXT,id TEXT,root TEXT,state TEXT,PRIMARY KEY(source,id));
 CREATE TABLE IF NOT EXISTS leases(source TEXT PRIMARY KEY,owner TEXT,expires INTEGER);
 `);
  const stmt = (q) => db.prepare(q);
  const push = stmt(
    "INSERT INTO frontier(source,root,id,depth) VALUES(?,?,?,?)",
  );
  const current = stmt(
    "SELECT * FROM frontier WHERE source=? ORDER BY seq DESC LIMIT 1",
  );
  const known = stmt("SELECT 1 FROM visited WHERE source=? AND id=?");
  const remove = stmt("DELETE FROM frontier WHERE seq=?");
  function lock(now) {
    const r = stmt(
      "INSERT INTO leases VALUES(?,?,?) ON CONFLICT(source) DO UPDATE SET owner=excluded.owner,expires=excluded.expires WHERE leases.expires<=? OR leases.owner=excluded.owner",
    ).run(leaseSource, owner, now + 180, now);
    if (!r.changes) throw Error("Source déjà réservée");
  }
  function next(seed, now = Math.floor(Date.now() / 1000)) {
    lock(now);
    for (;;) {
      const row = current.get(source);
      if (!row) {
        const root = seed();
        if (!root) return null;
        if (known.get(source, root)) throw Error("Racine déjà parcourue");
        stmt("INSERT INTO walks VALUES(?,?,'active',?)").run(source, root, now);
        push.run(source, root, root, 0);
        continue;
      }
      if (!known.get(source, row.id)) return row;
      remove.run(row.seq);
      close(row.root);
    }
  }
  function close(root) {
    if (current.get(source)) return;
    stmt(`UPDATE walks SET state=CASE WHEN EXISTS(
 SELECT 1 FROM visited WHERE source=? AND root=? AND state!='done')
 THEN 'review' ELSE 'exhausted' END, updated=unixepoch() WHERE source=? AND root=?`).run(
      source,
      root,
      source,
      root,
    );
  }
  function finish(row, neighbors, state = "done") {
    if (
      stmt("SELECT owner FROM leases WHERE source=?").get(leaseSource)?.owner !==
        owner ||
      current.get(source)?.seq !== row.seq
    )
      throw Error("Réservation perdue");
    remove.run(row.seq);
    stmt("INSERT INTO visited VALUES(?,?,?,?)").run(
      source,
      row.id,
      row.root,
      state,
    );
    // Reverse insertion makes the first parent the next stack entry.
    for (const id of [...new Set(neighbors)].reverse())
      if (!known.get(source, id)) push.run(source, row.root, id, row.depth + 1);
    close(row.root);
  }
  return {
    reserve: () => lock(Math.floor(Date.now() / 1000)),
    next,
    finish,
    release: () =>
      stmt("DELETE FROM leases WHERE source=? AND owner=?").run(leaseSource, owner),
  };
}
export function familyOrder(db, id) {
  return db
    .prepare(
      `SELECT DISTINCT CASE WHEN a=? THEN b ELSE a END AS other,
 CASE WHEN kind='parent' AND b=? THEN 0 WHEN kind='parent' THEN 1 WHEN kind='sibling' THEN 2 ELSE 3 END AS rank
 FROM (SELECT a,b,kind FROM links WHERE a=? OR b=? UNION ALL SELECT a,b,kind FROM edges WHERE a=? OR b=?)
 ORDER BY rank,other`,
    )
    .all(id, id, id, id, id, id)
    .map((r) => r.other);
}
