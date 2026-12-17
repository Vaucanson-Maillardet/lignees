const revision =
  /^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=[1-9]\d*$/;
export function excluded(db) {
  return new Set(
    db
      .prepare(
        "select id from protected_people union select id from review where reason='identity'",
      )
      .all()
      .map((row) => row.id),
  );
}
// A backup can predate the visibility registry. The current proof must cover
// the same revision in both the working database and the exported edition.
export function visibility(current, blocked, onProof) {
  if (
    !current
      .prepare(
        "select 1 from sqlite_master where type='table' and name='visibility_proofs'",
      )
      .get()
  )
    throw Error("Contrôle de publication refusé");
  const proofs = new Map();
  for (const { id, source, basis } of current
    .prepare(
      "select p.id,p.source,v.basis from people p left join visibility_proofs v on p.id=v.id and p.source=v.source and v.checked between 1 and unixepoch()",
    )
    .iterate()) {
    if (
      !blocked.has(id) &&
      /^L[0-9a-f]{12}$/.test(id) &&
      source.startsWith("lignees:" + id + "@") &&
      ["death", "birth100", "attested"].includes(basis)
    ) {
      proofs.set(id, source);
      onProof?.(basis === "death" ? "P570" : "P569");
    } else if (
      !blocked.has(id) &&
      /^Q[1-9][0-9]*$/.test(id) &&
      revision.test(source) &&
      (["P570", "P569", "P1317", "P2031"].includes(basis) ||
        /^https:\/\/[a-z0-9-]+\.wikipedia\.org\/wiki\/[^?#\s]+$/.test(basis))
    ) {
      proofs.set(id, source);
      onProof?.(basis);
    } else blocked.add(id);
  }
  return proofs;
}
// A count of visibility evidence is never a review of identity or kinship.
export function visibilityTotals(db, root) {
  const totals = { documentedDeath: 0, historical: 0, article: 0 };
  const proofs = visibility(db, excluded(db), (basis) => {
    if (basis === "P570") totals.documentedDeath++;
    else if (basis.startsWith("https:")) totals.article++;
    else totals.historical++;
  });
  return { ...totals, supported: proofs.size, rootVisible: proofs.has(root) };
}

export function publicCount(db) {
  return visibility(db, excluded(db)).size;
}

// Below the threshold the raw count is already an upper bound. Only check
// the full registry at request boundaries, never on a rendering timer.
export function publicGoal(db, target = 10000) {
  if (db.prepare("select 1 from sqlite_master where name='campaign'").get())
    throw Error("Objectif réservé à la base de collecte locale");
  const total = db.prepare("select count(*) n from people");
  const version = db.prepare("pragma data_version");
  let previous, changes, previousTotal, eligible;
  return () => {
    const n = total.get().n;
    if (n < target) return false;
    const v = version.get().data_version;
    const written = db.prepare("select total_changes() n").get().n;
    if (v !== previous || changes !== written || previousTotal !== n) {
      eligible = publicCount(db);
      previous = v;
      changes = written;
      previousTotal = n;
    }
    return eligible >= target;
  };
}
