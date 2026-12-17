import { chromium, expect } from "@playwright/test";
import { join } from "node:path";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
});
const base = "http://127.0.0.1:43873/";
const all = await (await fetch(base + "api/forest")).json();
const linked = new Set(all.links.flatMap((e) => [e.from, e.to]));
const ids = all.people.map((p) => p.id).sort();
const free = ids.filter((id) => !linked.has(id));
console.log(ids.length, free.length);
try {
  for (const [width, height] of [
    [1440, 940],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error" && errors.length < 6)
        errors.push(m.text().slice(0, 120));
    });
    const shot = async (label) => {
      await page.waitForFunction(()=>!renderFrame&&!busyLayout&&!loading);
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          ),
      );
      await page.screenshot({
        path: join(process.argv[2], label + width + ".png"),
      });
    };
    const $ = (s) => page.locator(s);
    const start = performance.now();
    await page.goto(base + "?id=Q269412");
    await page.waitForSelector("#stage [data-id]");
    const initialMs = Math.round(performance.now() - start);
    await shot("tree");
    expect(await page.evaluate(()=>!failedWorker)).toBe(true);
    const actual = await $("#stage [data-id]").evaluateAll((els) =>
      els.map((e) => e.dataset.id).sort(),
    );
    console.log("displayed", actual.length, errors);
    expect(actual).toEqual(ids);
    expect(await $("#stage [data-free]").count()).toEqual(free.length);
    const bounds = await $("#stage").evaluate((svg) => {
      const b = svg.getBoundingClientRect();
      return [...svg.querySelectorAll("[data-id]")].every((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.left >= b.left &&
          r.right <= b.right &&
          r.top >= b.top &&
          r.bottom <= b.bottom
        );
      });
    });
    expect(bounds).toBe(true);
    if (width === 1440) {
      const result = await page.evaluate(() => {
        const sparse = clearBranch(graph, "Q12228824");
        if (!packForest(sparse, 1.3).points.has("Q12228824"))
          throw Error("Génération vide");
        const layout = clearBranch(graph, "Q9682");
        highlightLineage(layout, graph, "Q9682");
        const c = layout.components[0];
        const x = (id) => c.nodes.find((n) => n.p.id === id).x;
        const kids=c.nodes.filter(n=>["Q1031989","Q128341"].every(parent=>graph.links.some(e=>isParent(e)&&e.from===parent&&e.to===n.p.id))).map(n=>n.x)
        const family = (d) =>
          '<g data-parents="1" data-children="1"><path fill="none" stroke="green" d="' +
          d +
          '"/></g>';
        return [
          clearDrawing(c),
          c.lit.includes('stroke-width="4.4"'),
          kids.includes(x("Q238820")) && x("Q1031989") + x("Q128341") === Math.min(...kids)+Math.max(...kids),
          x("Q10633") + x("Q280856") === x("Q9682") + x("Q153815"),
          !clearDrawing({
            nodes: [],
            svg: family("M0 135 H500") + family("M200 0 V135 M200 135 V250"),
          }),
        ];
      });
      expect(result).toEqual([true, true, true, true, true]);
    }
    const selectionStart = performance.now();
    await $("#action").click();
    await page.waitForFunction(
      () =>
        zoomToSelection &&
        stage.querySelectorAll("[data-id]").length < graph.people.length,
    );
    const selectionMs = Math.round(performance.now() - selectionStart);
    await shot("family");
    const timings = await page.evaluate(async () => {
      const frames = [];
      for (let i = 0; i < 12; i++) {
        const start = performance.now();
        zoom(i % 2 ? 1 / 1.1 : 1.1);
        await new Promise(requestAnimationFrame);
        frames.push(performance.now() - start);
      }
      return {
        zoomMedianMs: Math.round(frames.sort((a, b) => a - b)[6]),
        heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576),
      };
    });
    console.log({ width, initialMs, selectionMs, ...timings });
    await $("#compare").click();
    await $("dialog input").fill("Q9682");
    await $('dialog [data-id="Q9682"]').click();
    await expect($(".comparison [data-id]")).toHaveCount(3);
    await shot("pair");
    await $("#close").click();
    await $("#compare").click();
    await $("dialog input").fill(free[0]);
    await $('dialog [data-id="' + free[0] + '"]').click();
    await expect($(".comparison [data-id]")).toHaveCount(2);
    await expect($(".comparison path")).toHaveCount(0);
    await shot("unlinked");
    await $("#close").click();
    await $("#reset").click();
    await $('#stage [data-id="' + free[0] + '"]').dispatchEvent("click");
    await expect($("#stage")).toHaveAttribute("data-focus", free[0]);
    await expect($("#stage [data-id]")).toHaveCount(1);
    await shot("free");
    await $("#action").click();
    await expect($("#stage [data-id]")).toHaveCount(ids.length);
    await $("#stage [data-id=Q269412]").dispatchEvent("click");
    await expect($("#stage")).toHaveAttribute("data-focus", "Q269412");
    await $("#action").click();
    await expect($("#stage [data-id]")).toHaveCount(ids.length);
    await $("#dismiss").click();
    await shot("wide");
    await $("#reopen").click();
    for (const view of ["circle", "catalog", "time", "map"]) {
      await $("[data-tab=" + view + "]").click();
      await page.waitForFunction(() => !loading && !refreshPending);
      await shot(view);
      if (view === "circle") {
        await $("#plus").click();
        await shot("arc");
        await $("#action").click();
        await shot("flat");
        await expect($("#stage")).toHaveAttribute("data-shape", "flat");
        await expect($("#stage [data-id=Q269412]")).toHaveCount(1);
        await expect($("#stage [data-id=Q269412] .moreKin")).toHaveCount(0);
        expect(
          await page.evaluate(() => {
            const visible = new Set(
              localLayout.components.flatMap((c) => c.nodes.map((n) => n.p.id)),
            );
            return localLayout.components.every((c) =>
              c.nodes.every((n) =>
                (n.p.hiddenIds || []).every((id) => !visible.has(id)),
              ),
            );
          }),
        ).toBe(true);
        await $("#action").click();
        await expect($("#stage [data-id]")).toHaveCount(ids.length);
      }
      if (view === "time") {
        await $("#action").click();
        await page.waitForFunction(() => !loading);
        await shot("history");
      }
      if (view === "map") {
        await $("#action").click();
        await page.waitForFunction(() => !loading);
        await shot("world");
      }
    }
    const before = await $("#stage").evaluate((s) => ({ ...s.dataset }));
    await page.evaluate(async () => {
      window.persisted = true;
      uiVersion = "old";
      await checkUI();
    });
    await expect($("#stage")).toHaveAttribute("data-focus", before.focus);
    await expect($("#stage")).toHaveAttribute("data-zoom", before.zoom);
    await expect($("#stage [data-group]").first()).toBeVisible();
    expect(await page.evaluate(() => window.persisted)).toBe(true);
    await page.close();
    console.log(width, errors);
    expect(errors).toEqual([]);
  }
} finally {
  await browser.close();
}
