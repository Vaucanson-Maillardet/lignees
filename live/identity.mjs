// Only qualify the subject of the description, never their relatives.
export function tradition(description) {
  const text = description?.trim().toLowerCase();
  if (!text) return;
  const role =
    "(?:ancêtre|personnage|figure|roi|reine|prince|princesse|souverain|fondateur|héros|héroïne)";
  const title =
    "(?:king|queen|prince|princess|hero|ancestor|founder|figure|ruler)";
  const french = text.match(
    new RegExp(
      "^" +
        role +
        "(?: (?:suédois|irlandais|d'irlande|éponyme et))? ((?:peut-être )?(?:semi[- ])?(?:mythique|mythologique|légendaire))\\b",
    ),
  );
  if (french) return french[1];
  if (/^semi[- ]légendaire (?:roi|reine|personnage)\b/.test(text))
    return "semi-légendaire";
  const english = text.match(
    new RegExp(
      "^(?:an? )?((?:semi[- ])?legendary|mythical|mythic|mythological) (?:[a-z]+ )?" +
        title +
        "\\b",
    ),
  );
  if (english?.[1].startsWith("semi")) return "semi-légendaire";
  if (english?.[1] === "legendary") return "légendaire";
  if (
    english ||
    /^[a-z]+ king in mythology\b/.test(text) ||
    /^[^,]* king of [a-z]+ and mythic ancestor\b/.test(text)
  )
    return "mythique";
}

// Detail projection only. Never split the last word of a display name.
const normalized = (s) =>
  String(s ?? "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase("fr");
const active = (f) =>
  f.rank !== "deprecated" && !f.qualifiers?.P1480 && !f.qualifiers?.P5102;
const role = (f, id) => f.qualifiers?.P3831?.some((v) => v.id === id);
const readable = (f) => f.value && !/^Q\d+$/.test(f.value);

export function identityDetails(person, facts) {
  const live = facts.filter(active);
  const gender = new Set(
    live.filter((f) => f.kind === "gender").map((f) => f.target),
  );
  if (gender.size !== 1 || !gender.has("Q6581072")) return;
  const families = live.filter(
    (f) =>
      f.kind === "family" &&
      f.source &&
      !role(f, "Q28418670") &&
      !role(f, "Q30232378"),
  );
  const given = live.filter((f) => f.kind === "given");
  const birthNames = live.filter(
    (f) => f.kind === "birthName" && f.source && readable(f),
  );
  for (const f of families) {
    if (role(f, "Q1376230")) f.kind = "maiden";
    else if (readable(f) && given.length && given.every(readable)) {
      const first = given.map((v) => v.value).join(" ");
      const match = birthNames.find(
        (b) => normalized(b.value) === normalized(first + " " + f.value),
      );
      if (match) {
        f.kind = "maiden";
        f.birthNameSource = match.source;
      }
    }
    if (f.kind === "maiden") f.label = "Nom de jeune fille";
  }
  const title = person.originalName || person.name;
  const m = title?.match(
    /^(.+?)(?:,\s*|\s+\(?|\s*\()née\s+((?!(?:à|le|en|vers|au|aux)\s)[\p{L}\p{M}][\p{L}\p{M}’' -]*)\)?$/iu,
  );
  if (!m || !person.source) return;
  const value = m[2].trim();
  person.headingName = m[1].trim();
  if (
    families.some(
      (f) => f.kind === "maiden" && normalized(f.value) === normalized(value),
    )
  )
    return;
  facts.push({
    kind: "maiden",
    label: "Nom de jeune fille",
    value,
    source: person.source,
    rank: "normal",
    fromTitle: true,
  });
}
