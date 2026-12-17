import { chromium } from "@playwright/test";
import fs from "node:fs";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { liveServer } from "./server.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
const dir = fs.mkdtempSync(join(tmpdir(), "test-compte-")),
  file = dir + "/test.db";
// Test a collateral path with unordered links and a shorter reported cousinship.
{
  const app = fs.readFileSync("live/web/app.js", "utf8");
  const family = app.slice(app.indexOf("let vault, familyPeople"), app.indexOf("function familyTour("));
  const route = new Function("isParent", family + `
    vault = {count:5,links:[[2,3,0],[1,0,0]]};
    installFamily([{}, {}, {deductions:[{from:1,kind:"sibling",reason:"Hypothèse"}]}, {cousins:[0]}, {}]);
    return familyPath;
  `)(edge => ["parent", "adoptive"].includes(edge.kind));
  const path = route("fam-0", "fam-3");
  assert.deepEqual(path.people.map(p => p.id), ["fam-0","fam-1","fam-2","fam-3"]);
  assert.deepEqual(path.links.map(e => e.kind), ["parent","sibling","parent"]);
  assert.equal(path.links[1].inferred, true);
  assert.equal(path.links[0].to, "fam-0");
  assert.equal(route("fam-3","fam-0").links[0].to, "fam-3");
  assert.equal(route("fam-4","fam-0").people.length, 0);
}
const db = new DatabaseSync(file);
db.exec(fs.readFileSync("live/schema.sql", "utf8"));
db.exec(
  "INSERT INTO people(id,name,normalized,source,facts) VALUES('Q9682','Public','public','x','[]')",
);
db.close();
const count = 3,
  links = [
    [0, 1, 1],
    [2, 0, 0],
  ],
  key = crypto.randomBytes(32),
  iv = crypto.randomBytes(12),
  cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
