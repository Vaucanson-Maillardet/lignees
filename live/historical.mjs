// Verified lower bound for local display only. Never export an inferred
// death as a record of death or substitute this date for an event.
export const oldest = {
  birth: "1910-09-26",
  checked: "2026-12-15",
  source:
    "https://www.guinnessworldrecords.com/world-records/84549-oldest-person-living",
};
export function olderThanRecord(t) {
  if (!t || t.before || t.after || ![7, 8, 9, 10, 11].includes(t.precision))
    return false;
  const m = /^[+-](\d{4})-(\d{2})-(\d{2})T00:00:00Z$/.exec(t.time);
  if (!m || !Number(m[1])) return false;
  const [, y, mo, d] = m;
  if (t.precision < 9) {
    if (t.time.startsWith("-")) return true;
    const lastYear =
      t.precision === 7
        ? Math.ceil(Number(y) / 100) * 100
        : Math.floor(Number(y) / 10) * 10 + 9;
    return lastYear < 1800;
  }
  if (t.precision >= 10 && (+mo < 1 || +mo > 12)) return false;
  if (
    t.precision === 11 &&
    (+d < 1 || +d > new Date(Date.UTC(+y, +mo, 0)).getUTCDate())
  )
    return false;
  if (t.time.startsWith("-") || y < "1909") return true;
  if (!t.calendarmodel?.endsWith("/Q1985727")) return false;
  const latest =
    y +
    "-" +
    (t.precision === 9 ? "12" : mo) +
    "-" +
    (t.precision === 11 ? d : "31");
  return latest < oldest.birth;
}

// A recent birth overrides ancient activity. Without a birth, check both
// activity properties before relying on a period, article or relative.
export function consistentHistory(e) {
  const dated = (prop) =>
    (e.claims?.[prop] ?? []).filter(
      (c) => c.rank !== "deprecated" && c.mainsnak?.snaktype !== "somevalue",
    );
  const births = dated("P569");
  const dates = births.length ? births : [...dated("P1317"), ...dated("P2031")];
  return dates.every(
    (c) =>
      !c.qualifiers?.P1480 &&
      !c.qualifiers?.P5102 &&
      olderThanRecord(c.mainsnak?.datavalue?.value),
  );
}

export function historicalBasis(db, e) {
  // An approximate early birth cannot support visibility by itself. A
  // relative's independent date can still be checked for compatibility.
  if (!consistentHistory(e)) return historicalKin(db, e);
  const active = (e.claims?.P569 ?? []).filter(
    (c) => c.rank !== "deprecated" && c.mainsnak?.snaktype !== "somevalue",
  );
  if (active.length) {
    if (
      active.every(
        (c) =>
          c.id &&
          !c.qualifiers?.P1480 &&
          !c.qualifiers?.P5102 &&
          olderThanRecord(c.mainsnak?.datavalue?.value),
      )
    )
      return "age:" + oldest.birth;
    return null;
  }
  const reliable = (c) =>
    c.id &&
    ["normal", "preferred"].includes(c.rank) &&
    !c.qualifiers?.P1480 &&
    !c.qualifiers?.P5102;
  const periods = (e.claims?.P2348 ?? []).filter(
    (c) => c.rank !== "deprecated",
  );
  if (
    periods.length &&
    periods.every(
      (c) =>
        reliable(c) &&
        ["Q2815472", "Q17167", "Q6106068", "Q787204"].includes(
          c.mainsnak?.datavalue?.value?.id,
        ),
    )
  )
    return "ancient:period:" + periods[0].mainsnak.datavalue.value.id;
  for (const prop of ["P1317", "P2031"]) {
    const dates = (e.claims?.[prop] ?? []).filter(
      (c) => c.rank !== "deprecated",
    );
    if (
      dates.length &&
      dates.every(
        (c) =>
          reliable(c) &&
          olderThanRecord(c.mainsnak?.datavalue?.value) &&
          c.mainsnak.datavalue.value.time.startsWith("-"),
      )
    )
      return "ancient:activity:" + prop;
  }
  const ancient = ancientKin(db, e.id);
  if (ancient) return ancient;
  if (
    db
      .prepare(
        "select 1 from sqlite_master where type='table' and name='historical_articles'",
      )
      .get()
  ) {
    for (const c of e.claims?.P1343 ?? []) {
      if (!reliable(c)) continue;
      for (const q of c.qualifiers?.P805 ?? []) {
        const row = db
          .prepare(
            "select source from historical_articles where subject=? and article=? and published between 1 and 1899",
          )
          .get(e.id, q.datavalue?.value?.id ?? "");
        if (row) return "ancient:article:" + row.source;
      }
    }
  }
  // Require a sourced, unambiguous ascending statement from the child.
  const children = db
    .prepare(
      `select e.b,e.role,e.evidence,p.facts,p.source
    from edges e join people p on p.id=e.b
    where e.a=? and e.kind='parent' and e.role in ('father','mother') and e.a<>e.b
    and not exists(select 1 from review r where r.id in(e.a,e.b) and reason='identity')
    and not exists(select 1 from edges x where x.b=e.b and x.a<>e.a and x.kind='parent' and x.role=e.role)
    and not exists(select 1 from links x where x.b=e.b and x.a<>e.a and x.kind='parent' and x.role=e.role)`,
    )
    .all(e.id);
  for (const child of children) {
    const proof = JSON.parse(child.evidence);
    const matches = (f) =>
      f.source?.startsWith(child.source + "#" + child.b + "$") &&
      ["normal", "preferred"].includes(f.rank);
    if (
      !matches(proof) ||
      proof.property !== (child.role === "father" ? "P22" : "P25") ||
      proof.qualifiers?.P1039 ||
      proof.qualifiers?.P5102 ||
      proof.qualifiers?.P1480
    )
      continue;
    const births = JSON.parse(child.facts).filter(
      (f) => f.property === "P569" && f.rank !== "deprecated",
    );
    if (
      births.length &&
      births.every(
        (f) =>
          matches(f) &&
          !f.qualifiers?.P1480 &&
          !f.qualifiers?.P5102 &&
          olderThanRecord(f.time),
      )
    )
      return "child:" + oldest.birth + ":" + child.b;
  }
  return historicalKin(db, e);
}

