import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyAgentEdit,
  applyVerdict,
  homonyms,
  protocolSource,
} from "../live/family-edit.mjs";
import { localAccounts } from "../live/accounts.mjs";

// Synthetic family only.
const NOW = Date.UTC(2026, 11, 17);
const src = (extra = {}) => ({
  type: "acte",
  commune: "Val-des-Pins",
  acte: "Acte de naissance fictif",
  cote: "Cote fictive 1 E 2, vue 3",
  passage: "Le registre fictif cite Gamma Test.",
  consulted: "2026-12-16",
  ...extra,
});
const said = (extra = {}) => ({ type: "temoignage", ...extra });
const base = () => ({
  rows: [
    { name: "Alpha Test", label: "", note: "", tasks: [] },
    { name: "Beta Test", label: "", note: "", tasks: [] },
  ],
  links: [[1, 0, 0]],
});
const agent = (state, change) =>
  applyAgentEdit(state, { source: src(), ...change }, NOW, "agent-test");

test("each source type has its own minimal fields, the passage is advised", () => {
  for (const missing of ["commune", "acte", "cote", "consulted"])
    assert.throws(
      () => protocolSource(src({ [missing]: "" }), NOW),
      /requis/,
      missing,
    );
  // The passage is advised, never required.
  assert.equal(protocolSource(src({ passage: "" }), NOW).passage, undefined);
  assert.throws(() => protocolSource(undefined, NOW), /Source requise/);
  assert.throws(
    () => protocolSource({ type: "rumeur" }, NOW),
    /Type de source/,
  );
  assert.throws(
    () => protocolSource(src({ consulted: "2026-12" }), NOW),
    /AAAA-MM-JJ/,
  );
  assert.throws(
    () => protocolSource(src({ consulted: "2027-01-01" }), NOW),
    /futur/,
  );
  assert.throws(
    () => protocolSource(src({ url: "http://exemple.test" }), NOW),
    /HTTPS/,
  );
  const ok = (s, level, label) => {
    const out = protocolSource(s, NOW);
    assert.equal(out.level, level, s.type);
    assert.match(out.label, label, s.type);
  };
  ok(src(), "primaire", /Acte de naissance fictif · Val-des-Pins/);
  ok(
    { type: "wikidata", qid: "Q42", revision: "123", consulted: "2026-12-16" },
    "secondaire",
    /Wikidata Q42 · révision 123/,
  );
  assert.throws(
    () =>
      protocolSource(
        { type: "wikidata", qid: "42", revision: "1", consulted: "2026-12-16" },
        NOW,
      ),
    /Wikidata/,
  );
  ok(
    {
      type: "presse",
      journal: "Gazette fictive",
      parution: "1953-04",
      page: "4",
    },
    "secondaire",
    /Gazette fictive · 1953-04 · p. 4/,
  );
  assert.throws(
    () =>
      protocolSource(
        { type: "presse", journal: "Gazette fictive", parution: "1953" },
        NOW,
      ),
    /page ou lien/,
  );
  ok(
    {
      type: "web",
      url: "https://exemple.test/annuaire",
      consulted: "2026-12-16",
    },
    "secondaire",
    /exemple\.test/,
  );
  ok(
    {
      type: "base",
      base: "Base fictive des décès",
      record: "2003-0001",
      consulted: "2026-12-16",
    },
    "secondaire",
    /Base fictive des décès · 2003-0001/,
  );
  ok(
    {
      type: "arbre",
      url: "https://exemple.test/arbre",
      author: "Auteur fictif",
      consulted: "2026-12-16",
    },
    "indice",
    /Arbre de Auteur fictif/,
  );
  ok(
    {
      type: "photo",
      date: "2019-08",
      caption: "Réunion fictive",
      file: "photo-fictive.jpg",
    },
    "indice",
    /Photo du 2019-08 · Réunion fictive/,
  );
  assert.throws(
    () => protocolSource({ type: "photo", date: "2019", caption: "x" }, NOW),
    /lien ou fichier/,
  );
  // A testimony needs nobody but its declarant, Victor by default, and a date.
  ok(said(), "témoignage", /Témoignage de Victor · 2026-12-17/);
  ok(
    said({ declarant: "Proche fictif", date: "2026-12-01" }),
    "témoignage",
    /Témoignage de Proche fictif/,
  );
  assert.throws(
    () =>
      applyAgentEdit(
        base(),
        { op: "person", fields: { name: "Gamma Test" } },
        NOW,
      ),
    /Source requise/,
  );
});

