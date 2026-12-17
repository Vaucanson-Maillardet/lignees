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
    let child;
    // One ordered cleanup: Windows refuses to delete files that the MCP
    // process or the server's SQLite handles still hold open.
    t.after(async () => {
      if (child && child.exitCode === null) {
        const exited = once(child, "exit");
        child.kill();
        await exited;
      }
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
      fs.rmSync(dir, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    });
    const port = server.address().port;
    assert.ok(fs.existsSync(join(dir, "agent.jeton")));
    // An open page compares rev to notice agent writes on disk.
    const public1 = await (
      await fetch("http://127.0.0.1:" + port + "/api/family")
    ).json();
    assert.equal(public1.count, 2);
    assert.ok(Number.isInteger(public1.rev) && public1.rev > 0);
    // Without the token, the edit route stays closed.
    const anonymous = await fetch(
      "http://127.0.0.1:" + port + "/api/account/family",
    );
    assert.equal(anonymous.status, 403);

    child = spawn(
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
    const source = {
      source_type: "acte",
      source_commune: "Val-des-Pins",
      source_acte: "Acte de naissance fictif",
      source_cote: "Cote fictive 1 E 2, vue 3",
      source_passage: "Le registre fictif cite Gamma Fictif.",
      source_consulte: "2026-12-16",
    };
    // Without the protocol source, the tool call is refused.
    const bare = await call("lignees_famille_ajouter_personne", {
      prenoms: "Gamma",
      nom: "Fictif",
    });
    assert.ok(bare.raw.error || bare.error);
    const added = await call("lignees_famille_ajouter_personne", {
      prenoms: "Gamma",
      nom: "Fictif",
      naissance: "1888-07-15",
      lieu_naissance: "Ville fictive",
      ...source,
    });
    assert.equal(added.error, false, added.data);
    assert.equal(JSON.parse(added.data).index, 2);
    const twin = await call("lignees_famille_ajouter_personne", {
      prenoms: "Gamma",
      nom: "Fictif",
      ...source,
    });
    assert.equal(twin.error, true);
    assert.match(twin.data, /Homonyme probable/);
    const noSource = await call("lignees_famille_ajouter_lien", {
      de: 2,
      vers: 1,
      relation: "parent",
      ...source,
      source_cote: " ",
    });
    assert.ok(noSource.raw.error || noSource.error);
    const badType = await call("lignees_famille_ajouter_lien", {
      de: 2,
      vers: 1,
      relation: "parent",
      ...source,
      source_type: "rumeur",
    });
    assert.ok(badType.raw.error || badType.error);
    const link = await call("lignees_famille_ajouter_lien", {
      de: 2,
      vers: 1,
      relation: "parent",
      ...source,
    });
    assert.equal(link.error, false, link.data);
    const sourceCall = await call("lignees_famille_ajouter_source", {
      index: 2,
      titre: "Mariage fictif",
      ...source,
      source_lien: "https://example.org/acte",
    });
    assert.equal(sourceCall.error, false, sourceCall.data);
    const edit = await call("lignees_famille_modifier_personne", {
      index: 2,
      profession: "Plâtrier",
      lieu_naissance: "",
      ...source,
    });
    assert.equal(edit.error, false, edit.data);
    // A personal testimony: written at once, a document still to be found,
    // and a probable homonym only warns.
    const said = await call("lignees_famille_ajouter_personne", {
      prenoms: "Gamma",
      nom: "Fictif",
      source_type: "temoignage",
    });
    assert.equal(said.error, false, said.data);
    const saidOut = JSON.parse(said.data);
    assert.match(saidOut.statut, /témoignage, pièce à trouver/);
    assert.match(saidOut.avertissements[0], /Homonyme probable/);
    const list = JSON.parse((await call("lignees_famille_lister", {})).data);
    assert.equal(list.personnes.length, 4);
    const toFind = list.personnes[3].pieces_a_trouver;
    assert.equal(toFind.length, 1);
    const backed = await call("lignees_famille_ajouter_source", {
      index: 3,
      titre: "Notice fictive",
      temoignage: toFind[0].id,
      source_type: "wikidata",
      source_qid: "Q42",
      source_revision: "123",
      source_consulte: "2026-12-16",
    });
    assert.equal(backed.error, false, backed.data);
    assert.equal(
      JSON.parse((await call("lignees_famille_lister", {})).data).personnes[3]
        .pieces_a_trouver,
      undefined,
    );
    assert.deepEqual(list.personnes[2].a_verifier, [
      "person",
      "source",
      "place",
      "occupation",
    ]);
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
      ...source,
    });
    assert.equal(loop.error, true);
    assert.match(loop.data, /boucle/);
    const journal = fs
      .readFileSync(file + ".family.enc.journal", "utf8")
      .trim()
      .split("\n");
    assert.equal(journal.length, 6);
    assert.equal(JSON.parse(journal[0]).agent, "test");
    const declared = JSON.parse(journal[4]);
    assert.equal(declared.mode, "témoignage");
    assert.match(declared.avertissements[0], /Homonyme probable/);
    const sealed = fs.readFileSync(file + ".family.enc", "utf8");
    assert.ok(!sealed.includes("Gamma"));
    assert.equal(JSON.parse(sealed).count, 4);
  },
);
