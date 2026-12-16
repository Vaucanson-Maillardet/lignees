import { dateIndex, calendarReview, normalizeComparisons } from "./date.mjs";
import { DatabaseSync } from "node:sqlite";
import { quality, familyIndex, annotateFamily } from "./quality.mjs";
import { readFileSync } from "node:fs";
import { orderedAudit } from "./ordered-audit.mjs";
const planAt = process.argv.indexOf("--ordered");
const plan =
  planAt === -1
    ? null
    : JSON.parse(readFileSync(process.argv[planAt + 1], "utf8"));
const db = new DatabaseSync(process.argv[2], { readOnly: true });
const kin = db.prepare(
  "select l.a as 'from',l.b as 'to',l.role,l.kind,l.source,l.evidence,p.id,p.birth,p.death from links l join people p on p.id=case when l.a=? then l.b else l.a end where l.a=? or l.b=?",
);
const counts = {};
let total = 0,
  sum = 0;
db.exec("begin");
const audit = planAt === -1 ? null : orderedAudit(db, plan);
const checks = familyIndex(db);
const notes = dateIndex(db);
notes.refresh(0);
for (const row of db
  .prepare("select id,name,birth,death,description,source,facts from people")
  .iterate()) {
  const links = kin
    .all(row.id, row.id, row.id)
    .map((l) => ({ ...l, other: notes.apply(l) }));
  const facts = JSON.parse(row.facts);
  notes.apply(row);
  normalizeComparisons(facts, row);
  calendarReview(facts, row);
  annotateFamily({ ...row, links }, checks);
  const q = quality({ ...row, links, facts });
  total++;
  sum += q.score;
  for (const issue of q.issues) counts[issue] = (counts[issue] || 0) + 1;
  audit?.observe({ ...row, links, facts }, q.issues);
  if (!audit && q.issues.length && process.argv.includes("--details"))
    console.log(JSON.stringify({ id: row.id, ...q }));
}
console.log({ total, average: total ? Math.round(sum / total) : null, counts });
if (audit) console.log(JSON.stringify(audit.report()));
db.close();
