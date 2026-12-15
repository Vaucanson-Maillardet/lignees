export function consistentDate(values) {
  const dates = values.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!dates.length) return null;
  return dates.every((d) => dates[0] === d || dates[0].startsWith(d + "-"))
    ? dates[0]
    : null;
}
export const dateVocabulary = new Map([
  ["Q5727902", "Vers"],
  ["Q18122778", "Date présumée"],
  ["Q56644435", "Probablement"],
]);
export function dateNote(f) {
  return f.qualifiers?.P1480?.map((v) => dateVocabulary.get(v.id)).find(
    Boolean,
  );
}
// Compare modern day-precision Julian dates without rewriting source values.
// A century changes the offset in March. Date.UTC also carries Julian 29 Feb
// through non-leap Gregorian centuries and handles the December rollover.
export function julianToGregorian(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match || value < "1582-10-05") return;
  const [y, m, d] = match.slice(1).map(Number);
  if (
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d >
      [31, y % 4 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
  )
    return;
  const century = Math.floor((m < 3 ? y - 1 : y) / 100);
  const delta = century - Math.floor(century / 4) - 2;
  const converted = new Date(Date.UTC(y, m - 1, d + delta)).toISOString();
  if (!converted.startsWith("+")) return converted.slice(0, 10);
}
// Older public editions could redact a qualifier and leave an empty object.
// Its meaning is unknown, so it cannot establish an exact calendar day.
function uncertainDay(f) {
  return (
    f.qualifiers?.P1480?.length ||
    (f.qualifiers && !Object.keys(f.qualifiers).length)
  );
}
// A second source must explicitly give the matching Gregorian day.
// Never choose between competing days or infer the calendar of an archive.
function matchingDays(facts, kind) {
  let julian, gregorian;
  for (const f of facts) {
    if (f.kind !== kind || f.rank === "deprecated") continue;
    if (
      !f.date ||
      f.time?.precision !== 11 ||
      f.time.before ||
      f.time.after ||
      uncertainDay(f)
    )
      return;
    if (f.time.calendarmodel?.endsWith("/Q1985786")) {
      if (julian && julian !== f.date) return;
      julian = f.date;
    } else if (f.time.calendarmodel?.endsWith("/Q1985727")) {
      if (gregorian && gregorian !== f.date) return;
      gregorian = f.date;
    } else return;
  }
  if (julian && gregorian && julianToGregorian(julian) === gregorian)
    return { [kind]: gregorian, [kind + "Julian"]: julian };
}
// A period is a display hint only. Never feed an arbitrary representative
// year to chronological checks, the map or the sibling sort.
export function sharedPeriod(facts, kind) {
  let period;
  for (const f of facts) {
    if (f.kind !== kind || f.rank === "deprecated") continue;
    const precision = f.time?.precision;
    if (
      ![6, 7, 8].includes(precision) ||
      f.time.before ||
      f.time.after ||
      uncertainDay(f) ||
      !/^-?\d{1,7}$/.test(f.date)
    )
      return;
    const y = Number(f.date);
    if (!y) return;
    const n = Math.abs(y);
    const span = 10 ** (9 - precision);
    const unit = Math.ceil(n / span);
    const low =
      precision === 8 ? Math.floor(n / 10) * 10 : (unit - 1) * span + 1;
    const high = low + span - 1;
    const era = y < 0 ? " av. J.-C." : low < 1000 ? " ap. J.-C." : "";
    const label =
      (precision === 8
        ? "Années " + Math.floor(n / 10) * 10
        : unit +
          (unit === 1 ? "er" : "e") +
          (precision === 7 ? " siècle" : " millénaire")) + era;
    if (period && period.label !== label) return;
    period = {
      label,
      start: y < 0 ? -high : Math.max(1, low),
      end: y < 0 ? -Math.max(1, low) : high,
    };
  }
  return period;
}
export function dateNotes(facts, person) {
  const result = {};
  for (const k of ["birth", "death"]) {
    if (!person[k]) {
      Object.assign(result, matchingDays(facts, k));
      const period = sharedPeriod(facts, k);
      if (period) result[k + "Period"] = period.label;
      continue;
    }
    const matches = facts.filter(
      (f) =>
        f.kind === k &&
        f.date === person[k] &&
        f.rank !== "deprecated" &&
        f.time?.precision >= 9,
    );
    if (
      matches.length &&
      matches.every(
        (f) =>
          f.time.precision === 11 &&
          f.time.calendarmodel?.endsWith("/Q1985786") &&
          !f.time.before &&
          !f.time.after &&
          !uncertainDay(f),
      )
    ) {
      const converted = julianToGregorian(person[k]);
      if (converted) result[k + "Gregorian"] = converted;
    }
    if (matches.length && matches.every(dateNote))
      result[k + "Note"] = dateNote(matches[0]);
  }
  return result;
}
// Only rows with periods, uncertain or Julian dates need to stay resident. Use published changes
// to refresh individual entries rather than reading all statements per frame.
export function dateIndex(db) {
  const notes = new Map();
  let version;
  const filter =
    "(birth is null or death is null or instr(facts,'Q5727902') or instr(facts,'Q18122778') or instr(facts,'Q56644435') or instr(facts,'Q1985786'))";
  const first = db.prepare(
    "select id,birth,death,facts from people where " + filter,
  );
  const updates = db.prepare("select distinct id from changes where seq>?");
  const one = db.prepare(
    "select id,birth,death,facts from people where id=? and " + filter,
  );
  function add(p) {
    const flags = dateNotes(JSON.parse(p.facts), p);
    if (Object.keys(flags).length)
      notes.set(p.id, { flags, birth: p.birth, death: p.death });
  }
  return {
    refresh(rev) {
      if (version === rev) return;
      if (version === undefined || rev < version) {
        notes.clear();
        for (const p of first.iterate()) add(p);
      } else
        for (const { id } of updates.iterate(version)) {
          notes.delete(id);
          const p = one.get(id);
          if (p) add(p);
        }
      version = rev;
    },
    apply(row) {
      const saved = notes.get(row?.id);
      if (!saved) return row;
      const { flags } = saved;
      if (row.kind === "birthPlace" || row.kind === "deathPlace") {
        const key = row.kind === "birthPlace" ? "birth" : "death";
        if (!row.date && flags[key]) row.date = flags[key];
        const note =
          row.kind === "birthPlace" ? flags.birthNote : flags.deathNote;
        if (
          note &&
          row.date === saved[row.kind === "birthPlace" ? "birth" : "death"]
        )
          row.dateNote = note;
        if (row.date === saved[key] && flags[key + "Gregorian"])
          row.gregorian = flags[key + "Gregorian"];
      } else if ("birth" in row || "death" in row) Object.assign(row, flags);
      return row;
    },
  };
}
export function comparisonLabel(field, ref, date, archive = "GND") {
  const status = !ref
    ? "à comparer"
    : ref === date
      ? "concordance"
      : ref.startsWith(date + "-") || date.startsWith(ref + "-")
        ? "compatible"
        : "divergence";
  return (
    archive +
    " · " +
    (field === "birth" ? "naissance" : "décès") +
    " · " +
    status
  );
}
const isAuthority = (s) =>
  s?.startsWith("https://lobid.org/gnd/") ||
  s?.startsWith("https://data.bnf.fr/ark:/12148/cb");