test("an agent proposes a person with its source, partial dates kept", () => {
  const state = base();
  const r = agent(state, {
    op: "person",
    fields: {
      given: "Gamma",
      family: "Test",
      birth: "1888-07",
      place: "Ville",
    },
  });
  const row = r.rows[2];
  assert.equal(r.index, 2);
  assert.equal(row.name, "Gamma Test");
  assert.equal(row.birth, "1888-07");
  assert.equal(row.addedByAgent, true);
  assert.equal(row.proposals.length, 1);
  assert.equal(row.proposals[0].type, "person");
  assert.equal(row.proposals[0].agent, "agent-test");
  assert.equal(row.proposals[0].source.cote, "Cote fictive 1 E 2, vue 3");
  assert.match(
    row.research[0].ref,
    /^Source primaire · .*consulté le 2026-12-16/,
  );
  assert.equal(state.rows.length, 2);
});

test("a probable homonym is refused without an identifier", () => {
  assert.deepEqual(homonyms(base().rows, { name: "alpha  test" }), [0]);
  assert.throws(
    () => agent(base(), { op: "person", fields: { name: "Alphà Test" } }),
    /Homonyme probable · fiche 0/,
  );
  // A fiche without birth year cannot be told apart.
  assert.throws(
    () =>
      agent(base(), {
        op: "person",
        fields: { name: "Beta Test", birth: "1990" },
      }),
    /Homonyme/,
  );
  const s = agent(base(), {
    op: "person",
    fields: { name: "Gamma Test", birth: "1990" },
  });
  assert.throws(
    () =>
      agent(s, {
        op: "person",
        fields: { name: "Gamma Test", birth: "1990-05" },
      }),
    /Homonyme/,
  );
  // A different birth year tells them apart.
  assert.equal(
    agent(s, { op: "person", fields: { name: "Gamma Test", birth: "1991" } })
      .rows.length,
    4,
  );
  const ok = agent(s, {
    op: "person",
    fields: { name: "Gamma Test", birth: "1990" },
    identifier: "Acte fictif n° 12",
  });
  assert.equal(ok.rows.at(-1).identifier, "Acte fictif n° 12");
});

test("dates, names and chronology are checked", () => {
  assert.throws(
    () => agent(base(), { op: "person", fields: { name: "X", birth: "88" } }),
    /Date/,
  );
  assert.throws(() => agent(base(), { op: "person", fields: {} }), /requis/);
  assert.throws(
    () =>
      agent(base(), {
        op: "person",
        fields: { name: "X", birth: "1900", death: "1899" },
      }),
    /précède/,
  );
});

test("facts on an existing fiche become one proposal each", () => {
  const r = agent(base(), {
    op: "person",
    index: 0,
    fields: { occupation: "Plâtrier", birth: "1914-10" },
  });
  const props = r.rows[0].proposals;
  assert.deepEqual(props.map((p) => p.field).sort(), ["birth", "occupation"]);
  assert.equal(r.rows[0].occupation, "Plâtrier");
  assert.throws(
    () =>
      agent(r, { op: "person", index: 0, fields: { occupation: "Plâtrier" } }),
    /Aucun fait nouveau/,
  );
  // Dismissing the fact restores the previous value.
  const birth = props.find((p) => p.field === "birth");
  const back = applyVerdict(r, {
    index: 0,
    proposal: birth.id,
    decision: "reject",
  });
  assert.equal(back.rows[0].birth, undefined);
  assert.equal(back.rows[0].occupation, "Plâtrier");
});

