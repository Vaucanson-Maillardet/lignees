import { DatabaseSync } from "node:sqlite";
import { quality } from "./quality.mjs";
const db = new DatabaseSync(process.argv[2], { readOnly: true });
const kin = db.prepare(
  "select l.a as 'from',l.kind,p.birth,p.death from links l join people p on p.id=case when l.a=? then l.b else l.a end where l.a=? or l.b=?",
);
const counts = {};
let total = 0,
  sum = 0;
db.exec("begin");
for (const row of db
  .prepare("select id,name,birth,death,source,facts from people")
  .iterate()) {
  const links = kin
    .all(row.id, row.id, row.id)
    .map((l) => ({ ...l, other: l }));
  const q = quality({ ...row, links, facts: JSON.parse(row.facts) });
  total++;
  sum += q.score;
  for (const issue of q.issues) counts[issue] = (counts[issue] || 0) + 1;
  if (q.issues.length && process.argv.includes("--details"))
    console.log(JSON.stringify({ id: row.id, ...q }));
}
console.log({ total, average: total ? Math.round(sum / total) : null, counts });
db.close();
