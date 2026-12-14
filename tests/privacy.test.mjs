import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, outside } from "../scripts/build.mjs";
import { compile } from "../scripts/compile.mjs";
import { project } from "../core/projection.mjs";
import { makeGraph } from "../engine/graph.mjs";

const demo = () => JSON.parse(readFileSync("examples/demo.json", "utf8"));
const wasm = await compile();
test("one shared pair of unknown parents per sibling group, owner only", () => {
  const d = demo();
  d.sources[0].supports.push("sibling");
  d.people = d.people.slice(0, 3);
  d.links = d.people.slice(1).map((p) => ({
    from: d.people[0].id,
    to: p.id,
    kind: "sibling",
    source: "s1",
  }));
  d.facts = [];
  const view = project(d, "owner");
  assert.equal(view.people.filter((p) => p.assumed).length, 2);
  assert.equal(view.links.filter((l) => l.inferred).length, 6);
  assert.equal(project(d, "visitor").people.length, 3);
  assert.equal(d.people.length, 3);
  d.people.push(demo().people[3]);
  d.links.push({
    from: d.people[3].id,
    to: d.people[0].id,
    kind: "parent",
    role: "father",
    source: "s1",
  });
  const withFather = project(d, "owner");
  assert.deepEqual(
    withFather.people.filter((p) => p.assumed).map((p) => p.placeholder),
    ["mother"],
  );
  assert.equal(withFather.links.filter((e) => e.from === 3).length, 3);
  d.links.filter((l) => l.kind === "sibling").forEach((l) => (l.half = true));
  assert.equal(project(d, "owner").people.length, 4);
});
test("compound first names and divorce are displayed only with visible endpoints", () => {
  const data = demo();
  Object.assign(data.people[0], {
    name: "Anne Louise Delmas",
    familyName: "Delmas",
  });
  const pair = data.links.find((l) => l.kind === "spouse" && l.from === "iris");
  pair.kind = "divorce";
  data.sources[0].supports.push("divorce");
  const view = project(data, "owner");
  assert.equal(view.people[0].name, "Anne-Louise Delmas");
  assert.ok(view.links.some((l) => l.kind === "divorce"));
  data.people[0].visibility = "private";
  assert.ok(!project(data, "visitor").links.some((l) => l.kind === "divorce"));
});
test("surname preference and masking leave the source untouched", () => {
  const data = demo();
  data.people[0].name = "Iris";
  const mother = data.people.find((p) => p.id === "aude");
  mother.name = "Aude Sorel";
  for (const l of data.links.filter((l) => l.to === "iris"))
    l.role = l.from === "leon" ? "father" : "mother";
  const first = (mode) =>
    project(data, mode).people.find((p) => p.name?.startsWith("Iris"));
  assert.equal(first("owner").name, "Iris Delmas");
  data.people.find((p) => p.id === "leon").visibility = "private";
  assert.equal(first("visitor").name, "Iris Sorel");
  mother.visibility = "private";
  assert.equal(first("visitor").name, "Iris");
  assert.equal(data.people[0].name, "Iris");
  data.people[0].name = "Iris Avril";
  assert.equal(first("owner").name, "Iris Avril");
});
test("a masked person is still a traversable card, never a named relationship", () => {
  const data = demo();
  data.people[0].visibility = "private";
  const view = project(data, "visitor");
  assert.equal(view.people.length, data.people.length);
  for (const p of view.people.filter((p) => p.masked)) {
    assert.deepEqual(Object.keys(p), ["id", "masked"]);
    assert.ok(view.links.some((l) => l.from === p.id || l.to === p.id));
    for (const l of view.links.filter((l) => l.from === p.id || l.to === p.id))
      (assert.deepEqual(Object.keys(l), ["from", "to", "kind"]),
        assert.equal(l.kind, "link"));
    assert.ok(!view.facts.some((f) => f.person === p.id));
  }
  const id = (name) => view.people.find((p) => p.name === name).id;
  const graph = makeGraph(wasm, view.people, view.links);
  assert.equal(graph.path(id("Léon Delmas"), id("Edgar Perret")).length, 3);
  assert.equal(graph.kinship(id("Léon Delmas"), id("Edgar Perret")), null);
});
test("private data never reaches the visitor HTML, including metadata and free text", async () => {
  const data = demo();
  data.people[0].note = "FORBIDDEN-NOTE";
  data.people[0].aliases = ["FORBIDDEN-ALIAS"];
  data.sources[0].ref = "FORBIDDEN-SOURCE";
  data.people.find((p) => p.id === "hidden1").birthName = "FORBIDDEN-BIRTH";
  data.places.push({
    id: "secretPlace",
    label: "FORBIDDEN-PLACE",
    lat: 66.12345,
    lon: 12.34567,
  });
  data.facts.push({
    person: "hidden2",
    place: "secretPlace",
    kind: "residence",
    date: "1997-08-25",
    source: "s1",
  });
  const html = await render(data, "visitor", wasm);
  for (const secret of [
    "FORBIDDEN",
    "hidden1",
    "Lys Perret",
    "Abel Perret",
    "secretPlace",
    "1997-08-25",
    "66.12345",
    "1965-08",
  ])
    assert.ok(!html.includes(secret));
  assert.ok(html.includes("Iris Delmas"));
  assert.ok((await render(data, "owner", wasm)).includes("FORBIDDEN-PLACE"));
});
test("all private projection retains topology, including collapsed duplicate categories", () => {
  const data = demo();
  for (const p of data.people) p.visibility = "private";
  data.sources[0].supports.push("twin");
  data.links.push({ from: "ivan", to: "iris", kind: "twin", source: "s1" });
  const view = project(data, "visitor");
  assert.equal(view.links.length, data.links.length - 1);
  assert.deepEqual(view.facts, []);
  assert.ok(view.people.every((p) => p.masked));
  assert.ok(view.links.every((l) => l.kind === "link" && l.from < l.to));
  assert.throws(() => project(data, "unspecified"));
});
test("local builder rejects repository inputs or outputs", async () => {
  await assert.rejects(outside("examples/demo.json"));
  await assert.rejects(outside("example-private.html", true));
  assert.equal(
    await outside("../example.html", true),
    resolve("../example.html"),
  );
});
test("names embedded into the standalone reader stay data", async () => {
  const data = demo();
  data.people[0].name = "Été </script><b>Exemple</b>";
  const html = await render(data, "owner", wasm);
  assert.equal(html.split("</script>").length, 2);
  assert.ok(!html.includes("<b>Exemple"));
});