export function normalizeComparisons(facts, row) {
  let changed = 0;
  for (const f of facts) {
    if (
      f.kind !== "archive" ||
      !f.date ||
      f.value !== f.date ||
      !isAuthority(f.source)
    )
      continue;
    const match =
      /^(?:GND|BnF) · (naissance|décès) · (?:à comparer|compatible|concordance|divergence)$/.exec(
        f.label,
      );
    if (!match) continue;
    const key = match[1] === "naissance" ? "birth" : "death";
    const label = comparisonLabel(
      key,
      row[key],
      f.date,
      f.source.includes("data.bnf.fr") ? "BnF" : "GND",
    );
    if (label !== f.label) {
      f.label = label;
      changed++;
    }
  }
  // Keep independent sources, capture dates, and contradictory statements.
  const seen = new Set();
  for (let i = 0; i < facts.length; i++) {
    const f = facts[i];
    if (f.kind !== "archive" || !isAuthority(f.source)) continue;
    const key = JSON.stringify(f);
    if (seen.has(key)) {
      facts.splice(i--, 1);
      changed++;
    } else seen.add(key);
  }
  return changed;
}

// Derived presentation only. GND and BnF do not guarantee a calendar here.
export function calendarReview(facts, person) {
  for (const f of facts) {
    if (
      f.kind !== "archive" ||
      !isAuthority(f.source) ||
      f.rank === "deprecated" ||
      !f.date ||
      f.time?.calendarmodel
    )
      continue;
    for (const [key, label] of [
      ["birth", "naissance"],
      ["death", "décès"],
    ]) {
      if (
        (f.date === person[key + "Gregorian"] ||
          f.date === person[key + "Julian"]) &&
        f.label?.endsWith(" · " + label + " · divergence")
      ) {
        f.label = f.label.replace(/divergence$/, "calendrier à vérifier");
      }
    }
  }
}
