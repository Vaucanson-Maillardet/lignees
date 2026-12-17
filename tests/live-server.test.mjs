import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { traversal } from "../live/traversal.mjs";
import { initVisibility } from "../live/collect.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { liveServer } from "../live/server.mjs";
import { relationVocabulary as vocab } from "../live/quality.mjs";
import { benchmark } from "../live/benchmark.mjs";

async function fixture(t, options) {
  const dir = await mkdtemp(join(tmpdir(), "lignees-test-"));
  const filename = join(dir, "public.db");
  const db = new DatabaseSync(filename);
  db.exec(
    await readFile(new URL("../live/schema.sql", import.meta.url), "utf8"),
  );
  db.exec(`
 INSERT INTO people(id,name,normalized,birth,source,facts) VALUES
 ('s1','Étoile-A','etoile a','1810-06','sourceA','[{"kind":"birthPlace","target":"place","source":"sourceA"}]'),
 ('s2','B','b','1800','sourceB','[]'),
 ('s3','C','c',NULL,'sourceC','[]'),
 ('s4','D','d',NULL,'sourceD','[]');
 INSERT INTO labels VALUES('place','Île fictive',0,1,'atlas');
 INSERT INTO links VALUES ('s1','s3','parent',NULL,'sourceA','[]'),('s2','s3','parent',NULL,'sourceB','[]');
 INSERT INTO meta VALUES('duplicates','9'),('extraSources','2');
 INSERT INTO queue(id) VALUES('secret');
 INSERT INTO changes(id) SELECT id FROM people;
 `);
  const server = await liveServer(filename, 40, options);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    const done = once(server, "close");
    server.close();
    server.closeAllConnections();
    await done;
    db.close();
    await rm(dir, { recursive: true });
  });
  const request = (route, options) =>
    fetch("http://127.0.0.1:" + server.address().port + route, options);
  const get = async (route) => {
    const res = await request("/api/" + route);
    assert.equal(res.status, 200);
    return res.json();
  };
  return { get, request, db, port: server.address().port };
}

test("live · la réservation commune suit seulement le parcours ordonné actif", async (t) => {
  const { get, db } = await fixture(t);
  const first = traversal(db, "wikidata", "old");
  first.next(() => "s1");
  first.release();
  const ordered = traversal(db, "wikidata:demo", "new", "wikidata");
  ordered.next(() => "s2");
  db.exec("insert into meta values('orderedSource','wikidata:demo')");
  const reserved = async () =>
    (await get("exploration")).trees
      .filter((r) => r.reserved)
      .map((r) => r.root);
  assert.deepEqual(await reserved(), ["s2"]);
  ordered.release();
  assert.deepEqual(await reserved(), []);
  db.exec("delete from meta where key='orderedSource'");
  first.next(() => "s1");
  assert.deepEqual(await reserved(), ["s1"]);
});

test("live · visites et justificatifs restent distincts des créations et des mentions", async (t) => {
  const { get, db } = await fixture(t);
  const ordered = traversal(db, "wikidata:demo", "agent", "wikidata");
  ordered.finish(
    ordered.next(() => "Q101"),
    ["Q102", "Q103"],
  );
  ordered.finish(ordered.next(), ["Q103", "Q104"]);
  initVisibility(db);
  db.exec(`insert into meta values('orderedSource','wikidata:demo');
    insert into people(id,name,normalized,source,facts)
    select 'Q'||value,'Exemple'||value,'exemple'||value,'https://www.wikidata.org/w/index.php?oldid='||value,'[]' from json_each('[101,102,103,104,105,106]');
    insert into visibility_proofs(id,source,basis) select id,source,
    case id when 'Q102' then 'P569' when 'Q103' then 'https://fr.wikipedia.org/wiki/Exemple' when 'Q104' then 'age:1900' else 'P570' end
    from people where id like 'Q%';
    insert into review values('Q105','identity','test');
    update visibility_proofs set source='ancienne' where id='Q106';`);
  const before = await get("stats");
  assert.equal(before.people, 10);
  assert.deepEqual(before.progress, {
    visits: 2,
    pending: 2,
    family: "Exemple101",
    supported: 3,
    documentedDeath: 1,
    historical: 1,
    article: 1,
  });
  db.exec("insert into review values('Q101','identity','test')");
  ordered.finish(ordered.next(), []);
  const after = await get("stats");
  assert.deepEqual(after.progress, {
    visits: 3,
    pending: 1,
    supported: 2,
    documentedDeath: 0,
    historical: 1,
    article: 1,
  });
  assert.equal(after.people, before.people);
  ordered.release();
});

test("live · mesures HTTP sans journaliser les identités", async (t) => {
  const { port } = await fixture(t);
  const report = await benchmark(port, 2);
  assert.equal(report.people, 4);
  assert.equal(report.sampleSize, 3);
  for (const key of [
    "stats",
    "person",
    "search",
    "map",
    "mapPerson",
    "graph",
    "path",
  ]) {
    const r = report.results[key];
    assert.ok(r.bytes > 0 && r.p95Ms >= r.p50Ms);
  }
  assert.doesNotMatch(JSON.stringify(report), /Étoile|s1|sourceA/);
});

test("live · seules les ressources du lecteur public sont accessibles", async (t) => {
  const { request, get, db } = await fixture(t);
  for (const route of [
    "/public.db",
    "/schema.sql",
    "/server.mjs",
    "/api/queue",
    "/../.git/config",
    "/api/person?id=secret",
  ]) {
    assert.equal((await request(route)).status, 404);
  }
  assert.equal((await request("/api/stats", { method: "POST" })).status, 405);
  assert.equal(
    (
      await request("/api/stats", {
        headers: { origin: "https://example.invalid" },
      })
    ).status,
    403,
  );
  assert.match(await (await request("/")).text(), /world-atlas\s+Copyright/);
  assert.ok((await (await request("/world.json")).json()).length > 100);
  const countries = await (await request("/countries.json")).json();
  assert.ok(countries.length > 100);
  assert.ok(countries.every((rings) => rings.every((ring) => ring.length > 2)));
  const stats = await get("stats");
  assert.equal(stats.agents, 0);
  assert.deepEqual(
    [
      stats.people,
      stats.links,
      stats.sources,
      stats.queue,
      stats.duplicates,
      stats.last.id,
    ],
    [4, 2, 7, 1, 9, "s4"],
  );
  assert.deepEqual(
    (await get("search?q=étoile-a")).map((p) => p.id),
    ["s1"],
  );
  const p = await get("person?id=s1");
  assert.equal(p.facts[0].place.source, "atlas");
  assert.equal(p.links[0].other.id, "s3");
  const [place] = await get("map");
  assert.deepEqual(
    [place.lat, place.lon, place.date, place.label],
    [0, 1, "1810-06", "Île fictive"],
  );
  assert.deepEqual(await get("map?id=s2"), []);
  db.exec(
    "BEGIN; UPDATE labels SET lat=20; INSERT INTO changes(id) VALUES('s1'); COMMIT",
  );
  assert.equal((await get("map"))[0].lat, 20);
});

