import { test } from "node:test";
import assert from "node:assert/strict";
import { foreignScript, latin } from "../live/translit.mjs";
import { frenchName } from "../live/french.mjs";
import { labelsFor } from "../live/labels.mjs";

test("Les noms en écriture étrangère s’affichent en alphabet latin", () => {
  const cases = {
    张伟: "Zhang Wei",
    欧阳修: "Ouyang Xiu",
    吕小红: "Lü Xiaohong",
    "Иван Петрович Сергеев": "Ivan Petrovitch Sergueiev",
    "Γιώργος Παπαδόπουλος": "Giorgos Papadopoulos",
    이민호: "Lee Min-ho",
    "やまだ たろう": "Yamada Tarō",
    "タナカ ユキ": "Tanaka Yuki",
    "محمد بن علي": "Mohammed ben Ali",
    "王 (1900)": "Wang (1900)",
  };
  for (const [raw, expected] of Object.entries(cases))
    assert.equal(latin(raw), expected, raw);
  assert.equal(frenchName("张伟"), "Zhang Wei");
});

test("Un nom latin ou une écriture inconnue reste intact", () => {
  for (const s of ["Jeanne Dupré", "Élise d’Arc", "Ana-María Núñez", "Q123"])
    assert.equal(latin(s), s);
  assert.equal(foreignScript("Jeanne Dupré"), false);
  assert.equal(foreignScript("张伟"), true);
  // Écriture non prise en charge : on garde l’original plutôt qu’un nom tronqué.
  assert.equal(latin("ราม"), "ราม");
});

test("Les libellés Wikidata préfèrent une forme latine à l’écriture d’origine", () => {
  const row = (id, lang, value) => ({
    item: { value: "http://www.wikidata.org/entity/" + id },
    label: { "xml:lang": lang, value },
  });
  const [place] = labelsFor(
    ["Q1"],
    [row("Q1", "zh", "北京"), row("Q1", "de", "Peking")],
  );
  assert.equal(place.label, "Peking");
  const [only] = labelsFor(["Q2"], [row("Q2", "zh", "北京")]);
  assert.equal(only.label, "北京");
});

test("La collecte retient une forme latine et garde l’écriture d’origine à défaut", async () => {
  const { init, ingest } = await import("../live/collect.mjs");
  const db = init(":memory:");
  const claims = {
    P31: [{ mainsnak: { datavalue: { value: { id: "Q5" } } }, rank: "normal" }],
    P570: [
      {
        mainsnak: {
          datavalue: { value: { time: "+1850-01-01T00:00:00Z", precision: 9 } },
        },
        rank: "normal",
      },
    ],
  };
  ingest(db, {
    id: "Q900001",
    lastrevid: 1,
    labels: { mul: { value: "张伟" }, de: { value: "Zhang Wei" } },
    claims,
  });
  ingest(db, {
    id: "Q900002",
    lastrevid: 1,
    labels: { mul: { value: "李娜" } },
    claims,
  });
  const name = (id) =>
    db.prepare("select name from people where id=?").get(id)?.name;
  assert.equal(name("Q900001"), "Zhang Wei");
  assert.equal(name("Q900002"), "李娜");
  assert.equal(frenchName(name("Q900002")), "Li Na");
  db.close();
});
