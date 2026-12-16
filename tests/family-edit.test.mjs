import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyEdit } from "../live/family-edit.mjs";
import { localAccounts } from "../live/accounts.mjs";

const base = () => ({
  rows: [
    { name: "Alpha Test", label: "", note: "", tasks: [] },
    { name: "Beta Test", label: "", note: "", tasks: [] },
  ],
  links: [[1, 0, 0]],
});

test("adds a person with partial dates and keeps the input immutable", () => {
  const state = base();
  const r = applyEdit(
    state,
    {
      op: "person",
      fields: {
        given: "Gamma",
        family: "Test",
        birth: "1888-07",
        place: "Ville",
      },
    },
    42,
  );
  assert.equal(r.index, 2);
  assert.equal(r.rows[2].name, "Gamma Test");
  assert.equal(r.rows[2].birth, "1888-07");
  assert.equal(r.rows[2].addedAt, 42);
  assert.equal(state.rows.length, 2);
});

test("rejects invalid dates, empty names and impossible chronology", () => {
  assert.throws(
    () =>
      applyEdit(base(), { op: "person", fields: { name: "X", birth: "88" } }),
    /Date/,
  );
  assert.throws(
    () => applyEdit(base(), { op: "person", fields: {} }),
    /requis/,
  );
  assert.throws(
    () =>
      applyEdit(base(), {
        op: "person",
        fields: { name: "X", birth: "1900", death: "1899" },
      }),
    /précède/,
  );
});

test("updates and clears fields of an existing person", () => {
  const r = applyEdit(base(), {
    op: "person",
    index: 0,
    fields: { occupation: "Plâtrier", note: "" },
  });
  assert.equal(r.rows[0].occupation, "Plâtrier");
  assert.equal(r.rows[0].name, "Alpha Test");
});

test("links: parent proof, duplicates, loops and two-parent limit", () => {
  let s = applyEdit(base(), { op: "person", fields: { name: "Grand" } });
  s = applyEdit(s, {
    op: "link",
    action: "add",
    from: 2,
    to: 1,
    kind: "parent",
    proof: "Acte fictif n° 6",
  });
  assert.deepEqual(s.links.at(-1), [2, 1, 0]);
  assert.equal(s.rows[1].proofByPerson[2], "Acte fictif n° 6");
  assert.throws(
    () =>
      applyEdit(s, {
        op: "link",
        action: "add",
        from: 2,
        to: 1,
        kind: "parent",
      }),
    /existe/,
  );
  assert.throws(
    () =>
      applyEdit(s, {
        op: "link",
        action: "add",
        from: 0,
        to: 2,
        kind: "parent",
      }),
    /boucle/,
  );
  assert.throws(
    () =>
      applyEdit(s, {
        op: "link",
        action: "add",
        from: 0,
        to: 0,
        kind: "sibling",
      }),
    /différentes/,
  );
  const sib = applyEdit(s, {
    op: "link",
    action: "add",
    from: 0,
    to: 2,
    kind: "spouse",
  });
  assert.throws(
    () =>
      applyEdit(sib, {
        op: "link",
        action: "add",
        from: 2,
        to: 0,
        kind: "spouse",
      }),
    /existe/,
  );
  const removed = applyEdit(s, {
    op: "link",
    action: "remove",
    from: 2,
    to: 1,
    kind: "parent",
  });
  assert.equal(removed.links.length, 1);
  assert.equal(removed.rows[1].proofByPerson[2], undefined);
});

test("sources require a title, a detail and an https link", () => {
  const r = applyEdit(base(), {
    op: "source",
    index: 0,
    source: {
      title: "Mariage",
      detail: "Acte fictif",
      ref: "Registre",
      url: "https://example.org/a",
    },
  });
  assert.equal(r.rows[0].research[0].ref, "Registre");
  assert.throws(
    () => applyEdit(base(), { op: "source", index: 0, source: { title: "x" } }),
    /requis/,
  );
  assert.throws(
    () =>
      applyEdit(base(), {
        op: "source",
        index: 0,
        source: { title: "x", detail: "y", url: "http://a" },
      }),
    /HTTPS/,
  );
});

test("owner edits are sealed on disk, versioned and refused to visitors", async () => {
  const dir = fs.mkdtempSync(join(tmpdir(), "lignees-edit-")),
    file = join(dir, "base.db.family.enc"),
    key = crypto.randomBytes(32);
  fs.writeFileSync(join(dir, "Acces-Lignees.cle"), key);
  const seal = (rows, links) => {
    const iv = crypto.randomBytes(12),
      c = crypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(Buffer.from(JSON.stringify([rows.length, links])));
    const box = Buffer.concat([
      c.update(JSON.stringify(rows)),
      c.final(),
      c.getAuthTag(),
    ]);
    return JSON.stringify({
      count: rows.length,
      links,
      iv: iv.toString("base64"),
      box: box.toString("base64"),
    });
  };
  fs.writeFileSync(file, seal(base().rows, base().links));
  const accounts = localAccounts(dir, file);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://" + req.headers.host);
    accounts.handle(
      req,
      res,
      (code, body) => {
        res.writeHead(code, { "Content-Type": "application/json" });
        res.end(body);
      },
      url,
      req.headers.host,
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + server.address().port;
  let cookie = "";
  const call = async (action, body) => {
    const r = await fetch("http://" + host + "/api/account/" + action, {
      method: body ? "POST" : "GET",
      headers: {
        Origin: "http://" + host,
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: body && JSON.stringify(body),
    });
    const set = r.headers.get("set-cookie");
    if (set?.startsWith("lignees=")) cookie = set.split(";")[0];
    return { status: r.status, data: await r.json() };
  };
  try {
    assert.equal((await call("family")).status, 403);
    const reg = await call("register", {
      name: "victor",
      password: "Mot-de-passe-fictif-2026",
      key: key.toString("base64"),
    });
    assert.equal(reg.status, 200);
    const first = await call("family");
    assert.equal(first.status, 200);
    assert.equal(first.data.rows.length, 2);
    const add = await call("edit", {
      rev: first.data.rev,
      change: { op: "person", fields: { name: "Gamma Test", birth: "1912" } },
    });
    assert.equal(add.status, 200);
    assert.equal(add.data.index, 2);
    const stale = await call("edit", {
      rev: first.data.rev,
      change: { op: "person", fields: { name: "Delta" } },
    });
    assert.equal(stale.status, 409);
    const link = await call("edit", {
      rev: add.data.rev,
      change: {
        op: "link",
        action: "add",
        from: 2,
        to: 1,
        kind: "parent",
        proof: "Acte fictif",
      },
    });
    assert.equal(link.status, 200);
    const sealed = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(sealed.count, 3);
    assert.deepEqual(sealed.links.at(-1), [2, 1, 0]);
    assert.ok(!fs.readFileSync(file, "utf8").includes("Gamma"));
    assert.ok(fs.existsSync(file + ".precedent"));
    const again = await call("family");
    assert.equal(again.data.rows[2].name, "Gamma Test");
    assert.equal(again.data.rows[1].proofByPerson[2], "Acte fictif");
    cookie = "";
    assert.equal(
      (
        await call("edit", {
          rev: link.data.rev,
          change: { op: "person", fields: { name: "X" } },
        })
      ).status,
      403,
    );
  } finally {
    server.close();
    accounts.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
