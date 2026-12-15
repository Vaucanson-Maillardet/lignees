import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { liveServer } from "./server.mjs";
import { once } from "node:events";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { cpu, overloaded } from "./collect.mjs";
import { freemem, totalmem, setPriority, constants } from "node:os";
try {
  setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
} catch {}
let last = cpu();
async function lowImpact() {
  for (;;) {
    await wait(2500);
    const now = cpu();
    const busy = 1 - (now[0] - last[0]) / Math.max(1, now[1] - last[1]);
    last = now;
    if (!overloaded(busy, freemem(), totalmem())) return;
    await wait(5000);
  }
}
const [file, folder] = process.argv.slice(2);
const server = await liveServer(file);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 850 },
    locale: "fr-FR",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base + "/");
  await page.waitForSelector("#stage [data-id]");
  await page.evaluate(() => {
    stream.close();
    // Keep a single reader version throughout this run.
    clearInterval(watchUI);
    requestVersion++;
  });
  let step = 1,
    clean = 0,
    next = 0,
    checked = 0;
  const seen = new Set();
  const log = process.env.LIGNEES_AUDIT_LOG;
  if (log && existsSync(log)) {
    for (const line of readFileSync(log, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)) {
      const row = JSON.parse(line);
      seen.add(row.id);
      if (row.issues.length) errors.push([row.id, row.issues]);
      ({ step, clean, next, checked } = row);
    }
  }
  do {
    const all = await (await fetch(base + "/api/catalog")).json();
    const pending = all.filter((p) => !seen.has(p.id));
    await page.evaluate(async () => {
      graph = await api("forest", { masked: 1 });
      catalog = directoryRows(graph, []);
    });
    for (const item of pending) {
      await lowImpact();
      const thorough = checked >= next;
      const issues = await page.evaluate(
        async ({ id, thorough }) => {
          const results = [];
          const p = await api("person", { id });
          function verify(ok, msg) {
            if (!ok) results.push(msg);
          }
          selected = id;
          person = p;
          zoomToSelection = true;
          profile(p);
          tab = "tree";
          reset();
          await new Promise(requestAnimationFrame);
          while (busyLayout || renderFrame)
            await new Promise(requestAnimationFrame);
          verify(
            detail.querySelector("h1")?.textContent === capital(p.name),
            "title",
          );
          if (localLayout?.components.length) {
            const branch = localLayout.components[0];
            const attached = new Set();
            const clear = clearDrawing(branch, false, attached);
            verify(clear, "crossing");
            if (clear && branch.nodes.length > 1)
              verify(
                branch.nodes.every(
                  (n) =>
                    attached.has(n) ||
                    localLayout.deferred?.some(
                      (l) => l.to === n.p.id || l.from === n.p.id,
                    ),
                ),
                "detached",
              );
            verify(
              !branch.nodes.some((n) =>
                n.p.hiddenIds?.some((i) =>
                  localLayout.components.some((c) =>
                    c.nodes.some((v) => v.p.id === i),
                  ),
                ),
              ),
              "visible badge",
            );
          }
          verify(detail.scrollWidth <= detail.clientWidth + 1, "overflow");
          verify(!/\bQ\d{2,}\b/.test(stage.textContent), "id");
          verify(!/\b\d{4}-\d\d-\d\d\b/.test(detail.innerText), "date");
          for (const kind of ["birth", "death"])
            verify(
              detail.querySelectorAll("[data-event=" + kind + "]").length <= 1,
              "duplicate",
            );
          verify(stage.querySelector('[data-id="' + id + '"]'), "focus");
          for (const text of stage.querySelectorAll("g[data-id] text"))
            verify(text.getComputedTextLength() <= 169, "name width");
          if (thorough) {
            for (const view of ["circle", "time", "map", "catalog"]) {
              tab = view;
              zoomToSelection = false;
              if (view === "time") places = await api("history", { id });
              if (view === "map") {
                loadWorld();
                places = await api("map", { id });
              }

              reset();
              await new Promise(requestAnimationFrame);
              while (busyLayout || renderFrame)
                await new Promise(requestAnimationFrame);
              verify(
                (view === "time"
                  ? document.querySelector("#events").childElementCount
                  : stage.childElementCount) || !$("#empty").hidden,
                "empty " + view,
              );
              verify(!stage.innerHTML.includes("NaN"), "geometry " + view);
              if (view === "catalog")
                verify(
                  stage.querySelectorAll("[data-id],[data-locked]").length +
                    [...stage.querySelectorAll("[data-cluster]")].reduce(
                      (n, c) => n + Number(c.dataset.cluster),
                      0,
                    ) ===
                    catalog.length,
                  "catalog",
                );
            }
          }
          return [...new Set(results)];
        },
        { id: item.id, thorough },
      );
      if (issues.length) {
        errors.push([item.id, issues]);
        step = 1;
        clean = 0;
        next = checked + 1;
      } else if (thorough) {
        if (++clean === 10) {
          step = step === 1 ? 10 : step + 10;
          clean = 0;
        }
        next = checked + step;
      }
      seen.add(item.id);
      checked++;
      if (log)
        appendFileSync(
          log,
          JSON.stringify({
            id: item.id,
            issues,
            thorough,
            step,
            clean,
            next,
            checked,
          }) + "\n",
        );
      if (issues.length || checked % 100 === 0)
        console.log({ checked, step, errors: errors.length, first: errors[0] });
    }
    console.log(
      JSON.stringify({
        checked,
        step,
        errors: errors.slice(0, 20),
        total: errors.length,
      }),
    );
    if (folder && folder !== "--watch") {
      for (const view of ["tree", "catalog", "circle", "map", "time"]) {
        await page.goto(base + "/");
        await page.waitForSelector("#stage [data-id]");
        await page.click("[data-tab=" + view + "]");
        await page.waitForSelector(
          view === "time" ? "#events" : "#stage [data-id],#stage path",
          { state: "attached" },
        );
        await page.screenshot({ path: join(folder, view + ".png") });
      }
    }
    if (!process.argv.includes("--watch") || all.length >= 10000) break;
    await wait(30000);
  } while (true);
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
