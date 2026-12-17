import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { init } from "../live/collect.mjs";
import { liveServer } from "../live/server.mjs";
import { importLot, missionOf, setMission } from "../live/deceased.mjs";

// Fictive data only. Each lot says which agent and which line of descent it
// comes from; the agents window shows, per mission, its line, last action,
// last lot and proven findings, without naming a card under a lock.
const lot = {
  agent: "agent:recherche-lorme-registre",
  mission: {
    label: "Agent Lorme",
    filiation: "Lorme, avec Brune",
    action: "Registres de Val-des-Pins",
  },
  action: "Baptêmes 1842",
  sources: {
    a1: {
      type: "acte",
      commune: "Val-des-Pins",
      acte: "Acte de naissance",
      cote: "AD99 1E 2 vue 3",
      consulted: "2026-12-01",
      passage: "Jeanne Lorme fille de Paul Lorme",
    },
    t1: {
      type: "temoignage",
      declarant: "Camille Fictive",
      date: "2026-12-01",
    },
  },
  people: [
    {
      key: "jeanne",
      name: "Jeanne Lorme",
      birth: { date: "1842-03", confidence: "proven", sources: ["a1"] },
    },
    {
      key: "paul",
      name: "Paul Lorme",
      mentions: [
        {
          date: "1842-03",
          value: "père",
          confidence: "proven",
          sources: ["a1"],
        },
      ],
    },
    {
      key: "vivant",
      name: "Alex Fictif",
      birth: { date: "1990", confidence: "probable", sources: ["t1"] },
    },
  ],
  links: [
    {
      kind: "parent",
      parent: "paul",
      child: "jeanne",
      role: "father",
      confidence: "proven",
      sources: ["a1"],
    },
  ],
};

test("une mission se déduit du nom de l'agent", () => {
  assert.equal(missionOf("agent:recherche-magaud-doranges"), "magaud");
  assert.equal(missionOf("agent:recherche-pouget-insee"), "pouget");
  assert.equal(missionOf("agent:recherche-moreau"), "moreau");
  assert.equal(missionOf("agent:migration-famille"), null);
});

test("la fenêtre des agents montre filiation, dernière action, dernier lot et trouvailles", async (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), "lignees-missions-")),
    file = join(dir, "base.db");
  const db = init(file);
  const r = importLot(db, lot, { apply: true });
  assert.equal(r.mission, "lorme");
  assert.equal(r.proven, 2);
  assert.equal(r.provenLinks, 1);
  const saved = db.prepare("select * from local_lots").all();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].mission, "lorme");
  assert.equal(saved[0].action, "Baptêmes 1842");
  // An older agent with no mission yet is grouped by its name, and a mission
  // can be described without a lot.
  db.prepare("insert into local_log(agent,id,action) values(?,?,?)").run(
    "agent:recherche-brune-insee",
    r.public[0],
    "enrichie +1",
  );
  db.exec("begin");
  setMission(db, { id: "brune", filiation: "Brune", label: "Agent Brune" });
  db.exec("commit");
  // A dry run records nothing.
  importLot(db, { ...lot, action: "Essai" });
  assert.equal(db.prepare("select count(*) n from local_lots").get().n, 1);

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
  const res = await fetch(
    "http://127.0.0.1:" + s.address().port + "/api/agents",
    { headers: { "sec-fetch-site": "same-origin", "x-lignees-reader": "1" } },
  );
  const body = await res.text();
  // A card under a lock is counted, never named.
  assert.ok(!body.includes("Alex"));
  const { missions } = JSON.parse(body);
  assert.deepEqual(missions.map((m) => m.id).sort(), ["brune", "lorme"]);
  const lorme = missions.find((m) => m.id === "lorme");
  assert.equal(lorme.label, "Agent Lorme");
  assert.equal(lorme.filiation, "Lorme, avec Brune");
  assert.equal(lorme.task, "Registres de Val-des-Pins");
  assert.equal(lorme.active, true);
  assert.equal(lorme.last.action, "cadenas");
  assert.equal(lorme.last.person.name, null);
  assert.equal(lorme.lot.action, "Baptêmes 1842");
  assert.equal(lorme.lot.public, 2);
  assert.equal(lorme.lot.locked, 1);
  assert.equal(lorme.lots, 1);
  assert.equal(lorme.cards, 3);
  assert.equal(lorme.proven, 2);
  assert.deepEqual(lorme.findings.map((p) => p.name).sort(), [
    "Jeanne Lorme",
    "Paul Lorme",
  ]);
  const brune = missions.find((m) => m.id === "brune");
  assert.equal(brune.filiation, "Brune");
  assert.equal(brune.lot, null);
  assert.equal(brune.last.action, "enrichie +1");
});
