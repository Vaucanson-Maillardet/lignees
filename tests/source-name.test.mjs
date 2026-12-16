import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

test("Une fiche d'archives garde le nom de sa source", () => {
  const app = readFileSync(
    new URL("../live/web/app.js", import.meta.url),
    "utf8",
  );
  const name = runInNewContext(
    app.slice(
      app.indexOf("function sourceName("),
      app.indexOf("function sourcesOf("),
    ) + "\nsourceName",
  );
  assert.equal(name("https://www.wikidata.org/wiki/Q1"), "Wikidata");
  assert.equal(
    name("https://fr.wikipedia.org/w/index.php?oldid=1"),
    "Wikipédia",
  );
  assert.equal(
    name("https://archivesdepartementales.example.org/1"),
    "Archives départementales",
  );
  assert.equal(name("https://example.org/1"), "Source");
  assert.equal(name(undefined), "Source");
});
