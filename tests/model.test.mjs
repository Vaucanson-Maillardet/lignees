import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { interval, validate, checkSource } from "../core/model.mjs";
import { review } from "../core/review.mjs";
const demo = () => JSON.parse(readFileSync("examples/demo.json", "utf8"));
test("confirmed death without a place or date does not invent an event date", () => {
  const data = demo();
  data.facts.push({
    person: "ed",
    kind: "death",
    confirmed: true,
    source: "s1",
  });
  validate(data);
  assert.equal(data.facts.at(-1).date, undefined);
});
const link = (from, to, kind = "parent") => ({ from, to, kind, source: "s1" });
test("historical precision and leap years", () => {
  assert.deepEqual(interval("1900"), [19000101, 19001231]);
  assert.deepEqual(interval("2000-02"), [20000201, 20000229]);
  assert.deepEqual(interval("2000-02-29"), [20000229, 20000229]);
  for (const d of [
    "1900-02-29",
    "2020-13",
    "2023-02-30",
    "0000",
    "1910-00",
    "1900-01-00",
    "20/01/1920",
    1999,
  ])
    assert.throws(() => interval(d));
  validate(demo());
});
for (const [label, mutate] of Object.entries({
  "identity collision": (d) => d.people.push(d.people[0]),
  "reused external id": (d) => {
    d.people[0].external = d.people[1].external = "archive:xyz";
  },
  "missing visibility": (d) => delete d.people[0].visibility,
  "unknown source": (d) => (d.people[1].source = "unknown"),
  "unsupported evidence": (d) => (d.sources[0].supports = ["identity"]),
  "unknown location": (d) => (d.facts[0].place = "none"),
  "empty event": (d) =>
    d.facts.push({ person: "iris", kind: "death", source: "s1" }),
  "unknown person": (d) => d.links.push(link("iris", "unknown")),
  "invalid coordinates": (d) => (d.places[0].lat = 91),
  "self edge": (d) => d.links.push(link("iris", "iris")),
  "multi-generation cycle": (d) => d.links.push(link("ed", "leon")),
  "symmetric duplicate": (d) => d.links.push(link("ivan", "iris", "spouse")),
  "death before birth": (d) =>
    (d.facts.find((f) => f.person === "iris" && f.kind === "death").date =
      "1888"),
}))
  test("reject " + label, () => {
    const data = demo();
    mutate(data);
    assert.throws(() => validate(data));
  });

const source = (kind = "archive", id = "record") => ({
  id,
  ref: id + " page",
  origin: id,
  kind,
  supports: ["identity", "birth"],
});
const social = () => ({
  ...source("social", "post"),
  url: "https://example.org/1",
  captured: "2026-02-01",
  photo: {
    ref: "picture-A",
    caption: "Légende datée et attribuée",
    sha256: "f".repeat(64),
  },
});
const proposal = () => ({
  name: "Sacha Lorme",
  birth: "1923-01",
  place: "port",
  sources: [source()],
});
const decision = (changes = {}, data = demo()) =>
  review(data, { ...proposal(), ...changes }).decision;
test("strong evidence enables human review, never mutates the graph", () => {
  const data = demo();
  assert.equal(decision({}, data), "eligible");
  assert.deepEqual(data, demo());
  assert.equal(decision({ birth: undefined }), "pending");
  assert.equal(decision({ place: undefined }), "pending");
  assert.equal(decision({ sources: [] }), "pending");
});
test("external ids block duplicates, even if the spelling differs", () => {
  const data = demo();
  data.people[0].external = "book:789";
  assert.equal(decision({ external: "BOOK:789" }, data), "blocked");
});
test("normalized name, partial birth and alias searches preserve uncertainty", () => {
  assert.equal(
    decision({ name: "Irïs-de Lmas", birth: "1908-03-19", place: "st" }),
    "blocked",
  );
  assert.equal(decision({ name: "Iris Delmas", birth: "1908" }), "review");
  assert.equal(decision({ name: "Aude Sorel" }), "review");
  assert.equal(decision({ aliases: ["Iris Delmas"] }), "review");
  assert.equal(decision({ name: "Iris Delmas", birth: "1965" }), "review");
});
test("twins trigger comparison even when names differ, never automatic fusion", () => {
  assert.equal(
    decision({ birth: "1908-03-19", parents: ["leon", "aude"] }),
    "review",
  );
  assert.throws(() => decision({ parents: ["leon", "leon"] }));
});
test("a social post with a referenced photo can corroborate an independent register", () => {
  const register = source("register");
  assert.equal(decision({ sources: [social()] }), "pending");
  assert.equal(decision({ sources: [register, social()] }), "eligible");
  assert.equal(
    decision({ sources: [register, { ...social(), photo: undefined }] }),
    "pending",
  );
  assert.equal(
    decision({ sources: [register, { ...social(), supports: ["residence"] }] }),
    "pending",
  );
  assert.equal(
    decision({ sources: [register, { ...social(), origin: register.origin }] }),
    "pending",
  );
  assert.equal(
    decision({ sources: [{ ...register, photo: social().photo }, social()] }),
    "pending",
  );
  assert.equal(
    decision({ sources: [source("testimony"), social()] }),
    "pending",
  );
});
test("photo and source metadata are checked", () => {
  checkSource({ ...source("photo"), photo: social().photo });
  for (const bad of [
    { url: "file:///a" },
    { captured: "2024-01" },
    { photo: {} },
    { photo: { ref: "abc", caption: "c", sha256: "abc" } },
    { kind: "ai" },
    { supports: [] },
  ])
    assert.throws(() => checkSource({ ...social(), ...bad }));
  assert.throws(() => decision({ sources: [social(), social()] }));
});
