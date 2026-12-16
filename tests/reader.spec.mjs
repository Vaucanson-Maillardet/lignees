import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { render } from "../scripts/build.mjs";
import { compile } from "../scripts/compile.mjs";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";

test("private editor stores a portrait and life details locally, visitor remains separate", async ({
  page,
}) => {
  const dir = await mkdtemp(resolve(tmpdir(), "lignees-ui-"));
  try {
    const sample = JSON.parse(readFileSync("examples/demo.json", "utf8"));
    const file = resolve(dir, "personal.html");
    await writeFile(file, await render(sample, "owner", await compile()));
    await page.goto(pathToFileURL(file).href);
    const image = await page.screenshot({
      clip: { x: 0, y: 0, width: 56, height: 56 },
    });
    await page.getByRole("button", { name: "Modifier" }).click();
    await page.locator("#photo").setInputFiles({
      name: "portrait.png",
      mimeType: "image/png",
      buffer: image,
    });
    await expect(page.locator("#portrait img")).toBeVisible();
    await page.getByLabel("Nom complet").fill("Iris Exemple");
    await page.locator("summary").filter({ hasText: "Parcours" }).click();
    await page.locator('[name="occupation"]').fill("Relieuse");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.locator("h1")).toHaveText("Iris Exemple");
    await page.reload();
    await expect(page.locator(".profile .avatar img")).toBeVisible();
    await expect(page.locator("aside")).toContainText("Relieuse");
    await page.getByRole("button", { name: "Modifier" }).click();
    await page.locator("#clearPhoto").click();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await page.reload();
    await expect(page.locator(".profile .avatar img")).toHaveCount(0);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await expect(page.locator("#editProfile")).toHaveCount(0);
    await expect(page.locator("h1")).toHaveText("Iris Delmas");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("circle unrolls, keeps focus and folds back without losing people", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Cercle" }).click();
  const orbit = page.locator(".orbit");
  await expect(orbit).toHaveAttribute("data-shape", "circle");
  await expect(page.locator(".orbit-person")).toHaveCount(14);
  await expect(page.locator(".bands path")).toHaveCount(5);
  await page.locator('.orbit-person[aria-label="Lou Delmas"]').click();
  await expect(page.locator("h1")).toHaveText("Lou Delmas");
  await page.getByLabel("Zoomer", { exact: true }).click();
  await expect(orbit).toHaveAttribute("data-shape", "arc");
  await page.getByRole("button", { name: "Déplier" }).click();
  await expect(orbit).toHaveAttribute("data-shape", "flat");
  const y = await page
    .locator(".orbit-person")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) =>
          ["Iris Delmas", "Alix Delmas", "Lou Delmas"].includes(n.title),
        )
        .map((n) => n.getBoundingClientRect().y),
    );
  expect(new Set(y).size).toBe(1);
  await page.getByLabel("Recentrer").click();
  await expect(orbit).toHaveAttribute("data-shape", "circle");
  await expect(page.locator(".orbit-person.selected")).toHaveCount(1);
});
test("families can be read separately without expanding the main drawing", async ({
  page,
}) => {
  await page.getByRole("button", { name: /Les deux familles/ }).click();
  await expect(page.locator(".families section")).toHaveCount(2);
  await expect(page.locator(".families section").first()).toContainText(
    "Lou Delmas",
  );
  await page.getByLabel("Fermer").click();
  await expect(page.locator("h1")).toHaveText("Iris Delmas");
});

test("twins share a fork while the other child has a separate stem", async ({
  page,
}) => {
  const demo = JSON.parse(readFileSync("examples/demo.json", "utf8"));
  demo.sources[0].supports.push("twin");
  demo.links.push({ from: "iris", to: "alix", kind: "twin", source: "s1" });
  demo.facts.find((f) => f.person === "alix" && f.kind === "birth").date =
    "1908-03-19";
  await page.goto("about:blank");
  await page.setContent(await render(demo, "owner", await compile()));
  const family = page.locator('g[data-children="3"]');
  await expect(family.locator(":scope > path")).toHaveCount(3);
  const paths = await family
    .locator('g[aria-label="Gémellité"] path')
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("d")));
  expect(paths).toHaveLength(3);
  expect(paths[1].split(" L")[0]).toBe(paths[2].split(" L")[0]);
  expect(paths[1]).not.toBe(paths[2]);
});

