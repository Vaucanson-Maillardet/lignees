import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { existsSync, readFileSync } from "node:fs";
export const campaign = "atlas-2026-12-15";
import { createHash } from "node:crypto";
export function campaignKey(db) {
  const hash = createHash("sha256").update("lot,position,wikidata\n");
  for (const r of db
    .prepare("SELECT lot,position,id FROM campaign ORDER BY position")
    .iterate())
    hash.update([r.lot, r.position, r.id].join(",") + "\n");
  return "atlas-" + hash.digest("hex").slice(0, 12);
}
export function edition(db) {
  const stored = db
    .prepare("SELECT value FROM meta WHERE key='campaign'")
    .get()?.value;
  if (stored === undefined) return campaign;
  if (stored !== campaignKey(db))
    throw Error("La liste des pistes ne correspond pas à la campagne");
  return stored;
}
export function reservation(lot, version = campaign) {
  if (version !== campaign && !/^atlas-[0-9a-f]{12}$/.test(version))
    throw Error("Campagne invalide");
  if (!/^[1-9]\d*$/.test(String(lot))) throw Error("Numéro de lot invalide");
  const file = new URL(
    "../campagnes/" + version + "/" + lot + ".txt",
    import.meta.url,
  );
  if (!existsSync(file)) return null;
  return parseReservation(readFileSync(file, "utf8"));
}
export function parseReservation(body) {
  const [owner, state, ...rest] = body.trim().split(/\s+/);
  if (
    rest.length ||
    !/^@[a-zA-Z0-9-]{1,39}$/.test(owner) ||
    !["active", "review", "done"].includes(state)
  )
    throw Error("Réservation invalide");
  return { owner, state };
}
export function lotPlan(db, lot) {
  if (
    !Number.isSafeInteger(lot) ||
    lot < 1 ||
    !db.prepare("select 1 from campaign where lot=?").get(lot)
  )
    throw Error("Lot inconnu");
  const first = db.prepare(
    "select c.id from campaign c join queue q using(id) where c.lot=? and q.state='pending' order by c.position limit 1",
  );
  return { next: () => first.get(lot) || null, advance() {}, release() {} };
}
export function receipt(db, lot) {
  lotPlan(db, lot);
  const rows = db
    .prepare(
      "select c.position,q.state,p.source from campaign c join queue q using(id) left join people p using(id) where c.lot=? order by c.position",
    )
    .all(lot);
  if (rows.some((r) => r.state === "pending")) throw Error("Lot incomplet");
  const evidence = rows.flatMap((r) => {
    const revision = r.source?.match(
      /^https:\/\/www\.wikidata\.org\/w\/index\.php\?oldid=(\d+)$/,
    )?.[1];
    return revision ? [[r.position, revision]] : [];
  });
  return { campaign: edition(db), lot, processed: rows.length, evidence };
}
export function report(db) {
  const campaign = edition(db);
  const lots = db
    .prepare(
      "select c.lot,count(*) total,sum(q.state='pending') pending,sum(q.state='unresolved') unresolved from campaign c join queue q using(id) group by c.lot order by c.lot",
    )
    .all();
  const available = lots.find(
    (l) => l.pending && !reservation(l.lot, campaign),
  );
  const remaining = db
    .prepare("select count(*) n from queue where state='pending'")
    .get().n;
  const review = db.prepare("select count(*) n from review").get().n;
  const unresolved = db
    .prepare("select count(*) n from queue where state='unresolved'")
    .get().n;
  const next = available
    ? "Réserver le prochain lot Wikidata"
    : remaining
      ? "Terminer les réservations ou publier les nouvelles pistes"
      : review || unresolved
        ? "Examiner les cas en attente"
        : "Vérifier la clôture Wikimedia puis examiner les nouvelles sources";
  return {
    campaign,
    remaining,
    review,
    unresolved,
    next,
    available: available?.lot ?? null,
  };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [, , file, lot, mode] = process.argv;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (mode === "--receipt")
      console.log(JSON.stringify(receipt(db, Number(lot))));
    else if (!lot) console.log(report(db));
    else {
      lotPlan(db, Number(lot));
      console.log(reservation(lot, edition(db)) || "Lot non réservé");
      for (const r of db
        .prepare(
          "select c.id,q.state from campaign c join queue q using(id) where lot=? order by position",
        )
        .iterate(Number(lot)))
        console.log(r.state, "https://www.wikidata.org/wiki/" + r.id);
    }
  } finally {
    db.close();
  }
}
