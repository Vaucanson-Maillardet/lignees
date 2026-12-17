import { latin } from "./translit.mjs";
import { consistentDate, normalizeComparisons } from "./date.mjs";
const titles = new Map(
  Object.entries({
    "half-brother": "Demi-frère",
    "half-sister": "Demi-sœur",
    "maternal grandmother": "Grand-mère maternelle",
    "maternal grandfather": "Grand-père maternel",
    "paternal grandfather": "Grand-père paternel",
    "paternal grandmother": "Grand-mère paternelle",
    "first wife": "Première épouse",
    "second wife": "Deuxième épouse",
    "third wife": "Troisième épouse",
    "first husband": "Premier époux",
    "second husband": "Deuxième époux",
    "eldest son": "Fils aîné",
    "oldest son": "Fils aîné",
    "younger son": "Fils cadet",
    "eldest daughter": "Fille aînée",
    "oldest daughter": "Fille aînée",
    "younger daughter": "Fille cadette",
    "second son": "Deuxième fils",
    "second daughter": "Deuxième fille",
    "younger sister": "Sœur cadette",
    "younger brother": "Frère cadet",
    "elder sister": "Sœur aînée",
    "elder brother": "Frère aîné",
    dukes: "Ducs",
    "queen consort": "Reine consort",
    "crown prince": "Prince héritier",
    "daughter-in-law": "Belle-fille",
    "son-in-law": "Gendre",
    "great-grandson": "Arrière-petit-fils",
    "great-granddaughter": "Arrière-petite-fille",
    "great-grandfather": "Arrière-grand-père",
    "great-grandmother": "Arrière-grand-mère",
    child: "Enfant",
    spouse: "Conjoint",
    "youngest daughter": "Fille cadette",
    "youngest son": "Fils cadet",
    governor: "Gouverneur",
    nagid: "Naguid",
    chancellor: "Chancelier",
    rector: "Recteur",
    "high king": "Haut roi",
    king: "Roi",
    queen: "Reine",
    duke: "Duc",
    duchess: "Duchesse",
    prince: "Prince",
    princess: "Princesse",
    marquis: "Marquis",
    marchioness: "Marquise",
    count: "Comte",
    earl: "Comte",
    countess: "Comtesse",
    satrap: "Satrape",
    monarch: "Monarque",
    governors: "Gouverneurs",
    brother: "Frère",
    sister: "Sœur",
    wife: "Épouse",
    husband: "Époux",
    son: "Fils",
    daughter: "Fille",
    granddaughter: "Petite-fille",
    grandson: "Petit-fils",
    mother: "Mère",
    father: "Père",
    grandmother: "Grand-mère",
    grandfather: "Grand-père",
    niece: "Nièce",
    nephew: "Neveu",
    uncle: "Oncle",
    aunt: "Tante",
    relative: "Membre de la famille",
    mistress: "Maîtresse",
    companion: "Compagnon",
    widow: "Veuve",
    consort: "Consort",
    ancestor: "Ancêtre",
    descendant: "Descendant",
  }),
);
const terms = new Map(
  Object.entries({
    "independent publisher": "Éditeur indépendant",
    barrister: "Avocat plaidant",
    "court musician": "Musicien de cour",
    kammermusiker: "Musicien de chambre",
    trader: "Opérateur de marché",
    "social politician":
      "Personnalité politique engagée dans les affaires sociales",
    "german composer": "Compositeur allemand",
    "german painter": "Peintre allemand",
    "german writer": "Écrivain allemand",
    "german musician": "Musicien allemand",
    "american writer": "Écrivain américain",
    "english writer": "Écrivain anglais",
    "american actor": "Acteur américain",
    "american actress": "Actrice américaine",
    "british politician": "Personnalité politique britannique",
    "british aristocrat": "Aristocrate britannique",
    "british writer": "Écrivain britannique",
    "british peer": "Pair britannique",
    "italian painter": "Peintre italien",
    "french politician": "Personnalité politique française",
    "irish royal": "Membre de la royauté irlandaise",
    "british writer and social reformer":
      "Écrivain et réformateur social britannique",
    "english clergyman and social reformer":
      "Ecclésiastique et réformateur social anglais",
    "british yacht racer": "Navigateur de compétition britannique",
    "the hon.": "L’honorable",
    "governor of the isle of wight": "Gouverneur de l’île de Wight",
    "consort of the united kingdom of great britain and ireland":
      "Consort du Royaume-Uni de Grande-Bretagne et d’Irlande",
    "president of the royal television society":
      "Président de la Royal Television Society",
    "master of trinity college, cambridge":
      "Directeur du Trinity College de Cambridge",
    "rector of marischal college, aberdeen":
      "Recteur du Marischal College d’Aberdeen",
    "national memorial cemetery of the pacific":
      "Cimetière national commémoratif du Pacifique",
    "st pancras old church": "Ancienne église Saint-Pancras",
    "church of st giles the abbot": "Église Saint-Gilles-l’Abbé",
    "church of st michael": "Église Saint-Michel",
    "church of all saints, wotton underwood":
      "Église de Tous-les-Saints, Wotton Underwood",
    "the united kingdom": "Royaume-Uni",
    "united kingdom": "Royaume-Uni",
    "united states": "États-Unis",
    "united states of america": "États-Unis",
    england: "Angleterre",
    ireland: "Irlande",
    scotland: "Écosse",
    wales: "Pays de Galles",
    switzerland: "Suisse",
    germany: "Allemagne",
    austria: "Autriche",
    london: "Londres",
    italy: "Italie",
    spain: "Espagne",
    netherlands: "Pays-Bas",
    egypt: "Égypte",
    "irish king": "Roi irlandais",
    "irish prince": "Prince irlandais",
    "irish monarch": "Monarque irlandais",
    "british noble": "Aristocrate britannique",
    "british army officer": "Officier de l’armée britannique",
    "british surgeon": "Chirurgien britannique",
    "english noblewoman": "Aristocrate anglaise",
    "english noble": "Aristocrate anglais",
    "english businessman": "Homme d’affaires anglais",
    "american socialite": "Personnalité mondaine américaine",
    "italian noblewoman": "Aristocrate italienne",
    "british viscount": "Vicomte britannique",
    "lady of the bedchamber": "Dame de la chambre",
    "master of the buckhounds": "Maître des chiens de chasse",
    "master-general of the ordnance": "Grand maître de l’artillerie",
    "chancellor of the university of cambridge":
      "Chancelier de l’université de Cambridge",
    "companion of the islamic prophet muhammad":
      "Compagnon du prophète Mahomet",
    "companion of muhammad": "Compagnon de Mahomet",
    "companion (sahabi) of muhammad": "Compagnon de Mahomet",
    noblewoman: "Femme de la noblesse",
    nobleman: "Homme de la noblesse",
    "kings of brega": "Rois de Brega",
    american: "Américain",
    "royal family": "Famille royale",
    "roman emperor": "Empereur romain",
    "roman empress": "Impératrice romaine",
    unknown: "Inconnu",
    politician: "Personnalité politique",
    monarch: "Monarque",
    writer: "Écrivain",
    painter: "Peintre",
    businessman: "Homme d’affaires",
    composer: "Compositeur",
    philosopher: "Philosophe",
    "military officer": "Officier",
    "member of parliament": "Membre du Parlement",
    "the younger": "le Jeune",
    "the elder": "l’Ancien",
  }),
);
const origins = new Map(
  Object.entries({
    egypt: "d’Égypte",
    ireland: "d’Irlande",
    irealnd: "d’Irlande",
    england: "d’Angleterre",
    scotland: "d’Écosse",
    wales: "de Galles",
    cornwall: "de Cornouailles",
    geneva: "de Genève",
    saxony: "de Saxe",
    austrasia: "d’Austrasie",
    alamannia: "d’Alémanie",
    bavaria: "de Bavière",
    iberia: "d’Ibérie",
    macedon: "de Macédoine",
    media: "de Médie",
    burgundy: "de Bourgogne",
    hanover: "de Hanovre",
    bahrain: "de Bahreïn",
    connaught: "du Connacht",
    connacht: "du Connacht",
    "south brega": "du sud de Brega",
    "the united kingdom": "du Royaume-Uni",
    "the united states": "des États-Unis",
    france: "de France",
    spain: "d’Espagne",
    germany: "d’Allemagne",
    austria: "d’Autriche",
    "the roman empire": "de l’Empire romain",
  }),
);
function of(value) {
  const v = value
    .replace(/^composer /i, "le compositeur ")
    .replace(/^(the )?roman emperor /i, "l’empereur romain ")
    .replace(/ and /g, " et ");
  return (
    origins.get(v.toLowerCase()) ||
    (/^le /.test(v)
      ? "du " + v.slice(3)
      : /^[aeiouyéèà]/i.test(v)
        ? "d’"
        : "de ") + v
  );
}
const tidy = (text) =>
  String(text ?? "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/\s+,/g, ",")
    .replace(/(\p{L})'(?=\p{L})/gu, "$1’")
    .replace(/\bsoeur(s?)\b/gi, "sœur$1");
const cap = (s) => s.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase("fr"));
export function frenchName(raw) {
  let s = latin(tidy(raw))
    .replace(/^The Hon\. /, "L’honorable ")
    .replace(/ the Wise /, " le Sage ")
    .replace(/ the Slender$/, " le Mince")
    .replace(/ with the Beard$/, " le Barbu");
  if (!/\b(of|the|Prince|Princess|Duchess)\b/i.test(s)) return s;
  s = s
    .replace(/^Princess /, "Princesse ")
    .replace(/^Duchess /, "Duchesse ")
    .replace(/ the younger$/i, " le Jeune")
    .replace(/ the elder$/i, " l’Ancien");
  return cap(
    s
      .replace(
        /(^|, )(Duke|Duchess|Prince|Princess|Marchioness|Marquis|wife|daughter|Master) of /gi,
        (_, sep, title) =>
          sep +
          (titles.get(title.toLowerCase()) || "Maître").toLowerCase() +
          " of ",
      )
      .replace(/, of /g, " of ")
      .replace(/(\d+)(?:th|st|nd|rd) of /, "$1e of ")
      .replace(/ of ([^()]+?)(?= \(|$)/, (_, v) => " " + of(v)),
  );
}
const originsFr = new Map(
  Object.entries({
    english: "anglais",
    british: "britannique",
    american: "américain",
    swedish: "suédois",
    dutch: "néerlandais",
    norwegian: "norvégien",
    russian: "russe",
    italian: "italien",
    french: "français",
    german: "allemand",
    greek: "grec",
    irish: "irlandais",
    scottish: "écossais",
    roman: "romain",
    byzantine: "byzantin",
    persian: "perse",
    indian: "indien",
    austrian: "autrichien",
    swiss: "suisse",
    spanish: "espagnol",
    polish: "polonais",
    danish: "danois",
    japanese: "japonais",
    australian: "australien",
    canadian: "canadien",
    chinese: "chinois",
    hungarian: "hongrois",
    portuguese: "portugais",
    finnish: "finlandais",
    welsh: "gallois",
    belgian: "belge",
    arab: "arabe",
  }),
);
const occupations = new Map(
  Object.entries({
    actor: "acteur",
    actress: "actrice",
    artist: "artiste",
    author: "auteur",
    writer: "écrivain",
    painter: "peintre",
    poet: "poète",
    noble: "aristocrate",
    nobleman: "aristocrate",
    noblewoman: "aristocrate",
    aristocrat: "aristocrate",
    politician: "personnalité politique",
    diplomat: "diplomate",
    king: "roi",
    queen: "reine",
    emperor: "empereur",
    empress: "impératrice",
    monarch: "monarque",
    duchess: "duchesse",
    duke: "duc",
    prince: "prince",
    princess: "princesse",
    count: "comte",
    countess: "comtesse",
    baron: "baron",
    baroness: "baronne",
    peer: "pair",
    peeress: "pairesse",
    composer: "compositeur",
    pianist: "pianiste",
    violinist: "violoniste",
    organist: "organiste",
    oboist: "hautboïste",
    musician: "musicien",
    potter: "potier",
    philosopher: "philosophe",
    scientist: "scientifique",
    engineer: "ingénieur",
    professor: "professeur",
    journalist: "journaliste",
    historian: "historien",
    priest: "prêtre",
    clergyman: "ecclésiastique",
    bishop: "évêque",
    lawyer: "avocat",
    barrister: "avocat plaidant",
    jurist: "juriste",
    physician: "médecin",
    surgeon: "chirurgien",
    mathematician: "mathématicien",
    physicist: "physicien",
    chemist: "chimiste",
    naturalist: "naturaliste",
    architect: "architecte",
    officer: "officier",
    soldier: "soldat",
    general: "général",
    courtier: "courtisan",
    activist: "militant",
    anarchist: "anarchiste",
    feminist: "féministe",
    merchant: "marchand",
    banker: "banquier",
    publisher: "éditeur",
    translator: "traducteur",
    singer: "chanteur",
    businessman: "homme d’affaires",
    "military officer": "officier",
    "colonial officer": "officier colonial",
    "classical philologist": "philologue classique",
    "literary scholar": "spécialiste de littérature",
  }),
);
function profession(s) {
  const [nat, ...words] = s.toLowerCase().split(" ");
  const nationality = originsFr.get(nat);
  if (!nationality) return;
  const jobs = words.join(" ").split(/, (?:and )?| and /);
  if (!jobs.every((j) => occupations.has(j))) return;
  const feminine =
    /^(actress|noblewoman|queen|empress|duchess|princess|countess|baroness|peeress|politician)$/.test(
      jobs.at(-1),
    );
  const adjective =
    !feminine || nationality.endsWith("e")
      ? nationality
      : nationality === "grec"
        ? "grecque"
        : nationality.replace(/en$/, "enn") + "e";
  return cap(
    new Intl.ListFormat("fr").format(jobs.map((j) => occupations.get(j))) +
      " " +
      adjective,
  );
}
export function frenchText(raw) {
  let s = tidy(raw);
  if (!s) return "";
  const dated = s.match(/^(.+?) (\(\d{3,4}\s*[-–]\s*\d{3,4}\))$/);
  if (dated) return frenchText(dated[1]) + " " + dated[2];
  if (/^monarch of /i.test(s)) return s;
  const exact = terms.get(s.toLowerCase()) || profession(s);
  if (exact) return exact;
  if (/^chancellor of the university of /i.test(s))
    return (
      "Chancelier de l’université " +
      of(s.slice("chancellor of the university of ".length))
    );
  if (/^cemetery of /i.test(s)) return "Cimetière " + of(s.slice(12));
  if (/ churchyard$/i.test(s))
    return "Cimetière de l’église " + s.slice(0, -11);
  if (/^church of /i.test(s))
    return "Église " + s.slice(10).replace(/^St /, "Saint-");
  if (/^university of /i.test(s)) return "Université " + of(s.slice(14));
  if (/^\(died \d+\)$/i.test(s)) return s.replace(/died /i, "Décès en ");
  const century = s.match(/^(\d+)(?:th|st|nd|rd)-century Irish monarch$/i);
  if (century) return "Monarque irlandais du " + century[1] + "ᵉ siècle";
  const parts = s.split(", ").map((t) => {
    const m = t.match(/^(.+?) of (.+)$/i),
      title = m && titles.get(m[1].toLowerCase());
    return title ? title + " " + of(m[2]) : terms.get(t.toLowerCase()) || t;
  });
  return cap(
    parts
      .join(", ")
      .replace(
        /, (Épouse|Époux|Frère|Sœur|Fils|Fille|Mère|Père) /g,
        (_, v) => ", " + v.toLowerCase() + " ",
      ),
  );
}
export function datesOf(facts, kind, old) {
  const list = facts.filter((f) => f.kind === kind && f.time);
  if (!list.length) return old;
  return consistentDate(
    list
      .filter((f) => f.rank !== "deprecated" && f.time.precision >= 9)
      .map((f) => f.date),
  );
}
export function cleanDates(db) {
  const saveFacts = db.prepare("update people set facts=? where id=?");
  const update = db.prepare("update people set birth=?,death=? where id=?");
  const signal = db.prepare("insert into changes(id) values(?)");
  let changed = 0,
    conflicts = 0;
  const scan = db.prepare(
    "select rowid as cursor,id,birth,death,facts from people where rowid>? order by rowid limit 100",
  );
  let cursor = -1;
  for (;;) {
    const batch = scan.all(cursor);
    if (!batch.length) break;
    for (const row of batch) {
      cursor = row.cursor;
      const facts = JSON.parse(row.facts);
      const birth = datesOf(facts, "birth", row.birth),
        death = datesOf(facts, "death", row.death);
      if (birth && death && parseInt(birth) > parseInt(death)) conflicts++;
      const adjusted = normalizeComparisons(facts, { birth, death });
      if (birth === row.birth && death === row.death && !adjusted) continue;
      if (adjusted) saveFacts.run(JSON.stringify(facts), row.id);
      if (birth !== row.birth || death !== row.death)
        update.run(birth, death, row.id);
      signal.run(row.id);
      changed++;
    }
  }
  return { changed, conflicts };
}

export function needsFrench(s) {
  return /(?:^|[\s,;(])(?:the|of|and|born|died|during|from|was|whose|whom|wife|husband|noblewoman|nobleman|daughter|sister|brother|grandmother|grandfather|mother|father|granddaughter|grandson|king|queen|royal|duke|duchess|earl|writer|clergyman|painter|poet|merchant|politician|soldier|musician|composer|philosopher|businessman|actor|actress|British|American|English|German|Italian|Dutch|Irish|Scottish|Russian|French|Greek|Roman|Danish|Swedish|Spanish|Norwegian|Austrian|Byzantine|Chinese|Japanese|Indian|Swiss|Portuguese|Australian|Canadian|Hungarian|Persian|Ottoman|\d+(?:th|st|nd|rd)[- ]century)(?=$|[\s,;.)])/i.test(
    s,
  );
}