test("links stay to be checked: loops, duplicates and two-parent limit", () => {
  let s = agent(base(), { op: "person", fields: { name: "Grand" } });
  s = agent(s, { op: "link", from: 2, to: 1, kind: "parent" });
  assert.deepEqual(s.links.at(-1), [2, 1, 0]);
  assert.match(s.rows[1].proofByPerson[2], /^À vérifier · /);
  assert.equal(s.rows[1].proposals[0].type, "link");
  assert.throws(
    () => agent(s, { op: "link", from: 2, to: 1, kind: "parent" }),
    /existe déjà/,
  );
  assert.throws(
    () => agent(s, { op: "link", from: 0, to: 2, kind: "parent" }),
    /boucle/,
  );
  assert.throws(
    () =>
      agent(s, {
        op: "link",
        from: 2,
        to: 1,
        kind: "parent",
        action: "remove",
      }),
    /seulement proposer/,
  );
  let t = agent(s, { op: "person", fields: { name: "Autre" } });
  t = agent(t, { op: "link", from: 3, to: 1, kind: "parent" });
  t = agent(t, { op: "person", fields: { name: "Troisième" } });
  assert.throws(
    () => agent(t, { op: "link", from: 4, to: 1, kind: "parent" }),
    /deux parents/,
  );
  // The owner confirms: the mark goes, the source stays.
  const id = s.rows[1].proposals[0].id;
  const ok = applyVerdict(s, { index: 1, proposal: id, decision: "confirm" });
  assert.equal(ok.rows[1].proposals, undefined);
  assert.doesNotMatch(ok.rows[1].proofByPerson[2], /À vérifier/);
  assert.deepEqual(ok.links.at(-1), [2, 1, 0]);
  // Or dismisses: the link and its proof go.
  const no = applyVerdict(s, { index: 1, proposal: id, decision: "reject" });
  assert.equal(no.links.length, 1);
  assert.equal(no.rows[1].proofByPerson[2], undefined);
});

test("a dismissed fiche is removed and every index shifts", () => {
  let s = agent(base(), { op: "person", fields: { name: "Grand" } }); // 2
  s = agent(s, { op: "person", fields: { name: "Cousin" } }); // 3
  s = agent(s, { op: "link", from: 3, to: 0, kind: "sibling" });
  const id = s.rows[2].proposals[0].id;
  const r = applyVerdict(s, { index: 2, proposal: id, decision: "reject" });
  assert.equal(r.rows.length, 3);
  assert.equal(r.rows[2].name, "Cousin");
  assert.deepEqual(r.links, [
    [1, 0, 0],
    [2, 0, 1],
  ]);
  assert.equal(r.rows[0].proposals[0].from, 2);
  assert.ok(r.rows[0].proofByPerson[2]);
});