test("live · voisinage borné, chemin Wasm et réindexation", async (t) => {
  const { get, db } = await fixture(t);
  const small = await get("graph?id=s1&limit=2");
  assert.equal(small.truncated, true);
  assert.equal(small.links.length, 1);
  const full = await get("graph?id=s1");
  assert.equal(full.truncated, false);
  assert.equal(full.links.length, 2);
  const ids = (r) => r.people.map((p) => p.id);
  assert.deepEqual(ids(full), ["s1", "s3", "s2"]);
  assert.deepEqual(ids(await get("path?a=s2&b=s1")), ["s2", "s3", "s1"]);
  assert.deepEqual(ids(await get("path?a=s4&b=s1")), []);
  db.exec(
    "INSERT INTO links VALUES('s4','s1','sibling',NULL,'sourceD','[]'); INSERT INTO changes(id) VALUES('s4')",
  );
  assert.deepEqual(ids(await get("path?a=s4&b=s1")), ["s4", "s1"]);
});

test(
  "live · le flux reprend le journal et groupe les changements par transaction",
  { timeout: 5000 },
  async (t) => {
    const { request, db } = await fixture(t);
    const res = await request("/api/events", {
      headers: { "Last-Event-ID": "3" },
    });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    async function next() {
      while (!text.includes("\n\n")) text += (await reader.read()).value;
      const pos = text.indexOf("\n\n");
      const frame = text.slice(0, pos);
      text = text.slice(pos + 2);
      return JSON.parse(frame.split("data: ")[1]);
    }
    assert.deepEqual((await next()).changed, ["s4"]);
    db.exec(
      "BEGIN; INSERT INTO changes(id) VALUES('s3'),('s3'),('s2'); COMMIT",
    );
    const update = await next();
    assert.equal(update.revision, 7);
    assert.deepEqual(update.changed.sort(), ["s2", "s3"]);
    await reader.cancel();
  },
);
test(
  "MCP stdio : initialisation, 12 lectures et refus des écritures",
  { timeout: 15000 },
  async (t) => {
    const { port, db, get } = await fixture(t);
    assert.equal((await get("exploration")).initialized, false);
    assert.equal((await get("campaign")).campaign, null);
    db.exec(
      "create table campaign(id text,lot integer);insert into campaign values('secret',1);insert into meta values('campaign','atlas-0123456789ab')",
    );
    db.prepare(
      "insert into links values('s2','s4','spouse',null,'secret-source',?)",
    ).run(
      JSON.stringify([
        {
          source: "https://www.wikidata.org/w/index.php?oldid=123#Q1$abc",
          qualifiers: {
            P5102: [{ id: vocab.disputed[0] }],
            P999: [{ id: "secret-ref" }],
          },
        },
      ]),
    );
    const walk = traversal(db, "demo", "agent");
    walk.next(() => "s1");
    const child = spawn(
      process.execPath,
      [fileURLToPath(new URL("../live/mcp.mjs", import.meta.url))],
      { env: { ...process.env, LIGNEES_PORT: String(port) } },
    );
    t.after(() => child.kill());
    const finished = once(child, "close");
    let output = "";
    child.stdout.setEncoding("utf8").on("data", (s) => (output += s));
    const send = (method, id, params) =>
      child.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", method, id, params }) + "\n",
      );
    send("initialize", 1, {
      protocolVersion: "2025-11-25",
      clientInfo: { name: "test", version: "1" },
      capabilities: {},
    });
    send("notifications/initialized");
    send("tools/list", 2);
    let id = 2;
    for (const [tool, args] of Object.entries({
      stats: {},
      rechercher: { q: "etoile" },
      fiche: { id: "s1" },
      famille: { id: "s1" },
      chemin: { a: "s1", b: "s3" },
      arbres: {},
      chronologie: { id: "s1" },
      contributions: {},
      branches: {},
      campagne: {},
      relations_a_verifier: {},
      dates_a_verifier: {},
      supprimer: { id: "s1" },
    }))
      send("tools/call", ++id, { name: "lignees_" + tool, arguments: args });
    send("tools/call", ++id, {
      name: "lignees_fiche",
      arguments: { id: "s1", file: "private.db" },
    });
    send("tools/call", ++id, {
      name: "lignees_relations_a_verifier",
      arguments: { partition: 16 },
    });
    send("tools/call", ++id, {
      name: "lignees_dates_a_verifier",
      arguments: { after: "../private" },
    });
    child.stdin.end();
    assert.equal((await finished)[0], 0);
    const rows = output
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.equal(rows.length, 18);
    assert.equal(rows[0].result.protocolVersion, "2025-11-25");
    for (const term of [
      "lecture seule",
      "doublons",
      "source précise",
      "fiche libre",
      "docs/saisie.md",
      "données privées",
    ])
      assert.ok(rows[0].result.instructions.includes(term));
    assert.equal(rows[1].result.tools.length, 12);
    assert(rows[1].result.tools.every((t) => t.annotations.readOnlyHint));
    const data = rows.slice(2, 14).map((r) => {
      assert.equal(r.result.isError, false);
      return JSON.parse(r.result.content[0].text);
    });
    assert.equal(data[0].people, 4);
    assert.equal(data[1][0].id, "s1");
    assert.equal(data[2].facts[0].source, "sourceA");
    assert(data[3].people.length >= 2);
    assert.equal(data[4].people.length, 2);
    assert.equal(data[5].trees[0].reserved, 1);
    assert.equal(data[6][0].date, "1810-06");
    assert.deepEqual(data[7], []);
    assert.deepEqual(data[8], []);
    assert.equal(data[9].campaign, "atlas-0123456789ab");
    assert.equal(data[9].lots[0].pending, 1);
    assert.match(data[9].lots[0].reservation, /vérifier/);
    assert.deepEqual(data[11].rows, []);
    assert.equal(data[11].nextAfter, null);
    assert.equal(rows[16].error.code, -32602);
    assert.equal(rows[17].error.code, -32602);
    assert.equal(rows[14].error.code, -32602);
    assert.equal(rows[15].error.code, -32602);
    assert.equal(data[10].total, 1);
    assert.equal(data[10].rows[0].reason, "Lien contesté");
    assert.equal(data[10].rows[0].statements[0].note, "Lien contesté");
    assert(!output.includes("secret"));
  },
);
test("File en attente, historique des mouvements et protection des références privées", async (t) => {
  const { db, get } = await fixture(t);
  db.exec(
    "insert into queue(id,origin) values('s1','s2'),('new','s2');update queue set priority=2 where id='new';update queue set state='done' where id='s1'",
  );
  const history = await get("queue-history");
  assert.equal(history.events[0].total, (await get("stats")).queue);
  assert.equal(history.events[0].name, "Étoile-A");
  assert.equal(history.events[0].removed, 1);
  assert.equal(history.events[1].added, 2);
  assert.equal(history.events[1].name, "B");
  assert(!JSON.stringify(history).includes("secret"));
});

