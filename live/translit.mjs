import { syllables, codes } from "./pinyin-data.mjs";

// Rend lisible en alphabet latin un nom écrit dans une autre écriture.
// Le nom d’origine n’est jamais remplacé en base : seule la forme affichée change.

const alphabet =
  "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
const syllable = syllables.split(" ");
const han = (ch) => {
  const c = ch.codePointAt(0) - 0x4e00;
  if (c < 0 || c > 0x9fff - 0x4e00) return "";
  return syllable[
    (alphabet.indexOf(codes[2 * c]) << 6) | alphabet.indexOf(codes[2 * c + 1])
  ];
};
// Lectures de patronymes qui diffèrent de la lecture courante du caractère.
const hanSurnames = new Map(
  Object.entries({
    单: "shan",
    曾: "zeng",
    解: "xie",
    区: "ou",
    仇: "qiu",
    朴: "piao",
    查: "zha",
    盖: "ge",
    乐: "yue",
    翟: "zhai",
    缪: "miao",
    沈: "shen",
    柏: "bai",
    覃: "qin",
    秘: "bi",
    种: "chong",
    长孙: "zhangsun",
    欧阳: "ouyang",
    司马: "sima",
    司徒: "situ",
    诸葛: "zhuge",
    上官: "shangguan",
    东方: "dongfang",
    皇甫: "huangfu",
    尉迟: "yuchi",
    公孙: "gongsun",
    慕容: "murong",
    令狐: "linghu",
    宇文: "yuwen",
    夏侯: "xiahou",
    端木: "duanmu",
    歐陽: "ouyang",
    司馬: "sima",
    諸葛: "zhuge",
    東方: "dongfang",
    公孫: "gongsun",
    長孫: "zhangsun",
  }),
);
const cap = (s) => s.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase("fr"));
const isHan = (ch) => /\p{Script=Han}/u.test(ch);

// Nom chinois : patronyme puis prénom en un mot (毛泽东 → Mao Zedong).
function chinese(word) {
  const chars = [...word];
  let surname = "",
    rest = chars;
  const two = chars.slice(0, 2).join("");
  if (chars.length > 2 && hanSurnames.has(two)) {
    surname = hanSurnames.get(two);
    rest = chars.slice(2);
  } else if (chars.length > 1) {
    surname = hanSurnames.get(chars[0]) || han(chars[0]);
    rest = chars.slice(1);
  }
  const given = rest.map(han).join("");
  const parts = [surname, given].filter(Boolean).map(cap);
  return parts.join(" ");
}

// Cyrillique, transcription d’usage français (Tchaïkovski, Khrouchtchev).
const cyrillic = new Map(
  Object.entries({
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    ґ: "g",
    д: "d",
    е: "e",
    ё: "io",
    є: "ie",
    ж: "j",
    з: "z",
    и: "i",
    і: "i",
    ї: "ï",
    й: "ï",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "ou",
    ў: "ou",
    ф: "f",
    х: "kh",
    ц: "ts",
    ч: "tch",
    ш: "ch",
    щ: "chtch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "iou",
    я: "ia",
    ђ: "dj",
    ј: "j",
    љ: "lj",
    њ: "nj",
    ћ: "tch",
    џ: "dj",
    ѓ: "gj",
    ќ: "kj",
    ѕ: "dz",
  }),
);
function russian(word) {
  const w = word
    .toLowerCase()
    .replace(/([жчшщ])ё/gu, "$1e")
    .replace(/г([еиыё])/gu, "gu$1")
    .replace(/ий$/u, "i")
    .replace(/ый$/u, "y")
    .replace(/([аеёиоуыэюяьъ])й/gu, "$1ï")
    .replace(/й/gu, "i")
    // « Е » après voyelle ou signe se prononce « ie ».
    .replace(/([аеёиоуыэюяьъ])е/gu, "$1ie");
  return [...w].map((c) => cyrillic.get(c) ?? c).join("");
}

const greek = new Map(
  Object.entries({
    α: "a",
    β: "v",
    γ: "g",
    δ: "d",
    ε: "e",
    ζ: "z",
    η: "i",
    θ: "th",
    ι: "i",
    κ: "k",
    λ: "l",
    μ: "m",
    ν: "n",
    ξ: "x",
    ο: "o",
    π: "p",
    ρ: "r",
    σ: "s",
    ς: "s",
    τ: "t",
    υ: "y",
    φ: "f",
    χ: "ch",
    ψ: "ps",
    ω: "o",
  }),
);
function greekWord(word) {
  const w = word
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ου/g, "ou")
    .replace(/αι/g, "e")
    .replace(/ει|οι/g, "i")
    .replace(/μπ/g, "b")
    .replace(/ντ/g, "nt")
    .replace(/γγ/g, "ng");
  return [...w].map((c) => greek.get(c) ?? c).join("");
}