test("a testimony is written at once, flagged « pièce à trouver »", () => {
  const t = (state, change) =>
    applyAgentEdit(state, { source: said(), ...change }, NOW, "agent-test");
  // A sibling declared by Victor: written, no proposal, a research task opens.
  let r = t(base(), {
    op: "person",
    fields: { given: "Gamma", family: "Test" },
  });
  let row = r.rows[2];
  assert.equal(r.testimony, true);
  assert.equal(row.proposals, undefined);
  assert.equal(row.addedByAgent, undefined);
  assert.equal(row.declaredBy, "Victor");
  assert.equal(row.testimonies[0].source.level, "témoignage");
  assert.deepEqual(row.tasks, [
    "Trouver une pièce pour la fiche de Gamma Test",
  ]);
  assert.match(
    row.research[0].ref,
    /Témoignage de Victor · 2026-12-17 · pièce à trouver/,
  );
  // A declared link reads « selon Victor », never « attesté ».
  r = t(r, { op: "link", from: 0, to: 2, kind: "sibling" });
  assert.deepEqual(r.links.at(-1), [0, 2, 1]);
  assert.equal(r.rows[2].proofByPerson[0], "Selon Victor · pièce à trouver");
  assert.doesNotMatch(JSON.stringify(r.rows[2]), /attest/i);
  assert.equal(r.rows[2].proposals, undefined);
  // A declared fact: written, one task per fact.
  r = t(r, { op: "person", index: 2, fields: { birth: "1995" } });
  assert.equal(r.rows[2].birth, "1995");
  assert.ok(
    r.rows[2].tasks.includes(
      "Trouver une pièce pour naissance de Gamma Test (1995)",
    ),
  );
  // A probable homonym does not block a testimony: it becomes a warning.
  const twin = t(r, { op: "person", fields: { name: "Alpha Test" } });
  assert.equal(twin.rows.length, 4);
  assert.match(twin.warnings[0], /Homonyme probable · fiche 0/);
  // But it still blocks a documented proposal.
  assert.throws(
    () => agent(r, { op: "person", fields: { name: "Alpha Test" } }),
    /Homonyme/,
  );
});

test("a document found later replaces the badge, pending the owner", () => {
  let r = applyAgentEdit(
    base(),
    { op: "link", from: 1, to: 0, kind: "sibling", source: said() },
    NOW,
  );
  const tid = r.rows[0].testimonies[0].id;
  const task = r.rows[0].testimonies[0].task;
  assert.ok(r.rows[0].tasks.includes(task));
  // A testimony cannot back another testimony.
  assert.throws(
    () =>
      applyAgentEdit(
        r,
        { op: "source", index: 0, title: "x", supports: tid, source: said() },
        NOW,
      ),
    /pièce/,
  );
  assert.throws(
    () => agent(r, { op: "source", index: 0, title: "x", supports: "nope" }),
    /introuvable/,
  );
  const doc = agent(r, {
    op: "source",
    index: 0,
    title: "Recensement fictif",
    supports: tid,
  });
  const t = doc.rows[0].testimonies[0];
  assert.equal(t.document.level, "primaire");
  assert.ok(!doc.rows[0].tasks.includes(task));
  assert.match(
    doc.rows[0].proofByPerson[1],
    /^Selon Victor · pièce proposée · Source primaire/,
  );
  const p = doc.rows[0].proposals[0];
  assert.equal(p.supports, tid);
  // The owner confirms: the document becomes the link's source.
  const yes = applyVerdict(doc, {
    index: 0,
    proposal: p.id,
    decision: "confirm",
  });
  assert.equal(yes.rows[0].testimonies[0].document.confirmed, true);
  assert.match(
    yes.rows[0].proofByPerson[1],
    /^Selon Victor · Source primaire · Acte de naissance fictif/,
  );
  // The owner dismisses: back to « pièce à trouver », the task reopens.
  const no = applyVerdict(doc, {
    index: 0,
    proposal: p.id,
    decision: "reject",
  });
  assert.equal(no.rows[0].testimonies[0].document, undefined);
  assert.ok(no.rows[0].tasks.includes(task));
  assert.equal(no.rows[0].proofByPerson[1], "Selon Victor · pièce à trouver");
});

test("sources need a title and the protocol fields", () => {
  const r = agent(base(), { op: "source", index: 0, title: "Mariage fictif" });
  const item = r.rows[0].research.at(-1);
  assert.equal(item.title, "Mariage fictif");
  assert.equal(item.detail, "Le registre fictif cite Gamma Test.");
  assert.throws(() => agent(base(), { op: "source", index: 0 }), /titre/);
  const gone = applyVerdict(r, {
    index: 0,
    proposal: r.rows[0].proposals[0].id,
    decision: "reject",
  });
  assert.equal(gone.rows[0].research.length, 0);
  assert.throws(
    () => applyVerdict(r, { index: 0, proposal: "x", decision: "confirm" }),
    /introuvable/,
  );
  assert.throws(
    () =>
      applyVerdict(r, {
        index: 0,
        proposal: r.rows[0].proposals[0].id,
        decision: "edit",
      }),
    /Décision/,
  );
});