test("La mise en garde suit la description et disparaît après correction en direct", async (t) => {
  const { db, get } = await fixture(t);
  db.exec(`update people set description='ancêtre mythique du lac' where id='s1';
  update people set description='poète qui évoque un roi légendaire' where id='s2';
  update people set description='semi-legendary king of the hills' where id='s3'`);
  const start = await get("sync");
  assert.equal((await get("person?id=s1")).tradition, "mythique");
  assert.equal(start.people.find((p) => p.id === "s1").tradition, "mythique");
  assert.equal(start.people.find((p) => p.id === "s2").tradition, undefined);
  assert.equal(
    start.people.find((p) => p.id === "s3").tradition,
    "semi-légendaire",
  );
  assert.ok(start.people.every((p) => !("description" in p)));
  db.exec(
    "update people set description='poète' where id='s1'; insert into changes(id) values('s1')",
  );
  const patch = await get(
    "sync?since=" +
      start.revision +
      "&epoch=" +
      start.epoch +
      "&locks=" +
      start.locks,
  );
  assert.equal(patch.people.find((p) => p.id === "s1").tradition, undefined);
});

test("Une identité en examen reste anonyme sans cadenas de confidentialité", async (t) => {
  const { db, get } = await fixture(t);
  db.exec(
    "insert into protected_people values('secret-id','hidden'); insert into review values('secret-id','identity','hidden')",
  );
  const forest = await get("forest?masked=1");
  const p = forest.people.find((p) => p.pendingIdentity);
  assert.equal(p.name, "Identité à vérifier");
  assert.doesNotMatch(JSON.stringify(p), /secret-id|hidden/);
});
test("La notice non vérifiée d’un proche ancien reste anonyme sans le présenter comme vivant", async (t) => {
  const { db, get, request } = await fixture(t);
  db.exec(`insert into protected_people values('secret-antique','note-cachee'), ('secret-medieval','note-cachee'), ('secret-recent','note-cachee');
    update people set death='-0044' where id='s3';
    update people set death='1358' where id='s4';
    insert into edges values('s3','secret-antique','sibling',null,'indice-1','{}'),
       ('s4','secret-medieval','spouse',null,'indice-2','{}'), ('s1','secret-recent','parent',null,'indice-3','{}');
    insert into queue(id,origin) values('Q8','secret-medieval')`);
  const forest = await get("forest?masked=1");
  const cards = forest.people.filter((p) => p.masked);
  assert.equal(cards.filter((p) => p.name === "Fiche privée").length, 1);
  assert.equal(
    cards.filter((p) => p.pendingIdentity && p.name === "Identité à vérifier")
      .length,
    2,
  );
  assert.deepEqual(
    cards,
    (await get("catalog?masked=1")).filter((p) => p.masked),
  );
  const history = await get("queue-history");
  assert.equal(history.events[0].reason, "Identité à vérifier");
  assert.doesNotMatch(
    JSON.stringify([forest, history]),
    /secret-|indice-|note-cachee/,
  );
  for (const p of cards)
    assert.equal((await request("/api/person?id=" + p.id)).status, 404);
  assert.equal((await get("stats")).people, 4);
});

test("Cartes privées anonymes sans fiche ouvrable ni données de source", async (t) => {
  const { db, get, request } = await fixture(t);
  db.exec(
    "insert into protected_people values('Q987654321','ne-pas-montrer'),('Q987654322','autre-secret');insert into edges values('s1','Q987654321','parent','father','source-cachee','{}')",
  );
  const forest = await get("forest?masked=1"),
    catalog = await get("catalog?masked=1");
  const cards = forest.people.filter((p) => p.masked);
  assert.equal(cards.length, 2);
  assert.equal(cards.filter((p) => p.isolated).length, 1);
  assert.deepEqual(
    cards,
    catalog.filter((p) => p.masked),
  );
  const card = cards.find((p) => !p.isolated);
  assert.deepEqual(Object.keys(card).sort(), [
    "id",
    "isolated",
    "masked",
    "name",
  ]);
  assert.ok(
    forest.links.some(
      (e) =>
        e.from === "s1" &&
        e.to === card.id &&
        e.kind === "parent" &&
        !e.role &&
        !e.source,
    ),
  );
  assert.doesNotMatch(
    JSON.stringify([forest, catalog]),
    /Q98765432|ne-pas-montrer|autre-secret|source-cachee/,
  );
  assert.equal((await request("/api/person?id=" + card.id)).status, 404);
  assert.equal((await get("forest")).people.length, 4);
  assert.equal((await get("stats")).protectedCount, 2);
  assert.deepEqual(await get("search?q=Q987654321"), []);
});