// A historical date must be a statement about the direct relative, never
// another presumption. Conservative margins are for local display only.
export function historicalKin(db, e) {
  const rows = db
    .prepare(
      `select p.id,p.facts,p.source,p.birth,p.death,e.kind,e.evidence,e.a,e.b,e.role
      from edges e join people p on p.id=case when e.a=? then e.b else e.a end
     where (e.a=? or e.b=?) and e.a<>e.b
       and (p.death<'1800' or p.birth<'1700')
       and not exists(select 1 from review r where r.id in(e.a,e.b) and reason='identity')
       and not exists(select 1 from protected_people where id=p.id)
       order by e.kind in ('spouse','divorce') desc,p.id`,
    )
    .all(e.id, e.id, e.id);
  if (!rows.length) return null;
  const claims = e.claims ?? {};
  const birthYears = new Set();
  for (const prop of ["P569", "P570", "P1317", "P2031"]) {
    for (const c of claims[prop] ?? []) {
      if (c.rank === "deprecated" || c.mainsnak?.snaktype === "somevalue")
        continue;
      const time = c.mainsnak?.datavalue?.value;
      if (c.qualifiers?.P5102 || !olderThanRecord(time)) return null;
      const year = Number(time.time.slice(0, 5));
      const circumstances = c.qualifiers?.P1480;
      if (
        circumstances &&
        !(
          prop === "P569" &&
          c.id &&
          time.precision >= 9 &&
          year > 0 &&
          year < 1700 &&
          circumstances.length === 1 &&
          circumstances[0]?.datavalue?.value?.id === "Q5727902"
        )
      )
        return null;
      if (prop === "P569") birthYears.add(year);
    }
  }
  if (birthYears.size > 1) return null;
  const [birthYear] = birthYears;
  for (const row of rows) {
    const link = JSON.parse(row.evidence);
    const matches = (f, allowCirca = false) =>
      ["normal", "preferred"].includes(f.rank) &&
      f.source
        ?.toUpperCase()
        .startsWith((row.source + "#" + row.id + "$").toUpperCase()) &&
      (!f.qualifiers?.P1480 ||
        (allowCirca &&
          f.qualifiers.P1480.length === 1 &&
          f.qualifiers.P1480[0].id === "Q5727902")) &&
      !f.qualifiers?.P5102 &&
      !f.qualifiers?.P1039;
    if (!matches(link)) continue;
    const direct =
      (row.kind === "parent" &&
        (row.b === row.id
          ? link.property ===
            (row.role === "father" ? "P22" : row.role === "mother" ? "P25" : "")
          : link.property === "P40")) ||
      (row.kind === "sibling" && link.property === "P3373") ||
      (["spouse", "divorce"].includes(row.kind) && link.property === "P26");
    if (!direct) continue;
    if (
      row.kind === "parent" &&
      db
        .prepare(
          "select 1 from (select a,b,role from edges where kind='parent' and b=? union all select a,b,role from links where kind='parent' and b=?) where a<>? and role=?",
        )
        .get(row.b, row.b, row.a, row.role)
    )
      continue;
    const reverse = ["P22", "P25", "P40", "P26", "P3373"]
      .flatMap((prop) => claims[prop] ?? [])
      .filter((c) => c.mainsnak?.datavalue?.value?.id === row.id);
    if (
      reverse.some(
        (c) =>
          c.rank === "deprecated" ||
          c.qualifiers?.P1480 ||
          c.qualifiers?.P5102 ||
          c.qualifiers?.P1039,
      )
    )
      continue;
    const dates = JSON.parse(row.facts).filter(
      (f) => ["P569", "P570"].includes(f.property) && f.rank !== "deprecated",
    );
    if (
      !dates.length ||
      dates.some(
        (f) =>
          !matches(f, true) ||
          !olderThanRecord(f.time) ||
          f.time.precision < 9 ||
          !f.time.time.startsWith("+"),
      )
    )
      continue;
    const years = (prop) => [
      ...new Set(
        dates
          .filter((f) => f.property === prop)
          .map((f) => Number(f.time.time.slice(1, 5))),
      ),
    ];
    const b = years("P569"),
      d = years("P570");
    if (
      b.length > 1 ||
      d.length > 1 ||
      (b.length && !row.birth) ||
      (d.length && !row.death) ||
      b[0] > d[0] ||
      d[0] - b[0] > 125
    )
      continue;
    // A compatible circa date may accompany an independent, dated
    // statement. It must never supply the year quoted in the proof.
    const exact = (key) => dates.find((f) => f.property === key && matches(f));
    const dated =
      (d[0] < 1800 && exact("P570")) || (b[0] < 1700 && exact("P569"));
    if (!dated) continue;
    const key = dated.property;
    if (
      birthYear &&
      (Math.abs(birthYear - (b[0] ?? d[0])) > 125 ||
        (row.kind === "parent" &&
          row.b === row.id &&
          (b[0] ?? d[0]) < birthYear) ||
        (row.kind === "parent" && row.a === row.id && b[0] > birthYear))
    )
      continue;
    if (
      !row[dated.property === "P570" ? "death" : "birth"].startsWith(
        dated.time.time.slice(1, 5),
      )
    )
      continue;
    return (
      "kin:" +
      link.property +
      ":" +
      key +
      ":" +
      years(key)[0] +
      ":" +
      dated.source
    );
  }
  return null;
}

