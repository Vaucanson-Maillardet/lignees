import { track } from "../journal.mjs";
// Vérification locale et isolée du flux, sans accès à la base de production.
import { chromium, expect } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { liveServer } from "../server.mjs";
import { initVisibility } from "../collect.mjs";
import { traversal } from "../traversal.mjs";

const demo = JSON.parse(
  await readFile(new URL("../../examples/demo.json", import.meta.url)),
);
const schema = await readFile(
  new URL("../schema.sql", import.meta.url),
  "utf8",
);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
});
try {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ]) {
    const folder = await mkdtemp(join(tmpdir(), "lignees-ui-"));
    const file = join(folder, "test.sqlite");
    const db = new DatabaseSync(file);
    db.exec(schema);
    track(db, "agent:demo");
    const server = await liveServer(file, 100);
    const page = await browser.newPage({
      viewport: { width, height },
      locale: "fr-FR",
    });
    try {
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      let navigations = 0;
      page.on("framenavigated", () => navigations++);
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      await page.goto(
        "http://127.0.0.1:" + server.address().port + "/?id=iris",
      );
      const $ = (selector) => page.locator(selector);
      await expect($("#total")).toHaveText("0");
      for (const status of [
        "Pause · processeur",
        "Pause · mémoire",
        "Exploration Wikidata",
      ]) {
        db.prepare("insert or replace into meta values('status',?)").run(
          status,
        );
        await expect($("#state")).toHaveText(status);
        expect(
          await $("#state").evaluate((el) => el.classList.contains("online")),
        ).toBe(status === "Exploration Wikidata");
      }
      db.exec("delete from meta where key='status'");
      for (const metric of ["total", "relations"]) {
        await $("#" + metric + "Stats").click();
        await expect($("#metrics .metricTotal")).toBeVisible();
        await page.keyboard.press("Escape");
      }
      await $("#queueHistory").click();
      await expect($(".qHeader span")).toHaveCount(5);
      await expect($(".qLine")).toBeVisible();
      expect(
        await $("dialog").evaluate((el) => el.scrollWidth === el.clientWidth),
      ).toBe(true);
      await $("#close").click();
      expect(
        await page.evaluate(() =>
          [
            { date: null },
            { date: "0001" },
            { date: "-0150" },
            {
              date: null,
              period: { label: "2e siècle av. J.-C.", start: -200, end: -101 },
            },
            { date: "-0220" },
          ]
            .sort(dated)
            .map(eventDate),
        ),
      ).toEqual([
        "220 av. J.-C.",
        "2e siècle av. J.-C.",
        "150 av. J.-C.",
        "1 ap. J.-C.",
        "",
      ]);
      expect(
        await page.evaluate(() => [
          life({ birth: "-0006", death: "0030" }),
          life({ birthPeriod: "12e siècle", deathPeriod: "12e siècle" }),
          cardYears({
            birthPeriod: "2e siècle av. J.-C.",
            deathPeriod: "1er siècle av. J.-C.",
          }),
          cardYears({ birth: "0755", death: "0834", birthNote: "Vers" }),
          euro("0066-05-04"),
          euro("1926-04-21"),
        ]),
      ).toEqual([
        "6 av. J.-C. – 30 ap. J.-C.",
        "12e siècle",
        "2e s. – 1er s. av. J.-C.",
        "≈755 – 834 ap. J.-C.",
        "04/05/66 ap. J.-C.",
        "21/04/1926",
      ]);
      expect(
        await page.evaluate(() => {
          const f = {
            kind: "birth",
            date: "1926-04-21",
            value: "1926-04-21",
            source: "https://www.wikidata.org/wiki/Q1",
          };
          const a = {
            ...f,
            kind: "archive",
            label: "BnF · naissance · concordance",
            source: "https://data.bnf.fr/ark:/12148/cb12345678b",
            support: "Source seule",
          };
          return ["Q1985727", "Q1985786"].map((id) => {
            const el = document.createElement("div");
            el.innerHTML = proof([
              {
                ...f,
                time: { calendarmodel: "http://www.wikidata.org/entity/" + id },
              },
              a,
            ]);
            return [
              el.querySelectorAll(".evidence").length,
              el.querySelectorAll("a").length,
              el.textContent.includes("Source seule"),
            ];
          });
        }),
      ).toEqual([
        [1, 2, false],
        [2, 2, true],
      ]);
      const archive = await page.evaluate(() => {
        const el = document.createElement("div");
        el.innerHTML = proof([
          {
            kind: "archive",
            property: "hasParent",
            label: "GND · parent · à vérifier",
            value: "Q90000000002 (GND 90000000002)",
            source: "https://lobid.org/gnd/90000000001.json",
          },
        ]);
        return el.textContent;
      });
      expect(archive).toContain("GND 90000000002");
      expect(archive).toContain("à vérifier");
      expect(archive).not.toContain("Q90000000002");
      const divergence = await page.evaluate(() => {
        const el = document.createElement("div");
        const rows = ["1812", "1813"].map((date) => ({
          date,
          value: date,
          kind: "death",
          time: { precision: 9 },
          rank: "normal",
        }));
        el.innerHTML = eventLine(
          "death",
          "Décès",
          [...rows, { ...rows[0], date: "1822", rank: "deprecated" }],
          null,
        );
        return el.querySelector("summary").textContent;
      });
      expect(divergence).toContain("1812 ou 1813");
      expect(divergence).toContain("Sources à comparer");
      expect(divergence).not.toContain("1822");
      const placeReview = await page.evaluate(() => {
        const el = document.createElement("div");
        el.innerHTML = eventLine(
          "birth",
          "Naissance",
          [{ kind: "birthPlace", value: "Lieu ancien", rank: "deprecated" }],
          "1810",
        );
        const summary = el.querySelector("summary").textContent;
        const proof = el.querySelector(".evidence").textContent;
        const history = timelineRow(
          {
            kind: "deathPlace",
            id: "demo",
            name: "Exemple",
            label: "Lieu fictif",
            multiple: true,
          },
          0,
        );
        return { summary, proof, history };
      });
      expect(placeReview.summary).not.toContain("Lieu ancien");
      expect(placeReview.summary).toContain("Lieu à vérifier");
      expect(placeReview.proof).toContain("Lieu ancien");
      expect(placeReview.history).toContain("Plusieurs lieux cités");
      const dualDay = await page.evaluate(() => {
        const el = document.createElement("div");
        el.innerHTML = eventLine(
          "birth",
          "Naissance",
          [{ kind: "birth", date: "1909-01-12", value: "1909-01-12" }],
          "1909-01-12",
          undefined,
          undefined,
          "1908-12-30",
        );
        return el.querySelector("summary").textContent;
      });
      expect(dualDay).toContain("12/01/1909");
      expect(dualDay).toContain("30/12/1908 en julien");
      const source = "https://example.invalid/";
      for (const p of demo.places)
        db.prepare("INSERT INTO labels VALUES(?,?,?,?,?)").run(
          p.id,
          p.label,
          p.lat,
          p.lon,
          source,
        );
      const ids = new Set();
      function add(p) {
        ids.add(p.id);
        const facts = demo.facts
          .filter((f) => f.person === p.id)
          .map((f) => ({
            ...f,
            kind:
              f.kind === "birth"
                ? "birthPlace"
                : f.kind === "death"
                  ? "deathPlace"
                  : f.kind,
            target: f.place,
            source,
          }));
        if (p.id === "iris")
          facts.push(
            { kind: "gender", target: "Q6581072", value: "Féminin", source },
            { kind: "given", value: "Iris", source },
            {
              kind: "archive",
              label: "Prénom à vérifier",
              value: "Deux graphies dans le registre fictif.",
              localOnly: true,
              reviewOf: source,
              source,
            },
            {
              kind: "given",
              value: "Q91000000001",
              target: "Q91000000001",
              source,
            },
            { kind: "family", value: "Delmas", source },
            {
              kind: "family",
              value: "Des Castels",
              qualifiers: { P3831: [{ id: "Q1376230" }] },
              source,
            },
            { kind: "language", value: "Français", target: "Q150", source },
            {
              kind: "religion",
              value: "Conviction fictive",
              date: "1932",
              end: "1956",
              source,
            },
            {
              kind: "religion",
              value: "Ancienne erreur",
              rank: "deprecated",
              source,
            },
            ...["Adresse", "Ville"].map((value) => ({
              kind: "birthPlace",
              label: "Lieu de naissance",
              value,
              source,
            })),
          );
        db.prepare(
          "INSERT INTO people(id,name,normalized,birth,death,source,facts) VALUES (?,?,?,?,?,?,?)",
        ).run(
          p.id,
          p.name,
          p.name.toLowerCase(),
          facts.find((f) => f.kind === "birthPlace")?.date || null,
          facts.find((f) => f.kind === "deathPlace")?.date || null,
          source,
          JSON.stringify(facts),
        );
        db.prepare("INSERT INTO changes(id) VALUES (?)").run(p.id);
      }
      const people = demo.people.filter((p) => p.visibility === "public"),
        last = people.pop();
      db.exec("BEGIN");
      people.forEach(add);
      db.exec("UPDATE people SET description='ancêtre mythique de la vallée fictive' WHERE id='iris'");
      db.exec(
        "INSERT INTO links(a,b,kind,source,evidence) VALUES ('iris','lou','sibling','https://example.invalid/','[]')",
      );
      for (const e of demo.links)
        if (ids.has(e.from) && ids.has(e.to))
          db.prepare(
            "INSERT INTO links(a,b,kind,source,evidence) VALUES (?,?,?,?,?)",
          ).run(e.from, e.to, e.kind, source, "[]");
      db.exec("COMMIT");
      await expect($("#detail h1")).toHaveText(people[0].name);
      await expect($("#detail .traditionNotice")).toContainText("Figure mythique");
      await expect($("#stage [data-id='iris'] .traditionBadge")).toBeVisible();
      const field = (key) => $('#detail [data-event="' + key + '"]');
      await expect(field("given").locator("summary")).toContainText("Iris");
      await expect($("#detail [data-event=familyName]")).toHaveCount(0);
      await expect(field("maiden").locator("summary")).toContainText(
        "Nom de jeune fille",
      );
      await expect(field("maiden").locator("summary")).toContainText(
        "Des Castels",
      );
      const religion = $(
        '#detail [data-event="language"] + [data-event="religion"]',
      );
      await expect(religion.locator(".belief svg")).toBeVisible();
      await expect(religion.locator("summary")).toContainText(
        "Conviction fictive",
      );
      await expect(religion.locator("summary")).not.toContainText(
        "Ancienne erreur",
      );
      await expect(religion.locator(".evidence")).toContainText("1932 – 1956");
      await expect(religion.locator(".evidence a").first()).toHaveAttribute(
        "href",
        source,
      );
      await expect($("#detail .identityList")).not.toContainText(
        "libellé en attente",
      );
      await expect($("#detail .identityList")).toContainText(
        "Deux graphies dans le registre fictif.",
      );
      if (process.env.LIGNEES_TEST_SHOTS) {
        await $("#detail").screenshot({
          path: join(
            process.env.LIGNEES_TEST_SHOTS,
            "identity-" + width + ".png",
          ),
        });
      }
      const metricRoute = "**/api/metrics*";
      await page.route(metricRoute, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        json.excluded = 1;
        if (json.review)
          json.review.rows = [
            {
              kind: "spouse",
              reason: "Lien contesté",
              from: people[0],
              to: people[1],
              statements: [
                {
                  source:
                    "https://www.wikidata.org/w/index.php?oldid=123#Q41$fiction",
                },
              ],
              mentions: [{ source: "https://lobid.org/gnd/12345.json" }],
            },
          ];
        await route.fulfill({ response, json });
      });
      await $("#relationsStats").click();
      await $("#reviewToggle").click();
      await expect($(".reviewPair .source")).toHaveText([
        "Wikidata",
        "Mention GND",
      ]);
      await expect($(".reviewPair .source").last()).toHaveAttribute(
        "href",
        "https://lobid.org/gnd/12345.json",
      );
      expect(
        await $("dialog").evaluate((el) => el.scrollWidth === el.clientWidth),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await page.unroute(metricRoute);
      initVisibility(db);
      const walk = traversal(db, "wikidata:demo", "tester", "wikidata");
      walk.finish(
        walk.next(() => "Q101"),
        ["Q102", "Q103"],
      );
      db.exec("insert into meta values('orderedSource','wikidata:demo')");
      await expect($(".meter")).toHaveAttribute("aria-valuenow", "0");
      await $("#totalStats").click();
      await expect($("#metrics .contributions")).toContainText("Agent · demo");
      await expect($(".visibilitySummary")).toContainText(
        "0 fiches avec justificatif",
      );
      await expect($("#metrics")).toContainText("2 pistes familiales");
      walk.finish(walk.next(), []);
      await expect($("#metrics")).toContainText("1 piste familiale");
      expect(
        await $("dialog").evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      if (process.env.LIGNEES_TEST_SHOTS)
        await page.screenshot({
          path: join(
            process.env.LIGNEES_TEST_SHOTS,
            "progress-" + width + ".png",
          ),
        });
      walk.release();
      db.exec("delete from meta where key='orderedSource'");
      await page.keyboard.press("Escape");
      await $("#queueHistory").click();
      await expect($("#branchPicks button").first()).toBeVisible();
      await $("#branchPicks button:last-child").click();
      await page.keyboard.press("Escape");
      const sample = await $("#portrait").screenshot();
      await $("#portrait").click();
      await $("#photoFile").setInputFiles({
        name: "test.png",
        mimeType: "image/png",
        buffer: sample,
      });
      await expect($("#portrait img")).toBeVisible();
      await $("#portrait").click();
      await $("#removePhoto").click();
      await expect($("#portrait img")).toHaveCount(0);
      await expect($("#stage [data-id='iris']")).toBeVisible();
      await expect($("#detail")).toContainText("Fratrie");
      await expect($("#stage [data-kind=sibling]")).toHaveCount(0);
      await expect($("#detail")).toContainText("Adresse");
      await expect($("#detail")).toContainText("Ville");
      await expect($("#detail [data-event=birth]")).toHaveCount(1);
      await $("#dismiss").click();
      await expect($("#detail")).toBeHidden();
      await $("#reopen").click();
      await expect($("#detail")).toBeVisible();
      expect(
        await page.evaluate(() => {
          const initial = {
            people: [
              { id: "b", name: "B" },
              { id: "z", name: "Z" },
              { id: "lock-1", name: "Fiche privée", masked: true },
            ],
            links: [],
          };
          const before = directoryRows(initial, []);
          const next = {
            people: [...initial.people, { id: "a", name: "A" }],
            links: [{ from: "a", to: "lock-1" }],
          };
          return directoryRows(next, before).map((p) => [p.id, p.isolated]);
        }),
      ).toEqual([
        ["a", false],
        ["b", true],
        ["z", true],
        ["lock-1", false],
      ]);
      await $("[data-tab=catalog]").click();
      await expect($("#stage [data-id]")).toHaveCount(people.length);
      await $("#action").click();
      await expect($("#action")).toContainText("Toutes les fiches");
      await $("[data-tab=tree]").click();
      await expect($("#stage [data-id=iris]")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await $("#plus").click();
      const box = await $("#stage").boundingBox();
      await page.mouse.move(box.x + 8, box.y + 55);
      await page.mouse.down();
      await page.mouse.move(box.x + 58, box.y + 75, { steps: 5 });
      await page.mouse.up();
      await expect($("#stage")).toHaveAttribute("data-x", "50");
      const camera = () =>
        $("#stage").evaluate((el) => ({
          x: el.dataset.x,
          y: el.dataset.y,
          k: el.dataset.zoom,
        }));
      const before = await camera();
      db.exec("BEGIN");
      add(last);
      for (const e of demo.links)
        if (
          (e.to === last.id || e.from === last.id) &&
          ids.has(e.from) &&
          ids.has(e.to)
        )
          db.prepare(
            "INSERT INTO links(a,b,kind,source,evidence) VALUES (?,?,?,?,?)",
          ).run(e.from, e.to, e.kind, source, "[]");
      db.exec("COMMIT");
      await expect($("#latest")).toHaveText(last.name);
      await expect($("#detail")).toContainText(last.name);
      expect(await camera()).toEqual(before);
      if (process.env.LIGNEES_TEST_SHOTS)
        await page.screenshot({
          path: join(process.env.LIGNEES_TEST_SHOTS, "tree-" + width + ".png"),
        });
      await $("[data-tab=circle]").click();
      await expect($("#stage circle[data-id=iris]")).toBeVisible();
      await expect($("#stage [data-kind=sibling]")).toHaveCount(0);
      await $("#stage circle[data-id=iris]").press("Enter");
      await expect($("#stage")).toHaveAttribute("data-shape", "flat");
      await $("#reset").click();
      await expect($("#stage")).toHaveAttribute("data-shape", "circle");
      const sectors = await page.evaluate(() => {
        const nodes = Array.from({ length: 512 }, (_, i) => ({
          x: i,
          y: 0,
          p: { id: "ring-" + i, name: "Exemple " + i },
        }));
        radial({ components: [{ levels: 1, w: 1000000, nodes }], loose: [] });
        const points = Array.from(stage.querySelectorAll("circle[data-id]"));
        const quadrants = new Set(
          points.map(
            (e) =>
              Number(e.cx.baseVal.value > width / 2) +
              2 * Number(e.cy.baseVal.value > (height - 44) / 2),
          ),
        );
        draw();
        return [points.length, quadrants.size];
      });
      expect(sectors).toEqual([512, 4]);
      await expect($("#stage circle[data-id=iris]")).toBeVisible();
      // Éventail des ancêtres, puis retour aux anneaux.
      await $("#styles [data-style=fan]").click();
      await expect($("#stage [data-id=iris] path")).toBeVisible();
      await expect($("#caption")).toContainText("génération");
      await $("#styles [data-style=rings]").click();
      await expect($("#stage circle[data-id=iris]")).toBeVisible();
      for (let i = 0; i < 5; i++) await $("#plus").click();
      await expect($("#stage rect").first()).toBeVisible();
      await $("[data-tab=time]").click();
      await expect($("#caption")).toContainText("événement");
      await expect($("#events")).toContainText("1908");
      expect(
        await page.evaluate(() => {
          const original = places;
          const list = document.querySelector("#events");
          showAll = true;
          places = Array.from({ length: 10000 }, (_, i) => ({
            id: "row" + i,
            kind: "workPlace",
            name: "Exemple",
            date: "1900",
            label: "Lieu",
          }));
          timeline();
          list.scrollTop = 5000 * eventHeight + 9;
          paintChronology(list);
          const row = list.querySelector('[data-index="5001"]');
          row.focus({ preventScroll: true });
          const top = row.getBoundingClientRect().top;
          places = [
            { id: "old", kind: "birthPlace", date: "1850", name: "Exemple" },
            ...places,
          ];
          timeline();
          const result = [
            list.querySelectorAll(".row").length < 60,
            document.activeElement.dataset.id,
            document.activeElement.getBoundingClientRect().top - top,
          ];
          document.activeElement.dispatchEvent(
            new KeyboardEvent("keydown", { key: "End", bubbles: true }),
          );
          result.push(document.activeElement.dataset.id);
          showAll = false;
          places = original;
          timeline();
          return result;
        }),
      ).toEqual([true, "row5001", 0, "row9999"]);
      // Frise des vies : une barre par vie datée, la sélection en évidence.
      await $("#styles [data-style=lives]").click();
      await expect($("#events .life.selected")).toHaveCount(1);
      await expect($("#caption")).toContainText("vie");
      await $("#styles [data-style=story]").click();
      await expect($("#events .row").first()).toBeVisible();
      await $("[data-tab=map]").click();
      await expect($("#stage [data-geography=ready] path")).toBeAttached();
      expect(
        await page.evaluate(() => {
          const base = stage.querySelector("[data-geography] path");
          atlas();
          const sample = [0, 29, 30, 31, 60, 90, 101].map((lon) => ({
            lon,
            lat: 0,
          }));
          const groups = clusterEvents(sample, 0, 0, 1, 100, 100);
          return [
            stage.querySelector("[data-geography] path") === base,
            ...[...groups.values()].map((g) => g.events.length),
          ];
        }),
      ).toEqual([true, 2, 2, 1, 1]);
      await expect($("#stage [data-group]").first()).toBeVisible();
      await $("#action").click();
      await expect($("#action")).toContainText("sélection");
      await page.waitForFunction(() => syncedView?.view === "map");
      const delta = page.waitForResponse(
        (r) =>
          r.url().includes("/api/sync?") && r.url().includes("previous=map"),
      );
      db.prepare("UPDATE people SET facts=? WHERE id=?").run("[]", last.id);
      db.prepare("INSERT INTO changes(id) VALUES (?)").run(last.id);
      const change = await (await delta).json();
      expect(change.reset).toBe(false);
      expect(change.sameLocks).toBe(true);
      expect(change.people.map((p) => p.id)).toEqual([last.id]);
      await page.waitForFunction(
        (rev) => graph.revision === rev,
        change.revision,
      );
      expect(
        await page.evaluate(async () => {
          const full = await api("sync", { view: "map" });
          const ordered = (a) => a.map((x) => JSON.stringify(x)).sort();
          return [
            [graph.people, full.people],
            [graph.links, full.links],
            [places, full.events],
          ].every(
            ([a, b]) =>
              JSON.stringify(ordered(a)) === JSON.stringify(ordered(b)),
          );
        }),
      ).toBe(true);
      await $("[data-tab=tree]").click();
      // La comparaison n’a plus de bouton dans la fiche normalisée.
      await page.evaluate(() => search(true));
      await $("dialog input").fill("iris");
      await $("dialog [data-id=iris]").click();
      await expect($("dialog h2")).toHaveText("Lien de parenté");
      await $("#close").click();
      await $("#find").click();
      await $("dialog input").fill("lou");
      await $("dialog [data-id=lou]").click();
      await expect($("#stage")).toHaveAttribute("data-focus", "lou");
      await $("#spectate").click();
      await expect($("#stage")).toHaveAttribute("data-focus", last.id);
      await $("#spectate").click();
      db.exec("BEGIN");
      for (let i = 0; i < 510; i++)
        add({ id: "test" + i, name: "Exemple " + i });
      db.exec("COMMIT");
      await page.waitForFunction(
        () => graph?.people.length >= 510 && !busyLayout && !renderFrame,
      );
      await $("#reset").click();
      await expect($("#stage [data-id]")).toHaveCount(ids.size);
      expect(await page.evaluate(() => !!layoutWorker && !failedWorker)).toBe(
        true,
      );
      await $("#plus").click();
      await page.waitForFunction(() => !gestureBase && !renderFrame);
      await expect($("#stage")).toHaveAttribute("data-focus", last.id);
      const liveCamera = await camera();
      await page.evaluate(() => {
        window.sentEdits = [];
        const send = layoutWorker.postMessage.bind(layoutWorker);
        layoutWorker.postMessage = (msg) => {
          window.sentEdits.push({
            full: !!msg.model,
            count: msg.edits?.length,
            bytes: JSON.stringify(msg).length,
          });
          send(msg);
        };
        window.stopMeasuring = () => {
          layoutWorker.postMessage = send;
        };
      });
      db.exec("BEGIN");
      add({ id: "next-live", name: "Exemple ajouté" });
      db.prepare(
        "insert into links(a,b,kind,source,evidence) values(?,?,?,?,?)",
      ).run("test1", "next-live", "parent", source, "[]");
      db.exec("COMMIT");
      await page.waitForFunction(
        () => !busyLayout && !renderFrame && packed?.points.has("next-live"),
      );
      const messages = await page.evaluate(() => {
        window.stopMeasuring();
        return window.sentEdits;
      });
      expect(
        messages.some((m) => !m.full && m.count === 1 && m.bytes < 1500),
      ).toBe(true);
      expect(messages.some((m) => m.full)).toBe(false);
      expect(await camera()).toEqual(liveCamera);
      await expect($("#stage")).toHaveAttribute("data-focus", last.id);
      const mergedNetwork = await page.evaluate(() => {
        const initial = {
          epoch: "x",
          revision: 1,
          people: [{ id: "a" }, { id: "b" }, { id: "c" }],
          links: [
            { a: "a", b: "b", kind: "parent" },
            { a: "b", b: "a", kind: "mention" },
            { a: "b", b: "c", kind: "sibling" },
          ],
        };
        const delta = {
          epoch: "x",
          revision: 2,
          reset: false,
          people: [{ id: "a" }],
          links: [{ a: "a", b: "b", kind: "parent", review: "Lien contesté" }],
        };
        const revised = mergeNetwork(initial, delta);
        const identical = mergeNetwork(revised, { ...delta, revision: 3 });
        return {
          links: revised.links,
          unchanged: revised === identical,
          revision: identical.revision,
        };
      });
      expect(mergedNetwork).toEqual({
        links: [
          { a: "a", b: "b", kind: "parent", review: "Lien contesté" },
          { a: "b", b: "c", kind: "sibling" },
        ],
        unchanged: true,
        revision: 3,
      });
      const initialNetwork = await page.evaluate(() => ({
        epoch: stats.epoch,
        revision: stats.revision,
      }));
      await page.route("**/api/network*", (route) => {
        const params = new URL(route.request().url()).searchParams;
        if (params.has("since")) {
          return route.fulfill({
            json: {
              reset: false,
              epoch: initialNetwork.epoch,
              revision: initialNetwork.revision + 1,
              people: [{ id: "300", name: "Nouveau" }],
              links: [{ a: "0", b: "300", kind: "parent" }],
            },
          });
        }
        return route.fulfill({
          json: {
            ...initialNetwork,
            reset: true,
            people: Array.from({ length: 300 }, (_, i) => ({
              id: String(i),
              name: "Exemple " + i,
            })),
            links: [
              ...Array.from({ length: 299 }, (_, i) => ({
                a: String(i < 40 ? 0 : i),
                b: String(i + 1),
                kind: "parent",
              })),
              { a: "0", b: "250", kind: "parent", review: "Lien contesté" },
              { a: "250", b: "0", kind: "mention" },
            ],
          },
        });
      });
      await page.evaluate(() => {
        const proto = CanvasRenderingContext2D.prototype,
          arc = proto.arc,
          clear = proto.clearRect;
        const move = proto.moveTo,
          line = proto.lineTo;
        proto.moveTo = function (x, y) {
          if (this.canvas.closest("#wikinet")) window.netStart = [x, y];
          return move.call(this, x, y);
        };
        proto.lineTo = function (x, y) {
          if (this.canvas.closest("#wikinet"))
            window.netLines.push([...window.netStart, x, y]);
          return line.call(this, x, y);
        };
        proto.clearRect = function (...args) {
          if (this.canvas.closest("#wikinet")) {
            window.networkDots = [];
            window.netLines = [];
          }
          return clear.apply(this, args);
        };
        proto.arc = function (x, y, r, ...args) {
          if (this.canvas.closest("#wikinet") && this.globalAlpha === 1)
            window.networkDots.push({ x, y, r });
          return arc.call(this, x, y, r, ...args);
        };
      });
      await $("#network").click();
      await page.waitForFunction(() => window.netLines?.length === 300);
      await expect($("#wikinet")).toHaveAttribute("data-engine", "rust-wasm");
      const mode = $("#wikinet select");
      await mode.selectOption("family");
      await page.waitForFunction(() => window.netLines.length === 299);
      await page.waitForFunction(() => window.networkDots?.length > 0);
      const result = await page.evaluate(() => {
        const dots = window.networkDots;
        let gap = Infinity;
        for (let i = 0; i < dots.length; i++)
          for (let j = 0; j < i; j++) {
            const u = dots[i],
              v = dots[j];
            gap = Math.min(gap, Math.hypot(u.x - v.x, u.y - v.y) - u.r - v.r);
          }
        return { gap, count: dots.length, ratio: dots[0].r / dots[1].r };
      });
      expect(result.count).toBe(300);
      expect(result.gap).toBeGreaterThan(0);
      expect(result.ratio).toBeCloseTo(40);
      const graph = $("#wikinet canvas");
      const zoomed = await page.evaluate(async () => {
        const c = document.querySelector("#wikinet canvas");
        const { x, y } = window.networkDots[0],
          box = c.getBoundingClientRect();
        const lines = window.netLines;
        c.dispatchEvent(
          new WheelEvent("wheel", {
            clientX: Math.round(box.left + x),
            clientY: Math.round(box.top + y),
            deltaY: -1500,
          }),
        );
        await new Promise(requestAnimationFrame);
        const point = window.networkDots[0];
        const k = Math.exp(3);
        // Independent segment clipping against each axis.
        const expected = lines.filter(([a, b, d, e]) => {
          let lo = 0,
            hi = 1;
          for (const [p, v, max] of [
            [point.x + (a - x) * k, (d - a) * k, c.clientWidth],
            [point.y + (b - y) * k, (e - b) * k, c.clientHeight],
          ]) {
            if (!v) {
              if (p < -2 || p > max + 2) return false;
              continue;
            }
            const t = (-2 - p) / v,
              u = (max + 2 - p) / v;
            lo = Math.max(lo, Math.min(t, u));
            hi = Math.min(hi, Math.max(t, u));
          }
          return lo <= hi;
        });
        return {
          count: window.netLines.length,
          expected: expected.length,
          point,
        };
      });
      expect(zoomed.count).toBe(zoomed.expected);
      expect(zoomed.count).toBeLessThan(299);
      expect(zoomed.count).toBeGreaterThan(0);
      await graph.click({ position: { x: zoomed.point.x, y: zoomed.point.y } });
      await expect($("#netPerson")).toHaveText("Exemple 0");
      const request = page.waitForRequest(
        (r) => r.url().includes("/api/network?") && r.url().includes("since="),
      );
      await page.evaluate(() =>
        document.querySelector("#wikinet").refreshNetwork(),
      );
      const query = new URL((await request).url()).searchParams;
      expect(query.get("since")).toBe(String(initialNetwork.revision));
      expect(query.get("epoch")).toBe(initialNetwork.epoch);
      await expect($("#wikinet footer")).toContainText("41 voisins");
      await page.waitForFunction(() => window.networkDots[0]?.r > 0);
      const after = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        return window.networkDots[0];
      });
      expect(after.x).toBeCloseTo(zoomed.point.x, 4);
      expect(after.y).toBeCloseTo(zoomed.point.y, 4);
      expect(after.r / zoomed.point.r).toBeCloseTo(41 / 40, 4);
      await expect($("#netPerson")).toHaveText("Exemple 0");
      await mode.selectOption("review");
      await page.waitForFunction(
        () => window.netLines.length === 1 && window.networkDots.length === 2,
      );
      expect(
        await page.evaluate(() => window.networkDots.every((d) => d.r >= 2)),
      ).toBe(true);
      await expect($("#wikinet footer")).toContainText("Lien contesté");
      await expect($("#netWatch")).toBeHidden();
      await expect($("#bridges")).toBeHidden();
      await mode.selectOption("mention");
      await page.waitForFunction(
        () => window.netLines.length === 1 && window.networkDots.length === 301,
      );
      await expect($("#wikinet footer")).not.toContainText("Lien contesté");
      await expect($("#netWatch")).toBeVisible();
      // Foyers par génération, puis retour à la constellation.
      await mode.selectOption("family");
      await $("[data-net=households]").click();
      await expect($("#wikinet > div > span")).toContainText("foyers");
      await expect($("[data-net=households]")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await $("[data-net=families]").click();
      await expect($("#wikinet > div > span")).not.toContainText("foyers");
      await page.keyboard.press("Escape");
      await $("[data-tab=catalog]").click();
      await page.waitForFunction(() => catalog.length >= 510 && !renderFrame);
      const measured = await page.evaluate(() => {
        stream.close();
        requestVersion++;
        const sample = { name: "Exemple", id: "sample" };
        catalog = new Array(1000003).fill(sample);
        fit = true;
        pos = { x: 0, y: 0, k: 1 };
        const t = performance.now();
        directory();
        const bins = Array.from(stage.querySelectorAll("[data-cluster]"));
        return {
          zoom: pos.k,
          count: bins.length,
          labelled: bins.every((b) => b.querySelector("text")),
          total: bins.reduce((n, b) => n + Number(b.dataset.cluster), 0),
          ms: performance.now() - t,
        };
      });
      console.log("Fiches, test de charge", measured);
      expect(measured.total).toBe(1000003);
      expect(measured.labelled).toBe(true);
      expect(measured.count).toBeLessThan(500);
      await $("#stage [data-cluster]")
        .nth(Math.floor(measured.count / 2))
        .press("Enter");
      await page.waitForFunction(() => !renderFrame);
      expect(await page.evaluate(() => pos.k)).toBeGreaterThan(
        measured.zoom * 1.9,
      );
      for (let i = 0; i < 6; i++) {
        const tiles = $("#stage [data-cluster]");
        const count = await tiles.count();
        if (!count) break;
        await tiles.nth(Math.floor(count / 2)).press("Enter");
        await page.waitForFunction(() => !renderFrame);
      }
      const individual = await $("#stage [data-id]").count();
      expect(individual).toBeGreaterThan(0);
      expect(individual).toBeLessThanOrEqual(3000);
      // Keep local runs light. Run the larger connected tree once on the CI runner.
      // The general solver groups the overview only above 15 000 people.
      const size =
        process.env.LIGNEES_TEST_LIGHT === "1"
          ? 20000
          : width === 1280 &&
              (process.env.GITHUB_ACTIONS === "true" ||
                process.env.LIGNEES_TEST_MILLION === "1")
            ? 1000000
            : 100000;
      await page.evaluate((size) => {
        function family(n) {
          const people = Array.from({ length: n }, (_, i) => ({
            id: "s" + i,
            name: "Exemple " + i,
            birth: String(1500 + (i % 4)),
          }));
          const links = [];
          const edge = (a, b, kind) =>
            links.push({ from: people[a].id, to: people[b].id, kind });
          for (let i = 0; i < n; i += 2) {
            edge(i, i + 1, "spouse");
            if (i) {
              const a = Math.floor((i - 2) / 4) * 2;
              edge(a, i, "parent");
              edge(a + 1, i, "parent");
            }
          }
          return { people, links };
        }
        follow(false);
        graph = family(size);
        selected = "s0";
        tab = "tree";
        zoomToSelection = false;
        window.layoutStart = performance.now();
        reset();
      }, size);
      await page.waitForFunction(
        () =>
          !busyLayout &&
          landscape?.components[0]?.descent &&
          stage.querySelector("[data-cluster]"),
        null,
        { timeout: 90000 },
      );
      const overview = await page.evaluate(() => ({
        ms: Math.round(performance.now() - window.layoutStart),
        count: Array.from(stage.querySelectorAll("[data-cluster]")).reduce(
          (n, c) => n + Number(c.dataset.cluster),
          stage.querySelectorAll("[data-id]").length,
        ),
        zoom: pos.k,
        failedWorker,
      }));
      console.log("Descendance synthétique", overview);
      expect(overview.count).toBe(size);
      expect(overview.failedWorker).toBe(false);
      await $("#stage [data-cluster]").first().press("Enter");
      await page.waitForFunction(
        (k) => pos.k > k && !renderFrame,
        overview.zoom,
      );
      for (const mode of ["tree", "circle", "flat"]) {
        await page.evaluate((mode) => {
          tab = mode === "tree" ? "tree" : "circle";
          zoomToSelection = true;
          reset();
          if (mode === "flat") pos.k = 2.8;
        }, mode);
        await page.waitForFunction(
          () =>
            !renderFrame &&
            !busyLayout &&
            stage.querySelector('[data-id="s0"]'),
        );
        expect(await $("#stage [data-id]").count()).toBeLessThan(10000);
        if (mode !== "circle")
          expect(await $("#stage [data-parents]").count()).toBeGreaterThan(0);
        expect(
          await page.evaluate(() => /NaN|Infinity/.test(stage.innerHTML)),
        ).toBe(false);
      }
      const leaf = await page.evaluate(async () => {
        const start = performance.now();
        selected = "s" + (graph.people.length - 2);
        tab = "tree";
        zoomToSelection = true;
        reset();
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        return {
          ms: Math.round(performance.now() - start),
          selected: !!stage.querySelector('[data-id="' + selected + '"]'),
          visible: stage.querySelectorAll("[data-id]").length,
          parents: stage.querySelectorAll("[data-parents]").length,
          strong: !!stage.querySelector('path[stroke-width="4.4"]'),
          failedWorker,
        };
      });
      console.log("Zoom sur le dernier enfant", leaf);
      expect(leaf.selected && leaf.strong && !leaf.failedWorker).toBe(true);
      expect(leaf.visible).toBeLessThan(500);
      expect(leaf.parents).toBeGreaterThan(0);
      // Exercise the general solver in an actual worker. A stack overflow
      // here used to trigger a silent retry on the browser's main thread.
      if (width === 1280) {
        await page.evaluate(() => {
          // Retain the first 50 000 couples, one marriage per pair and
          // two parent links per non-root pair.
          const people = graph.people.slice(0, 100000);
          const links = graph.links.slice(0, (3 * people.length) / 2 - 2);
          for (let i = 8; i < people.length - 4; i += 94) {
            links.push(
              { from: "s" + i, to: "s" + (i + 3), kind: "divorce" },
              {
                from: "s" + (Math.floor((i - 2) / 4) * 2 + 2),
                to: "s" + (i + 1),
                kind: "parent",
              },
            );
          }
          graph = { people, links };
          selected = "s" + (people.length - 2);
          tab = "tree";
          zoomToSelection = false;
          window.layoutStart = performance.now();
          reset();
        });
        await page.waitForFunction(
          () =>
            !busyLayout &&
            landscape?.components[0]?.ranges &&
            stage.querySelector("[data-cluster]"),
        );
        const stats = await page.evaluate(() => ({
          ms: Math.round(performance.now() - window.layoutStart),
          failedWorker,
          count: Array.from(stage.querySelectorAll("[data-cluster]")).reduce(
            (n, c) => n + Number(c.dataset.cluster),
            stage.querySelectorAll("[data-id]").length,
          ),
        }));
        console.log("Unions multiples", stats);
        expect(stats.failedWorker).toBe(false);
        expect(stats.count).toBe(Math.min(100000, size));
        await page.evaluate(() => {
          const point = packed.points.get(selected);
          fit = false;
          pos = { k: 0.86, x: -point.x * 0.86, y: -point.y * 0.86 };
          draw();
        });
        await page.waitForFunction(
          () =>
            !renderFrame && stage.querySelector('[data-id="' + selected + '"]'),
        );
        const paths = await $("#stage path").count();
        expect(paths).toBeGreaterThan(0);
        expect(paths).toBeLessThan(500);
      }
      expect(navigations).toBe(1);
      expect(errors).toEqual([]);
      console.log(
        width +
          " × " +
          height +
          " · flux, caméra, vues, recherche, parenté et spectateur validés",
      );
    } finally {
      await page.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      db.close();
      await rm(folder, { recursive: true, force: true });
    }
  }
} finally {
  await browser.close();
}