test("Le graphique distingue les reclassements, les identités à revoir et les fiches privées", async (t) => {
  const { db, get } = await fixture(t);
  db.exec(`insert into protected_people values('secret','prive');
 insert into review values('secret2','identity','prive');
 insert into queue(id,origin) values('Q8','secret'),('Q9','secret2');
 insert into queue_events(at,actor,delta,total) values(unixepoch(),'system:legacy',1,4)`);
  const { events } = await get("queue-history");
  assert.deepEqual(
    events.slice(0, 3).map((e) => e.reason),
    ["Pistes reclassées", "Identité à vérifier", "Fiche privée"],
  );
  assert.ok(events.every((e) => e.id === null));
  assert.doesNotMatch(JSON.stringify(events), /secret|prive|system:legacy/);
});
test("Périodes de vie dans la chronologie, localisation indépendante et correction en direct", async (t) => {
  const { db, get } = await fixture(t);
  const facts = [
    { kind: "birth", date: "-0150", time: { precision: 7 } },
    { kind: "death", date: "-0095", time: { precision: 8 } },
    { kind: "deathPlace", target: "place", source: "sourceA" },
  ];
  function update() {
    db.prepare("update people set facts=? where id='s3'").run(
      JSON.stringify(facts),
    );
    db.exec("insert into changes(id) values('s3')");
  }
  update();
  for (const suffix of ["", "?id=s3"]) {
    const history = (await get("history" + suffix)).filter(
      (e) => e.id === "s3",
    );
    const map = (await get("map" + suffix)).filter((e) => e.id === "s3");
    assert.equal(history.length, 2);
    assert.equal(map.length, 1);
    assert.deepEqual(history[0].period, {
      label: "2e siècle av. J.-C.",
      start: -200,
      end: -101,
    });
    assert.deepEqual(map[0].period, {
      label: "Années 90 av. J.-C.",
      start: -99,
      end: -90,
    });
    assert.deepEqual(history[1].period, map[0].period);
    assert.ok([...history, ...map].every((e) => e.date === null));
  }
  facts.push({ kind: "death", date: "-0080", time: { precision: 8 } });
  update();
  assert.equal((await get("map")).find((e) => e.id === "s3").period, undefined);
  assert.equal((await get("history?id=s3"))[1].period, undefined);
});
test("Période commune sur les cartes, retrait lors d’une contradiction", async (t) => {
  const { db, get } = await fixture(t);
  const edit = (...dates) => {
    db.prepare("update people set birth=null, facts=? where id='s1'").run(
      JSON.stringify(
        dates.map((date) => ({ kind: "birth", date, time: { precision: 7 } })),
      ),
    );
    db.exec("insert into changes(id) values('s1')");
  };
  edit("-0200", "-0150");
  for (const route of [
    "forest",
    "catalog",
    "search?q=etoile",
    "person?id=s1",
  ]) {
    const data = await get(route);
    const p = (data.people || (Array.isArray(data) ? data : [data])).find(
      (r) => r.id === "s1",
    );
    assert.equal(p?.birthPeriod, "2e siècle av. J.-C.", route);
    assert.equal(p.birth, null);
  }
  edit("-0200", "-0100");
  assert.equal((await get("person?id=s1")).birthPeriod, undefined);
});
test("Dates approximatives sur les vues et retrait après correction", async (t) => {
  const { db, get } = await fixture(t);
  const f = {
    kind: "birth",
    date: "1810-06",
    time: { precision: 10 },
    qualifiers: { P1480: [{ id: "Q5727902" }] },
  };
  db.prepare(
    "update people set facts=json_insert(facts,'$[#]',json(?)) where id='s1'",
  ).run(JSON.stringify(f));
  db.exec("insert into changes(id) values('s1')");
  for (const route of [
    "forest",
    "catalog",
    "search?q=etoile",
    "person?id=s1",
    "history?id=s1",
    "map?id=s1",
  ]) {
    const data = await get(route);
    const p = (data.people || (Array.isArray(data) ? data : [data])).find(
      (r) => r.id === "s1",
    );
    assert.equal(p?.birthNote || p?.dateNote, "Vers", route);
  }
  db.exec(
    "update people set facts='[]' where id='s1'; insert into changes(id) values('s1')",
  );
  assert.equal((await get("person?id=s1")).birthNote, undefined);
});
test("Carte et chronologie · activité professionnelle géolocalisée, lieu déprécié exclu", async (t) => {
  const { get, db } = await fixture(t);
  const facts = [
    { kind: "workPlace", target: "place", date: "1850", source: "sourceA" },
    {
      kind: "residence",
      target: "place",
      rank: "deprecated",
      source: "sourceB",
    },
  ];
  db.prepare("update people set facts=? where id='s2'").run(
    JSON.stringify(facts),
  );
  db.exec("insert into changes(id) values ('s2')");
  const events = await get("map?id=s2");
  assert.deepEqual(
    events.map((e) => [e.kind, e.date, e.lat, e.lon]),
    [["workPlace", "1850", 0, 1]],
  );
  assert.equal(
    (await get("history?id=s2"))
      .filter((e) => e.label)
      .map((e) => e.kind)
      .join(),
    "workPlace",
  );
  assert.equal((await get("person?id=s2")).facts[0].place.label, "Île fictive");
});
test("Synchronisation · changements groupés, redémarrage, protection et rattrapage", async (t) => {
  const { get, db } = await fixture(t);
  db.exec(
    "insert into protected_people values('secret-id','secret-source');insert into edges values('s1','secret-id','parent',null,'secret-source','{}')",
  );
  const initial = await get("sync?view=map");
  assert.equal(initial.reset, true);
  assert.deepEqual(initial.events, await get("map"));
  const locked = initial.people.find((p) => p.masked);
  const query = "sync?epoch=" + initial.epoch + "&since=" + initial.revision;
  db.exec(
    "update people set name='Modifié' where id='s2';insert into changes(id) values ('s2'),('s2')",
  );
  const patch = await get(query + "&view=map&previous=map");
  assert.equal(patch.reset, false);
  const sparse = await get(query + "&locks=" + initial.locks);
  assert.equal(sparse.sameLocks, true);
  assert.deepEqual(
    sparse.people.map((p) => p.id),
    ["s2"],
  );
  assert.equal(sparse.links.length, 1);
  db.exec(
    "insert into edges values('s2','secret-id','sibling',null,'secret-source2','{}')",
  );
  const changed = await get(query + "&locks=" + initial.locks);
  assert.equal(changed.sameLocks, false);
  assert.ok(changed.links.some((e) => e.from === "s2" && e.to === locked.id));
  assert.doesNotMatch(JSON.stringify(changed), /secret-id|secret-source/);
  assert.deepEqual(
    patch.people.map((p) => p.id),
    ["s2", locked.id],
  );
  assert.equal(patch.people[0].name, "Modifié");
  assert.equal(patch.links.length, 2);
  assert.equal(patch.links.find((e) => e.from === "s1").to, locked.id);
  assert.deepEqual(patch.events, []);
  assert.deepEqual(
    (await get(query + "&view=history&previous=map")).events,
    await get("history"),
  );
  assert.equal((await get("sync?epoch=stale&since=0")).reset, true);
  assert.equal(
    (await get("sync?epoch=" + initial.epoch + "&since=999999")).reset,
    true,
  );
  db.exec("insert into changes(id) values('secret-id')");
  const hidden = await get(query);
  assert.equal(hidden.reset, true);
  assert.doesNotMatch(
    JSON.stringify([patch, hidden]),
    /secret-id|secret-source/,
  );
});
test("Un décalage calendaire possible reste à vérifier et conserve la source et la date originales", async (t) => {
  const { get, db } = await fixture(t);
  const facts = [
    {
      kind: "birth",
      date: "1908-12-30",
      time: {
        precision: 11,
        calendarmodel: "http://www.wikidata.org/entity/Q1985786",
      },
    },
    { kind: "birthPlace", target: "place" },
    {
      kind: "archive",
      label: "GND · naissance · divergence",
      date: "1909-01-12",
      value: "1909-01-12",
      source: "https://lobid.org/gnd/123.json",
    },
  ];
  db.prepare("update people set birth=?,facts=? where id='s1'").run(
    facts[0].date,
    JSON.stringify(facts),
  );
  db.exec("insert into changes(id) values ('s1')");
  const p = await get("person?id=s1");
  assert.equal(p.birth, "1908-12-30");
  assert.equal(p.birthGregorian, "1909-01-12");
  assert.equal(p.facts[2].label, "GND · naissance · calendrier à vérifier");
  assert.deepEqual(p.quality.issues, ["Calendrier de naissance à vérifier"]);
  for (const mode of ["map", "history"]) {
    const [event] = await get(mode + "?id=s1");
    assert.equal(event.date, p.birth);
    assert.equal(event.gregorian, p.birthGregorian);
  }
  assert.equal(
    db.prepare("select facts from people where id='s1'").get().facts,
    JSON.stringify(facts),
  );
  facts[0].time.calendarmodel = "http://www.wikidata.org/entity/Q1985727";
  db.prepare("update people set facts=? where id='s1'").run(
    JSON.stringify(facts),
  );
  db.exec("insert into changes(id) values ('s1')");
  assert.deepEqual((await get("person?id=s1")).quality.issues, [
    "Dates de naissance divergentes",
  ]);
  assert.equal((await get("history?id=s1"))[0].gregorian, undefined);
});
test("Une alerte de filiation identifie le lien concerné et préserve ses sources distinctes", async (t) => {
  const { get, db } = await fixture(t);
  const extra = "https://www.wikidata.org/w/index.php?oldid=123#Q1$abc";
  db.prepare("UPDATE links SET evidence=? WHERE a='s1' and b='s3'").run(
    JSON.stringify([
      { source: extra },
      { source: extra },
      { source: "secret" },
    ]),
  );
  db.exec(
    "update people set birth='1805' where id='s3';insert into changes(id) values ('s3')",
  );
  const child = await get("person?id=s3");
  const suspect = child.links.find((l) => l.from === "s1");
  assert.deepEqual(suspect.sources, ["sourceA", extra]);
  assert.equal(suspect.warning, "Parent né après son enfant");
  assert.equal(child.links.find((l) => l.from === "s2").warning, undefined);
  assert.equal((await get("person?id=s1")).links[0].warning, suspect.warning);
  assert.equal((await get("forest")).links[0].sources, undefined);
});
test("Campagne · pagination bornée des lots, sans identifiant des pistes", async (t) => {
  const { get, db } = await fixture(t);
  db.exec(
    "create table campaign(id text,lot integer);insert into meta values('campaign','atlas-0123456789ab')",
  );
  for (let lot = 1; lot <= 21; lot++) {
    const id = "hidden" + lot;
    db.prepare("insert into queue(id) values(?)").run(id);
    db.prepare("insert into campaign values(?,?)").run(id, lot);
  }
  const first = await get("campaign?offset=-20");
  assert.equal(first.lots.length, 20);
  assert.equal(first.nextOffset, 20);
  const last = await get("campaign?offset=" + first.nextOffset);
  assert.deepEqual(last.lots, [
    { lot: 21, total: 1, pending: 1, unresolved: 0 },
  ]);
  assert.equal(last.nextOffset, null);
  assert.doesNotMatch(JSON.stringify([first, last]), /hidden/);
});

