import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { liveServer } from "../live/server.mjs";
import { setOwnerCard } from "../live/deceased.mjs";

// Fictive data only. After the family joined the atlas, the frozen family
// copy is never served again and "Ma famille" opens the owner's card.
test("une famille migrée n'est plus servie depuis la copie figée, la fiche d'accueil vient de la base", async (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), "lignees-home-")),
    file = join(dir, "base.db"),
    key = crypto.randomBytes(32);
  const db = new DatabaseSync(file);
  db.exec(fs.readFileSync("live/schema.sql", "utf8"));
  db.exec(
    "insert into people(id,name,normalized,birth,source,facts) values('L0123456789ab','Alex Fictif','alex fictif','1990','lignees:L0123456789ab@000000000000','[]');insert into changes(id) values('L0123456789ab')",
  );
  const rows = [{ name: "Ancien Fictif", label: "", note: "", tasks: [] }],
    links = [],
    iv = crypto.randomBytes(12),
    c = crypto.createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(JSON.stringify([rows.length, links])));
  const box = Buffer.concat([
    c.update(JSON.stringify(rows)),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64");
  fs.writeFileSync(
    file + ".family.enc",
    JSON.stringify({ count: 1, links, iv: iv.toString("base64"), box }),
  );
  fs.writeFileSync(join(dir, "Acces-Lignees.cle"), key);
  assert.throws(() => setOwnerCard(db, "L999999999999", { apply: true }));
  assert.match(setOwnerCard(db, "L0123456789ab"), /Contrôle/);
  assert.equal(
    db.prepare("select 1 from meta where key='owner_card'").get(),
    undefined,
  );
  setOwnerCard(db, "L0123456789ab", { apply: true });
  const servers = [];
  t.after(async () => {
    for (const s of servers) {
      const closed = once(s, "close");
      s.close();
      s.closeAllConnections();
      await closed;
    }
    db.close();
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  });
  async function start(options) {
    const s = await liveServer(file, 900, options);
    servers.push(s);
    await new Promise((r) => s.listen(0, "127.0.0.1", r));
    const base = "http://127.0.0.1:" + s.address().port;
    return (route) =>
      fetch(base + route, {
        headers: { "sec-fetch-site": "same-origin", "x-lignees-reader": "1" },
      }).then((r) => r.json());
  }
  const local = await start({ accountDir: dir, localPreview: true });
  assert.equal((await local("/api/account/private"))[0].name, "Ancien Fictif");
  assert.deepEqual(await local("/api/home"), { id: "L0123456789ab" });
  db.exec("insert into meta values('family_migrated','2026-12-17')");
  assert.equal(await local("/api/account/private"), null);
  assert.equal(await local("/api/family"), null);
  const edition = await start({ edition: true });
  assert.equal(await edition("/api/home"), null);
});
