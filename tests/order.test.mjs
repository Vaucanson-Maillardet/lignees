import test from "node:test";
import assert from "node:assert/strict";
import { birthOrder } from "../engine/graph.mjs";
function sorted(dates, order) {
  const people = dates.map((_, id) => ({ id }));
  const facts = dates.map((date, person) => ({ person, kind: "birth", date }));
  facts.unshift({ person: 0, kind: "residence", date: "1800-01-01" });
  return order.sort(birthOrder(people, facts));
}
test("older children first regardless of the initial order or active person", () => {
  const dates = ["1908-01-03", "1901-11", "1912", "1903-03-16"];
  for (const order of [
    [0, 2, 1, 3],
    [2, 1, 3, 0],
    [1, 3, 2, 0],
  ]) {
    assert.deepEqual(sorted(dates, order), [1, 3, 0, 2]);
  }
});
test("ties, including twins, keep their original card order and missing births sort last", () => {
  const dates = [undefined, "1901-02-01", "1901-02-01", undefined, "1899"];
  assert.deepEqual(sorted(dates, [3, 2, 0, 4, 1]), [4, 1, 2, 0, 3]);
});
test("year, month and day precision stay distinct", () => {
  const dates = [
    "1903",
    "1903-02",
    "1903-02-28",
    "1903-02-03",
    "1903-03",
    "1904",
    "1902",
  ];
  assert.deepEqual(sorted(dates, [3, 2, 0, 4, 1, 5, 6]), [6, 3, 2, 1, 4, 0, 5]);
});