// Coréen : romanisation révisée, patronymes sous leur forme usuelle.
const choseong = "g kk n d tt r m b pp s ss  j jj ch k t p h".split(" ");
const jungseong =
  "a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split(" ");
const jongseong =
  " k k k n n n t l k m l l l p l m p p t t ng t t k t p t".split(" ");
const koreanSurnames = new Map(
  Object.entries({
    김: "Kim",
    이: "Lee",
    박: "Park",
    최: "Choi",
    정: "Jung",
    강: "Kang",
    조: "Cho",
    윤: "Yoon",
    장: "Jang",
    임: "Lim",
    한: "Han",
    오: "Oh",
    신: "Shin",
    서: "Seo",
    권: "Kwon",
    황: "Hwang",
    안: "Ahn",
    송: "Song",
    류: "Ryu",
    유: "Yoo",
    홍: "Hong",
    전: "Jeon",
    고: "Ko",
    문: "Moon",
    양: "Yang",
    손: "Son",
    배: "Bae",
    백: "Baek",
    노: "Noh",
    남: "Nam",
  }),
);
const hangul = (ch) => {
  const c = ch.codePointAt(0) - 0xac00;
  if (c < 0 || c > 11171) return ch;
  return (
    choseong[Math.floor(c / 588)] +
    jungseong[Math.floor((c % 588) / 28)] +
    jongseong[c % 28]
  );
};
function korean(word) {
  const chars = [...word];
  if (chars.length < 2 || chars.length > 4)
    return cap(chars.map(hangul).join(""));
  const surname = koreanSurnames.get(chars[0]) || cap(hangul(chars[0]));
  return surname + " " + cap(chars.slice(1).map(hangul).join("-"));
}

// Japonais : kana en Hepburn (les kanji suivent la lecture chinoise faute de mieux).
const kana = (() => {
  const rows =
    "a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya  yu  yo ra ri ru re ro wa   wo".split(
      " ",
    );
  const seion =
    "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもや ゆ よらりるれろわ   を";
  const map = new Map();
  [...seion].forEach((c, i) => c !== " " && rows[i] && map.set(c, rows[i]));
  const voiced = {
    が: "ga",
    ぎ: "gi",
    ぐ: "gu",
    げ: "ge",
    ご: "go",
    ざ: "za",
    じ: "ji",
    ず: "zu",
    ぜ: "ze",
    ぞ: "zo",
    だ: "da",
    ぢ: "ji",
    づ: "zu",
    で: "de",
    ど: "do",
    ば: "ba",
    び: "bi",
    ぶ: "bu",
    べ: "be",
    ぼ: "bo",
    ぱ: "pa",
    ぴ: "pi",
    ぷ: "pu",
    ぺ: "pe",
    ぽ: "po",
    ん: "n",
    ぁ: "a",
    ぃ: "i",
    ぅ: "u",
    ぇ: "e",
    ぉ: "o",
    ゃ: "ya",
    ゅ: "yu",
    ょ: "yo",
    ゎ: "wa",
    ゐ: "i",
    ゑ: "e",
    ゔ: "vu",
  };
  for (const [k, v] of Object.entries(voiced)) map.set(k, v);
  return map;
})();
function japanese(word) {
  // Katakana → hiragana, puis syllabes contractées (きょ → kyo).
  const hira = [...word]
    .map((c) => {
      const code = c.codePointAt(0);
      return code >= 0x30a1 && code <= 0x30f6
        ? String.fromCodePoint(code - 0x60)
        : c;
    })
    .join("");
  let out = "";
  const chars = [...hira];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i],
      next = chars[i + 1];
    if (c === "っ") {
      const r = kana.get(next) || "";
      out += r[0] === "c" ? "t" : r[0] || "";
      continue;
    }
    if (c === "ー") {
      out += out.slice(-1);
      continue;
    }
    let r = kana.get(c);
    if (r === undefined) {
      out += isHan(c) ? han(c) : c;
      continue;
    }
    if (/^[ゃゅょ]$/.test(next || "") && /i$/.test(r)) {
      const y = kana.get(next);
      r = /^(shi|chi|ji)$/.test(r) ? r.slice(0, -1) + y[1] : r.slice(0, -1) + y;
      i++;
    }
    out += r;
  }
  return cap(out.replace(/ou/g, "ō").replace(/uu/g, "ū"));
}