test("full tree, one joint branch per couple, grandchildren in close view", async ({
  page,
}) => {
  await expect(page.locator(".node")).toHaveCount(14);
  await expect(page.locator("header #breadth")).toBeVisible();
  await expect(page.locator("header .zoom")).toBeVisible();
  await expect(page.locator("header #compare")).toBeVisible();
  const joint = page.locator('g[data-parents="2"][data-children="3"]');
  await expect(joint).toHaveCount(1);
  await expect(joint.locator("path")).toHaveCount(5);
  await expect(page.locator('svg [aria-label="Mariage"]')).toHaveCount(4);
  await page.locator(".node").filter({ hasText: "Léon Delmas" }).click();
  await expect(page.locator(".node")).toHaveCount(14);
  await page.getByRole("button", { name: "Voir les proches" }).click();
  await expect(
    page.locator(".node").filter({ hasText: "Edgar Perret" }),
  ).toHaveCount(1);
  await expect(
    page.locator(".node").filter({ hasText: "Héloïse Perret" }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: /Tout l’arbre/ }).click();
  await expect(page.locator(".node")).toHaveCount(14);
});

test("sibling cards stay left-to-right from oldest to youngest after refocusing", async ({
  page,
}) => {
  for (const person of [
    "Iris Delmas",
    "Alix Delmas",
    "Lou Delmas",
    "Léon Delmas",
    "Aude Delmas",
  ]) {
    await page.getByLabel("Chercher une personne").click();
    await page.getByLabel("Nom à chercher").fill(person);
    await page.locator("dialog .results button").first().click();
    await expect(page.locator("h1")).toHaveText(person);
    const cards = await Promise.all(
      ["Lou Delmas", "Iris Delmas", "Alix Delmas"].map((name) =>
        page.locator(".node").filter({ hasText: name }).boundingBox(),
      ),
    );
    expect(cards[0].x).toBeLessThan(cards[1].x);
    expect(cards[1].x).toBeLessThan(cards[2].x);
    expect(cards[0].y).toEqual(cards[2].y);
  }
});

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (!req.url().startsWith("file:")) errors.push("Unexpected request");
  });
  await page.goto(pathToFileURL(resolve("dist/index.html")).href);
  await expect(page.locator("h1")).toHaveText("Iris Delmas");
  await expect(page.getByText("Vue visiteur")).toBeVisible();
  expect(errors).toEqual([]);
  expect(
    await page.locator("body").evaluate((b) => b.scrollWidth <= b.clientWidth),
  ).toBe(true);
});
test("navigate, zoom, reset and search by birth name", async ({ page }) => {
  await expect(page.locator(".node.active")).toContainText("Iris Delmas");
  const current = await page.locator(".zoom span").textContent();
  await page.getByLabel("Zoomer", { exact: true }).click();
  await expect(page.locator(".zoom span")).not.toHaveText(current);
  await page.getByLabel("Recentrer").click();
  await expect(page.locator(".zoom span")).toHaveText(current);
  await page.getByLabel("Chercher une personne").click();
  await page.getByLabel("Nom à chercher").fill("sorel");
  await page
    .locator("dialog")
    .getByRole("button", { name: /Aude Delmas/ })
    .click();
  await expect(page.locator("h1")).toHaveText("Aude Delmas");
  await expect(page.locator(".profile")).toContainText("Sorel");
  await page
    .locator("aside")
    .getByRole("button", { name: /Iris Delmas/ })
    .click();
  await expect(page.locator("h1")).toHaveText("Iris Delmas");
});
test("timeline and geography work offline for one person and a group", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Chronologie" }).click();
  await expect(page.locator(".timeline .row")).toHaveCount(4);
  await page.getByRole("button", { name: "Toute la famille" }).click();
  await expect(page.locator(".timeline .row")).toHaveCount(21);
  await page.getByRole("button", { name: "Carte", exact: true }).click();
  await expect(page.locator(".pin")).toHaveCount(7);
  await page.getByRole("button", { name: "Fiche seule" }).click();
  await expect(page.locator(".pin")).toHaveCount(4);
  await page.getByLabel("Nantes", { exact: true }).click();
  await expect(page.locator("dialog")).toContainText("1931");
});
test("compare family and private nodes without exposing hidden details", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Comparer" }).click();
  await page.locator("#end").selectOption({ label: "Lou Delmas" });
  await expect(page.locator("#path")).toContainText("degré 2");
  await expect(page.locator("#path")).toContainText("2 liens");
  await expect(page.locator("dialog")).not.toContainText("Lys Perret");
  const hidden = await page
    .locator("#end option")
    .filter({ hasText: "Profil privé" })
    .first()
    .getAttribute("value");
  await page.locator("#end").selectOption(hidden);
  await expect(page.locator("#path")).toContainText("Lien privé");
  await expect(page.locator("#path")).toContainText("indéterminé");
  await page.locator("#path button").last().click();
  await expect(page.locator("aside")).toContainText("Seules les connexions");
  await expect(page.locator("aside")).not.toContainText("Repères de vie");
  await page.getByRole("button", { name: "Carte", exact: true }).click();
  await expect(page.locator(".map")).toContainText("Aucun lieu visible");
});
