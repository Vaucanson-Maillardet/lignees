// Régénère live/pinyin-data.mjs à partir d'une copie de pinyin-pro (MIT).
// Usage : npm pack pinyin-pro@3.29.5 && tar xzf pinyin-pro-3.29.5.tgz
//         node scripts/pinyin-table.mjs ./package
import { writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dir = resolve(process.argv[2] || "package");
const { pinyin } = await import(
  pathToFileURL(resolve(dir, "dist/index.mjs")).href
);
const license = readFileSync(resolve(dir, "LICENSE"), "utf8").trim();
const alphabet =
  "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
const syllables = [""];
const index = new Map([["", 0]]);
let codes = "";
for (let c = 0x4e00; c <= 0x9fff; c++) {
  let p = pinyin(String.fromCodePoint(c), { toneType: "none", type: "string" });
  if (!/^[a-zü]+$/.test(p)) p = "";
  if (!index.has(p)) {
    index.set(p, syllables.length);
    syllables.push(p);
  }
  const i = index.get(p);
  codes += alphabet[i >> 6] + alphabet[i & 63];
}
writeFileSync(
  new URL("../live/pinyin-data.mjs", import.meta.url),
  "// Lecture mandarine la plus courante des idéogrammes U+4E00–U+9FFF, sans tons.\n" +
    "// Table dérivée de pinyin-pro 3.29.5 par scripts/pinyin-table.mjs. Ne pas modifier à la main.\n/*\n" +
    license +
    "\n*/\nexport const syllables = " +
    JSON.stringify(syllables.join(" ")) +
    ";\nexport const codes =\n  " +
    JSON.stringify(codes) +
    ";\n",
);