test("Édition figée · la compression conserve les vues et isole les mises à jour", async (t) => {
  const { request, get } = await fixture(t, { edition: true });
  for (const path of [
    "sync?view=&previous=",
    "sync?view=map",
    "sync?view=history",
    "network",
    "forest?masked=1",
    "history",
    "map",
  ]) {
    const read = async (encoding, expected) => {
      const response = await request("/api/" + path, {
        headers: { "Accept-Encoding": encoding },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-encoding"), expected);
      assert.equal(response.headers.get("vary"), "Accept-Encoding");
      return response.json();
    };
    const data = await read("br, gzip;q=0.8", "gzip");
    assert.deepEqual(await read("gzip;q=0, identity", null), data);
    if (path.startsWith("sync")) {
      assert.equal(
        data.view,
        new URLSearchParams(path.split("?")[1]).get("view"),
      );
      assert.equal(data.reset, true);
      assert.equal(data.people.length, 4);
      const delta = await get(
        "sync?since=" + data.revision + "&epoch=" + data.epoch,
      );
      assert.equal(delta.reset, false);
      assert.deepEqual(delta.people, []);
      const next =
        "sync?view=map&since=" +
        data.revision +
        "&locks=" +
        data.locks +
        "&epoch=";
      const map = await get(next + data.epoch);
      assert.equal(map.reset, false);
      assert.equal(map.fullEvents, true);
      assert.deepEqual(map.events, await get("map"));
      assert.deepEqual(
        (await get(next + data.epoch + "&previous=map")).events,
        [],
      );
      assert.equal((await get(next + "expired")).reset, true);
      assert.equal(
        (await get(next.replace(data.locks, "obsolete") + data.epoch))
          .sameLocks,
        false,
      );
    }
  }
  assert.deepEqual(await get("map?id=s4"), []);
  assert.deepEqual(await get("history?id=s4"), []);
  assert.ok((await get("map")).length);
  assert.ok((await get("history")).length);
});
test("Collecte · une nouvelle fiche apparaît dès la lecture suivante", async (t) => {
  const { get, db } = await fixture(t);
  assert.equal((await get("sync")).people.length, 4);
  db.exec(
    "insert into people(id,name,normalized,source,facts) values('s5','E','e','sourceE','[]');insert into changes(id) values('s5')",
  );
  assert.equal((await get("sync")).people.length, 5);
});

test("Une boucle écarte uniquement les filiations cycliques et invalide les anciens tracés", async (t) => {
  const { db, get } = await fixture(t);
  const a = await get("sync");
  db.exec(
    "insert into links values('s3','s4','parent',null,'sourceC','[]'),('s4','s1','parent',null,'sourceD','[]');insert into changes(id) values('s4')",
  );
  const b = await get("sync?epoch=" + a.epoch + "&since=" + a.revision);
  assert.equal(b.reset, true);
  assert.deepEqual(
    b.links.map((l) => [l.from, l.to]),
    [["s2", "s3"]],
  );
  assert.equal((await get("graph?id=s1")).links.length, 0);
  assert.equal((await get("path?a=s1&b=s3")).people.length, 0);
  assert.equal((await get("path?a=s2&b=s3")).kinship.degree, 1);
  const child = await get("person?id=s3");
  assert.equal(child.links.length, 3);
  assert.equal(
    child.links.filter((l) => l.warning?.includes("Boucle")).length,
    2,
  );
  assert.equal(
    child.quality.issues.filter((x) => x.includes("Boucle")).length,
    1,
  );
  const cycle = (await get("network")).links;
  assert.equal(cycle.length, 4);
  assert.equal(
    cycle.filter((l) => l.review === "Boucle de filiation").length,
    3,
  );
  db.exec(
    "delete from links where a='s4';insert into changes(id) values('s4')",
  );
  const c = await get("sync?epoch=" + b.epoch + "&since=" + b.revision);
  assert.equal(c.reset, true);
  assert.equal(c.links.length, 3);
  assert.equal((await get("path?a=s1&b=s4")).kinship.degree, 2);
  assert.equal(
    (await get("person?id=s3")).quality.issues.some((x) =>
      x.includes("Boucle"),
    ),
    false,
  );
});
test("Les rôles multiples restent documentés sur les deux fiches", async (t) => {
  const { db, get } = await fixture(t);
  db.exec(
    "update links set role='father'; insert into links values('s3','s1','sibling',null,'sourceC','[]'),('s4','s3','parent','mother','sourceD','[]');insert into changes(id) values('s3')",
  );
  for (const id of ["s1", "s3"]) {
    const p = await get("person?id=" + id);
    assert(p.quality.issues.some((x) => x.includes("fratrie")));
    assert(p.quality.issues.some((x) => x.includes("pères")));
  }
  assert.equal((await get("forest")).links.length, 4);
  assert(
    (await get("person?id=s4")).quality.issues.some((x) =>
      x.includes("deux parents"),
    ),
  );
});

test("Les qualificatifs de parenté suivent leurs preuves et la révision du graphe", async (t) => {
  const { db, get } = await fixture(t);
  const proof = (key, code) => ({
    source: "sourceA",
    qualifiers: { [key]: [{ id: code }, { id: "opaque-private" }] },
  });
  const update = (...items) => {
    db.prepare("update links set evidence=? where a='s1' and b='s3'").run(
      JSON.stringify(items),
    );
    db.exec("insert into changes(id) values('s1')");
  };
  const adoption = proof("P1039", vocab.adoption[0]);
  update(adoption);
  const initial = await get("sync");
  assert.deepEqual(initial.links.find((l) => l.from === "s1").tags, [
    "adoption",
  ]);
  const path = await get("path?a=s1&b=s3");
  assert.equal(path.kinship.degree, 1);
  assert.deepEqual(path.links[0].tags, ["adoption"]);
  const extra = "https://www.wikidata.org/w/index.php?oldid=123#Q1$abc";
  update(adoption, { ...proof("P5102", vocab.disputed[0]), source: extra });
  const delta = await get(
    "sync?epoch=" + initial.epoch + "&since=" + initial.revision,
  );
  assert(!delta.reset);
  assert.deepEqual(delta.links, []);
  const child = await get("person?id=s3");
  const l = child.links.find((e) => e.from === "s1");
  assert.deepEqual(l.sourceNotes, ["adoption", "Lien contesté"]);
  assert(!JSON.stringify(child).includes("opaque-private"));
  assert.match(l.warning, /Filiation contestée/);
  assert.equal((await get("path?a=s1&b=s3")).people.length, 0);
  const net = await get("network");
  assert.equal(net.links.length, 2);
  assert.equal(net.links.find((l) => l.a === "s1").review, "Lien contesté");
  assert.equal(net.links.find((l) => l.a === "s2").review, undefined);
  update(proof("P1039", vocab.possibleFather[0]));
  assert.equal((await get("forest")).links.length, 1);
  assert.equal(
    (await get("network")).links.find((l) => l.a === "s1").review,
    "Lien hypothétique",
  );
  update(proof("P5102", vocab.hypothesis[0]));
  assert.match((await get("person?id=s1")).links[0].warning, /hypothétique/);
  update(adoption);
  assert.ok((await get("network")).links.every((l) => !l.review));
  assert.equal((await get("forest")).links.length, 2);
  assert.equal((await get("path?a=s1&b=s3")).kinship.degree, 1);
});
test("Une fratrie sociale documentée reste explicite et une union contestée ne raccourcit pas le chemin", async (t) => {
  const { db, get } = await fixture(t);
  const put = db.prepare("insert into links values(?,?,?,null,'sourceA',?)");
  put.run(
    "s1",
    "s2",
    "sibling",
    JSON.stringify([
      { qualifiers: { P1039: [{ id: vocab.socialSibling[0] }] } },
    ]),
  );
  put.run(
    "s1",
    "s4",
    "spouse",
    JSON.stringify([{ qualifiers: { P5102: [{ id: vocab.disputed[0] }] } }]),
  );
  assert.deepEqual((await get("path?a=s1&b=s2")).links[0].tags, [
    "fratrie non biologique",
  ]);
  assert.equal((await get("path?a=s1&b=s4")).people.length, 0);
  assert.match((await get("person?id=s4")).links[0].warning, /Union contestée/);
  db.exec("insert into queue(id,origin,state) values('s4','s1','done')");
  const pair = (await get("network")).links.filter(
    (l) => l.a === "s1" && l.b === "s4",
  );
  assert.deepEqual(
    pair.map((l) => [l.kind, l.review]),
    [
      ["spouse", "Lien contesté"],
      ["mention", undefined],
    ],
  );
});

test("Les statistiques et la liste des fiches libres suivent le tracé et les cadenas", async (t) => {
  const { db, get } = await fixture(t);
  const check = async (masked, free, excluded, retained) => {
    const graph = await get("forest?masked=" + masked);
    const ids = new Set(graph.links.flatMap((e) => [e.from, e.to]));
    const loose = graph.people
      .filter((p) => !ids.has(p.id))
      .map((p) => p.id)
      .sort();
    assert.equal(loose.length, free);
    const catalog = await get("catalog?masked=" + masked);
    assert.deepEqual(
      catalog
        .filter((p) => p.isolated)
        .map((p) => p.id)
        .sort(),
      loose,
    );
    for (const kind of ["people", "links"]) {
      const m = await get("metrics?kind=" + kind + "&masked=" + masked);
      assert.equal(m.free, free);
      assert.equal(m.excluded, excluded);
      assert.equal(m.retained, retained);
      assert.equal(m.retained + m.anonymousLinks, graph.links.length);
      assert.equal(m.anonymous, graph.people.length - 4);
      assert.equal(m.total, kind === "links" ? excluded + retained : 4);
      assert(!JSON.stringify(m).includes("private-test"));
    }
  };
  await check(0, 1, 0, 2);
  db.prepare("update links set evidence=? where a='s1'").run(
    JSON.stringify([{ qualifiers: { P5102: [{ id: vocab.disputed[0] }] } }]),
  );
  db.exec(
    "insert into changes(id) values('s1');insert into protected_people values('private-test','hidden'),('private-test2','hidden');insert into edges values('s1','private-test','parent',null,'hidden','{}')",
  );
  await check(0, 2, 1, 1);
  await check(1, 2, 1, 1);
  await check(0, 2, 1, 1);
  db.exec(
    "insert into links values('s3','s2','parent',null,'C','[]');insert into changes(id) values('s2')",
  );
  await check(1, 4, 3, 0);
  db.exec(
    "delete from links where a='s3';update links set evidence='[]';insert into changes(id) values('s3')",
  );
  await check(1, 2, 0, 2);
});

test("Une mention GND ciblée complète la révision sans rétablir la filiation", async (t) => {
  const { db, get } = await fixture(t);
  const notice = "https://lobid.org/gnd/12345.json";
  const mention = {
    kind: "archive",
    property: "hasChild",
    value: "Q42 (GND 98765)",
    source: notice,
    captured: "2020-05-01",
    label: "private-note",
  };
  const child = [{ kind: "gnd", value: "98765" }];
  const parent = [
    { kind: "gnd", value: "12345" },
    { ...mention, property: "hasParent" },
    { ...mention, source: notice + "?private" },
    { ...mention, value: "Q42 (GND 98764)" },
  ];
  const add = db.prepare(
    "insert into people(id,name,normalized,source,facts) values(?,?,?,'test',?)",
  );
  add.run("Q41", "A", "a", JSON.stringify(parent));
  add.run("Q42", "B", "b", JSON.stringify(child));
  const url = "https://www.wikidata.org/w/index.php?oldid=123#Q41$fiction";
  db.prepare("insert into links values('Q41','Q42','parent',null,?,?)").run(
    url,
    JSON.stringify([
      { source: url, qualifiers: { P5102: [{ id: vocab.disputed[0] }] } },
    ]),
  );
  db.exec("insert into changes(id) values('Q41')");
  const row = async () => (await get("reviews")).rows[0];
  assert.deepEqual((await row()).mentions, []);
  db.prepare("update people set facts=? where id='Q41'").run(
    JSON.stringify([...parent, mention, mention]),
  );
  const review = await row();
  assert.deepEqual(review.mentions, [
    { id: "Q41", source: notice, property: "hasChild", captured: "2020-05-01" },
  ]);
  assert.equal(review.statements[0].source, url);
  assert(!JSON.stringify(review).includes("private"));
  const metrics = await get("metrics?kind=links&reviewOffset=0");
  assert.deepEqual(metrics.review.rows, [review]);
  assert.equal(metrics.excluded, 1);
  assert(!(await get("forest")).links.some((l) => l.from === "Q41"));
  db.exec("insert into review values('Q42','identity','test')");
  assert.deepEqual((await row()).mentions, []);
});

test("Les relations à vérifier sont paginées et ne révèlent aucune preuve brute", async (t) => {
  const { db, get } = await fixture(t);
  const insert = db.prepare(
    "insert into people(id,name,normalized,source,facts) values(?,?,?,'private-source','[]')",
  );
  const add = db.prepare(
    "insert into links values('s1',?,'parent',null,'private-source',?)",
  );
  const proof = JSON.stringify([
    {
      qualifiers: {
        P5102: [{ id: vocab.disputed[0] }],
        P999: [{ id: "private-test" }],
      },
    },
  ]);
  for (let i = 0; i < 13; i++) {
    const id = "child" + i;
    insert.run(id, id, id);
    add.run(id, proof);
  }
  db.exec(
    "insert into changes(id) values('s1');insert into protected_people values('private-test','hidden')",
  );
  assert.equal((await get("metrics?kind=links")).review, undefined);
  const first = await get("metrics?kind=links&reviewOffset=-2&masked=1");
  const last = await get("metrics?kind=links&reviewOffset=999999999&masked=1");
  assert.equal(first.review.offset, 0);
  assert.equal(first.review.rows.length, 10);
  assert.equal(last.review.offset, 10);
  assert.equal(last.review.rows.length, 3);
  const rows = [...first.review.rows, ...last.review.rows];
  assert.equal(new Set(rows.map((r) => r.to.id)).size, 13);
  assert(rows.every((r) => r.reason === "Lien contesté" && r.from.id === "s1"));
  assert(!JSON.stringify(rows).includes("private-"));
  const page = await get("reviews");
  assert.equal(page.nextOffset, 10);
  const end = await get("reviews?offset=" + page.nextOffset);
  assert.equal(end.nextOffset, null);
  const reviews = [...page.rows, ...end.rows];
  assert.equal(reviews.length, 13);
  assert(reviews.every((r) => r.statements.length === 0));
  const keys = reviews.map((r) => r.key).sort();
  assert.equal(new Set(keys).size, 13);
  const parts = [];
  for (let i = 0; i < 16; i++) {
    let offset = 0;
    do {
      const data = await get("reviews?partition=" + i + "&offset=" + offset);
      assert(data.rows.every((row) => row.partition === i));
      parts.push(...data.rows.map((r) => r.key));
      offset = data.nextOffset;
    } while (offset !== null);
  }
  assert.deepEqual(parts.sort(), keys);
  db.exec("insert into changes(id) values('s1')");
  assert.deepEqual((await get("reviews")).rows, page.rows);
});

test("live · les suggestions suivent la file même sans nouvelle fiche", async (t) => {
  const { db, get } = await fixture(t);
  const route = "branches?sort=potential";
  assert.deepEqual(await get(route), []);
  db.exec(
    "insert into edges(a,b,kind,source) values('s1','secret','parent','a'),('s4','secret','parent','b')",
  );
  assert.deepEqual(
    (await get(route)).map((r) => r.bridges),
    [1, 1],
  );
  assert.deepEqual(
    (await get(route)).map((r) => r.pending),
    [1, 1],
  );
  db.exec("update queue set state='done' where id='secret'");
  assert.deepEqual(await get(route), []);
});
test("Les deux calendriers concordent dans toutes les vues et une divergence révoque le rapprochement", async (t) => {
  const { db, get } = await fixture(t);
  const a = "1908-12-30",
    b = "1909-01-12";
  const facts = [
    {
      kind: "birth",
      date: a,
      time: {
        precision: 11,
        calendarmodel: "http://www.wikidata.org/entity/Q1985786",
      },
    },
    {
      kind: "birth",
      date: b,
      time: {
        precision: 11,
        calendarmodel: "http://www.wikidata.org/entity/Q1985727",
      },
    },
    { kind: "birthPlace", target: "place" },
    {
      kind: "archive",
      date: a,
      value: a,
      label: "GND · naissance · à comparer",
      source: "https://lobid.org/gnd/123.json",
    },
  ];
  function save() {
    db.prepare("update people set birth=NULL,facts=? where id='s1'").run(
      JSON.stringify(facts),
    );
    db.exec("insert into changes(id) values('s1')");
  }
  save();
  const person = await get("person?id=s1");
  assert.equal(person.birth, b);
  assert.equal(person.birthJulian, a);
  assert.equal(
    person.facts[3].label,
    "GND · naissance · calendrier à vérifier",
  );
  assert.equal(
    db.prepare("select birth from people where id='s1'").get().birth,
    null,
  );
  assert.equal(
    db.prepare("select facts from people where id='s1'").get().facts,
    JSON.stringify(facts),
  );
  for (const route of ["map", "history"])
    assert.equal((await get(route + "?id=s1"))[0].date, b);
  for (const route of ["catalog", "forest", "sync", "path?a=s1&b=s3"]) {
    const data = await get(route);
    const p = (data.people ?? data).find((p) => p.id === "s1");
    assert.equal(p.birth, b, route);
    assert.equal(p.birthJulian, a, route);
  }
  facts[1].date = "1909-01-13";
  save();
  assert.equal((await get("person?id=s1")).birth, null);
  assert.equal((await get("map?id=s1"))[0].date, null);
  assert.equal((await get("history?id=s1"))[0].date, null);
});
test("Une mention GND suit le sens et les réserves du lien sans modifier la preuve", async (t) => {
  const { db, get } = await fixture(t);
  const target = "Q90000000002",
    source = "https://lobid.org/gnd/90000000001.json";
  const evidence = {
    kind: "archive",
    property: "hasParent",
    label: "GND · parent · concordance",
    source,
    value: target + " (GND 90000000002)",
  };
  db.prepare("update people set facts=? where id='s1'").run(
    JSON.stringify([evidence]),
  );
  db.prepare(
    "insert into people(id,name,normalized,source,facts) values(?, 'Test','test','test','[]')",
  ).run(target);
  const label = async () => (await get("person?id=s1")).facts[0]?.label;
  assert.equal(await label(), "GND · parent · à vérifier");
  db.prepare("insert into links values('s1',?,'parent',null,'test','[]')").run(
    target,
  );
  db.exec("insert into changes(id) values ('s1')");
  assert.equal(await label(), "GND · parent · à vérifier");
  db.prepare("update links set a=b,b=a where b=?").run(target);
  db.exec("insert into changes(id) values ('s1')");
  assert.equal(await label(), evidence.label);
  db.prepare("update links set evidence=? where a=?").run(
    JSON.stringify([{ qualifiers: { P5102: [{ id: vocab.disputed[0] }] } }]),
    target,
  );
  db.exec("insert into changes(id) values ('s1')");
  assert.equal(await label(), "GND · parent · à vérifier");
  assert.equal(
    db.prepare("select facts from people where id='s1'").get().facts,
    JSON.stringify([evidence]),
  );
  db.prepare("delete from links where a=?").run(target);
  db.prepare("delete from people where id=?").run(target);
  db.prepare("insert into review values(?,'identity','test')").run(target);
  db.exec("insert into changes(id) values ('s1')");
  assert.ok(!JSON.stringify(await get("person?id=s1")).includes(target));
});

test("Dates MCP · pagination bornée, partitions stables et preuves publiques uniquement", async (t) => {
  const { db, get } = await fixture(t);
  const put = db.prepare(
    "insert into people(id,name,normalized,source,facts) values(?, 'Exemple','exemple','test',?)",
  );
  const cal = "http://www.wikidata.org/entity/Q1985727";
  const facts = [
    {
      kind: "birth",
      date: "1800",
      time: { precision: 9, calendarmodel: cal },
      source: "https://www.wikidata.org/w/index.php?oldid=123#Q1$abc",
      refs: ["secret"],
      qualifiers: { P1480: [{}] },
    },
    {
      kind: "birth",
      date: "1801",
      time: { precision: 9, calendarmodel: cal },
      source: "secret-source",
    },
    {
      kind: "birth",
      date: "1790",
      time: { precision: 9, calendarmodel: cal },
      rank: "deprecated",
    },
    { kind: "death", date: "1880", time: { precision: 9, calendarmodel: cal } },
    {
      kind: "death",
      date: "1880-06",
      time: { precision: 10, calendarmodel: cal },
    },
  ];
  for (let i = 0; i < 130; i++) put.run("a" + i, "[]");
  for (let i = 0; i < 13; i++) put.run("z" + i, JSON.stringify(facts));
  for (const id of ["secret-a", "secret-b"]) put.run(id, JSON.stringify(facts));
  db.exec(
    "insert into protected_people values('secret-a','test');insert into review values('secret-b','identity','test')",
  );
  const page = await get("date-reviews");
  assert.deepEqual(page.rows, []);
  assert.ok(page.nextAfter);
  const next = await get("date-reviews?after=" + page.nextAfter);
  assert.equal(next.rows.length, 10);
  const last = await get("date-reviews?after=" + next.nextAfter);
  assert.equal(last.rows.length, 3);
  assert.equal(last.nextAfter, null);
  const result = [...next.rows, ...last.rows];
  assert.doesNotMatch(JSON.stringify(result), /secret|1790|1880/);
  const [event] = result[0].events;
  assert.equal(event.statements.length, 2);
  assert.equal(event.statements[0].calendar, "grégorien");
  assert.equal(event.statements[0].note, "Date incertaine");
  assert.equal(event.statements[0].source, facts[0].source);
  assert.equal(event.statements[1].source, undefined);
  const keys = [];
  for (let i = 0; i < 16; i++) {
    const data = await get(
      "date-reviews?partition=" + i + "&after=" + page.nextAfter,
    );
    assert.ok(data.rows.every((row) => row.partition === i));
    keys.push(...data.rows.map((r) => r.key));
  }
  assert.deepEqual(keys.sort(), result.map((r) => r.key).sort());
  db.exec(
    "update people set facts='[]' where id='z0';insert into changes(id) values('z0')",
  );
  const update = await get("date-reviews?after=" + page.nextAfter);
  assert.ok(update.revision > next.revision);
  assert.ok(!update.rows.some((r) => r.id === "z0"));
});
test("Un lieu principal commun même sans coordonnées, avec variantes et sépulture distinctes", async (t) => {
  const { db, get } = await fixture(t);
  db.exec(
    "insert into labels values('main','Bourg fictif',NULL,NULL,'label'),('other','Autre lieu',10,20,'other')",
  );
  const place = (kind, target, rank, date) => ({
    kind,
    target,
    rank,
    date,
    source: "test",
  });
  const facts = [
    place("birthPlace", "place", "normal"),
    place("birthPlace", "main", "preferred", "1810"),
    place("birthPlace", "other", "deprecated"),
    place("deathPlace", "other", "deprecated"),
    place("burial", "place", "normal"),
    place("residence", "other", "normal", "1820"),
    place("residence", "other", "normal", "1830"),
  ];
  const save = () => {
    db.prepare("update people set facts=? where id='s1'").run(
      JSON.stringify(facts),
    );
    db.exec("insert into changes(id) values ('s1')");
  };
  save();
  const first = await get("person?id=s1");
  assert.equal(
    first.facts.filter((f) => f.kind === "birthPlace" && !f.alternative).length,
    1,
  );
  assert.equal(first.facts[1].multiple, true);
  assert.equal(first.facts[3].alternative, true);
  const event = (await get("history?id=s1")).find(
    (e) => e.kind === "birthPlace",
  );
  assert.equal(event.label, "Bourg fictif");
  assert.equal(event.multiple, true);
  assert.equal(event.date, "1810-06");
  for (const scope of ["", "?id=s1"]) {
    const map = await get("map" + scope);
    assert.deepEqual(
      map.map((x) => x.kind),
      ["burial", "residence", "residence"],
    );
  }
  db.exec(
    "update labels set lat=0,lon=0 where id='main';insert into changes(id) values ('s1')",
  );
  const point = (await get("map"))[0];
  assert.equal(point.label, event.label);
  assert.equal(point.date, event.date);
  assert.equal(point.multiple, true);
  assert.equal(point.target, "main");
  facts[0].rank = "deprecated";
  save();
  assert.equal((await get("map"))[0].multiple, undefined);
  assert.equal((await get("person?id=s1")).facts[1].multiple, undefined);
  db.exec(
    "update labels set lat=91 where id='main';insert into changes(id) values ('s1')",
  );
  assert.equal(
    (await get("map")).some((x) => x.kind === "birthPlace"),
    false,
  );
});
test("Réseau · une mise à jour remplace les liens incidents et garde les mentions dans les deux sens", async (t) => {
  const { db, get } = await fixture(t);
  const initial = await get("network");
  assert.equal(initial.reset, true);
  const since = (state) =>
    "network?since=" + state.revision + "&epoch=" + state.epoch;
  db.exec(
    "insert into queue(id,origin) values('s4','s1'),('s2','s4'),('private','s4');insert into links values('s4','s2','spouse',null,'test','[]');insert into changes(id) values('s4')",
  );
  const patch = await get(since(initial));
  assert.equal(patch.reset, false);
  assert.deepEqual(
    patch.people.map((p) => p.id),
    ["s4"],
  );
  assert.deepEqual(
    patch.links.map((l) => [l.a, l.b, l.kind].join("-")).sort(),
    ["s1-s4-mention", "s4-s2-mention", "s4-s2-spouse"],
  );
  assert.ok(!JSON.stringify(patch).includes("private"));
  const empty = await get(since(patch));
  assert.equal(empty.reset, false);
  assert.deepEqual(empty.people, []);
  assert.deepEqual(empty.links, []);
  db.prepare("update links set evidence=? where kind='spouse'").run(
    JSON.stringify([{ qualifiers: { P5102: [{ id: vocab.disputed[0] }] } }]),
  );
  db.exec("insert into changes(id) values('s4')");
  const amended = await get(since(patch));
  assert.equal(
    amended.links.find((l) => l.kind === "spouse").review,
    "Lien contesté",
  );
  db.exec(
    "delete from links where kind='spouse';delete from queue where id='s2';insert into changes(id) values('s4')",
  );
  const remaining = await get(since(amended));
  assert.deepEqual(remaining.links, [{ a: "s1", b: "s4", kind: "mention" }]);
  db.exec("insert into changes(id) values('private')");
  const full = await get(since(remaining));
  assert.equal(full.reset, true);
  assert.equal(full.people.length, 4);
  assert.ok(!JSON.stringify(full).includes("private"));
  assert.equal((await get("network?since=0&epoch=expired")).reset, true);
  db.exec(
    "insert into links values('s3','s1','parent',null,'test','[]');insert into changes(id) values('s3')",
  );
  assert.equal((await get(since(full))).reset, true);
});
test("Réseau · une réponse partielle ne pollue pas le cache public", async (t) => {
  const { get } = await fixture(t, { edition: true });
  const first = await get("network");
  const delta = await get(
    "network?since=" + first.revision + "&epoch=" + first.epoch,
  );
  assert.equal(delta.reset, false);
  assert.equal(delta.links.length, 0);
  assert.deepEqual(await get("network"), first);
});
