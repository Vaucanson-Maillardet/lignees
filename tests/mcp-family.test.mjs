import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { liveServer } from "../live/server.mjs";

// Synthetic family only: two fictitious people and one parent link.
test(
  "le MCP local écrit dans la famille privée et marque les liens à vérifier",
  {
    timeout: 20000,
  },
  async (t) => {
    const dir = fs.mkdtempSync(join(tmpdir(), "lignees-mcp-")),
      file = join(dir, "base.db"),
      key = crypto.randomBytes(32);
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const db = new DatabaseSync(file);
    db.exec(fs.readFileSync("live/schema.sql", "utf8"));
    db.close();
    const rows = [
        { name: "Alpha Fictif", label: "", note: "", tasks: [] },
        { name: "Beta Fictif", label: "", note: "", tasks: [] },
      ],
      links = [[1, 0, 0]],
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
      JSON.stringify({ count: 2, links, iv: iv.toString("base64"), box }),
    );
    fs.writeFileSync(join(dir, "Acces-Lignees.cle"), key);
    const server = await liveServer(file, 900, { accountDir: dir });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    t.after(() => server.close());
    const port = server.address().port;
    assert.ok(fs.existsSync(join(dir, "agent.jeton")));
    // Without the token, the edit route stays closed.
    const anonymous = await fetch(
      "http://127.0.0.1:" + port + "/api/account/family",
    );
    assert.equal(anonymous.status, 403);

    const child = spawn(
      process.execPath,
      [fileURLToPath(new URL("../live/mcp.mjs", import.meta.url))],
      {
        env: {
          ...process.env,
          LIGNEES_PORT: String(port),
          LIGNEES_ACCOUNT_DIR: dir,
          LIGNEES_FAMILY_WRITE: "1",
        },
      },
    );
    t.after(() => child.kill());
    child.stdout.setEncoding("utf8");
    const pending = new Map();
    let buffer = "";
    child.stdout.on("data", (s) => {
      buffer += s;
      let i;
      while ((i = buffer.indexOf("\n")) >= 0) {
        const m = JSON.parse(buffer.slice(0, i));
        buffer = buffer.slice(i + 1);
        pending.get(m.id)?.(m);
      }
    });
    let n = 0;
    const rpc = (method, params) =>
      new Promise((resolve) => {
        const id = ++n;
        pending.set(id, resolve);
        child.stdin.write(
          JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
        );
      });
    await rpc("initialize", {
      protocolVersion: "2025-11-25",
      clientInfo: { name: "test", version: "1" },
      capabilities: {},
    });
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) +
        "\n",
    );
    const listed = await rpc("tools/list");
    const names = listed.result.tools.map((x) => x.name);
    for (const name of [
      "lignees_famille_lister",
      "lignees_famille_ajouter_personne",
      "lignees_famille_modifier_personne",
      "lignees_famille_ajouter_lien",
      "lignees_famille_ajouter_source",
    ])
      assert.ok(names.includes(name), name);
    const call = async (name, args) => {
      const r = await rpc("tools/call", { name, arguments: args });
      return {
        error: r.result?.isError,
        data: r.result?.content[0].text,
        raw: r,
      };
    };
    const added = await call("lignees_famille_ajouter_personne", {
      prenoms: "Gamma",
      nom: "Fictif",
      naissance: "1888-07-15",
      lieu_naissance: "Ville fictive",
    });
    assert.equal(added.error, false, added.data);
    assert.equal(JSON.parse(added.data).index, 2);
    const noSource = await call("lignees_famille_ajouter_lien", {
      de: 2,
      vers: 1,
      relation: "parent",
      source: " ",
    });
    assert.ok(noSource.raw.error || noSource.error);
    const link = await call("lignees_famille_ajouter_lien", {
      de: 2,
      vers: 1,
      relation: "parent",
      source: "Acte fictif n° 6",
    });
    assert.equal(link.error, false, link.data);
    const source = await call("lignees_famille_ajouter_source", {
      index: 2,
      titre: "Mariage fictif",
      detail: "Le registre fictif cite Gamma.",
      lien: "https://example.org/acte",
    });
    assert.equal(source.error, false, source.data);
    const edit = await call("lignees_famille_modifier_personne", {
      index: 2,
      profession: "Plâtrier",
      lieu_naissance: "",
    });
    assert.equal(edit.error, false, edit.data);
    const list = JSON.parse((await call("lignees_famille_lister", {})).data);
    assert.equal(list.personnes.length, 3);
    assert.equal(list.personnes[2].a_verifier, true);
    assert.deepEqual(list.liens.at(-1), {
      de: 2,
      vers: 1,
      relation: "parent",
      a_verifier: true,
    });
    const loop = await call("lignees_famille_ajouter_lien", {
      de: 0,
      vers: 2,
      relation: "parent",
      source: "Hypothèse fictive",
    });
    assert.equal(loop.error, true);
    assert.match(loop.data, /boucle/);
    const sealed = fs.readFileSync(file + ".family.enc", "utf8");
    assert.ok(!sealed.includes("Gamma"));
    assert.equal(JSON.parse(sealed).count, 3);
  },
);