const arabic = new Map(
  Object.entries({
    ا: "a",
    أ: "a",
    إ: "i",
    آ: "a",
    ٱ: "a",
    ب: "b",
    پ: "p",
    ت: "t",
    ث: "th",
    ج: "dj",
    چ: "tch",
    ح: "h",
    خ: "kh",
    د: "d",
    ذ: "dh",
    ر: "r",
    ز: "z",
    ژ: "j",
    س: "s",
    ش: "ch",
    ص: "s",
    ض: "d",
    ط: "t",
    ظ: "z",
    ع: "",
    غ: "gh",
    ف: "f",
    ق: "q",
    ك: "k",
    ک: "k",
    گ: "g",
    ل: "l",
    م: "m",
    ن: "n",
    ه: "h",
    ة: "a",
    و: "ou",
    ي: "i",
    ی: "i",
    ى: "a",
    ء: "",
    ؤ: "",
    ئ: "",
    "\u064e": "a",
    "\u064f": "ou",
    "\u0650": "i",
  }),
);
// Prénoms courants : l’écriture arabe omet les voyelles brèves.
const arabicNames = new Map(
  Object.entries({
    محمد: "Mohammed",
    أحمد: "Ahmed",
    احمد: "Ahmed",
    علي: "Ali",
    عمر: "Omar",
    حسن: "Hassan",
    حسين: "Hussein",
    فاطمة: "Fatima",
    عائشة: "Aïcha",
    مريم: "Meriem",
    يوسف: "Youssef",
    إبراهيم: "Ibrahim",
    ابراهيم: "Ibrahim",
    مصطفى: "Moustafa",
    خالد: "Khaled",
    محمود: "Mahmoud",
    عبد: "Abd",
    الله: "Allah",
    بن: "ben",
    بنت: "bint",
    ابن: "ibn",
  }),
);
function arabicWord(word) {
  if (arabicNames.has(word)) return arabicNames.get(word);
  const w = word
    .replace(/^ال/u, "al-")
    .replace(/[\u064b-\u065f\u0670]/gu, (m) =>
      ["\u064e", "\u064f", "\u0650"].includes(m) ? m : "",
    );
  return [...w].map((c) => arabic.get(c) ?? c).join("");
}

const hebrew = new Map(
  Object.entries({
    א: "a",
    ב: "b",
    ג: "g",
    ד: "d",
    ה: "h",
    ו: "o",
    ז: "z",
    ח: "kh",
    ט: "t",
    י: "i",
    כ: "k",
    ך: "kh",
    ל: "l",
    מ: "m",
    ם: "m",
    נ: "n",
    ן: "n",
    ס: "s",
    ע: "",
    פ: "p",
    ף: "f",
    צ: "ts",
    ץ: "ts",
    ק: "k",
    ר: "r",
    ש: "ch",
    ת: "t",
  }),
);
const georgian =
  "a b g d e v z t i k l m n o p zh r s t u p k gh q sh ch ts dz ts ch kh j h".split(
    " ",
  );
const armenian =
  "a b g d e z e e t j i l kh ts k h dz gh tch m y n ch o tch p dj r s v t r ts ou p k o f".split(
    " ",
  );

const scripts = [
  [/\p{Script=Hangul}/u, korean],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, japanese],
  [/\p{Script=Han}/u, chinese],
  [/\p{Script=Cyrillic}/u, russian],
  [/\p{Script=Greek}/u, greekWord],
  [/\p{Script=Arabic}/u, arabicWord],
  [
    /\p{Script=Hebrew}/u,
    (w) =>
      [...w.replace(/[\u0591-\u05c7]/gu, "")]
        .map((c) => hebrew.get(c) ?? c)
        .join(""),
  ],
  [
    /\p{Script=Georgian}/u,
    (w) =>
      [...w]
        .map((c) => {
          const i = c.codePointAt(0) - 0x10d0;
          return i >= 0 && i < georgian.length ? georgian[i] : c;
        })
        .join(""),
  ],
  [
    /\p{Script=Armenian}/u,
    (w) =>
      [...w.toLowerCase()]
        .map((c) => {
          const i = c.codePointAt(0) - 0x0561;
          return i >= 0 && i < armenian.length ? armenian[i] : c;
        })
        .join(""),
  ],
];

// Vrai si le texte contient des lettres d’une écriture autre que latine.
export function foreignScript(text) {
  return /(?![\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}])\p{L}/u.test(
    String(text ?? ""),
  );
}

// Forme latine lisible ; un nom déjà latin est rendu tel quel.
export function latin(text) {
  const s = String(text ?? "");
  if (!foreignScript(s)) return s;
  const out = s
    .replace(/[\u3000・·]/gu, " ")
    .split(/(\s+|[,()（）、，]+)/u)
    .map((word) => {
      const rule = scripts.find(([re]) => re.test(word));
      if (!rule) return word;
      const r = rule[1](word);
      return rule[1] === chinese || rule[1] === korean || rule[1] === japanese
        ? r
        : r
            .split("-")
            .map((p) => (/^(al|ben|bint|ibn)$/.test(p) ? p : cap(p)))
            .join("-");
    })
    .join("")
    .replace(/（/g, " (")
    .replace(/）/g, ")")
    .replace(/[、，]/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  // Écriture non prise en charge : garder l’original plutôt qu’un nom mutilé.
  return out && !foreignScript(out) ? out : s;
}