// Only direct family statements anchored in an actual ancient date. No
// propagation through another estimate, free-text label or unrelated mention.
export function ancientKin(db, id) {
  const rows = db
    .prepare(
      `select e.evidence,e.kind,p.id,p.source,p.facts from edges e
    join people p on p.id=case when e.a=? then e.b else e.a end
    where (e.a=? or e.b=?) and e.a<>e.b and e.kind in ('parent','sibling','spouse','divorce')
    and (p.birth like '-%' or p.death like '-%')
    and (e.kind<>'parent' or e.role is null or (
      not exists(select 1 from edges x where x.b=e.b and x.a<>e.a and x.kind='parent' and x.role=e.role)
      and not exists(select 1 from links x where x.b=e.b and x.a<>e.a and x.kind='parent' and x.role=e.role)))
    and not exists(select 1 from review r where r.id in(e.a,e.b) and reason='identity')`,
    )
    .all(id, id, id);
  for (const row of rows) {
    const proof = JSON.parse(row.evidence);
    if (
      !["P22", "P25", "P40", "P3373", "P26"].includes(proof.property) ||
      proof.rank === "deprecated" ||
      proof.qualifiers?.P1480 ||
      proof.qualifiers?.P5102 ||
      proof.qualifiers?.P1039
    )
      continue;
    if (
      !proof.source
        ?.toUpperCase()
        .startsWith((row.source + "#" + row.id + "$").toUpperCase())
    )
      continue;
    const dates = JSON.parse(row.facts).filter(
      (f) => ["P569", "P570"].includes(f.property) && f.rank !== "deprecated",
    );
    const ancient = (t) =>
      t?.time?.startsWith("-") &&
      /^-[0-9]{4,}-\d\d-\d\dT00:00:00Z$/.test(t.time) &&
      Number(t.time.split("-")[1]) > 0 &&
      t.precision >= 7;
    const fact = dates.find(
      (f) =>
        ancient(f.time) &&
        !f.qualifiers?.P1480 &&
        !f.qualifiers?.P5102 &&
        olderThanRecord(f.time) &&
        f.source
          ?.toUpperCase()
          .startsWith((row.source + "#" + row.id + "$").toUpperCase()),
    );
    if (fact && dates.every((f) => ancient(f.time) || olderThanRecord(f.time)))
      return "ancient:" + row.id + ":" + proof.property;
  }
  return null;
}
