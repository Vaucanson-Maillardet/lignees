import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { liveServer } from "../live/server.mjs";
import { initLocal } from "../live/deceased.mjs";

// Fictive data only. A base filled by research agents must not read as
// "Pause · collecte arrêtée" because no Wikidata walk is running.
test("les versements des agents s'affichent comme une activité, pas comme une pause", async (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), "lignees-agents-")),
    file = join(dir, "base.db");
  const db = new DatabaseSync(file);
  db.exec(fs.readFileSync("live/schema.sql", "utf8"));
  initLocal(db);
  db.exec(
    "create table if not exists leases(source text,owner text,expires integer);" +
      "insert or replace into meta(key,value) values('status','Exploration Wikidata');" +
      "insert into people(id,name,normalized,birth,source,facts) values('L0123456789ab','Alex Fictif','alex fictif','1700','lignees:L0123456789ab@000000000000','[]');" +
      "insert into changes(id) values('L0123456789ab')",
  );
  const s = await liveServer(file, 50, {});
  t.after(async () => {
    const closed = once(s, "close");
    s.close();
    s.closeAllConnections();
    await closed;
    db.close();
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const get = () =>
    fetch("http://127.0.0.1:" + s.address().port + "/api/stats", {
      headers: { "sec-fetch-site": "same-origin", "x-lignees-reader": "1" },
    }).then((r) => r.json());
  let stats = await get();
  assert.equal(stats.status, "En attente");
  assert.equal(stats.agents, 0);
  db.exec(
    "insert into local_log(agent,id,action) values('recherche','L0123456789ab','ajout')",
  );
  stats = await get();
  assert.equal(stats.status, "Ajouts des agents de recherche");
  assert.equal(stats.agents, 1);
  assert.equal(stats.last.id, "L0123456789ab");
  // A living person's card, written last, is never announced.
  db.exec(
    "insert into people(id,name,normalized,birth,source,facts) values('L0123456789ac','Camille Vivante','camille vivante','1990','lignees:L0123456789ac@000000000000','[]');" +
      "insert into protected_people(id,source) values('L0123456789ac','lignees:L0123456789ac@000000000000');" +
      "insert into changes(id) values('L0123456789ac')",
  );
  stats = await get();
  assert.equal(stats.last.id, "L0123456789ab");
});