test("only the local agent writes; the owner only confirms or dismisses", async () => {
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
  const token = fs.readFileSync(join(dir, "agent.jeton"), "utf8").trim();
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
  const call = async (action, body, asAgent = false) => {
    const r = await fetch("http://" + host + "/api/account/" + action, {
      method: body ? "POST" : "GET",
      headers: {
        Origin: "http://" + host,
        "Content-Type": "application/json",
        ...(asAgent
          ? { "X-Lignees-Agent": token, "X-Lignees-Agent-Name": "agent-test" }
          : { Cookie: cookie }),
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
    // The owner session cannot type data into the tree.
    const manual = await call("edit", {
      rev: first.data.rev,
      change: {
        op: "person",
        fields: { name: "Gamma Test" },
        source: src(),
      },
    });
    assert.equal(manual.status, 403);
    // The local agent proposes, with the protocol source.
    const add = await call(
      "edit",
      {
        rev: first.data.rev,
        tool: "famille_add",
        change: {
          op: "person",
          fields: { name: "Gamma Test", birth: "1912" },
          source: src(),
        },
      },
      true,
    );
    assert.equal(add.status, 200, JSON.stringify(add.data));
    assert.equal(add.data.index, 2);
    const noSource = await call(
      "edit",
      {
        rev: add.data.rev,
        change: { op: "person", fields: { name: "Delta" } },
      },
      true,
    );
    assert.equal(noSource.status, 400);
    const stale = await call(
      "edit",
      {
        rev: first.data.rev,
        change: { op: "person", fields: { name: "Delta" }, source: src() },
      },
      true,
    );
    assert.equal(stale.status, 409);
    const link = await call(
      "edit",
      {
        rev: add.data.rev,
        change: { op: "link", from: 2, to: 1, kind: "parent", source: src() },
      },
      true,
    );
    assert.equal(link.status, 200);
    const sealed = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(sealed.count, 3);
    assert.deepEqual(sealed.links.at(-1), [2, 1, 0]);
    assert.ok(!fs.readFileSync(file, "utf8").includes("Gamma"));
    assert.ok(fs.existsSync(file + ".precedent"));
    // Every write is logged: agent, tool, source.
    const log = fs
      .readFileSync(file + ".journal", "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    assert.equal(log.length, 2);
    assert.equal(log[0].by, "agent");
    assert.equal(log[0].agent, "agent-test");
    assert.equal(log[0].tool, "famille_add");
    assert.match(log[0].source, /Cote fictive/);
    assert.equal(log[0].fiabilite, "primaire");
    assert.equal(log[0].mode, "proposition");
    // The agent cannot decide; the owner can.
    const state = await call("family");
    const proposal = state.data.rows[1].proposals[0].id;
    const self = await call(
      "verdict",
      { rev: state.data.rev, index: 1, proposal, decision: "confirm" },
      true,
    );
    assert.equal(self.status, 403);
    const verdict = await call("verdict", {
      rev: state.data.rev,
      index: 1,
      proposal,
      decision: "confirm",
    });
    assert.equal(verdict.status, 200, JSON.stringify(verdict.data));
    const after = await call("family");
    assert.equal(after.data.rows[1].proposals, undefined);
    assert.equal(after.data.rows[2].proposals.length, 1);
    assert.match(fs.readFileSync(file + ".journal", "utf8"), /confirmer/);
    cookie = "";
    assert.equal(
      (
        await call("verdict", {
          rev: verdict.data.rev,
          index: 2,
          proposal: after.data.rows[2].proposals[0].id,
          decision: "reject",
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