cipher.setAAD(Buffer.from(JSON.stringify([count, links])));
const box = Buffer.concat([
  cipher.update(
    JSON.stringify(
      Array.from({ length: count }, (_, i) => ({
        name: "Exemple" + i,
        tasks: i === 1 ? ["Identifier les parents"] : [],
        addedAt: Date.now(),
        ...(i === 1
          ? {
              deductions: [
                { from: 2, kind: "parent", reason: "Lien de démonstration" },
              ],
            }
          : {}),
        ...(i === 0 ? { adoptiveFrom: [2], godfathers: [1, 1, 0, 7] } : {}),
        label: "Proche",
        note: "Source fictive",
        research: [
          {
            title: "Preuve synthétique",
            detail: "Origine fictive",
            url: "https://example.org/acte",
            ref: "Source",
          },
        ],
        birth: "2001-01-31",
        place: "Ville",
      })),
    ),
  ),
  cipher.final(),
  cipher.getAuthTag(),
]).toString("base64");
fs.writeFileSync(
  file + ".family.enc",
  JSON.stringify({ count, links, box, iv: iv.toString("base64") }),
);
fs.writeFileSync(dir + "/Acces-Lignees.cle", key);
const server = await liveServer(file, 900, { accountDir: dir });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/";
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  headless: true,
});
try {
  const checkTour = async (url, preview) => {
    const page = await b.newPage();
    page.setDefaultTimeout(4500);
    await page.clock.install();
    await page.goto(url);
    if (!preview) await page.goto(url + "#famille");
    const focus = async (i) => {
      await page.waitForSelector('#stage[data-focus="fam-' + i + '"]');
      await page.waitForSelector(
        preview
          ? '#stage [data-id="fam-' + i + '"]'
          : "#stage [data-locked][aria-current]",
      );
      assert.equal(
        await page.locator("h1").textContent(),
        preview ? "Exemple" + i : "Fiche privée",
      );
      // Les notes de recherche sont des lignes de la fiche normalisée.
      assert.equal(
        await page.locator("#detail [data-event]", { hasText: "Preuve synthétique" }).count(),
        preview ? 1 : 0,
      );
    };
    await focus(0);
    await page.click("#action");
    await page.waitForSelector('#stage[data-count="3"]');
    assert.equal(await page.locator('#stage [data-id="Q9682"]').count(), 0);
    assert.match(await page.locator("#caption").innerText(), /3 \/ 3/);
    await page.click("#action");
    await focus(0);
    for (const [id, value] of Object.entries({
      total: "3",
      relations: preview ? "4" : "2",
      pending: preview ? "1" : "—",
      latest: preview ? "Exemple2" : "Fiche privée",
    }))
      assert.equal(await page.locator("#" + id).textContent(), value);
    assert.equal(
      (await page.locator("#detail").innerText()).includes("adoption"),
      preview,
    );
    if (preview) {
      await page.click("#queueHistory");
      await page.waitForSelector('dialog [data-id="fam-1"]');
      await page.click("#close");
    }
    await page.click("#spectate");
    await page.clock.fastForward(8000);
    await focus(0);
    assert.equal((await page.locator("#detail").innerText()).includes("Parrain"), preview);
    await page.click("#spectate");
    for (const i of [1, 2, 0]) {
      await page.clock.fastForward(6600);
      await focus(i);
      if (i === 1)
        assert.equal((await page.locator("#detail").innerText()).includes("Filleul ou filleule"), preview);
    }
    if (!preview)
      assert.doesNotMatch(await page.content(), /Exemple0|Preuve synthétique/);
    assert.equal(
      (await page.request.get(url + "api/account/private")).status(),
      403,
    );
    await page.close();
  };
  await checkTour(base, false);
  const preview = await liveServer(file, 900, {
    accountDir: dir,
    localPreview: true,
  });
  await new Promise((r) => preview.listen(0, "127.0.0.1", r));
  try {
    await checkTour("http://127.0.0.1:" + preview.address().port + "/", true);
  } finally {
    const closed = once(preview, "close");
    preview.close();
    preview.closeAllConnections();
    await closed;
  }
  console.log("Masked and local spectator, pause, resume, loop OK");
  const owner = await b.newPage(),
    other = await b.newPage();
  const pass = crypto.randomBytes(20).toString("hex");
  for (const [p, me] of [
    [owner, true],
    [other, false],
  ]) {
    p.setDefaultTimeout(4000);
    p.on("pageerror", (e) => console.log(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    await p.goto(base + "#famille");
    await p.waitForSelector('h1:has-text("Fiche privée")');
    assert.equal(
      (await p.request.get(base + "api/account/private")).status(),
      403,
    );
    await p.click("#accessFamily");
    await p.click(me ? "[data-action=setup]" : "[data-action=register]");
    if (me)
      await p.setInputFiles("#keyFile", {
        name: "test.cle",
        mimeType: "application/octet-stream",
        buffer: key,
      });
    else await p.fill("#accountName", "exemple");
    await p.fill("#pass", pass);
    await p.fill("#confirmPass", pass);
    await p.click(".accountForm > button:not([data-action])");
    await p.waitForSelector('#accessFamily:has-text("Mon compte")');
    await p.waitForSelector(
      me ? 'h1:has-text("Exemple")' : 'h1:has-text("Fiche privée")',
    );
    console.log(me, "session OK");
  }
  assert.equal(
    (
      await other.request.post(base + "api/account/review", {
        headers: { Origin: base.slice(0, -1) },
        data: { id: 1, state: "approved", person: 1 },
      })
    ).status(),
    403,
  );
  const action = (p, a) => p.click("[data-action=" + a + "]");
  await other.click("#accessFamily");
  await action(other, "submit");
  await other.fill("#proofText", "Témoignage fictif et source");
  await other.setInputFiles("#proofFile", {
    name: "exemple.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 synthetic"),
  });
  await other.click(".accountForm > button:not([data-action])");
  await other.waitForSelector("[data-action=withdraw]");
  await owner.click("#accessFamily");
  await action(owner, "claims");
  await owner.click("text=Examiner");
  await owner.waitForSelector("#requests a[download]");
  await owner.selectOption("#requests select", "1");
  await owner.click("text=Accepter");
  await owner.waitForSelector("text=Révoquer");
  assert.equal(
    (await other.request.get(base + "api/account/private")).status(),
    403,
  );
  await action(owner, "home");
  await action(owner, "logout");
  await owner.waitForSelector('h1:has-text("Fiche privée")');
  assert.equal(
    (await owner.request.get(base + "api/account/private")).status(),
    403,
  );
  await owner.click("#accessFamily");
  await owner.fill("#accountName", "victor");
  await owner.fill("#pass", pass);
  await owner.click(".accountForm > button:not([data-action])");
  await owner.waitForSelector('h1:has-text("Exemple")');
  console.log("proof, privacy, logout, login OK");
  // Exercise the HTTP flow with a local provider double. No Google account is contacted.
  fs.writeFileSync(
    join(dir, "google.json"),
    JSON.stringify({ web: { client_id: "test", client_secret: "synthetic" } }),
  );
  const original = globalThis.fetch;
  const origin = base.slice(0, -1);
  let challenge;
  globalThis.fetch = async (url, options) => {
    if (url === "https://oauth2.googleapis.com/token") {
      assert.equal(
        crypto
          .createHash("sha256")
          .update(options.body.get("code_verifier"))
          .digest("base64url"),
        challenge,
      );
      return Response.json({ access_token: "test-only" });
    }
    assert.equal(url, "https://openidconnect.googleapis.com/v1/userinfo");
    return Response.json({ sub: "test-google", email_verified: true });
  };
  try {
    const begin = await owner.request.post(base + "api/account/google", {
      headers: { Origin: origin },
      data: { link: true },
    });
    const auth = new URL((await begin.json()).url);
    challenge = auth.searchParams.get("code_challenge");
    assert.equal(
      auth.searchParams.get("redirect_uri"),
      base + "api/account/callback",
    );
    const cb =
      base +
      "api/account/callback?code=test&state=" +
      auth.searchParams.get("state");
    assert.equal((await other.request.get(cb)).status(), 403);
    assert.equal(
      (await owner.request.get(cb, { maxRedirects: 0 })).status(),
      303,
    );
    assert.equal((await owner.request.get(cb)).status(), 403);
    const profile = await (
      await owner.request.get(base + "api/account/session")
    ).json();
    assert.ok(profile.owner && profile.external);
    console.log("Google callback, state, PKCE, replay OK (synthetic)");
  } finally {
    globalThis.fetch = original;
  }
} finally {
  await b.close();
  const closed = once(server, "close");
  server.close();
  server.closeAllConnections();
  await closed;
  fs.rmSync(dir, { recursive: true, force: true });
}
