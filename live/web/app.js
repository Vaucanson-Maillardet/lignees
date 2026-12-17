"use strict";
const $ = (q) => document.querySelector(q);
const stage = $("#stage"),
  workspace = $("#workspace"),
  detail = $("#detail"),
  dialog = $("dialog");
// Traits de parenté de l’arbre, dans la palette du site.
globalThis.kinLineColor = "#a58d95";
const strokes = {
  network: "M5 18L12 5 19 18ZM12 5V18",
  locate:
    "M12 2v3M12 19v3M2 12h3M19 12h3M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16M12 8a2 2 0 1 1 0 4 2 2 0 0 1 0-4M8 16q4-6 8 0",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  religion:
    "M12 2c0 3-3 4-3 6a3 3 0 0 0 6 0c0-2-1-4-3-6ZM8 21v-8h8v8M5 21h14M5 5l1 1m12 0 1-1",
  compare:
    "M5 10a3 3 0 1 0 0-6 3 3 0 1 0 0 6M19 10a3 3 0 1 0 0-6 3 3 0 1 0 0 6M1 19v-2a4 4 0 0 1 8 0v2m6 0v-2a4 4 0 0 1 8 0v2M10 8h4",
  catalog: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  tree: "M12 8v4M5 16v-4h14v4M8 3h8v5H8zM2 16h6v5H2zM16 16h6v5h-6z",
  circle:
    "M12 2a10 10 0 1 1-10 10A10 10 0 0 1 12 2M12 6a6 6 0 1 1-6 6A6 6 0 0 1 12 6M12 10a2 2 0 1 1-2 2A2 2 0 0 1 12 10",
  time: "M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9M12 7v5l4 2",
  map: "M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15",
  find: "M10 3a7 7 0 1 1-7 7 7 7 0 0 1 7-7M15 15l6 6",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  reset:
    "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 9a3 3 0 1 1-3 3 3 3 0 0 1 3-3",
  close: "M5 5l14 14M5 19 19 5",
  next: "M9 5l7 7-7 7",
  agent:
    "M12 3v3M6 6h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM9 11v2M15 11v2M9 16h6",
  spectate: "M2 12Q12 -3 22 12Q12 27 2 12ZM12 9a3 3 0 1 1-3 3 3 3 0 0 1 3-3",
  out: "M11 5H4v15h15v-7M10 14 21 3M14 3h7v7",
  birth:
    "M3 10h18v1a7 6 0 0 1-7 6h-4a7 6 0 0 1-7-6zM3 10V4a6 6 0 0 1 6 6M8 17l-2 3m10-3 2 3M2 19q10 5 20 0",
  death: "M5 18V9a7 7 0 0 1 14 0v9M3 18h18v3H3zM9 10h6M12 7v7",
  pin: "M12 22S4 14 4 10a8 8 0 0 1 16 0c0 4-8 12-8 12M12 7a3 3 0 1 1-3 3 3 3 0 0 1 3-3",
  given:
    "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M9 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4M5.5 16q3.5-4 7 0M15 10h3M15 14h3",
  birthName: "M4 4h7l9 9-7 7-9-9zM8.5 7a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3",
  alias:
    "M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M8 11.5h8",
  title: "M3 18h18M4 18 3 8l5 4 4-7 4 7 5-4-1 10",
  country: "M5 21V4M5 5c4-2.5 7 2.5 12 0v8c-5 2.5-8-2.5-12 0",
  language:
    "M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18",
  baptism:
    "M12 3c3.5 4.3 5.5 7.3 5.5 10.2a5.5 5.5 0 0 1-11 0C6.5 10.3 8.5 7.3 12 3M9.5 14a2.6 2.6 0 0 0 2.5 2.5",
  spouse: "M12 7a7 7 0 1 1-7 7 7 7 0 0 1 7-7M8.5 5 12 2l3.5 3L12 7z",
  divorce: "M8 5.5a8 8 0 0 0 0 14M16 5.5a8 8 0 0 1 0 14M13.5 3 11 12h3l-2.5 9",
  cause: "M3 12h4l2-5 3.5 10 2.5-5h6",
  education: "M2 9l10-5 10 5-10 5zM6 11.5V16q6 4.8 12 0v-4.5M22 9v5",
  occupation:
    "M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 13h18",
  office:
    "M12 4a5 5 0 1 1-5 5 5 5 0 0 1 5-5M9 13.5 7.5 21l4.5-2.5 4.5 2.5-1.5-7.5",
  workPlace:
    "M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M14 10h5a1 1 0 0 1 1 1v10M2 21h20M7.5 8h3M7.5 12h3M7.5 16h3",
  gnd: "M4 4h16v5H4zM5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4",
  commons:
    "M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1M12 9.5a3.5 3.5 0 1 1-3.5 3.5 3.5 3.5 0 0 1 3.5-3.5",
};
strokes.archive = strokes.gnd;
strokes.burial = strokes.pin;
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (key, w = 18) =>
  '<svg aria-hidden="true" width="' +
  w +
  '" height="' +
  w +
  '" viewBox="0 0 24 24"><path d="' +
  strokes[key] +
  '"/></svg>';
for (const el of document.querySelectorAll(
  "nav button,#find,#spectate,.zoom button",
))
  el.innerHTML = icon(el.dataset.tab || el.id) + el.textContent;
const format = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const year = (d) => String(d || "").match(/^[+-]?\d+/)?.[0] || "";
function euro(value) {
  const match = /^([+-]?)(\d{1,7})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(
    value || "",
  );
  if (!match) return value;
  const [, sign, digits, month, day] = match;
  const n = Number(digits);
  if (!n) return "Année à préciser";
  const suffix = sign === "-" ? " av. J.-C." : n < 1000 ? " ap. J.-C." : "";
  return (
    [day, month, String(n)].filter((v) => v && v !== "00").join("/") + suffix
  );
}
function qualifiedDate(value, note) {
  if (!value) return "";
  return (note ? note + " " : "") + euro(value);
}
function life(p) {
  const birth = qualifiedDate(year(p.birth), p.birthNote) || p.birthPeriod;
  const death = qualifiedDate(year(p.death), p.deathNote) || p.deathPeriod;
  if (birth && death) {
    if (p.birthPeriod && p.deathPeriod && birth === death) return birth;
    return birth + " – " + death;
  }
  if (birth) return "° " + birth;
  if (death) return "† " + death;
  if (p.suggestedName) return "Nom à confirmer";
  // Sans date connue, la fiche ne montre rien plutôt qu’une mention d’attente.
  return "";
}
const named = (p) => [p.name, life(p)].filter(Boolean).join(" · ");
function cardYears(p) {
  const compact = life(p)
    .replace(/(?:Vers|Date présumée|Probablement) /g, "≈")
    .replaceAll(" siècle", " s.")
    .replaceAll(" millénaire", " mill.")
    .replaceAll("Années ", "Ann. ");
  return compact.replace(
    / (av\. J\.-C\.|ap\. J\.-C\.) – ((?:≈|Ann\. )?\d+(?:(?:er|e) (?:s|mill)\.)?) \1$/,
    " – $2 $1",
  );
}
let catalog = [],
  freeOnly = false;
function panel(open) {
  detail.hidden = !open;
  $("main").classList.toggle("wide", !open);
  $("#reopen").hidden = open;
}
$("#reopen").onclick = () => panel(true);
const lifecycle = new AbortController();
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && !dialog.open) panel(false);
  },
  { signal: lifecycle.signal },
);
const initials = (p) =>
  esc(
    p.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => Array.from(s)[0])
      .join("")
      .toUpperCase(),
  );
const portrait = (p) => '<span class="initials">' + initials(p) + "</span>";
const shorten = (s, n) =>
  s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
const source = (url, label = "") =>
  /^https?:\/\//i.test(url || "")
    ? '<a class="source" href="' +
      esc(url) +
      '" target="_blank" rel="noopener noreferrer" aria-label="' +
      esc(label || "Consulter la source") +
      '" title="' +
      esc(label || "Consulter la source") +
      '">' +
      esc(label) +
      icon("out", 15) +
      "</a>"
    : "";
let vault, familyPeople = [], familyLinks = [], familyOpen = false;
const familyId = i => "fam-" + i;
const familyMember = id => familyPeople.find(p => p.id === id);
function installFamily(rows) {
  familyOpen = !!rows;
  familyPeople = Array.from({ length: vault.count }, (_, i) => {
    const row = rows?.[i];
    return {
      id: familyId(i),
      name: row?.name || "Fiche privée",
      familyRole: row?.role,
      suggestedName: !!row?.suggestedName,
      reportedDeath: !!row?.reportedDeath,
      masked: !row,
      birth: row?.birth,
      death: row?.death,
      description: row ? [row.label, row.note].filter(Boolean).join(" · ") : "Identité protégée",
      familyLabel: row?.label,
      familyNote: row?.note,
      research: row?.research,
      proposals: row?.proposals || [],
      testimonies: row?.testimonies || [],
      tasks: row?.tasks || [],
      addedAt: row?.addedAt,
      facts: [...(row?.place
        ? [
            {
              kind: "birthPlace",
              value: row.place,
              label: "Lieu de naissance",
            },
          ]
        : []), ...(row?.birth?[{kind:"birth",value:row.birth,date:row.birth,label:"Naissance"}]:[]),
        ...(row?.death?[{kind:"death",value:row.death,date:row.death,label:"Décès"}]:[]),
        ...(row?.deathPlace?[{kind:"deathPlace",value:row.deathPlace,label:"Lieu de décès"}]:[]),
        ...["given","family","maiden","office","occupation"].filter(kind=>row?.[kind]).map(kind=>({kind,value:row[kind]}))],
    };
  });
  familyLinks = vault.links.map(([a, b, k]) => ({
    from: familyId(a),
    to: familyId(b),
    role: k===0 ? rows?.[a]?.role : undefined,
    familyProof: rows ? rows[b].proofByPerson?.[a] || "Témoignage familial" : undefined,
    kind: k===0 && rows?.[b]?.adoptiveFrom?.includes(a) ? "adoptive" :
      ["parent", "sibling", "partner", "spouse", "twin", "grandparent"][k],
    ...(rows?.[b]?.proposals?.some(x=>x.type==="link" && x.from===a && x.kind===["parent","sibling","partner","spouse","twin"][k])
      ? {warning:"Proposé par un agent · à vérifier"} : {}),
  }));
  rows?.forEach((row,b)=>{
    for (const a of new Set(row.godfathers || [])) {
      if (!Number.isInteger(a) || !rows[a] || a === b) continue;
      familyLinks.push({
        from: familyId(a), to: familyId(b), kind: "godfather",
        familyProof: row.proofByPerson?.[a] || "Parrainage indiqué par la famille.",
      });
    }
    for (const a of row.cousins || []) {
      if(rows[a] && a!==b)familyLinks.push({from:familyId(a),to:familyId(b),kind:"cousin",familyProof:"Cousinage indiqué par la famille. Ascendance commune à établir."});
    }
    for (const a of row.divorcedFrom || []) {
      if(rows[a] && a!==b)familyLinks.push({from:familyId(a),to:familyId(b),kind:"divorce",familyProof:"Divorce indiqué par la famille. Date non précisée."});
    }
    for (const {from:a,kind,reason} of row.deductions || []) {
      if (!rows[a] || a===b || !["parent","sibling","spouse"].includes(kind)) continue;
      if(familyLinks.some(l=>l.kind===kind && l.from===familyId(a) && l.to===familyId(b)))continue;
      familyLinks.push({from:familyId(a),to:familyId(b),kind,
        role:kind==="parent"?rows[a].role:undefined,
        inferred:true, familyProof:reason,warning:"Lien déduit · à confirmer"});
    }
  });
}
function familyEvents(view, id) {
  if (view !== "history") return [];
  return familyPeople
    .filter((p) => !id || p.id === id)
    .flatMap((p) => ["birth","death"].filter(k=>p[k]).map(k=>({
      id: p.id,
      name: p.name,
      date: p[k],
      kind: k+"Place",
      label: p.facts.find(f=>f.kind===k+"Place")?.value||"",
    })))
    .sort(dated);
}
function familyProfile(p) {
  return {
    ...p,
    links: familyLinks
      .filter((e) => e.from === p.id || e.to === p.id)
      .map((e) => ({
        ...e,
        other: familyMember(e.from === p.id ? e.to : e.from),
      })),
  };
}
function familyPath(a, b) {
  if (!familyMember(a) || !familyMember(b)) return { people: [], links: [] };
  // A reported cousinship is a useful fallback, but hides the actual generations.
  const adjacent = new Map(familyPeople.map(p => [p.id, []]));
  for (const edge of familyLinks) {
    adjacent.get(edge.from).push([edge.to, edge]);
    adjacent.get(edge.to).push([edge.from, edge]);
  }
  const kin = new Set(["parent", "adoptive", "sibling", "twin", "grandparent"]);
  const direct = adjacent.get(a).find(([id]) => id === b)?.[1];
  if (direct && direct.kind !== "cousin")
    return {people:[familyMember(a), familyMember(b)], links:[direct]};
  for (const mode of ["documented", "possible", "family", "any"]) {
    // Ascend, cross a sibship, then descend. A shared child does not prove common ancestry.
    const lineage = mode === "documented" || mode === "possible";
    if (!lineage && direct) return {people:[familyMember(a), familyMember(b)], links:[direct]};
    const queue = [{id:a,phase:0}], seen = new Set([a + "/0"]);
    for (const step of queue) {
      const {id,phase} = step;
      if (id === b) {
        const people = [], links = [];
        for (let item = step; item; item = item.previous) {
          people.push(familyMember(item.id));
          if (item.edge) links.push(item.edge);
        }
        return { people: people.reverse(), links: links.reverse() };
      }
      for (const [next, edge] of adjacent.get(id)) {
        if (mode === "documented" && edge.inferred) continue;
        if (mode === "family" && ["cousin","godfather"].includes(edge.kind)) continue;
        let nextPhase = 0;
        if (lineage) {
          if (!kin.has(edge.kind)) continue;
          nextPhase = ["sibling","twin"].includes(edge.kind) ? 1 : edge.from === id ? 2 : 0;
          if (nextPhase < phase) continue;
        } else if (step.edge && isParent(step.edge) && step.edge.to === id && isParent(edge) && edge.to === id) {
          continue;
        }
        const key = next + "/" + nextPhase;
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({id:next,phase:nextPhase,previous:step,edge});
      }
    }
  }
  return { people: [], links: [] };
}
function familyTour() {
  $('[data-tab="tree"]').click();
  panel(true);
  follow(true);
  select(familyPeople[0].id, true);
}
function familyPosition(id) {
  if (!$("#myFamily")) return;
  if(stats) renderStats(stats,id);
  const i = familyPeople.findIndex((p) => p.id === id);
  $("#myFamily").textContent =
    i < 0
      ? "Ma famille"
      : "Ma famille · " + (i + 1) + "/" + familyPeople.length;
}
let account = {},
  accountChannel;
async function accountCall(action, body) {
  const res = await fetch("/api/account/" + action, {
    cache: "no-store",
    headers: {"X-Lignees-Reader":"1"},
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Error(data?.error || "Service indisponible.");
  return data;
}
function restartAccount() {
  document.body.style.visibility = "hidden";
  accountChannel?.postMessage("refresh");
  location.reload();
}

// Access screen · split layout inspired by the MENA Oceans account page.
const ACCESS_LEAD = {
  login: "Retrouvez votre arbre privé, vos fiches et vos sources sur ce poste.",
  register: "Un compte permet de demander un rattachement à l’arbre familial.",
  setup: "Choisissez le mot de passe qui ouvrira l’édition de votre arbre.",
  recover: "Votre clé propriétaire permet de définir un nouveau mot de passe.",
};
function accessScreen(mode, title, formHtml) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = "";
  $("#accessScreen")?.remove();
  const screen = document.createElement("div");
  screen.id = "accessScreen";
  screen.setAttribute("role", "dialog");
  screen.setAttribute("aria-modal", "true");
  screen.setAttribute("aria-labelledby", "accessTitle");
  screen.innerHTML =
    '<aside class="accessPoster" aria-hidden="true">' +
    '<svg viewBox="0 0 400 520" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">' +
    '<path d="M40 460H120M120 460V380M120 380H220M120 380V300M220 380V300M120 300H60M120 300H170M220 300H270M220 300V220M270 300H340M220 220H150M220 220H300M150 220V140M300 220V140M150 140H90M150 140H200M300 140H250M300 140H360"/>' +
    "</g><g fill=\"currentColor\">" +
    [[120,460],[120,380],[220,380],[120,300],[220,300],[60,300],[170,300],[270,300],[340,300],[220,220],[150,220],[300,220],[150,140],[300,140],[90,140],[200,140],[250,140],[360,140]]
      .map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="5"/>').join("") +
    "</g></svg>" +
    '<p class="accessBrand">Lignées</p>' +
    '<p class="accessCaption">Votre arbre,<span>vos preuves, sur votre ordinateur.</span></p></aside>' +
    '<section class="accessEntry"><button type="button" class="accessBack" data-close>' +
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>Revenir à l’atlas</button>' +
    '<div class="accessBody"><h1 id="accessTitle" tabindex="-1">' + esc(title) + "</h1><p>" + esc(ACCESS_LEAD[mode]) + "</p>" +
    formHtml +
    '</div><p class="accessLegal">Les mots de passe sont dérivés sur ce poste. Aucune donnée familiale ne quitte votre ordinateur.</p></section>';
  document.body.append(screen);
  document.documentElement.classList.add("accessOpen");
  const close = () => {
    screen.remove();
    document.documentElement.classList.remove("accessOpen");
    $("#accessFamily")?.focus();
  };
  screen.querySelector("[data-close]").onclick = close;
  screen.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  // Show and hide each password separately; paste and managers stay allowed.
  screen.querySelectorAll('input[type="password"]').forEach((input) => {
    const wrap = document.createElement("span");
    wrap.className = "secret";
    input.replaceWith(wrap);
    const eye = document.createElement("button");
    eye.type = "button";
    eye.className = "eye";
    eye.setAttribute("aria-label", "Afficher le mot de passe");
    eye.setAttribute("aria-pressed", "false");
    eye.innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
    eye.onclick = () => {
      const shown = input.type === "text";
      input.type = shown ? "password" : "text";
      eye.setAttribute("aria-pressed", String(!shown));
      eye.setAttribute("aria-label", shown ? "Afficher le mot de passe" : "Masquer le mot de passe");
    };
    wrap.append(input, eye);
  });
  const pass = screen.querySelector("#pass"), confirm = screen.querySelector("#confirmPass");
  if (pass && confirm) {
    const rules = document.createElement("ul");
    rules.className = "rules";
    rules.setAttribute("aria-live", "polite");
    confirm.closest("label").after(rules);
    const tick = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
      cross = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
    const check = () => {
      const items = [
        [pass.value.trim().length >= 12, "12 caractères au moins"],
        [pass.value.length <= 256, "256 caractères au plus"],
        [!!pass.value && pass.value === confirm.value, "Confirmation identique"],
      ];
      rules.innerHTML = items
        .map(([ok, t]) => '<li class="' + (ok ? "ok" : "") + '">' + (ok ? tick : cross) + "<span>" + t + "<span class=\"sr\">" + (ok ? " · respecté" : " · à compléter") + "</span></span></li>")
        .join("");
    };
    pass.addEventListener("input", check);
    confirm.addEventListener("input", check);
    check();
  }
  screen.querySelector("#accessTitle").focus();
}
async function accountPanel(mode = account.name ? "home" : "login") {
  const owner = account.owner;
  const btn = (action, title) =>
    '<button type="button" data-action="' + action + '">' + title + "</button>";
  const google = account.google
    ? btn(
        "google",
        '<svg class="googleMark" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285f4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34a853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#fbbc05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z"/><path fill="#ea4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"/></svg>' +
          (owner ? "Associer mon compte Google" : "Continuer avec Google"),
      )
    : "<small>Connexion Google non configurée sur ce serveur.</small>";
  const password = (id, label) =>
    "<label>" +
    label +
    '<input id="' +
    id +
    '" type="password" minlength="12" maxlength="256" autocomplete="' +
    (mode === "login" || id === "current" ? "current" : "new") +
    '-password" required></label>';
  const titles = {
    home: "Mon compte",
    login: "Connexion",
    register: "Créer un compte",
    setup: "Activer mon compte propriétaire",
    recover: "Récupération du propriétaire",
    password: "Changer mon mot de passe",
    submit: "Demander un rattachement",
    claims: owner ? "Demandes de rattachement" : "Mes demandes",
  };
  let content = "";
  if (mode === "home") {
    content =
      "<p>" +
      esc(account.name) +
      " · " +
      (owner ? "Propriétaire" : "Compte personnel") +
      "</p>" +
      btn("claims", titles.claims) +
      (owner ? "" : btn("submit", titles.submit)) +
      (owner || !account.external ? btn("password", titles.password) : "") +
      (owner
        ? account.external
          ? btn("unlink", "Dissocier Google")
          : google
        : "") +
      btn("logout", "Déconnexion");
  } else if (mode === "claims") {
    content = '<div id="requests">Chargement…</div>' + btn("home", "Retour");
  } else if (mode === "submit") {
    content =
      '<p>Arbre familial privé · Seul le propriétaire examine votre demande. Une validation ne dévoile aucune autre identité.</p><label>Votre identité, le lien et sa source<textarea id="proofText" required minlength="10" maxlength="3000" rows="4"></textarea></label><label>Justificatif facultatif · PDF, JPEG ou PNG, 2 Mo maximum<input type="file" id="proofFile" accept="image/png,image/jpeg,application/pdf"></label><small>Masquez les informations inutiles et les données de tiers. Le justificatif sera retiré après décision ou retrait.</small><button>Envoyer au propriétaire</button>' +
      btn("home", "Retour");
  } else {
    const own = ["setup", "recover"].includes(mode);
    content =
      (mode === "password"
        ? password("current", "Mot de passe actuel")
        : own
          ? '<p>Identifiant réservé · <b>victor</b></p><label>Clé dans Documents / Lignees-personnel / Acces-Lignees.cle<input type="file" accept=".cle" required id="keyFile"></label>'
          : '<label>Identifiant<input id="accountName" required autocomplete="username" minlength="3" maxlength="48" pattern="[A-Za-z0-9._\\-]+"></label>') +
      password(
        "pass",
        mode === "login"
          ? "Mot de passe"
          : "Nouveau mot de passe · 12 caractères minimum",
      ) +
      (mode === "login"
        ? ""
        : password("confirmPass", "Confirmer le mot de passe")) +
      "<button>" +
      (mode === "login" ? "Se connecter" : titles[mode]) +
      "</button>" +
      (mode === "login"
        ? google +
          btn("register", titles.register) +
          btn(
            account.setup ? "setup" : "recover",
            account.setup ? titles.setup : titles.recover,
          )
        : btn(account.name ? "home" : "login", "Retour"));
  }
  const formHtml =
    '<form class="accountForm">' + content + '<output role="alert"></output></form>';
  if (["login", "register", "setup", "recover"].includes(mode))
    accessScreen(mode, titles[mode], formHtml);
  else {
    $("#accessScreen")?.remove();
    document.documentElement.classList.remove("accessOpen");
    modal(titles[mode], formHtml);
  }
  const form = $(".accountForm"),
    error = form.querySelector("output");
  let working = false;
  async function run(fn) {
    if (working) return;
    working = true;
    error.textContent = "";
    try {
      await fn();
    } catch (e) {
      error.textContent = e.message;
    } finally {
      working = false;
    }
  }
  form.onclick = (e) => {
    const a = e.target.closest("[data-action]")?.dataset.action;
    if (!a) return;
    run(async () => {
      if (["logout", "unlink", "withdraw"].includes(a)) {
        await accountCall(a, {});
        return a === "withdraw" ? accountPanel("claims") : restartAccount();
      }
      if (a === "google") {
        location.assign((await accountCall(a, { link: owner })).url);
        return;
      }
      await accountPanel(a);
    });
  };
  const encode = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(Error("Fichier illisible."));
      reader.readAsDataURL(blob);
    });
  form.onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      if (mode === "submit") {
        const file = $("#proofFile").files[0];
        if (file?.size > 2000000) throw Error("Fichier trop volumineux.");
        await accountCall("submit", {
          text: $("#proofText").value,
          attachment: file ? await encode(file) : "",
        });
        return accountPanel("claims");
      }
      const pass = $("#pass").value;
      if ($("#confirmPass") && $("#confirmPass").value !== pass)
        throw Error("Les mots de passe diffèrent.");
      const key = $("#keyFile")?.files[0];
      if (key && key.size !== 32) throw Error("Clé incorrecte.");
      await accountCall(mode === "setup" ? "register" : mode, {
        name: $("#accountName")?.value || "victor",
        current: $("#current")?.value,
        password: pass,
        key: key ? (await encode(key)).split(",")[1] : undefined,
      });
      if (mode === "setup") history.replaceState(null, "", "/#famille");
      restartAccount();
    });
  };
  if (mode !== "claims") return;
  const requests = $("#requests");
  try {
    const list = await accountCall("list", {});
    requests.textContent = list.length ? "" : "Aucune demande.";
    for (const c of list) {
      const item = document.createElement("section");
      requests.append(item);
      const status = {
        pending: "À examiner",
        approved: "Acceptée",
        rejected: "Refusée",
        revoked: "Rattachement retiré",
      }[c.state];
      item.textContent =
        c.name +
        " · " +
        new Date(c.created).toLocaleDateString("fr") +
        " · " +
        status;
      function action(label, fn) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        b.onclick = () => run(fn);
        item.append(b);
        return b;
      }
      const review = async (state, person) => {
        await accountCall("review", { id: c.id, state, person });
        await accountPanel("claims");
      };
      if (c.state === "approved" && owner) {
        item.append(" · " + familyPeople[c.person].name);
        action("Révoquer", () => review("revoked"));
      }
      if (c.state !== "pending") continue;
      if (!owner) {
        item.insertAdjacentHTML(
          "beforeend",
          btn("withdraw", "Retirer ma demande"),
        );
        continue;
      }
      const inspect = action("Examiner", async () => {
        const proof = await accountCall("proof", { id: c.id });
        inspect.remove();
        const text = document.createElement("p");
        text.textContent = proof.text;
        item.append(text);
        if (proof.attachment) {
          const a = document.createElement("a");
          a.textContent = "Télécharger la pièce";
          a.download =
            "justificatif." +
            {
              "application/pdf": "pdf",
              "image/jpeg": "jpg",
              "image/png": "png",
            }[proof.attachment.slice(5, proof.attachment.indexOf(";"))];
          a.href = proof.attachment;
          item.append(a);
        }
        const pick = document.createElement("select");
        pick.add(new Option("Sélectionner la fiche", ""));
        familyPeople
          .slice(1)
          .forEach((p, i) =>
            pick.add(
              new Option(p.name + " · " + p.description.split(" · ")[0], i + 1),
            ),
          );
        item.append(pick);
        action("Accepter", () => review("approved", Number(pick.value)));
        action("Refuser", () => review("rejected"));
      });
    }
  } catch (e) {
    error.textContent = e.message;
  }
}

// Owner review · agents propose, the owner only confirms or dismisses.
const ownerIndex = (id) => Number(String(id).slice(4));
const REVIEW_FIELDS = {
  name: "Nom affiché", given: "Prénoms", family: "Nom de famille",
  maiden: "Nom de naissance", birth: "Naissance", place: "Lieu de naissance",
  death: "Décès", deathPlace: "Lieu de décès", occupation: "Profession",
  role: "Rôle de parent", label: "Place dans la famille", note: "Note",
};
const REVIEW_KINDS = {
  parent: "Parent de cette fiche", sibling: "Frère ou sœur",
  partner: "Union", spouse: "Mariage", twin: "Jumeau ou jumelle",
};
function reviewTitle(x) {
  if (x.type === "person") return "Nouvelle fiche";
  if (x.type === "source") return "Source · " + x.title;
  if (x.type === "link") {
    const other = familyPeople[x.from];
    return (REVIEW_KINDS[x.kind] || "Lien") + (other ? " · " + other.name : "");
  }
  const label = REVIEW_FIELDS[x.field] || x.field;
  return label + " · " + (x.value === undefined ? "effacer" : x.value);
}
const LEVEL_NAMES = {
  primaire: "Source primaire", secondaire: "Source secondaire",
  indice: "Indice", "témoignage": "Témoignage",
};
const sourceBadge = (level) =>
  '<span class="sourceLevel" data-level="' + esc(level) + '">' +
  esc(LEVEL_NAMES[level] || level) + "</span>";
function testimonyTitle(t) {
  if (t.target.type === "person") return "Fiche déclarée";
  if (t.target.type === "source") return "Source · " + t.title;
  if (t.target.type === "link") {
    const other = familyPeople[t.target.from];
    return (REVIEW_KINDS[t.target.kind] || "Lien") + (other ? " · " + other.name : "");
  }
  const label = REVIEW_FIELDS[t.target.field] || t.target.field;
  return label + " · " + (t.value === undefined ? "effacé" : t.value);
}
// Personal testimonies: written at once, a document is still to be found.
function testimonyPanel(p) {
  if (!p.testimonies?.length) return "";
  return (
    '<section class="testimonies" aria-labelledby="testimonyTitle"><h3 id="testimonyTitle">Témoignages</h3>' +
    p.testimonies.map((t) => {
      const who = "Témoignage de " + t.source.declarant;
      const badge = !t.document
        ? '<span class="testimonyBadge">' + esc(who) + " · pièce à trouver</span>"
        : sourceBadge(t.document.level) +
          (t.document.confirmed ? "" : '<span class="testimonyPending">à vérifier</span>');
      return (
        '<article class="testimonyItem"><p class="testimonyWhat">' + esc(testimonyTitle(t)) + "</p>" +
        '<p class="testimonyBadges">' + badge + "</p>" +
        '<p class="testimonyMeta">' +
        (t.document ? esc(t.document.label) + " · " + esc(who) : "Déclaré le " + esc(t.source.date) + " · une recherche est ouverte") +
        "</p></article>"
      );
    }).join("") +
    "</section>"
  );
}
function reviewPanel(p) {
  if (!account.owner || !p.proposals?.length) return "";
  return (
    '<section class="review" aria-labelledby="reviewTitle"><h3 id="reviewTitle">À vérifier · ' +
    p.proposals.length + " proposition" + (p.proposals.length > 1 ? "s" : "") +
    " d’agent</h3>" +
    p.proposals.map((x) =>
      '<article class="reviewItem"><p class="reviewWhat">' + esc(reviewTitle(x)) + "</p>" +
      '<p class="reviewSource">' + sourceBadge(x.source.level) + esc(x.source.label) +
      (x.source.url ? ' · <a href="' + esc(x.source.url) + '" target="_blank" rel="noopener noreferrer">document</a>' : "") +
      "</p>" + (x.source.passage ? "<blockquote>" + esc(x.source.passage) + "</blockquote>" : "") +
      '<p class="reviewMeta">Proposé par ' + esc(x.agent) +
      (x.supports ? " · appuie un témoignage" : "") + "</p>" +
      '<div class="reviewButtons"><button type="button" class="reviewReject" data-verdict="reject" data-id="' + p.id + '" data-proposal="' + esc(x.id) + '">Écarter</button>' +
      '<button type="button" class="reviewConfirm" data-verdict="confirm" data-id="' + p.id + '" data-proposal="' + esc(x.id) + '">Confirmer</button></div></article>'
    ).join("") +
    "</section>"
  );
}
async function ownerVerdict(button) {
  const item = button.closest(".reviewItem");
  item.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    const state = await accountCall("family");
    await accountCall("verdict", {
      rev: state.rev,
      index: ownerIndex(button.dataset.id),
      proposal: button.dataset.proposal,
      decision: button.dataset.verdict,
    });
    sessionStorage.setItem("lignees-reselect", button.dataset.id);
    location.reload();
  } catch (err) {
    item.querySelectorAll("button").forEach((b) => (b.disabled = false));
    let out = item.querySelector(".reviewError");
    if (!out) {
      out = document.createElement("p");
      out.className = "reviewError";
      out.setAttribute("role", "alert");
      item.append(out);
    }
    out.textContent = err.message;
  }
}
function familyControls() {
  const controls = document.createElement("div");
  controls.className = "familyAccess";
  controls.innerHTML =
    '<button id="myFamily">Ma famille</button><button id="accessFamily"></button>';
  $(".headEnd").append(controls);
  $("#myFamily").onclick = () => {
    familyTour();
  };
  window.addEventListener("hashchange",()=>{
    if(location.hash==="#famille") familyTour();
  },{signal:lifecycle.signal});
  if(account.localPreview){
    $("#myFamily").title="Aperçu local · noms visibles sans connexion sur ce PC";
    $("#accessFamily").title="Aperçu familial local actif";
  }
  $("#accessFamily").textContent = account.name ? "Mon compte" : "Se connecter";
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-verdict]");
    if (b && account.owner) ownerVerdict(b);
  }, { signal: lifecycle.signal });
  $("#accessFamily").onclick = () => accountPanel();
  accountChannel = new BroadcastChannel("lignees-account");
  accountChannel.onmessage = () => location.reload();
  const expiry = account.name
    ? setTimeout(restartAccount, Math.max(0, account.until - Date.now()))
    : null;
  const verify = async () => {
    if (!account.name && !account.localPreview) return;
    try {
      const a = await accountCall("session");
      if (a.name !== account.name || a.owner !== account.owner || a.localPreview !== account.localPreview)
        location.reload();
    } catch {
      if (familyOpen) location.reload();
    }
  };
  const poll = setInterval(verify, 15000);
  // Live family: an agent write changes the encrypted file. Reload it while
  // keeping the selected person, so a spectator sees the tree grow.
  const watchFamily = async () => {
    if (!familyOpen || document.hidden || dialog.open || loading) return;
    const next = await fetch("/api/family", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    // After a reader restart with new code, the hot swap below skips an open
    // family: reload instead, so the page switches to the new version alone.
    const ui = await fetch("/api/ui", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    familyUI ??= ui?.version;
    const changed =
      (next && vault && next.rev !== vault.rev) ||
      (ui?.version && familyUI && ui.version !== familyUI);
    if (!changed) return;
    // A burst of agent writes must not keep resetting the spectator tour:
    // reload at most every 30 seconds, the next poll catches the rest.
    const last = Number(sessionStorage.getItem("lignees-family-reload")) || 0;
    if (Date.now() - last < 30000) return;
    sessionStorage.setItem("lignees-family-reload", String(Date.now()));
    if (selected) sessionStorage.setItem("lignees-reselect", selected);
    sessionStorage.setItem("lignees-spectator", String(spectator));
    location.reload();
  };
  let familyUI;
  const familyPoll = setInterval(watchFamily, 5000);
  lifecycle.signal.addEventListener("abort", () => clearInterval(familyPoll));
  const rateTimer=setInterval(()=>{if(stats && familyMember(selected)) familyRate()},3000);
  window.addEventListener("focus", verify, { signal: lifecycle.signal });
  lifecycle.signal.addEventListener("abort", () => {
    clearInterval(poll);
    clearInterval(rateTimer);
    clearTimeout(expiry);
    accountChannel.close();
  });
  const timer = setInterval(() => {
    if (
      !spectator ||
      document.hidden ||
      (dialog.open && dialog.dataset.passive !== "1") ||
      loading ||
      !familyMember(selected)
    )
      return;
    select(
      familyPeople[
        (familyPeople.findIndex((p) => p.id === selected) + 1) %
          familyPeople.length
      ].id,
      true,
    );
  }, 6500);
  lifecycle.signal.addEventListener("abort", () => clearInterval(timer));
  window.addEventListener(
    "pageshow",
    (e) => {
      if (e.persisted && familyOpen) location.reload();
    },
    { signal: lifecycle.signal },
  );
}
function installHome(id) {
  const controls = document.createElement("div");
  controls.className = "familyAccess";
  controls.innerHTML = '<button id="myFamily">Ma famille</button>';
  $(".headEnd").append(controls);
  const open = () => {
    $('[data-tab="tree"]').click();
    select(id);
  };
  $("#myFamily").onclick = open;
  window.addEventListener("hashchange", () => {
    if (location.hash === "#famille") open();
  }, { signal: lifecycle.signal });
  if (!saved && (location.hash === "#famille" || (!requested && !location.hash))) {
    selected = id;
    zoomToSelection = true;
    panel(true);
  }
}
async function api(name, params = {}) {
  const member=familyMember(params.id);
  if(member && name==="person")return familyProfile(member);
  if(member && ["history","map"].includes(name))return familyEvents(name,member.id);
  if(member && name==="web")return null;
  if(name==="path" && (familyMember(params.a)||familyMember(params.b)))return familyPath(params.a,params.b);
  if(familyOpen && name==="search"){
    const norm=s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
    return (graph?.people||familyPeople).filter(p=>!p.masked&&norm(p.name).includes(norm(params.q))).slice(0,60);
  }
  const res = await fetch("/api/" + name + "?" + new URLSearchParams(params), {
    cache: "no-store",
  });
  if (!res.ok) throw Error("HTTP " + res.status);
  const data=await res.json();
  if(vault && name==="sync"){
    if(data.reset || !data.sameLocks){
      data.people.push(...familyPeople);
      data.links.push(...familyLinks);
    }
    if(data.fullEvents && params.view==="history")data.events.push(...familyEvents("history"));
  }
  if(vault && name==="network" && !params.since){
    data.people.push(...familyPeople);
    data.links.push(...familyLinks.map(e=>({a:e.from,b:e.to,kind:e.kind})));
  }
  return data;
}
function row(p, sub) {
  return (
    '<button class="row" data-id="' +
    esc(p.id) +
    '">' +
    portrait(p) +
    '<span class="info">' +
    esc(p.name) +
    (p.tradition ? '<small class="traditionLabel">⚠ Figure ' + esc(p.tradition) + '</small>' : '') +
    "<small>" +
    esc(sub ?? life(p)) +
    "</small></span>" +
    icon("next", 16) +
    "</button>"
  );
}
const requested = new URLSearchParams(location.search).get("id");
let selected = /^[A-Za-z0-9_-]{1,48}$/.test(requested || "")
    ? requested
    : "Q9682",
  tab = "tree",
  spectator = false,
  stats = null,
  person = null,
  graph = null,
  places = [],
  world = null,
  showAll = false;
let pos = { x: 0, y: 0, k: 1 },
  fit = true,
  arc = 0,
  renderFrame = 0,
  loading = false,
  refreshPending = false,
  requestVersion = 0,
  selectedRefresh = false;
let width = 0,
  height = 0,
  level = 2;
function setStatus(text, online) {
  $("#state").textContent = text;
  $("#state").classList.toggle("online", online);
}
function empty(text) {
  $("#empty").textContent = text;
  $("#empty").hidden = !text;
  // Une attente se montre par une animation, pas seulement par une phrase.
  $("#empty").classList.toggle("loading", /^(Chargement|En attente)/.test(text));
}
function reset() {
  pos = { x: 0, y: 0, k: 1 };
  arc = 0;
  fit = true;
  draw();
}
function follow(enabled) {
  spectator = enabled;
  if(stats && familyMember(selected))renderStats(stats,selected);
  $("#spectate").setAttribute("aria-pressed", String(enabled));
  $("#spectate").title = enabled ? "Mettre le parcours en pause" : vault ? "Parcourir la famille ou suivre le direct" : "Suivre les nouvelles personnes";
  $("#spectate").innerHTML=icon("spectate")+(enabled?"Pause":"Spectateur");
}
function select(id, automatic = false) {
  if (String(id).startsWith("lock-")) return;
  if (!id) return;
  if (!automatic) {
    follow(false);
    panel(true);
  }
  familyPosition(id);
  zoomToSelection = true;
  const fan = tab === "circle" && viewStyles.circle === "fan";
  if (tab === "circle" && id === selected && !fan) {
    pos = { x: 0, y: 0, k: Math.max(pos.k, 2.8) };
    fit = false;
    draw();
    return;
  }
  if (id === selected) {
    if (tab !== "catalog") reset();
    return;
  }
  if (tab === "catalog") {
    selected = id;
    person = null;
    requestVersion++;
    detail.scrollTop = 0;
    refresh();
    return;
  }
  selected = id;
  person = null;
  if (tab === "time" || tab === "map") {
    showAll = false;
    places = [];
  }
  fit = true;
  arc = 0;
  pos = { x: 0, y: 0, k: tab === "circle" && !fan ? Math.max(2.8, pos.k) : 1 };
  requestVersion++;
  level = 2;
  selectedRefresh = true;
  if (!automatic) {
    syncedView = null;
    stage.replaceChildren();
    empty("Chargement de la fiche…");
    detail.replaceChildren();
  }
  detail.scrollTop = 0;
  refresh();
}
let scheduledRefresh;
function liveRefresh() {
  if (document.hidden || lifecycle.signal.aborted) return;
  if (!graph || graph.people.length < 500) return refresh();
  if (!scheduledRefresh)
    scheduledRefresh = setTimeout(() => {
      scheduledRefresh = null;
      if (!document.hidden && !lifecycle.signal.aborted) refresh();
    }, 1800);
}
document.addEventListener(
  "visibilitychange",
  () => {
    if (!document.hidden && dialog.open) $("#wikinet")?.refreshNetwork?.();
    if (
      !document.hidden &&
      stats &&
      (graph?.revision !== stats.revision || graph?.epoch !== stats.epoch)
    )
      liveRefresh();
  },
  { signal: lifecycle.signal },
);
// Panneau des agents : quel agent suit quelle filiation, ce qu’il a fait,
// son dernier lot et ses trouvailles prouvées, puis le rythme d’ensemble.
const plural = (n, one, many) => format.format(n) + " " + (n > 1 ? many : one);
function since(at) {
  if (!at) return "";
  const s = Date.now() / 1000 - at;
  if (s < 90) return "à l’instant";
  if (s < 3600) return "il y a " + Math.round(s / 60) + " min";
  if (s < 86400) return "il y a " + Math.round(s / 3600) + " h";
  return new Date(at * 1000).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function lotSummary(lot) {
  const parts = [];
  if (lot.public)
    parts.push(plural(lot.public, "fiche publique", "fiches publiques"));
  if (lot.locked)
    parts.push(plural(lot.locked, "sous cadenas", "sous cadenas"));
  if (lot.enriched) parts.push(plural(lot.enriched, "enrichie", "enrichies"));
  if (lot.links) parts.push(plural(lot.links, "lien", "liens"));
  if (lot.proven || lot.provenLinks)
    parts.push(
      format.format((lot.proven || 0) + (lot.provenLinks || 0)) + " prouvés",
    );
  return parts.join(" · ") || "rien de nouveau";
}
const lifeYears = (p) =>
  p.birth || p.death
    ? " (" +
      String(p.birth ?? "").slice(0, 4) +
      "–" +
      String(p.death ?? "").slice(0, 4) +
      ")"
    : "";
function missionCard(m) {
  const row = (key, label, text) =>
    text
      ? '<div class="missionRow">' +
        icon(key, 15) +
        "<span><b>" +
        esc(label) +
        "</b> " +
        text +
        "</span></div>"
      : "";
  // The journal says « publique », « cadenas » or « enrichie +2 »: say it
  // as a sentence, with the person's name when it may be shown.
  const person = m.last?.person?.name
    ? '<button class="missionName" data-id="' +
      esc(m.last.person.id) +
      '">' +
      esc(m.last.person.name) +
      "</button>"
    : "";
  const what = !m.last
    ? ""
    : /^cadenas/.test(m.last.action) || (m.last.person && !person)
      ? "a ajouté une fiche sous cadenas"
      : /^enrichie/.test(m.last.action)
        ? "a complété la fiche de " + (person || "une personne")
        : /^publique/.test(m.last.action)
          ? "a ajouté " + (person || "une fiche")
          : esc(m.last.action) + (person ? " · " + person : "");
  const findings = m.findings.length
    ? '<div class="missionFinds">' +
      m.findings
        .map(
          (p) =>
            '<button class="missionName" data-id="' +
            esc(p.id) +
            '">' +
            esc(p.name) +
            esc(lifeYears(p)) +
            "</button>",
        )
        .join("") +
      "</div>"
    : "";
  return (
    '<article class="missionCard' +
    (m.active ? " active" : "") +
    '"><div class="missionHead"><span class="agentIcon">' +
    icon("agent", 18) +
    "</span><div><b>" +
    esc(m.label) +
    "</b><span>" +
    esc(
      m.active
        ? "En recherche"
        : m.at
          ? "Au repos · " + since(m.at)
          : "Pas encore commencé",
    ) +
    "</span></div>" +
    (m.active ? '<i class="pulse"></i>' : "") +
    "</div>" +
    row("spouse", "Filiation", esc(m.filiation)) +
    row("find", "Mission", esc(m.task)) +
    row(
      "time",
      "Dernière action",
      m.last ? esc(since(m.last.at)) + ", " + what : "",
    ) +
    row(
      "book",
      "Dernier lot",
      m.lot
        ? esc(
            since(m.lot.at) +
              (m.lot.action ? " · " + m.lot.action : "") +
              " · " +
              lotSummary(m.lot) +
              " (" +
              plural(m.lots, "lot", "lots") +
              " en tout)",
          )
        : "",
    ) +
    row(
      "archive",
      "Trouvailles prouvées",
      esc(
        plural(m.proven, "personne", "personnes") +
          " sur " +
          plural(m.cards, "fiche", "fiches") +
          (m.provenLocked
            ? " · dont " + format.format(m.provenLocked) + " sous cadenas"
            : ""),
      ),
    ) +
    findings +
    "</article>"
  );
}
async function agentsPanel() {
  const c = stats || {};
  const card = (key, title, text) =>
    '<div class="agentCard"><span class="agentIcon">' +
    icon(key, 18) +
    "</span><div><b>" +
    esc(title) +
    "</b><span>" +
    esc(text) +
    "</span></div></div>";
  const overall =
    '<div class="agentCards">' +
    card("time", "État", $("#state").dataset.label || "En attente") +
    card("book", "Rythme", (c.rate ?? 0) + " fiches par minute") +
    card(
      "find",
      "Pistes à explorer",
      format.format(c.queue ?? 0) + " références en attente",
    ) +
    "</div>";
  const show = (missions, failed) => {
    const active = (missions ?? []).filter((m) => m.active).length;
    modal(
      "Agents en recherche",
      '<p class="sub">' +
        esc(
          failed
            ? "La liste des agents n’a pas pu être lue."
            : !missions
              ? "Lecture des agents…"
              : !missions.length
                ? "Aucun agent n’a encore versé de lot."
                : active
                  ? plural(active, "agent cherche", "agents cherchent") +
                    " en ce moment, une filiation chacun."
                  : "Aucun agent ne cherche en ce moment. Voici ce que chacun a fait.",
        ) +
        "</p>" +
        (missions?.length
          ? '<div class="missionCards">' +
            missions.map(missionCard).join("") +
            "</div>"
          : "") +
        overall,
    );
    dialog.dataset.passive = "1";
  };
  show(null, false);
  const opened = dialog.innerHTML;
  let missions,
    failed = false;
  try {
    missions = (await api("agents")).missions || [];
  } catch {
    failed = true;
  }
  // The window may have been closed or replaced while the list was read.
  if (dialog.open && dialog.innerHTML === opened) show(missions, failed);
}
$("#state").onclick = agentsPanel;
function progressDetails(p, fmt) {
  const branch =
    p.visits == null
      ? ""
      : "<p><strong>" +
        esc(p.family || "Famille en cours") +
        "</strong> · " +
        fmt(p.visits) +
        (p.visits === 1 ? " visite" : " visites") +
        " · " +
        fmt(p.pending) +
        (p.pending === 1
          ? " piste familiale distincte"
          : " pistes familiales distinctes") +
        "</p>";
  if (p.supported == null) return branch;
  return (
    branch +
    '<p class="visibilitySummary"><strong>' +
    fmt(p.supported) +
    " fiches avec justificatif de visibilité</strong><br>" +
    fmt(p.documentedDeath) +
    " décès déclarés · " +
    fmt(p.historical) +
    " naissances ou activités anciennes · " +
    fmt(p.article) +
    " articles Wikipédia<br>Les doublons et les liens familiaux restent à contrôler.</p>"
  );
}
function update(counts) {
  const old = stats;
  stats = counts;
  if (
    dialog.open &&
    (old?.people !== counts.people ||
      old?.links !== counts.links ||
      JSON.stringify(old?.progress) !== JSON.stringify(counts.progress))
  )
    $("#metrics")?.refresh?.();
  if (
    dialog.open &&
    (old?.revision !== counts.revision || old?.epoch !== counts.epoch)
  )
    $("#wikinet")?.refreshNetwork?.();
  const plot = $("#queuePlot");
  if (
    dialog.open &&
    plot &&
    !Number(plot.dataset.before) &&
    old?.queueRevision !== counts.queueRevision
  )
    queueSeries(0, !!Number(plot.dataset.all));
  renderStats(counts,selected);
  if (old && counts.last?.id && old.last?.id !== counts.last.id) lastArrival = Date.now();
  if (spectator && !familyMember(selected) && old && counts.last?.id && old.last?.id !== counts.last.id) {
    select(counts.last.id, true);
    return;
  }
  if (!counts.people) {
    empty("En attente de la première fiche publique…");
    return;
  }
  if (!graph || old?.epoch !== counts.epoch || old?.revision !== counts.revision || counts.changed?.length)
    liveRefresh();
}
function familyRate(){
  const now=Date.now();
  $("#speed").textContent=familyOpen?familyPeople.filter(p=>p.addedAt>now-60000&&p.addedAt<=now).length:"—";
  $("#speed").title="Nouvelles personnes enregistrées dans la famille sur les 60 dernières secondes";
}
function familyList(type){
  if(!familyMember(selected))return false;
  const rows=type==="people"?familyPeople.map(p=>row(p)):
    type==="links"?familyLinks.map(l=>row(familyMember(l.to),relation(l,l.to)+" · "+familyMember(l.from).name+(l.inferred?" · déduit":""))):
    familyPeople.flatMap(p=>p.tasks.map(t=>row(p,t)));
  modal({people:"Personnes de la famille",links:"Relations familiales",pending:"Pistes à explorer"}[type],
    '<div class="results">'+(rows.join("")||"Aucune piste accessible.")+'</div>');
  return true;
}
function renderStats(counts,id){
  const member=familyMember(id);
  const step=familyPeople.indexOf(member)+1;
  if(member){
    setStatus(spectator?"Spectateur · famille":"Famille · en pause",spectator);
    counts={people:familyPeople.length,links:familyLinks.length,queue:familyPeople.reduce((n,p)=>n+p.tasks.length,0),
      last:familyPeople.at(-1),target:familyPeople.length};
  }
  $(".stats").setAttribute("aria-label",member?"Arbre familial":"Exploration en direct");
  $("#queueHistory").setAttribute("aria-label",member?"Pistes familiales à explorer":"Évolution des références à explorer");
  const states = {
    paused: "Collecte en pause",
    active: "Exploration en cours",
    running: "Exploration en cours",
    stopped: "Collecte arrêtée",
    idle: "En attente",
    error: "Erreur de collecte",
    done: "Exploration terminée",
    pending: "En attente",
    review: "À vérifier",
    exhausted: "Pistes épuisées",
  };
  const stateLabel =
    states[String(counts.status).toLowerCase()] || counts.status || "En direct";
  const online =
    !String(counts.status).startsWith("Pause ·") && counts.status !== "paused";
  const agents = online ? Number(counts.agents) || 0 : 0;
  if (!member)
  setStatus(
    agents
      ? agents + (agents > 1 ? " agents en recherche" : " agent en recherche")
      : stateLabel,
    online,
  );
  $("#state").dataset.label = stateLabel;
  $("#totalStats").title = counts.protectedCount
    ? format.format(counts.protectedCount) +
      " fiches protégées en plus des fiches visibles"
    : "Statistiques des fiches";
  for (const [selectId, key] of Object.entries({
    total: "people",
    relations: "links",
    pending: "queue",
    speed: "rate",
  })) {
    $("#" + selectId).textContent = format.format(Number(counts[key] || 0));
  }
  $("#latest").textContent = counts.last?.name || "—";
  $("#latest").disabled = !counts.last?.id;
  $("#latest").title = counts.last?.name || "";
  const meter = $(".meter");
  const target = counts.target || 10000;
  const supported = counts.progress?.supported;
  if(member){
    familyRate();
    if(!familyOpen)$("#pending").textContent="—";
  }else $("#speed").removeAttribute("title");
  const value = member?step:supported ?? (counts.people || 0);
  const label = member?"Parcours familial":
    supported == null
      ? "Fiches visibles"
      : "Fiches avec justificatif de visibilité";
  meter.title =
    label + " · " + format.format(value) + " / " + format.format(target);
  meter.setAttribute("aria-label", label);
  meter.setAttribute("aria-valuemax", String(target));
  meter.setAttribute("aria-valuenow", String(Math.min(value, target)));
  meter.setAttribute("aria-valuetext", meter.title);
  $(".meter i").style.width = Math.min(100, (value / target) * 100) + "%";
}
$("#spectate").onclick = () => {
  if(!spectator && familyPeople.length && !familyMember(selected) &&
      (account.localPreview || /pause|arrêt|stopped|done|idle/i.test(stats?.status || ""))){
    familyTour();
    return;
  }
  follow(!spectator);
  // While the collection is paused, the newest record never changes: start
  // the tour from the person on screen instead of freezing on the last one.
  if (spectator && stats?.last && !familyMember(selected) &&
      (!selected || !/pause|arrêt|stopped|done|idle/i.test(stats?.status || "")))
    select(stats.last.id, true);
};
// Spectator tour of the atlas: when no new person has arrived for a while,
// walk to the next person of the tree on screen, without coming back until
// every visible person has been shown.
let lastArrival = 0;
const toured = new Set();
const atlasTour = setInterval(() => {
  if (
    !spectator ||
    document.hidden ||
    (dialog.open && dialog.dataset.passive !== "1") ||
    loading ||
    !selected ||
    familyMember(selected) ||
    Date.now() - lastArrival < 6500
  )
    return;
  const people = (graph?.people || []).filter(
    (p) => p.id !== selected && !p.masked && !String(p.id).startsWith("lock-"),
  );
  if (!people.length) return;
  toured.add(selected);
  let next = people.find((p) => !toured.has(p.id));
  if (!next) {
    toured.clear();
    next = people[0];
  }
  toured.add(next.id);
  select(next.id, true);
}, 6500);
lifecycle.signal.addEventListener("abort", () => clearInterval(atlasTour));
let queueRequest = 0;
function openQueue() {
  modal(
    "À explorer",
    '<div id="branchPicks"></div><section id="queuePlot" aria-label="Évolution de la file"><p>Chargement…</p></section>',
  );
  queueSeries();
  const box = $("#branchPicks");
  async function drawPicks(ranked = true) {
    const picks = await api("branches", {
      sort: ranked ? "potential" : "random",
    }).catch(() => []);
    if (!box.isConnected) return;
    if (!picks.length) {
      if (ranked) return drawPicks(false);
      return;
    }
    box.innerHTML = ranked
      ? "<strong>Branches à potentiel</strong>"
      : "<strong>Branches au hasard</strong>";
    for (const p of picks) {
      const b = document.createElement("button");
      b.textContent =
        p.name +
        (p.bridges
          ? " · " +
            p.bridges +
            (p.bridges === 1 ? " pont possible" : " ponts possibles")
          : "") +
        (p.pending
          ? " · " + p.pending + (p.pending === 1 ? " piste" : " pistes")
          : "");
      b.onclick = () => {
        dialog.close();
        $('[data-tab="tree"]').click();
        select(p.id);
      };
      box.append(b);
    }
    const shuffle = document.createElement("button");
    shuffle.textContent = ranked ? "Au hasard" : "Autres branches";
    shuffle.onclick = () => drawPicks(false);
    if (!ranked) {
      const top = document.createElement("button");
      top.textContent = "Meilleures pistes";
      top.onclick = () => drawPicks(true);
      box.append(top);
    }
    box.append(shuffle);
  }
  drawPicks();
}
async function queueSeries(before = 0, all = false) {
  const el = $("#queuePlot");
  if (!el) return;
  const token = ++queueRequest;
  el.dataset.before = before;
  el.dataset.all = Number(all);
  try {
    const history = await api("queue-history", { before });
    if (token !== queueRequest || !el.isConnected) return;
    const events = history.events;
    const samples = history.samples;
    const entries = events.slice().reverse();
    if (!samples.length && !events.length) {
      el.textContent = "Aucun historique enregistré.";
      return;
    }
    const points = all
      ? samples.concat(entries)
      : entries.length
        ? [
            {
              at: entries[0].at - 1,
              total: entries[0].total - entries[0].added + entries[0].removed,
            },
            ...entries,
          ]
        : samples;
    const fmt = (n) => format.format(n);
    const signed = (n) => (n > 0 ? "+" + fmt(n) : fmt(n));
    const time = (t) =>
      new Date(t * 1000).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "Europe/Paris",
      });
    const first = points[0],
      last = points.at(-1),
      net = last.total - first.total;
    const low = Math.min(...points.map((p) => p.total)),
      high = Math.max(...points.map((p) => p.total));
    const plotWidth = Math.max(440, Math.round(el.clientWidth));
    const plotHeight = Math.min(
      340,
      Math.max(194, Math.round(innerHeight * 0.3)),
    );
    const x = (p) =>
      70 +
      ((p.at - first.at) / Math.max(1, last.at - first.at)) * (plotWidth - 86);
    const y = (p) =>
      high === low
        ? plotHeight / 2
        : plotHeight -
          39 -
          ((p.total - low) / (high - low)) * (plotHeight - 62);
    const graph = points
      .map((p, i) => (i ? "L" : "M") + x(p) + " " + y(p))
      .join(" ");
    const active = document.activeElement?.dataset.seq;
    const oldScroll = el.querySelector(".movements")?.scrollTop || 0;
    el.innerHTML =
      '<div class="qTools"><strong>' +
      fmt(last.total) +
      "</strong><span>" +
      signed(net) +
      ' sur la période</span><button id="qScale">' +
      (all ? "Détail récent" : "Vue longue") +
      "</button></div>" +
      '<svg viewBox="0 0 ' +
      plotWidth +
      " " +
      plotHeight +
      '" class="qLine" role="img" aria-label="File de ' +
      fmt(first.total) +
      " à " +
      fmt(last.total) +
      ' références">' +
      [...new Set([high, Math.round((high + low) / 2), low])]
        .map(
          (v) =>
            '<text x="0" y="' +
            (y({ total: v }) + 5) +
            '">' +
            fmt(v) +
            '</text><path d="M66 ' +
            y({ total: v }) +
            "H" +
            (plotWidth - 13) +
            '" stroke="#e5e2e1"/>',
        )
        .join("") +
      '<path d="' +
      graph +
      '" fill="none" stroke="#701b36" stroke-width="2.5"/>' +
      points
        .map(
          (p, i) =>
            '<circle cx="' +
            x(p) +
            '" cy="' +
            y(p) +
            '" r="' +
            (i === points.length - 1 ? 5 : 3) +
            '" fill="' +
            (p.added < p.removed ? "#ba5625" : "#701b36") +
            '"><title>' +
            time(p.at) +
            " · " +
            fmt(p.total) +
            "</title></circle>",
        )
        .join("") +
      '<text x="68" y="' +
      (plotHeight - 6) +
      '">' +
      time(first.at) +
      '</text><text x="' +
      (plotWidth - 13) +
      '" text-anchor="end" y="' +
      (plotHeight - 6) +
      '">' +
      time(last.at) +
      "</text></svg>" +
      '<div class="qReadout" aria-live="polite"></div><div class="movements"><div class="qHeader"><span>Date et heure</span><span>Origine du mouvement</span><span title="Nouvelles références à vérifier">Pistes ajoutées</span><span title="Références sorties de la file après examen">Pistes retirées de la file</span><span title="Ajouts moins retraits">Variation nette</span></div>' +
      events
        .map(
          (p) =>
            '<button data-seq="' +
            p.first +
            '" ' +
            (p.id ? "" : "disabled") +
            "><time>" +
            time(p.at) +
            "</time><span>" +
            esc(p.name || p.reason || "Référence sans fiche") +
            "</span><b>+" +
            fmt(p.added) +
            "</b><i>−" +
            fmt(p.removed) +
            "</i><strong>" +
            signed(p.added - p.removed) +
            "</strong></button>",
        )
        .join("") +
      "</div>" +
      '<div class="qTools">' +
      (history.before ? '<button id="qPrev">Plus ancien</button>' : "") +
      (before ? '<button id="qNow">Retour au direct</button>' : "") +
      "</div>";
    const read = (p) => {
      el.querySelector(".qReadout").textContent =
        time(p.at) +
        " · " +
        fmt(p.total) +
        (p.added == null
          ? " · Relevé"
          : " · " +
            (p.name || p.reason || "Référence sans fiche") +
            " · " +
            signed(p.added - p.removed));
    };

    const svg = el.querySelector(".qLine");
    svg.onpointermove = (e) => {
      const r = svg.getBoundingClientRect(),
        at = ((e.clientX - r.left) * plotWidth) / r.width;
      read(
        points.reduce((a, b) =>
          Math.abs(x(a) - at) < Math.abs(x(b) - at) ? a : b,
        ),
      );
    };
    svg.onpointerleave = () => (el.querySelector(".qReadout").textContent = "");
    const list = el.querySelector(".movements");
    list.scrollTop = oldScroll;
    Array.from(list.querySelectorAll("button")).forEach((btn, i) => {
      const p = events[i];
      btn.onfocus = btn.onpointerenter = () => read(p);
      if (p.id)
        btn.onclick = () => {
          dialog.close();
          select(p.id);
        };
      if (btn.dataset.seq === active) btn.focus({ preventScroll: true });
    });
    $("#qScale").onclick = () => queueSeries(before, !all);
    if ($("#qPrev")) $("#qPrev").onclick = () => queueSeries(history.before);
    if ($("#qNow")) $("#qNow").onclick = () => queueSeries();
  } catch {
    if (token === queueRequest)
      el.textContent = "Historique momentanément indisponible.";
  }
}
$("#queueHistory").onclick = () => familyList("pending")||openQueue();
$("#latest").onclick = () => select(familyMember(selected)?familyPeople.at(-1).id:stats?.last?.id);
function isParent(l) {
  return ["parent", "adoptive"].includes(l.kind);
}
function qualifiedTitle(l, base) {
  if (l.tags?.includes("fratrie non biologique"))
    return "Fratrie non biologique";
  if (l.tags?.length === 1 && l.tags[0] === "adoption") {
    return (
      {
        Père: "Père adoptif",
        Mère: "Mère adoptive",
        Parent: "Parent adoptif",
        Enfant: "Enfant adopté",
      }[base] || base
    );
  }
  return [base, ...(l.tags || [])].join(" · ");
}
function relation(l, id) {
  return qualifiedTitle(l, relationType(l, id));
}
function relationType(l, id) {
  if (l.kind === "godfather") return l.from === id ? "Filleul ou filleule" : "Parrain";
  if(l.kind==="cousin")return "Cousinage déclaré";
  if(l.kind==="grandparent")return l.from===id?"Petit-enfant":"Grand-parent";
  return isParent(l)
    ? (l.from === id ? "Enfant" : "Parent") +
        (l.kind === "adoptive" ? " · adoption" : "")
    : {
        spouse: "Mariage",
        divorce: "Divorce",
        sibling: "Fratrie",
        twin: "Gémellité",
        partner: "Union",
      }[l.kind] || "Lien familial";
}
const titles = {
  birth: "Naissance",
  death: "Décès",
  birthPlace: "Lieu de naissance",
  deathPlace: "Lieu de décès",
  burial: "Sépulture",
  cause: "Cause du décès",
  residence: "Résidences",
  given: "Prénoms",
  family: "Nom de famille",
  birthName: "Nom de naissance",
  alias: "Autres noms",
  country: "Citoyenneté",
  gender: "Genre",
  title: "Titres",
  baptism: "Baptême",
  language: "Langues",
  religion: "Religion ou conviction",
  maiden: "Nom de jeune fille",
  occupation: "Professions",
  office: "Fonctions",
  workPlace: "Lieux de travail",
  education: "Formation",
  commons: "Photographies sur Wikimedia Commons",
  gnd: "Identifiant GND",
  archive: "Notices d’autorité",
};
const tidy = (v) =>
  String(v ?? "")
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/(?<![\d\w])[+-]?\d{4,7}-\d\d-\d\d\b/g, euro);
const norm = (s) =>
  tidy(s).normalize("NFC").toLocaleLowerCase("fr").replaceAll("’", "'");
const groupBy = (list, get) => {
  const groups = new Map();
  for (const f of list) {
    const key = get(f);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return groups;
};
const frenchTerms = new Map(
  Object.entries({
    monarch: "Monarque",
    king: "Roi",
    queen: "Reine",
    politician: "Personnalité politique",
    artist: "Artiste",
    writer: "Écrivain",
    poet: "Poète",
    composer: "Compositeur",
    physicist: "Physicien",
    scientist: "Scientifique",
    philosopher: "Philosophe",
    professor: "Professeur",
    historian: "Historien",
    painter: "Peintre",
    mathematician: "Mathématicien",
    journalist: "Journaliste",
    chemist: "Chimiste",
    architect: "Architecte",
    engineer: "Ingénieur",
    princess: "Princesse",
    duke: "Duc",
    duchess: "Duchesse",
    german: "Allemand",
    french: "Français",
    english: "Anglais",
    british: "Britannique",
    female: "Féminin",
    male: "Masculin",
    dutch: "Néerlandais",
    greek: "Grec",
    italian: "Italien",
    spanish: "Espagnol",
    "united kingdom": "Royaume-Uni",
    "united states of america": "États-Unis",
    germany: "Allemagne",
    london: "Londres",
    england: "Angleterre",
    scotland: "Écosse",
    "united states": "États-Unis",
    italy: "Italie",
    spain: "Espagne",
    russia: "Russie",
    netherlands: "Pays-Bas",
    sweden: "Suède",
    switzerland: "Suisse",
    poland: "Pologne",
    unknown: "Inconnu",
  }),
);
function capital(value) {
  return tidy(value).replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase("fr"));
}
function french(value) {
  const realms = {
    "dominion of ceylon": "du dominion de Ceylan",
    "dominion of pakistan": "du dominion du Pakistan",
    "union of south africa": "de l’Union sud-africaine",
    "federation of nigeria": "de la Fédération du Nigeria",
    "trinidad and tobago": "de Trinité-et-Tobago",
    "state of malta": "de l’État de Malte",
    "dominion of fiji": "du dominion des Fidji",
    "solomon islands": "des Îles Salomon",
    "saint lucia": "de Sainte-Lucie",
    malawi: "du Malawi",
    tanganyika: "du Tanganyika",
    ghana: "du Ghana",
    "sierra leone": "de la Sierra Leone",
    uganda: "de l’Ouganda",
    kenya: "du Kenya",
    "the gambia": "de la Gambie",
    guyana: "du Guyana",
    mauritius: "de Maurice",
  };
  let text = tidy(value).replace(/^monarch of (?:the )?(.+)$/i, (_, realm) => {
    const country = realm.toLowerCase().replace(/^commonwealth realm of /, "");
    const label = realms[country];
    return "Monarque " + (label || "de " + realm);
  });
  const kin = {
    wife: "Épouse",
    husband: "Époux",
    brother: "Frère",
    sister: "Sœur",
    son: "Fils",
    mother: "Mère",
    father: "Père",
    daughter: "Fille",
    grandfather: "Grand-père",
    grandmother: "Grand-mère",
    "half-brother": "Demi-frère",
    "half-sister": "Demi-sœur",
  };
  text = text.replace(
    /^(wife|husband|brother|sister|son|mother|father|daughter|grandfather|grandmother|half-brother|half-sister) of (.+)$/i,
    (_, rel, name) =>
      kin[rel.toLowerCase()] +
      (/^[aeiouyé]/i.test(name) ? " d’" : " de ") +
      name.replace(/ and /g, " et "),
  );
  return capital(
    text
      .split(", ")
      .map((part) => frenchTerms.get(norm(part)) || part)
      .join(", "),
  );
}
function periodLabel(f) {
  const prec = f.time?.precision;
  if (!prec || prec >= 9) return "";
  const y = Number(year(f.date || f.value)),
    n = Math.abs(y);
  if (!n) return "Époque à préciser";
  const era =
    y < 0
      ? " av. J.-C."
      : n < 1000 || (n === 1000 && prec < 8)
        ? " ap. J.-C."
        : "";
  if (prec === 8) return "Années " + Math.floor(n / 10) * 10 + era;
  if (prec === 7 || prec === 6) {
    const unit = Math.ceil(n / (prec === 7 ? 100 : 1000));
    return (
      unit +
      (unit === 1 ? "er" : "e") +
      (prec === 7 ? " siècle" : " millénaire") +
      era
    );
  }
  return "Époque approximative";
}
function factText(f) {
  if (
    f.kind === "archive" &&
    f.property &&
    f.source?.startsWith("https://lobid.org/gnd/")
  ) {
    const ref = f.value?.match(/^Q[1-9]\d* \((GND [0-9X-]+)\)$/);
    if (ref) return ref[1];
  }
  if (periodLabel(f)) return periodLabel(f);
  if (f.kind === "archive" && f.date && f.value === f.date) return euro(f.date);
  const value = tidy(f.place?.label || f.valueFr || f.value || f.date);
  if (/^Q\d+$/.test(value))
    return (titles[f.kind] || "Référence") + " · libellé en attente";
  return ["birth", "death"].includes(f.kind)
    ? qualifiedDate(value, f.dateNote)
    : ["given", "family", "maiden", "birthName", "alias", "commons"].includes(
          f.kind,
        )
      ? capital(value)
      : french(value);
}
function duration(f) {
  if (f.kind === "religion" && f.date && f.end)
    return euro(f.date) + " – " + euro(f.end);
  if (f.date && !f.end) return "À partir de " + euro(f.date);
  if (!f.date && f.end) return "Jusqu’à " + euro(f.end);
  return [f.date ? "Du " + euro(f.date) : "", f.end ? "au " + euro(f.end) : ""]
    .filter(Boolean)
    .join(" ")
    .replace(/^Du (\S+)$/, "À partir du $1")
    .replace(/^au /, "Jusqu’au ");
}
function sourceName(url) {
  if (url?.startsWith("https://jbc.bj.uj.edu.pl/Content/"))
    return "Bibliothèque numérique Jagellonne";
  if (url?.startsWith("https://www.genealogieonline.nl/"))
    return "Genealogie Online";
  if (url?.startsWith("https://www.wikitree.com/")) return "WikiTree";
  if (url?.startsWith("https://www.guinnessworldrecords.com/"))
    return "Guinness World Records";
  if (!url) return "Source";
  if (url.includes("lobid.org")) return "GND";
  if (url.startsWith("https://data.bnf.fr/")) return "BnF";
  if (/^https:\/\/(?:www\.)?wikidata\.org\//.test(url)) return "Wikidata";
  if (/^https:\/\/[a-z-]+\.wikipedia\.org\//.test(url)) return "Wikipédia";
  if (url.startsWith("https://www.geneastar.org/")) return "Geneastar";
  if (url.startsWith("https://archivesdepartementales."))
    return "Archives départementales";
  if (url.startsWith("https://www.shpf.fr/")) return "SHPF";
  return "Source";
}
function sourcesOf(items) {
  const links = new Map();
  for (const f of items) {
    if (f.source) links.set(f.source, sourceName(f.source));
    if (f.birthNameSource) links.set(f.birthNameSource, "Nom de naissance");
    if (f.labelSource) links.set(f.labelSource, "Lieu ou libellé");
  }
  return [...links]
    .map(([href, name], i) =>
      source(href, name + (links.size > 1 ? " " + (i + 1) : "")),
    )
    .join("");
}
function proof(items) {
  return [
    ...groupBy(items, (f) =>
      JSON.stringify([
        f.target || norm(factText(f)),
        f.date,
        f.end,
        f.rank === "deprecated",
        // Les dates modernes sans calendrier explicite peuvent être regroupées
        // avec une date grégorienne identique. Garder les autres calendriers.
        Number(f.date?.slice(0, 4)) >= 1583 &&
        f.time?.calendarmodel?.endsWith("/Q1985727")
          ? undefined
          : f.time?.calendarmodel,
        f.place?.address,
        f.place?.lat,
        f.place?.lon,
      ]),
    ).values(),
  ]
    .map((group) => {
      const f = group[0],
        geo = f.place;
      const notes = new Set();
      if (
        f.value &&
        !(f.date && f.date === f.value) &&
        !/^Q\d+$/.test(f.value) &&
        !(
          f.kind === "archive" &&
          f.property &&
          f.source?.startsWith("https://lobid.org/gnd/")
        ) &&
        norm(f.value) !== norm(factText(f)) &&
        !f.place
      )
        notes.add("Libellé original · " + f.value);
      for (const v of group) {
        if (
          v.support &&
          !(
            v.support === "Source seule" &&
            group.some((x) => x.source && x.source !== v.source)
          )
        )
          notes.add(v.support);
        else if (v.rank === "deprecated") notes.add("Contesté");
        if (v.rank === "preferred") notes.add("Préféré par la source");
        if (v.fromTitle) notes.add("Mention « née » dans le nom d’origine");
        if (v.kind === "archive") notes.add(v.label);
        if (v.time?.calendarmodel?.endsWith("Q1985786"))
          notes.add("Calendrier julien");
        if (v.captured) notes.add("Consulté le " + euro(v.captured));
      }
      const coords =
        geo?.lat != null && geo.lon != null
          ? source(
              "https://www.openstreetmap.org/?mlat=" +
                geo.lat +
                "&mlon=" +
                geo.lon +
                "#map=16/" +
                geo.lat +
                "/" +
                geo.lon,
              geo.lat + "°, " + geo.lon + "°",
            )
          : "";
      const period =
        (f.date || f.end) &&
        f.kind !== "archive" &&
        f.kind !== "birth" &&
        f.kind !== "death"
          ? duration(f)
          : "";
      return (
        '<div class="evidence"><b>' +
        esc(factText(f)) +
        "</b>" +
        [period, geo?.address, ...notes]
          .filter(Boolean)
          .map((s) => "<small>" + esc(s) + "</small>")
          .join("") +
        "<div>" +
        coords +
        sourcesOf(group) +
        "</div></div>"
      );
    })
    .join("");
}
function fold(key, title, body, count, open = false) {
  if (!body) return "";
  return (
    '<details class="section" data-fold="' +
    esc(key) +
    '" ' +
    (open ? "open" : "") +
    "><summary>" +
    esc(title) +
    (count ? '<span class="quantity">' + count + "</span>" : "") +
    icon("next", 16) +
    "</summary>" +
    body +
    "</details>"
  );
}
function eventLine(kind, title, items, date, noteDate, gregorian, julian) {
  if (!items.length) return "";
  const place = items.find(
    (f) =>
      f.kind !== "archive" &&
      f.kind !== "birth" &&
      f.kind !== "death" &&
      f.rank !== "deprecated" &&
      !f.alternative,
  );
  const location = place ? factText(place) : "";
  const alternatives = !date
    ? [
        ...new Set(
          items
            .filter(
              (f) =>
                f.kind === kind &&
                f.rank !== "deprecated" &&
                f.time?.precision >= 9 &&
                f.date,
            )
            .map((f) => qualifiedDate(f.date, f.dateNote)),
        ),
      ]
    : [];
  const conflict =
    alternatives.length > 1 ||
    items.some(
      (f) => f.kind === "archive" && /divergence|à comparer/.test(f.label),
    );
  const note = [
    conflict
      ? "Sources à comparer"
      : items.some((f) => f.label?.endsWith("calendrier à vérifier"))
        ? "Calendrier des sources à vérifier"
        : "",
    place?.multiple
      ? "Plusieurs lieux cités"
      : !place && items.some((f) => f.kind === kind + "Place")
        ? "Lieu à vérifier"
        : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    '<details class="milestone" data-event="' +
    kind +
    '"><summary><span class="stamp">' +
    icon(kind === "birth" || kind === "death" ? kind : "pin", 18) +
    '</span><span class="eventInfo"><span class="when"><b>' +
    esc(title) +
    "</b><time>" +
    esc(
      qualifiedDate(date, noteDate) ||
        (alternatives.length > 1 ? alternatives.join(" ou ") : "") ||
        [
          ...new Set(
            items
              .filter((f) => f.kind === kind && f.rank !== "deprecated")
              .map(periodLabel)
              .filter(Boolean),
          ),
        ].join(" ou "),
    ) +
    "</time></span>" +
    (gregorian
      ? "<small>Calendrier julien · " +
        esc(euro(gregorian)) +
        " en grégorien</small>"
      : julian
        ? "<small>Calendrier grégorien · " +
          esc(euro(julian)) +
          " en julien</small>"
        : "") +
    (location ? "<span>" + esc(location) + "</span>" : "") +
    (note ? "<small>" + note + "</small>" : "") +
    "</span>" +
    icon("next", 14) +
    "</summary>" +
    proof(items) +
    "</details>"
  );
}
function factList(kind, list) {
  const rows = [
    ...groupBy(list, (f) => f.target || norm(factText(f))).values(),
  ];
  if (!rows.length) return "";
  return (
    '<div class="field"><h4>' +
    esc(titles[kind] || "Autres informations") +
    "</h4>" +
    rows
      .map((group) => {
        const periods = [...new Set(group.map(duration).filter(Boolean))];
        const status = group.every((f) => f.rank === "deprecated")
          ? " · contesté"
          : "";
        return (
          '<details class="value"><summary><span>' +
          esc(factText(group[0]) + status) +
          (periods.length
            ? "<small>" + esc(periods.join(" · ")) + "</small>"
            : "") +
          "</span>" +
          icon("next", 14) +
          "</summary>" +
          proof(group) +
          "</details>"
        );
      })
      .join("") +
    "</div>"
  );
}
function languageMark(f) {
  const flags = {
    Q1860: "GB",
    Q7979: "GB",
    Q188: "DE",
    Q150: "FR",
    Q7737: "RU",
    Q13955: "SA",
    Q9027: "SE",
    Q652: "IT",
    Q1321: "ES",
    Q9035: "DK",
    Q7411: "NL",
    Q809: "PL",
    Q36510: "GR",
    Q9129: "GR",
    Q9043: "NO",
    Q7850: "CN",
    Q9288: "IL",
    Q7976: "US",
    Q5146: "PT",
    Q1568: "IN",
    Q9067: "HU",
    Q5287: "JP",
    Q9056: "CZ",
    Q9299: "RS",
    Q8798: "UA",
    Q5137: "IN",
    Q1571: "IN",
    Q13218: "ZA",
    Q9246: "MN",
  };
  return mark(flags[f.target], factText(f), "");
}
function countryMark(f) {
  const flags = {
    Q142: "FR",
    Q145: "GB",
    Q174193: "GB",
    Q183: "DE",
    Q159: "RU",
    Q55: "NL",
    Q28: "HU",
    Q38: "IT",
    Q29: "ES",
    Q36: "PL",
    Q212: "UA",
    Q34: "SE",
    Q35: "DK",
    Q20: "NO",
  };
  return mark(flags[f.target], factText(f), "");
}
function mark(code, text, fallback) {
  const stripes = {
    DE: ["#222", "#d9202c", "#faca24"],
    RU: ["white", "#154ea4", "#d52b1e"],
    NL: ["#b72838", "white", "#224883"],
    HU: ["#bd3344", "white", "#357458"],
    FR: ["#214692", "white", "#ec3341"],
    IT: ["#15935c", "white", "#d53b45"],
    ES: ["#b41832", "#ffc928", "#b41832"],
    PL: ["white", "#d9214a"],
    UA: ["#2973cc", "#ffda28"],
  };
  let body = "";
  if (code === "GB")
    body =
      '<rect width="30" height="20" fill="#153579"/><path d="M0 0L30 20M0 20L30 0" stroke="white" stroke-width="4"/><path d="M0 0L30 20M0 20L30 0" stroke="#cf233a" stroke-width="1.5"/><path d="M15 0V20M0 10H30" stroke="white" stroke-width="7"/><path d="M15 0V20M0 10H30" stroke="#cf233a" stroke-width="4"/>';
  if (stripes[code])
    body = stripes[code]
      .map(
        (c, i) =>
          '<rect fill="' +
          c +
          '" ' +
          (["IT", "FR"].includes(code)
            ? 'width="10" height="20" x="' + 10 * i + '"'
            : 'width="30" height="' +
              (20 / stripes[code].length + 0.1) +
              '" y="' +
              (20 * i) / stripes[code].length +
              '"') +
          "/>",
      )
      .join("");
  if (["SE", "DK", "NO"].includes(code))
    body =
      '<rect width="30" height="20" fill="' +
      (code === "SE" ? "#14639b" : "#cb173c") +
      '"/><path d="M11 0V20M0 10H30" stroke="' +
      (code === "SE" ? "#ffcd00" : "white") +
      '" stroke-width="5"/>' +
      (code === "NO"
        ? '<path d="M11 0V20M0 10H30" stroke="#193462" stroke-width="3"/>'
        : "");
  const symbol = body
    ? '<svg class="flag" width="21" height="14" viewBox="0 0 30 20" aria-hidden="true">' +
      body +
      "</svg>"
    : fallback;
  return (
    '<span class="lang" title="' +
    esc(text) +
    '">' +
    symbol +
    esc(text) +
    "</span>"
  );
}
// Une ligne de fiche a toujours la même forme : pictogramme, intitulé, valeur,
// date à droite et preuves au clic. Une rubrique vide reste une ligne grisée.
function profileLine(key, title, body, more = "", date = "", note = "") {
  const head =
    '<span class="stamp">' +
    icon(strokes[key] ? key : "pin", 18) +
    '</span><span class="eventInfo"><span class="when"><b>' +
    esc(title) +
    "</b>" +
    (date ? "<time>" + esc(date) + "</time>" : "") +
    "</span>" +
    (body
      ? "<span>" + body + "</span>"
      : date
        ? ""
        : '<span class="unknown">Non renseigné</span>') +
    (note ? "<small>" + esc(note) + "</small>" : "") +
    "</span>";
  return body || date
    ? '<details class="milestone" data-event="' +
        esc(key) +
        '"><summary>' +
        head +
        (more ? icon("next", 14) : "") +
        "</summary>" +
        more +
        "</details>"
    : '<div class="milestone missing" data-event="' +
        esc(key) +
        '"><div class="lineHead">' +
        head +
        "</div></div>";
}
function faithSymbol(items) {
  const live = items.filter((f) => f.rank !== "deprecated");
  const labels = [...new Set(live.map((f) => norm(factText(f))))];
  if (labels.length !== 1) return "";
  const text = labels[0];
  const sign = /orthodox/.test(text)
    ? "☦"
    : /cathol|protest|anglic|luth[ée]r|calvin|chr[ée]ti|christ|baptis|m[ée]thodis|presbyt/.test(
          text,
        )
      ? "✝"
      : /juda|juif|juive/.test(text)
        ? "✡"
        : /islam|sunni|chiism|chiit|musulman/.test(text)
          ? "☪"
          : /bouddh/.test(text)
            ? "☸"
            : /hindou/.test(text)
              ? "ॐ"
              : "";
  return sign
    ? '<span class="sex faith" title="' +
        esc(factText(live[0])) +
        '">' +
        sign +
        "</span>"
    : "";
}
let fullProfile = false,
  countries = null;
function loadCountries() {
  if (countries) return;
  countries = [];
  fetch("/countries.json")
    .then((r) => r.json())
    .then((data) => {
      countries = data.map((rings) => {
        let a = 180,
          b = -180,
          c = 90,
          d = -90;
        for (const [x, y] of rings.flat()) {
          a = Math.min(a, x);
          b = Math.max(b, x);
          c = Math.min(c, y);
          d = Math.max(d, y);
        }
        return { rings, box: [a, c, b, d] };
      });
      if (person && detail.dataset.key === person.id) profile(person);
    })
    .catch(() => {});
}
const inside = (rings, x, y) =>
  rings.some((ring) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i],
        [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
        hit = !hit;
    }
    return hit;
  });
// Carte de fiche : pays colorés selon le séjour, une épingle par lieu.
// « A vécu » reprend les résidences déclarées, « A été » les autres lieux.
function placesCard(facts) {
  const spots = new Map();
  const kinds = {
    residence: "Résidence",
    birthPlace: "Naissance",
    deathPlace: "Décès",
    burial: "Sépulture",
    workPlace: "Travail",
  };
  for (const f of facts) {
    const g = f.place;
    if (
      !kinds[f.kind] ||
      f.rank === "deprecated" ||
      f.alternative ||
      g?.lat == null ||
      g.lon == null
    )
      continue;
    const key = g.lat + "," + g.lon;
    const spot = spots.get(key) || {
      name: String(g.label || "").split(",")[0],
      lat: g.lat,
      lon: g.lon,
      lived: false,
      why: new Set(),
    };
    if (f.kind === "residence") spot.lived = true;
    spot.why.add(
      kinds[f.kind] +
        (f.kind === "residence" && duration(f) ? " · " + duration(f) : ""),
    );
    spots.set(key, spot);
  }
  const points = [...spots.values()].sort((a, b) => b.lat - a.lat);
  if (!points.length) return "";
  loadCountries();
  const W = 360,
    H = 220,
    pad = 40;
  let x0 = Math.min(...points.map((q) => q.lon)),
    x1 = Math.max(...points.map((q) => q.lon)),
    y0 = Math.min(...points.map((q) => q.lat)),
    y1 = Math.max(...points.map((q) => q.lat));
  const kx = Math.cos((((y0 + y1) / 2) * Math.PI) / 180) || 1,
    span = 6;
  if ((x1 - x0) * kx < span) {
    const c = (x0 + x1) / 2;
    x0 = c - span / kx / 2;
    x1 = c + span / kx / 2;
  }
  if (y1 - y0 < span) {
    const c = (y0 + y1) / 2;
    y0 = c - span / 2;
    y1 = c + span / 2;
  }
  const k = Math.min(
    (W - 2 * pad) / ((x1 - x0) * kx),
    (H - 2 * pad) / (y1 - y0),
  );
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  const X = (lon) => W / 2 + (lon - cx) * kx * k,
    Y = (lat) => H / 2 - (lat - cy) * k;
  const view = [
    cx - W / 2 / (kx * k),
    cy - H / 2 / k,
    cx + W / 2 / (kx * k),
    cy + H / 2 / k,
  ];
  let land = "";
  for (const c of countries || []) {
    const [a, b, d, e] = c.box;
    if (d < view[0] || a > view[2] || e < view[1] || b > view[3]) continue;
    const here = points.filter(
      (q) =>
        q.lon >= a &&
        q.lon <= d &&
        q.lat >= b &&
        q.lat <= e &&
        inside(c.rings, q.lon, q.lat),
    );
    land +=
      '<path class="land' +
      (here.some((q) => q.lived) ? " lived" : here.length ? " been" : "") +
      '" d="' +
      c.rings
        .map(
          (ring) =>
            "M" +
            ring
              .map(([x, y]) => X(x).toFixed(1) + " " + Y(y).toFixed(1))
              .join("L") +
            "Z",
        )
        .join("") +
      '"/>';
  }
  const taken = points.map((q) => [
    X(q.lon) - 8,
    Y(q.lat) - 20,
    X(q.lon) + 8,
    Y(q.lat) + 1,
  ]);
  const free = (b) =>
    !taken.some(
      (o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1],
    );
  const pins = points
    .map((q) => {
      const x = X(q.lon),
        y = Y(q.lat),
        w = q.name.length * 7 + 6;
      let label = "";
      for (const right of [x < W - 90, !(x < W - 90)]) {
        const box = right
          ? [x + 9, y - 19, x + 9 + w, y - 3]
          : [x - 9 - w, y - 19, x - 9, y - 3];
        if (box[0] > 2 && box[2] < W - 2 && free(box)) {
          taken.push(box);
          label =
            '<text x="' +
            (x + (right ? 10 : -10)) +
            '" y="' +
            (y - 7) +
            '" text-anchor="' +
            (right ? "start" : "end") +
            '">' +
            esc(q.name) +
            "</text>";
          break;
        }
      }
      return (
        "<g><title>" +
        esc(q.name + " · " + [...q.why].join(", ")) +
        '</title><path class="' +
        (q.lived ? "pinLived" : "pinBeen") +
        '" transform="translate(' +
        x.toFixed(1) +
        " " +
        y.toFixed(1) +
        ')" d="M0 0C-5.5-6-7-9-7-12.5a7 7 0 0 1 14 0C7-9 5.5-6 0 0z"/><circle cx="' +
        x.toFixed(1) +
        '" cy="' +
        (y - 12.5).toFixed(1) +
        '" r="2.6"/>' +
        label +
        "</g>"
      );
    })
    .join("");
  const list = (title, cls, items) =>
    items.length
      ? '<div><h4><i class="' +
        cls +
        '"></i>' +
        title +
        "</h4><ul>" +
        items
          .map(
            (q) =>
              "<li><b>" +
              esc(q.name) +
              "</b><span>" +
              esc([...q.why].join(" · ")) +
              "</span></li>",
          )
          .join("") +
        "</ul></div>"
      : "";
  return (
    '<div class="placesCard"><svg viewBox="0 0 ' +
    W +
    " " +
    H +
    '" role="img" aria-label="Carte des lieux de la personne">' +
    land +
    pins +
    '</svg><div class="placesKey">' +
    list(
      "A vécu",
      "keyLived",
      points.filter((q) => q.lived),
    ) +
    list(
      "A été",
      "keyBeen",
      points.filter((q) => !q.lived),
    ) +
    "</div></div>"
  );
}
function religionMark(f) {
  return (
    '<span class="belief">' +
    icon("religion", 17) +
    "<span>" +
    esc(factText(f)) +
    (f.date || f.end ? "<small>" + esc(duration(f)) + "</small>" : "") +
    "</span></span>"
  );
}
function compactField(key, title, items, render) {
  if (!items.length) return "";
  const grouped = [
    ...groupBy(items, (f) =>
      key === "religion"
        ? JSON.stringify([f.target || f.value, f.date, f.end])
        : f.target || norm(factText(f)),
    ).values(),
  ];
  const summary = grouped
    .map((group) => (render ? render(group[0]) : esc(factText(group[0]))))
    .join(
      key === "religion"
        ? ""
        : key === "given" || key === "language"
          ? " "
          : " · ",
    );
  return (
    '<details class="compactField" data-fold="' +
    key +
    '"><summary><span class="fieldTitle">' +
    title +
    '</span><span class="inlineValues">' +
    summary +
    "</span>" +
    icon("next", 14) +
    "</summary>" +
    grouped.map((group) => proof(group)).join("") +
    "</details>"
  );
}
function sexSymbol(items) {
  const ids = new Set(
    items.filter((f) => f.rank !== "deprecated").map((f) => f.target),
  );
  if (ids.size !== 1) return "";
  const mark = { Q6581097: "♂", Q6581072: "♀" }[[...ids][0]];
  return mark
    ? '<span class="sex" title="' +
        esc(factText(items.find((f) => f.rank !== "deprecated"))) +
        '">' +
        mark +
        "</span>"
    : "";
}
let portraitStore;
async function photoRecord(id, file) {
  portraitStore ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("lignees-public-portraits", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("photos");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const db = await portraitStore;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "photos",
      file === undefined ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("photos");
    const req =
      file === undefined
        ? store.get(id)
        : file === null
          ? store.delete(id)
          : store.put(file, id);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
function bindPortrait(p) {
  const button = $("#portrait");
  const placeholder = button.innerHTML;
  let version = 0;
  async function render() {
    const seq = ++version;
    const file = await photoRecord(p.id);
    if (seq !== version || !button.isConnected) return;
    if (!file) {
      button.innerHTML = placeholder;
      return;
    }
    const img = new Image();
    img.alt = "Portrait de " + p.name;
    const url = URL.createObjectURL(file);
    img.onload = img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
    button.replaceChildren(img);
  }
  render().catch(() => {});
  button.onclick = () => {
    modal(
      "Photo d’identité",
      "<p>" +
        esc(p.name) +
        '</p><p>Photo conservée dans ce navigateur uniquement. Choisissez une image dont vous avez les droits. JPEG, PNG ou WebP, 5 Mo maximum.</p><input id="photoFile" aria-label="Choisir une photo" type="file" accept="image/jpeg,image/png,image/webp"><p role="alert" id="photoError"></p>' +
        (button.querySelector("img")
          ? '<button id="removePhoto">Retirer la photo locale</button>'
          : ""),
    );
    const error = $("#photoError");
    const save = async (file) => {
      try {
        if (file) {
          if (
            !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size > 5000000
          )
            throw Error();
          const bitmap = await createImageBitmap(file);
          bitmap.close();
        }
        await photoRecord(p.id, file);
        await render();
        if (error.isConnected) dialog.close();
      } catch {
        error.textContent =
          "Impossible d’enregistrer la photo. Vérifiez le fichier et le stockage du navigateur.";
      }
    };
    $("#photoFile").onchange = (e) => {
      const file = e.target.files[0];
      if (file) save(file);
    };
    if ($("#removePhoto")) $("#removePhoto").onclick = () => save(null);
  };
}
function profile(p) {
  const same = detail.dataset.key === p.id,
    prev = same ? detail.scrollTop : 0;
  const toggles = new Map();
  const foldKeys = (fn) => {
    const seen = new Map();
    for (const el of detail.querySelectorAll("details")) {
      const parent = el.closest("[data-fold]")?.dataset.fold || "";
      const n = seen.get(parent) ?? 0;
      seen.set(parent, n + 1);
      fn(el, parent + ":" + n);
    }
  };
  if (same && detail.dataset.full === String(fullProfile))
    foldKeys((el, key) => toggles.set(key, el.open));
  const facts = p.facts || [],
    links = (p.links || [])
      .filter((l) => l.other)
      .sort((a, b) => dated({ date: a.other.birth }, { date: b.other.birth }));
  const relatives = groupBy(links, (l) => l.other.id);
  const fields = new Map(),
    evidence = new Map();
  for (const f of facts) {
    let key = f.kind;
    if (key === "archive") {
      if (f.label.includes("naissance")) key = "birth";
      else if (f.label.includes("décès")) key = "death";
      else if (f.label.includes("notice réciproque")) key = "gnd";
      else {
        const id = f.value?.match(/^Q\d+/)?.[0];
        if (relatives.has(id)) {
          if (!evidence.has(id)) evidence.set(id, []);
          evidence.get(id).push(f);
          continue;
        }
      }
    }
    if (!fields.has(key)) fields.set(key, []);
    fields.get(key).push(f);
  }
  const take = (k) => {
    const list = fields.get(k) || [];
    fields.delete(k);
    return list;
  };
  const lives = Object.fromEntries(
    ["birth", "death"].map((k) => [
      k,
      eventLine(
        k,
        titles[k],
        [...take(k), ...take(k + "Place")],
        p[k],
        p[k + "Note"],
        p[k + "Gregorian"],
        p[k + "Julian"],
      ),
    ]),
  );
  const graves = [
    ...groupBy(take("burial"), (f) => f.target || norm(factText(f))).values(),
  ];
  const resting = graves
    .map((g) => eventLine("burial", "Sépulture", g, g[0].date))
    .join("");
  const category = (l) =>
    isParent(l)
      ? l.to === p.id
        ? "Parents"
        : "Enfants"
      : ["spouse", "divorce", "partner"].includes(l.kind)
        ? "Unions"
        : ["sibling", "twin"].includes(l.kind)
          ? "Fratrie"
          : "Autres liens";
  const buckets = groupBy([...relatives.values()], (ls) => category(ls[0]));
  let family = "";
  for (const title of [
    "Parents",
    "Unions",
    "Enfants",
    "Fratrie",
    "Autres liens",
  ]) {
    const groups = buckets.get(title);
    if (!groups) continue;
    family +=
      '<div class="kin"><h4>' +
      title +
      "</h4>" +
      groups
        .map((ls) => {
          const q = ls[0].other;
          const types = [
            ...new Set(
              ls.map((l) =>
                l.kind==="adoptive" ? relation(l,p.id) :
                l.role === "father" && l.to === p.id
                  ? qualifiedTitle(l, "Père")
                  : l.role === "mother" && l.to === p.id
                    ? qualifiedTitle(l, "Mère")
                    : relation(l, p.id),
              ),
            ),
          ];
          const refs = evidence.get(q.id) || [];
          const warning = [
            ...new Set(
              ls.flatMap((l) => l.issues ?? (l.warning ? [l.warning] : [])),
            ),
          ].join(" · ");
          const extra = types.filter(
            (t) => !["Parent", "Enfant", "Fratrie"].includes(t),
          );
          return (
            '<div class="relative">' +
            row(
              q,
              [...extra, life(q)]
                .filter(
                  (x) => x,
                )
                .join(" · "),
            ) +
            '<details class="kinProof"><summary title="Références" aria-label="Références pour ' +
            esc(q.name) +
            '">' +
            icon("book", 16) +
            "</summary><div>" +
            ls
              .map((l) => {
                if(l.familyProof)return '<p class="bio">'+esc(l.familyProof)+'</p>';
                const urls = l.sources?.length ? l.sources : [l.source];
                return urls
                  .map((url, i) =>
                    source(
                      url,
                      (l.sourceNotes?.[i] === "fratrie non biologique"
                        ? "Fratrie non biologique"
                        : relationType(l, p.id) +
                          (l.sourceNotes?.[i]
                            ? " · " + l.sourceNotes[i]
                            : "")) +
                        (urls.length > 1 ? " (" + (i + 1) + ")" : ""),
                    ),
                  )
                  .join("");
              })
              .join("") +
            proof(refs) +
            "</div></details>" +
            (warning
              ? '<small class="kinWarning">' + esc(warning) + "</small>"
              : "") +
            (ls.some(l => l.kind === "cousin") && familyMember(p.id)
              ? '<button class="kinRoute" data-route="' + esc(q.id) + '">Voir le chemin familial</button>'
              : "") +
            "</div>"
          );
        })
        .join("") +
      "</div>";
  }
  const field = (k) => factList(k, take(k));
  const name = capital(p.headingName || p.name);
  const relative = familyMember(p.id);
  // Fiche de famille : chaque note de recherche rejoint la ligne qu’elle documente.
  const research = relative ? [...(p.research || [])] : [];
  const researchNote = (r) =>
    '<div class="evidence"><b>' +
    esc(r.title) +
    "</b><small>" +
    esc(r.detail) +
    "</small>" +
    (r.url ? source(r.url, r.ref) : "") +
    "</div>";
  const notesFor = (test) => {
    const hits = research.filter((r) => test.test(norm(r.title)));
    for (const r of hits) research.splice(research.indexOf(r), 1);
    return hits.map(researchNote).join("");
  };
  const withNotes = (html, notes, key, title) =>
    !notes
      ? html
      : html
        ? html.replace(/<\/details>$/, notes + "</details>")
        : profileLine(key, title, "Recherche en cours", notes);
  const description = tidy(p.description);
  const subtitle = french(p.descriptionFr ?? description).replace(
    /\s*\((\d{3,4})\s*[-–—]\s*(\d{3,4})\)$/,
    (s, a, b) => (a === year(p.birth) && b === year(p.death) ? "" : s),
  );
  const inference = facts.find((f) => f.inferred && f.label === "Visibilité");
  const summary = subtitle
    ? subtitle[0].toLocaleUpperCase("fr") + subtitle.slice(1)
    : "";
  const deferred = [];
  const labelled = (kind) =>
    take(kind).filter((f) => {
      if (f.rank !== "deprecated" && f.value && !/^Q\d+$/.test(f.value))
        return true;
      deferred.push(f);
      return false;
    });
  const given = labelled("given"),
    familyNames = labelled("family"),
    maiden = labelled("maiden"),
    sex = take("gender"),
    birthNames = take("birthName"),
    languages = labelled("language"),
    religions = labelled("religion"),
    offices = take("office");
  if (given.every((f) => /^\d+$/.test(f.qualifiers?.P1545?.[0])))
    given.sort(
      (a, b) => Number(a.qualifiers.P1545[0]) - Number(b.qualifiers.P1545[0]),
    );
  const fullName = norm(
    [...new Set([...given, ...familyNames].map(factText))].join(" "),
  );
  const variants = birthNames.filter(
    (f) =>
      ![
        fullName,
        norm(p.name),
        norm(given.map(factText).join(" ")),
        ...familyNames.map((n) => norm(factText(n))),
        ...maiden.map((n) => norm(factText(n))),
        ...maiden.map((n) => norm([...given, n].map(factText).join(" "))),
      ].includes(norm(factText(f))),
  );
  const repeated = birthNames.filter((f) => !variants.includes(f));
  const givenReview = facts.find(
    (f) =>
      f.localOnly &&
      f.kind === "archive" &&
      f.rank !== "deprecated" &&
      f.reviewOf &&
      given.some((g) => g.source === f.reviewOf),
  );
  const groups = (list) => [
    ...groupBy(list, (f) => f.target || norm(factText(f))).values(),
  ];
  // Même ordre et mêmes lignes pour toutes les fiches, quelle que soit la source.
  const line = (key, title, items, render, joiner = " · ", note = "") => {
    const sets = groups(items);
    return profileLine(
      key,
      title,
      sets
        .map((g) => {
          const periods = [...new Set(g.map(duration).filter(Boolean))];
          return (
            (render ? render(g[0]) : esc(factText(g[0]))) +
            (g.every((f) => f.rank === "deprecated") ? " · contesté" : "") +
            (periods.length && !render
              ? " <small>" + esc(periods.join(" · ")) + "</small>"
              : "")
          );
        })
        .join(joiner),
      sets.map(proof).join(""),
      "",
      note,
    );
  };
  const faith = religions,
    baptism = take("baptism"),
    jobs = take("occupation"),
    homes = take("residence"),
    works = take("workPlace");
  const unionNotes = notesFor(/^(mariage|union|divorce|pacs)/);
  const unions = (buckets.get("Unions") || []).map((ls, i) => {
    const q = ls[0].other,
      split = ls.some((l) => l.kind === "divorce");
    return profileLine(
      split ? "divorce" : "spouse",
      (split ? "Divorce" : ls[0].kind === "partner" ? "Union" : "Mariage") +
        " avec " +
        q.name,
      "",
      ls
        .flatMap((l) => (l.sources?.length ? l.sources : [l.source]))
        .filter(Boolean)
        .map((url) => source(url, "Source"))
        .join("") +
        ls
          .filter((l) => l.familyProof)
          .map((l) => '<p class="bio">' + esc(l.familyProof) + "</p>")
          .join("") +
        (i ? "" : unionNotes),
      life(q),
    );
  });
  const card = (rows) => {
    const shown = rows.filter(
      (r) => r && (fullProfile || !r.includes('class="milestone missing"')),
    );
    return shown.length
      ? '<div class="milestones">' + shown.join("") + "</div>"
      : "";
  };
  const block = (title, body) =>
    body ? '<h3 class="lineTitle">' + title + "</h3>" + body : "";
  const event = (k, title, html) => html || profileLine(k, title, "");
  const identity = card([
    line("given", "Prénoms", given, null, " ", givenReview?.value),
    line("maiden", "Nom de jeune fille", maiden),
    line("birthName", "Nom de naissance", variants),
    line("alias", "Autres noms", take("alias")),
    line("title", "Titres", take("title")),
    line("country", "Citoyenneté", take("country"), countryMark, " "),
    line("language", "Langues parlées", languages, languageMark, " "),
    // Sans symbole connu, la conviction garde sa ligne pour ne pas disparaître.
    faith.length && !faithSymbol(faith)
      ? line("religion", "Conviction", faith, religionMark)
      : "",
  ]);
  const milestones = card([
    event(
      "birth",
      "Naissance",
      withNotes(lives.birth, notesFor(/^naissance/), "birth", "Naissance"),
    ),
    baptism.length
      ? profileLine(
          "baptism",
          "Baptême",
          "",
          proof(baptism),
          euro(baptism.find((f) => f.rank !== "deprecated")?.date),
        )
      : profileLine("baptism", "Baptême", ""),
    ...(unions.length
      ? unions
      : [
          unionNotes
            ? profileLine("spouse", "Mariage", "Recherche en cours", unionNotes)
            : profileLine("spouse", "Mariage", ""),
        ]),
    event(
      "death",
      "Décès",
      withNotes(lives.death, notesFor(/^d[ée]c[èe]s/), "death", "Décès"),
    ),
    line("cause", "Cause du décès", take("cause")),
    event("burial", "Sépulture", resting),
  ]);
  const career = card([
    line("education", "Formation", take("education")),
    line("occupation", "Professions", jobs),
    line("office", "Fonctions", offices),
    line("workPlace", "Lieux de travail", works),
  ]);
  const placesMap = placesCard([...facts]);
  const lodgings =
    !placesMap && homes.length ? card([line("pin", "Résidences", homes)]) : "";
  const originUrl =
    p.source ||
    (/^Q[1-9]\d*$/.test(p.id) ? "https://www.wikidata.org/wiki/" + p.id : "");
  const origin = p.source
    ? sourceName(p.source)
    : originUrl
      ? "Wikidata"
      : "Famille";
  const records = card([
    line("archive", "Notices d’autorité", take("archive")),
    line("gnd", "Identifiant GND", take("gnd")),
    line("commons", "Photographies", take("commons")),
    profileLine(
      "book",
      "Source de la fiche",
      esc(origin),
      '<div class="evidence"><div>' +
        (originUrl ? source(originUrl, origin) : "") +
        '<button id="discovery">' +
        (relative ? "Réseau familial ↗" : "Réseau Wikidata ↗") +
        "</button></div></div>" +
        proof([...sex, ...faith, ...familyNames, ...repeated, ...deferred]),
    ),
  ]);
  // Ce qui ne documente aucune ligne précise garde le même format de ligne.
  const inquiries = card(
    research.map((r) =>
      profileLine(
        /nom|homonyme/.test(norm(r.title)) ? "given" : "find",
        r.title,
        esc(r.detail),
        r.url ? '<div class="evidence">' + source(r.url, r.ref) + "</div>" : "",
      ),
    ),
  );
  const rest = [...fields.keys()].map(field).join("");
  const job = [
    ...new Set(
      jobs
        .filter((f) => f.rank !== "deprecated")
        .map((f) => capital(factText(f))),
    ),
  ]
    .slice(0, 2)
    .join(" · ");
  detail.dataset.key = p.id;
  detail.dataset.full = fullProfile;
  detail.innerHTML =
    '<div class="personHead"><button id="portrait" title="Photo d’identité locale" aria-label="Gérer la photo d’identité">' +
    portrait(p) +
    "</button>" +
    "<div><h1>" +
    esc(name) +
    '</h1><span class="lifeLine">' +
    esc(life(p)) +
    " " +
    sexSymbol(sex) +
    faithSymbol(faith) +
    "</span>" +
    (job ? '<span class="jobLine">' + esc(job) + "</span>" : "") +
    '</div><button id="dismiss" aria-label="Fermer la fiche">' +
    icon("close", 17) +
    "</button></div>" +
    (p.tradition
      ? '<aside class="traditionNotice" role="note"><strong><span aria-hidden="true">⚠</span> Figure ' +
        esc(p.tradition) +
        "</strong>La source fait référence à une tradition. La présence de cette figure dans l’arbre ne prouve pas une filiation historique.</aside>"
      : "") +
    (summary && norm(summary) !== norm(job)
      ? '<p class="bio">' + esc(summary) + "</p>"
      : "") +
    (p.suggestedName
      ? '<p class="bio"><strong>Nom suggéré · à confirmer</strong></p>'
      : "") +
    (inference?.value && !p.death
      ? '<p class="bio">' + esc(inference.value) + " · Date inconnue</p>"
      : "") +
    (relative ? reviewPanel(relative) + testimonyPanel(relative) : "") +
    block(
      "Identité",
      identity && '<div class="identityList">' + identity + "</div>",
    ) +
    block("Repères de vie", milestones) +
    block("Parcours", career) +
    block("Lieux", placesMap + lodgings) +
    block(
      "Famille",
      family
        ? '<div class="kinCard">' + family + "</div>"
        : fullProfile
          ? '<p class="noKin">Aucun lien familial documenté.</p>'
          : "",
    ) +
    block("Recherches", inquiries) +
    block("Archives", records) +
    '<button id="fullProfile" aria-pressed="' +
    fullProfile +
    '">' +
    (fullProfile ? "Masquer les lignes vides" : "Voir la fiche complète") +
    "</button>" +
    (p.quality
      ? fold(
          "quality",
          "Complétude · " + p.quality.score + " %",
          '<p class="bio">' +
            [
              p.quality.missing.length
                ? "À compléter · " + p.quality.missing.join(", ")
                : "Tous les critères sont renseignés",
              ...p.quality.issues.map((x) => "À vérifier · " + x),
              "Ce score mesure les rubriques renseignées, indépendamment de leur fiabilité.",
            ]
              .map(esc)
              .join("<br>") +
            "</p>",
        )
      : "") +
    fold("other", "Autres informations", rest) +
    (((p.noticeSource || norm(subtitle) !== norm(description)) &&
      description) ||
    (p.originalName && p.originalName !== p.name)
      ? fold(
          "original",
          "Notice originale",
          '<p class="bio">' +
            (p.originalName !== p.name
              ? esc(p.originalName || "") + "<br>"
              : "") +
            esc(p.description || "") +
            "</p>",
        )
      : "");
  foldKeys((el, key) => {
    if (toggles.has(key)) el.open = toggles.get(key);
  });
  detail.scrollTop = prev;
  $("#dismiss").onclick = () => panel(false);
  $("#discovery").onclick = () => openWeb(p.id);
  $("#fullProfile").onclick = () => {
    fullProfile = !fullProfile;
    profile(p);
  };
  if (relative) {
    for (const button of detail.querySelectorAll("[data-route]"))
      button.onclick = () => {
        follow(false);
        compare(button.dataset.route);
      };
    $("#portrait").disabled = true;
    $("#portrait").title = "Fiche privée";
  } else bindPortrait(p);
}
let syncedView = null;
function mergeEvents(previous, patch, g) {
  if (patch.fullEvents) return patch.events;
  const changed = new Set(
    patch.people.filter((p) => !p.masked).map((p) => p.id),
  );
  const affected = previous.filter((e) => changed.has(e.id));
  if (!affected.length && !patch.events.length) return previous;
  const order = new Map(g.people.map((p, i) => [p.id, i]));
  const direction = patch.view === "map" ? -1 : 1;
  const compare = (a, b) => direction * (order.get(a.id) - order.get(b.id));
  const updates = patch.events.sort(compare);
  if (JSON.stringify(affected) === JSON.stringify(updates)) return previous;
  const result = [];
  let i = 0;
  for (const e of previous) {
    if (changed.has(e.id)) continue;
    while (i < updates.length && compare(updates[i], e) < 0)
      result.push(updates[i++]);
    result.push(e);
  }
  while (i < updates.length) result.push(updates[i++]);
  return result;
}
// The directory only needs fields already in the graph. Retain the sorted
// rows and insert changed names in order without fetching a second catalogue.
const frenchOrder = new Intl.Collator("fr", { sensitivity: "base" });
function directoryRows(g, previous) {
  const linked = new Set();
  for (const e of g.links) {
    linked.add(e.from);
    linked.add(e.to);
  }
  const byId = new Map(g.people.map((p) => [p.id, p]));
  const compare = (a, b) =>
    Number(!!a.masked) - Number(!!b.masked) ||
    frenchOrder.compare(a.name, b.name) ||
    a.id.localeCompare(b.id);
  const old = [];
  for (const p of previous) {
    const value = byId.get(p.id);
    if (!value || value.name !== p.name || value.masked !== p.masked) continue;
    byId.delete(p.id);
    const isolated = !linked.has(p.id);
    old.push(
      p.isolated === isolated &&
        p.tradition === value.tradition &&
        p.birth === value.birth &&
        p.death === value.death &&
        p.birthNote === value.birthNote &&
        p.birthPeriod === value.birthPeriod &&
        p.deathPeriod === value.deathPeriod &&
        p.deathNote === value.deathNote
        ? p
        : { ...value, isolated },
    );
  }
  const fresh = Array.from(byId.values(), (p) => ({
    ...p,
    isolated: !linked.has(p.id),
  })).sort(compare);
  if (!old.length) return fresh;
  if (!fresh.length) return old;
  const rows = [];
  let i = 0;
  for (const p of old) {
    while (i < fresh.length && compare(fresh[i], p) < 0) rows.push(fresh[i++]);
    rows.push(p);
  }
  while (i < fresh.length) rows.push(fresh[i++]);
  return rows;
}
async function refresh() {
  if (lifecycle.signal.aborted) return;
  if (loading) {
    refreshPending = true;
    return;
  }
  if (stats && !stats.people) return;
  loading = true;
  const id = selected,
    revision = stats?.revision,
    version = requestVersion;
  try {
    const view = showAll
      ? tab === "map"
        ? "map"
        : tab === "time"
          ? "history"
          : ""
      : "";
    const previous = syncedView?.events === places ? syncedView.view : "";
    const [patch, p, personal] = await Promise.all([
      graph &&
      graph.revision === revision &&
      graph.epoch === stats?.epoch &&
      (!view || previous === view)
        ? null
        : api("sync", {
            ...(graph
              ? {
                  since: graph.revision,
                  epoch: graph.epoch,
                  locks: graph.locks,
                }
              : {}),
            view,
            previous,
          }),
      api("person", { id }),
      !view && tab === "time"
        ? api("history", { id })
        : !view && tab === "map"
          ? api("map", { id })
          : null,
    ]);
    if (version !== requestVersion) return;
    const g = patch ? mergeGraph(graph, patch) : graph;
    const m = view
      ? patch
        ? mergeEvents(places, patch, g)
        : places
      : personal;
    if (!p?.id || !g?.people?.length) {
      empty("Aucune fiche disponible pour cette sélection.");
      return;
    }
    if (JSON.stringify(person) !== JSON.stringify(p)) {
      profile(p);
      person = p;
    }
    if (patch) {
      g.revision = patch.revision;
      g.epoch = patch.epoch;
      g.locks = patch.locks;
    }
    syncedView = view ? { view, events: m } : null;
    const same =
      graph === g &&
      (!m ||
        m === places ||
        (!view && JSON.stringify(m) === JSON.stringify(places)));
    const list = tab === "catalog";
    if (list && (graph !== g || !catalog.length))
      catalog = directoryRows(g, catalog);
    if (!graph && !saved && tab === "tree" && g.people.length >= 500)
      zoomToSelection = true;
    if (!same || !graph) graph = g;
    if (m) places = m;
    if (!list && same && !fit && !selectedRefresh) return;
    selectedRefresh = false;
    draw();
  } catch (e) {
    if (version === requestVersion && !person)
      empty("En attente de la fiche publique…");
  } finally {
    loading = false;
    if (refreshPending) {
      refreshPending = false;
      setTimeout(refresh, 100);
    }
  }
}
const modal = (title, body) => {
  dialog.innerHTML =
    '<div class="split"><h2 id="modal-heading">' +
    esc(title) +
    '</h2><button id="close" aria-label="Fermer">' +
    icon("close") +
    "</button></div>" +
    body;
  // Only informative windows let the spectator tour run underneath.
  dialog.dataset.passive = "";
  $("#close").onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
};
function comparisonTree(g, a, b) {
  const route = g.people.length
    ? g.people
    : graph.people.filter((p) => p.id === a || p.id === b);
  const subset = new Map(route.map((p) => [p.id, p]));
  const links = g.links.slice();
  // Keep the shortest path, adding only explicitly documented shared parents of siblings.
  for (const edge of g.links.filter((e) => e.kind === "sibling")) {
    const parents = graph.links.filter(
      (e) => isParent(e) && e.to === edge.from,
    );
    for (const first of parents) {
      const second = graph.links.find(
        (e) => isParent(e) && e.to === edge.to && e.from === first.from,
      );
      if (second && !subset.has(first.from)) {
        subset.set(
          first.from,
          graph.people.find((p) => p.id === first.from),
        );
        links.push(first, second);
      }
    }
  }
  const layout = forestLayout({ people: [...subset.values()], links });
  let w,
    h,
    content = "";
  if (layout.components.length) {
    const c = layout.components[0];
    w = c.w - 100;
    h = c.h - 100;
    content =
      '<g class="branches">' +
      c.svg +
      "</g>" +
      c.nodes
        .map(({ p, x, y }) => forestCard(p, x, y, 1, p.id === a || p.id === b))
        .join("");
  } else {
    w = route.length * 206;
    h = 145;
    content = route
      .map((p, i) =>
        forestCard(p, (i - (route.length - 1) / 2) * 206, 0, 1, true),
      )
      .join("");
  }
  const k = Math.min(
    1,
    Math.max(
      0.61,
      Math.min((innerWidth * 0.94 - 56) / w, (innerHeight * 0.49) / h),
    ),
  );
  return (
    '<div class="comparison"><svg aria-label="Arbre de comparaison" width="' +
    w * k +
    '" height="' +
    h * k +
    '" viewBox="' +
    [-w / 2, -h / 2, w, h].join(" ") +
    '">' +
    content +
    "</svg></div>"
  );
}
async function compare(to) {
  const a = selected;
  modal("Lien de parenté", '<p class="sub">Recherche du chemin…</p>');
  try {
    const g = await api("path", { a, b: to });
    if (!dialog.open) return;
    const n = g.people.length - 1;
    const privatePath = !!familyMember(a) && !!familyMember(to);
    const uncertain = g.links.some(e => e.inferred);
    modal(
      "Lien de parenté",
      n < 0
        ? '<p class="sub">Aucun chemin connu pour le moment.</p>' +
            comparisonTree(g, a, to)
        : '<p class="sub">' +
            n +
            " lien" +
            (n > 1 ? "s" : "") +
            (privatePath
              ? uncertain ? " · Chemin possible, à confirmer"
                : g.links.some(e => e.kind === "cousin") ? " · Ascendance commune inconnue" : " · Chemin familial"
              : g.kinship
              ? " · Degré de filiation " + g.kinship.degree
              : " · Degré de filiation inconnu") +
            "</p>" +
            comparisonTree(g, a, to) +
            (g.common?.length
              ? '<details open class="route"><summary>Ancêtres communs les plus proches · ' +
                g.common.length +
                "</summary>" +
                g.common.map((p) => row(p)).join("") +
                "</details>"
              : "") +
            '<details class="route"' + (privatePath ? " open" : "") + '><summary>Chemin et références</summary>' +
            g.people
              .map(
                (p, i) =>
                  (i
                    ? '<div class="split"><span class="muted">' +
                      esc(relation(g.links[i - 1], g.people[i - 1].id)) +
                      "</span>" +
                      (privatePath
                        ? '<span class="' + (g.links[i-1].inferred ? "kinWarning" : "muted") + '">' +
                          esc((g.links[i-1].inferred ? "À confirmer · " : "") + (g.links[i-1].familyProof || "")) + "</span>"
                        : source(g.links[i - 1].source)) +
                      "</div>"
                    : "") + row(p),
              )
              .join("") +
            "</details>",
    );
  } catch {
    if (dialog.open)
      modal("Lien de parenté", '<p class="sub">Chemin indisponible.</p>');
  }
}
function search(pair = false) {
  follow(false);
  modal(
    pair ? "Comparer avec " + person.name : "Rechercher",
    '<input type="search" aria-label="Nom à chercher" placeholder="Nom, prénom ou identifiant…"><div class="results"></div>',
  );
  const input = $("dialog input"),
    out = $(".results");
  let timer;
  async function find() {
    const q = input.value;
    try {
      const found = await api("search", { q });
      if (input.value !== q) return;
      out.innerHTML =
        found.map((p) => row(p)).join("") ||
        '<p class="sub">Aucun résultat.</p>';
      if (pair)
        out.querySelectorAll("button").forEach(
          (button) =>
            (button.onclick = (e) => {
              e.stopPropagation();
              compare(button.dataset.id);
            }),
        );
    } catch {
      out.textContent = "Recherche indisponible.";
    }
  }
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(find, 140);
  };
  input.focus();
  find();
}
$("#find").onclick = () => search();
document.addEventListener(
  "click",
  (e) => {
    if (
      (e.type === "keydown" || !moved) &&
      (expandCluster(e) || familyDetail(e))
    )
      return;
    const badge = e.target.closest("[data-hidden]");
    if (badge && !moved) {
      showHidden(badge);
      return;
    }
    const target = e.target.closest("[data-id]");
    if (!target || (moved && stage.contains(target))) return;
    if (dialog.open) dialog.close();
    select(target.dataset.id);
  },
  { signal: lifecycle.signal },
);
for (const button of document.querySelectorAll("[data-tab]"))
  button.onclick = () => {
    if (button.dataset.tab === tab) return;
    tab = button.dataset.tab;
    zoomToSelection = tab === "tree" && graph?.people.length >= 500;
    for (const b of document.querySelectorAll("[data-tab]"))
      b.setAttribute("aria-pressed", String(b === button));
    requestVersion++;
    $("#action").hidden = true;
    syncedView = null;
    stage.replaceChildren();
    showAll = false;
    if (tab === "map") {
      places = [];
      loadWorld();
    }
    if (tab === "time") places = [];
    if (tab !== "time") {
      chronology = null;
      const list = $("#events");
      list.onscroll = list.onkeydown = null;
      list.replaceChildren();
    }
    if (tab === "catalog") {
      catalog = [];
      freeOnly = false;
    }
    reset();
    refresh();
  };
function showHidden(badge) {
  const id = badge.closest("[data-id]").dataset.id;
  const hidden = new Set(badge.dataset.hidden.split(","));
  const relatives = graph.people
    .filter((p) => hidden.has(p.id))
    .sort((a, b) => dated({ date: a.birth }, { date: b.birth }));
  const name = graph.people.find((p) => p.id === id).name;
  modal(
    "Proches de " + name,
    relatives
      .map((p) => {
        if (p.masked && p.pendingIdentity)
          return '<div class="row">Identité à vérifier</div>';
        if (p.masked)
          return '<div class="row" aria-label="Fiche privée">🔒</div>';
        const edges = graph.links.filter(
          (l) =>
            (l.from === id && l.to === p.id) ||
            (l.to === id && l.from === p.id),
        );
        return row(
          p,
          [...new Set(edges.map((l) => relation(l, id))), life(p)]
            .filter(Boolean)
            .join(" · "),
        );
      })
      .join(""),
  );
}
function loadWorld() {
  if (world) return;
  fetch("/world.json")
    .then((r) => r.json())
    .then((data) => {
      world = data
        .map((r) => {
          let previous = r[0][0];
          return (
            "M" +
            r
              .map(([x, y]) => {
                x += 360 * Math.round((previous - x) / 360);
                previous = x;
                return x + " " + y;
              })
              .join("L") +
            "Z"
          );
        })
        .join("");
      if (tab === "map") draw();
    })
    .catch(() => {});
}
function draw() {
  if (!renderFrame)
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      if (gestureBase) {
        gestureBase = null;
        clearTimeout(settleTimer);
        stage.style.transform = "";
        stage.classList.remove("moving");
      }
      width = workspace.clientWidth;
      height = workspace.clientHeight;
      if (!person || !graph) return;
      empty("");
      $("#action").hidden = true;
      $("#caption").textContent = "";
      workspace.setAttribute(
        "aria-label",
        {
          catalog: "Toutes les fiches",
          tree: "Graphe de parenté",
          circle: "Anneaux des générations",
          time: "Chronologie",
          map: "Carte géographique",
        }[tab],
      );
      $("#events").hidden = tab !== "time";
      $("#styles").hidden = true;
      stage.toggleAttribute("hidden", tab === "time");
      $(".zoom").hidden = tab === "time";
      if (tab === "catalog") directory();
      else if (tab === "time") timeline();
      else if (tab === "map") atlas();
      else tree();
      $("#percent").textContent =
        tab === "map"
          ? "× " + pos.k.toLocaleString("fr-FR", { maximumFractionDigits: 1 })
          : Math.round(
              100 * (tab === "circle" && pos.k === 1 ? pos.ring || 1 : pos.k),
            ) + " %";
      stage.dataset.focus = selected;
      stage.dataset.zoom = pos.k;
      stage.dataset.ring = pos.ring || 1;
      stage.dataset.x = pos.x;
      stage.dataset.y = pos.y;
    });
}
function action(text, fn) {
  const b = $("#action");
  b.textContent = text;
  b.hidden = false;
  b.onclick = fn;
}
// During a gesture reuse the current SVG, then recompute visible detail once.
let gestureBase, settleTimer;
function cameraFrame() {
  const ring =
    tab === "circle" && pos.k === 1 && stage.dataset.shape === "circle";
  if (
    !graph ||
    graph.people.length < 500 ||
    (!ring && !["tree", "catalog", "map"].includes(tab)) ||
    !stage.dataset.zoom ||
    busyLayout
  )
    return draw();
  gestureBase ??= {
    x: Number(stage.dataset.x),
    y: Number(stage.dataset.y),
    k: Number(ring ? stage.dataset.ring : stage.dataset.zoom),
  };
  const scale = ring ? pos.ring || 1 : pos.k;
  const r = gestureBase.k / scale;
  const midY = ring ? (height - 44) / 2 : height / 2;
  // Move the last drawing as one composited layer. Rebuilding or repainting
  // thousands of SVG elements on each pointer event made large trees stutter.
  const left = width / 2 + gestureBase.x - (width / 2 + pos.x) * r,
    top = midY + gestureBase.y - (midY + pos.y) * r;
  gestureBase.view = { x: left, y: top, r };
  stage.classList.add("moving");
  stage.style.transform =
    "translate(" + -left / r + "px," + -top / r + "px) scale(" + 1 / r + ")";
  stage.dataset.zoom = pos.k;
  stage.dataset.x = pos.x;
  stage.dataset.y = pos.y;
  $("#percent").textContent =
    tab === "map" ? "× " + pos.k.toFixed(1) : Math.round(100 * scale) + " %";
  clearTimeout(settleTimer);
  settleTimer = setTimeout(draw, 110);
}
lifecycle.signal.addEventListener("abort", () => clearTimeout(settleTimer), {
  once: true,
});
function zoom(factor, px = width / 2, py = height / 2) {
  const next = Math.min(
      tab === "map" ? 180 : 5,
      Math.max(
        tab === "tree" || tab === "catalog"
          ? tab === "tree" &&
            (packed?.source?.components[0]?.descent ||
              packed?.points.size > 15000)
            ? 0.000001
            : 0.001
          : tab === "circle"
            ? 1
            : tab === "map"
              ? 1
              : 0.09,
        pos.k * factor,
      ),
    ),
    r = next / pos.k;
  if (tab === "circle") {
    if (next === 1 || pos.k === 1) {
      pos.x = pos.y = 0;
      pos.ring = 1;
    } else if (next >= 2.8 && pos.k >= 2.8) {
      const ratio = (next - 1.8) / (pos.k - 1.8);
      pos.x = (px - width / 2) * (1 - ratio) + pos.x * ratio;
      pos.y = (py - (height - 44) / 2) * (1 - ratio) + pos.y * ratio;
    }
    pos.k = next;
    fit = false;
    draw();
    return;
  }
  pos.x = (px - width / 2) * (1 - r) + pos.x * r;
  pos.y = (py - height / 2) * (1 - r) + pos.y * r;
  pos.k = next;
  fit = false;
  cameraFrame();
}
let start = null,
  moved = false;
stage.onpointerdown = (e) => {
  moved = false;
  start = [e.clientX, e.clientY, pos.x, pos.y];
};
stage.onpointermove = (e) => {
  if (!start) return;
  if (!moved && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 4)
    return;
  moved = true;
  follow(false);
  stage.setPointerCapture(e.pointerId);
  stage.classList.add("dragging");
  pos.x = start[2] + e.clientX - start[0];
  pos.y = start[3] + e.clientY - start[1];
  fit = false;
  cameraFrame();
};
stage.onpointerup = stage.onpointercancel = () => {
  start = null;
  stage.classList.remove("dragging");
};
stage.onwheel = (e) => {
  e.preventDefault();
  follow(false);
  const b = workspace.getBoundingClientRect();
  const px = e.clientX - b.left,
    py = e.clientY - b.top;
  if (tab === "circle" && pos.k === 1) {
    const old = pos.ring || 1,
      next = Math.min(
        24,
        Math.max(
          1,
          old * Math.exp(-Math.max(-160, Math.min(160, e.deltaY)) * 0.002),
        ),
      );
    if (next > 2.5) {
      const ratio = gestureBase ? gestureBase.k / old : 1;
      const box = gestureBase?.view || { x: 0, y: 0 };
      const x = px * ratio + box.x,
        y = py * ratio + box.y;
      let nearest = null,
        best = 30 * ratio;
      for (const el of stage.querySelectorAll("circle[data-id]")) {
        const d = Math.hypot(x - el.cx.baseVal.value, y - el.cy.baseVal.value);
        if (d < best) {
          best = d;
          nearest = el.dataset.id;
        }
      }
      if (nearest) {
        select(nearest);
        return;
      }
    }
    const ratio = next / old;
    pos.x = next === 1 ? 0 : (px - width / 2) * (1 - ratio) + pos.x * ratio;
    pos.y =
      next === 1 ? 0 : (py - (height - 44) / 2) * (1 - ratio) + pos.y * ratio;
    pos.ring = next;
    fit = false;
    cameraFrame();
    return;
  }
  zoom(e.deltaY < 0 ? 1.14 : 0.88, px, py);
};
stage.onkeydown = (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    if (
      (e.type === "keydown" || !moved) &&
      (expandCluster(e) || familyDetail(e))
    )
      return;
    const badge = e.target.closest("[data-hidden]");
    if (badge) {
      showHidden(badge);
      return;
    }
    const p = e.target.closest("[data-id]");
    if (p) select(p.dataset.id);
  }
};
$("#plus").onclick = () => {
  follow(false);
  zoom(1.25);
};
$("#minus").onclick = () => {
  follow(false);
  zoom(0.8);
};
$("#locate").onclick = () => {
  if (!person) return;
  follow(false);
  if (tab === "map") {
    showAll = false;
    requestVersion++;
    places = [];
    reset();
    refresh();
    return;
  }
  if (tab === "circle") {
    pos = { x: 0, y: 0, k: 2.9 };
    fit = false;
    draw();
    return;
  }
  if (tab === "catalog") {
    freeOnly = false;
    const cols = Math.max(
      1,
      Math.ceil(
        Math.sqrt((catalog.length * width * 0.5) / Math.max(1, height - 64)),
      ),
    );
    const i = catalog.findIndex((p) => p.id === selected);
    if (i < 0) return;
    pos = {
      x: -((i % cols) - (cols - 1) / 2) * 194,
      y:
        -(Math.floor(i / cols) - (Math.ceil(catalog.length / cols) - 1) / 2) *
          96 +
        24,
      k: 1,
    };
    fit = false;
    draw();
    return;
  }
  zoomToSelection = true;
  reset();
};
$("#reset").onclick = () => {
  zoomToSelection = false;
  reset();
};
const observer = new ResizeObserver(() => {
  if (
    tab === "tree" &&
    !zoomToSelection &&
    packed &&
    stage.querySelectorAll("[data-id]").length === graph?.people.length
  )
    fit = true;
  draw();
});
observer.observe(workspace);
const measure = document.createElement("canvas").getContext("2d");
measure.font = "bold 15px " + getComputedStyle(document.body).fontFamily;
const cardNames = new Map();
function cardLabel(name) {
  if (cardNames.has(name)) return cardNames.get(name);
  let label = name;
  if (measure.measureText(name).width > 148) {
    const chars = Array.from(name);
    let lo = 0,
      hi = chars.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (measure.measureText(chars.slice(0, mid).join("") + "…").width <= 148)
        lo = mid;
      else hi = mid - 1;
    }
    label = chars.slice(0, lo).join("") + "…";
  }
  if (cardNames.size >= 4096) cardNames.clear();
  cardNames.set(name, label);
  return label;
}
function node(p, x, y, k) {
  if (p.masked) return lockedCard(p, x, y, k, 0, 78);
  const active = p.id === selected;
  const fill = active ? "#701c37" : p.isolated ? "#ffebd4" : "#fffefa",
    ink = active ? "white" : "#562132";
  const body =
    k < 0.25
      ? '<circle r="' +
        (active ? 9 : 5) +
        '" fill="' +
        (active ? "#c06f38" : "#762841") +
        '"/>'
      : '<rect x="-86" y="-39" width="172" height="78" rx="12" fill="' +
        fill +
        '" stroke="' +
        (active ? "#58152a" : "#cac4c1") +
        '"/>' +
        '<text fill="' +
        ink +
        '" font-size="15" font-weight="630" y="-4">' +
    esc(cardLabel(p.name)) +
        "</text>" +
        '<text fill="' +
        (active ? "#ecd9df" : "#695f5a") +
        '" font-size="13" y="18">' +
        esc(cardYears(p)) +
        "</text>";
  return (
    '<g role="button" aria-label="' +
    esc(p.name) +
    '" tabindex="0" data-id="' +
    esc(p.id) +
    '" text-anchor="middle" transform="translate(' +
    x +
    " " +
    y +
    ") scale(" +
    (k < 0.25 ? 1 : k) +
    ')"><title>' +
    esc(named(p)) +
    "</title>" +
    body +
    (k >= 0.25 ? traditionBadge(p, -26) : "") +
    "</g>"
  );
}
function clusterCard(x, y, w, h, n, active, free, targetX = x, targetY = y) {
  const fill = active ? "#701c37" : free ? "#fbe6cb" : "#ecdce1";
  const color = active ? "white" : free ? "#85420d" : "#711e39";
  const label = n.toLocaleString("fr-FR");
  return `<g role="button" tabindex="0" data-cluster="${n}" data-x="${targetX}" data-y="${targetY}" aria-label="Zoomer sur ${label} fiches" style="cursor:zoom-in"><rect x="${x - w / 2 + 1}" y="${y - h / 2 + 1}" width="${Math.max(1, w - 2)}" height="${Math.max(1, h - 2)}" rx="5" fill="${fill}"/>${w > label.length * 7 + 6 && h > 17 ? '<text text-anchor="middle" x="' + x + '" y="' + (y + 4) + '" fill="' + color + '" font-size="12">' + label + "</text>" : ""}<title>${label} fiches</title></g>`;
}
function expandCluster(e) {
  const tile = e.target.closest("[data-cluster]");
  if (!tile) return false;
  const factor = Math.min(
    5 / pos.k,
    Math.max(2, Math.min(width / 105, height / 65)),
  );
  pos.x = (width / 2 + pos.x - Number(tile.dataset.x)) * factor;
  pos.y = (height / 2 + pos.y - Number(tile.dataset.y)) * factor;
  pos.k *= factor;
  fit = false;
  draw();
  return true;
}
function directory() {
  if (directory.source !== catalog) {
    directory.source = catalog;
    directory.loose = catalog.filter((p) => p.isolated);
    directory.list = null;
  }
  const list = freeOnly ? directory.loose : catalog;
  const cols = Math.max(
    1,
    Math.ceil(
      Math.sqrt((list.length * width * 0.5) / Math.max(1, height - 120)),
    ),
  );
  const rows = Math.ceil(list.length / cols);
  if (fit && list.length) {
    pos.k = Math.min(
      1,
      (width - 24) / (cols * 194),
      Math.max(1, height - 120) / (rows * 96),
    );
    fit = false;
  }
  const k = pos.k;
  let html = "";
  const dx = 194 * k,
    dy = 96 * k;
  const left = width / 2 + pos.x - (cols * dx) / 2,
    top = height / 2 + pos.y - (rows * dy) / 2;
  const x0 = Math.max(0, Math.floor(-left / dx)),
    x1 = Math.min(cols, Math.ceil((width - left) / dx));
  const y0 = Math.max(0, Math.floor(-top / dy)),
    y1 = Math.min(rows, Math.ceil((height - top) / dy));
  const grouped = (x1 - x0) * (y1 - y0) > 3000 && k < 0.18;
  // Split leftover rows evenly so the last group still has room for a count.
  const band = (length, pixels, target) =>
    grouped ? length / Math.max(1, Math.floor((length * pixels) / target)) : 1;
  const rowStep = band(rows, dy, 44),
    colStep = band(cols, dx, 84);
  if (grouped && (directory.selected !== selected || directory.list !== list)) {
    directory.index = list.findIndex((p) => p.id === selected);
    directory.selected = selected;
    directory.list = list;
  }
  const focus = directory.index;
  for (let r = Math.floor(y0 / rowStep); Math.round(r * rowStep) < y1; r++) {
    const row = Math.round(r * rowStep);
    for (let c = Math.floor(x0 / colStep); Math.round(c * colStep) < x1; c++) {
      const col = Math.round(c * colStep);
      const i = row * cols + col;
      if (i >= list.length) break;
      if (grouped) {
        const w = Math.min(cols, Math.round((c + 1) * colStep)) - col,
          h = Math.min(rows, Math.round((r + 1) * rowStep)) - row;
        const n =
          w * h -
          (row + h === rows
            ? Math.min(
                w,
                Math.max(0, col + w - (list.length - (rows - 1) * cols)),
              )
            : 0);
        if (!n) continue;
        const active =
          focus >= 0 &&
          focus % cols >= col &&
          focus % cols < col + w &&
          Math.floor(focus / cols) >= row &&
          Math.floor(focus / cols) < row + h;
        const x = left + (col + w / 2) * dx,
          y = top + (row + h / 2) * dy;
        html += clusterCard(x, y, w * dx, h * dy, n, active, freeOnly);
        continue;
      }
      const p = list[i],
        x = left + (col + 0.5) * dx,
        y = top + (row + 0.5) * dy;
      if (p.masked) html += lockedCard(p, x, y, k, 0, 78);
      else if (k < 0.34)
        html +=
          '<g data-id="' +
          esc(p.id) +
          '" tabindex="0" role="button" aria-label="' +
          esc(p.name) +
          '"><title>' +
          esc(named(p)) +
          '</title><circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="' +
          Math.min(7, k * 34) +
          '" fill="' +
          (p.id === selected ? "#471b29" : p.isolated ? "#bb6829" : "#82314b") +
          '"/></g>';
      else html += node(p, x, y, k);
    }
  }
  stage.innerHTML = html;
  $("#caption").textContent =
    list.length +
    " / " +
    catalog.length +
    " fiches · " +
    directory.loose.length +
    (grouped ? " libres · Zoomer sur une zone" : " libres en orange");
  action(freeOnly ? "Toutes les fiches" : "Fiches libres", () => {
    freeOnly = !freeOnly;
    reset();
  });
}
function eventDate(e) {
  return e.gregorian
    ? euro(e.gregorian) + " (grég.)"
    : qualifiedDate(e.date, e.dateNote) || e.period?.label || "";
}
function dated(a, b) {
  const x = a.gregorian || a.date,
    y = b.gregorian || b.date;
  return (
    (a.period?.start ?? Number(year(x) || Number.MAX_SAFE_INTEGER)) -
      (b.period?.start ?? Number(year(y) || Number.MAX_SAFE_INTEGER)) ||
    (b.period?.end ?? Number.MIN_SAFE_INTEGER) -
      (a.period?.end ?? Number.MIN_SAFE_INTEGER) ||
    String(x || "z").localeCompare(y || "z")
  );
}
const eventHeight = 84;
let chronology;
function timelineRow(e, i) {
  const title =
    (kinds[e.kind] || "Événement") +
    (e.label ? " · " + e.label : "") +
    (e.multiple ? " · Plusieurs lieux cités" : "");
  const date = eventDate(e) || "Non daté";
  return (
    '<button class="row ' +
    (i % 2 ? "right " : "left ") +
    (e.kind === "birthPlace" || e.kind === "deathPlace" ? "vital " : "") +
    (showAll && e.id === selected ? "selected" : "") +
    '" data-index="' +
    i +
    '" data-id="' +
    esc(e.id) +
    '" title="' +
    esc(
      [
        date,
        ...(e.gregorian ? [euro(e.date) + " (jul.)"] : []),
        title,
        e.name,
      ].join(" · "),
    ) +
    '"><time>' +
    esc(date) +
    "</time>" +
    icon(
      e.kind === "birthPlace"
        ? "birth"
        : e.kind === "deathPlace"
          ? "death"
          : "pin",
    ) +
    '<span class="info"><span>' +
    esc(title) +
    "</span><small>" +
    esc(e.name) +
    "</small></span>" +
    icon("next") +
    "</button>"
  );
}
function paintChronology(list, force = false, focusIndex) {
  const { entries, virtual } = chronology;
  const first = virtual
    ? Math.min(
        entries.length - 1,
        Math.max(0, Math.floor(list.scrollTop / eventHeight) - 8),
      )
    : 0;
  const last = virtual
    ? Math.min(
        entries.length,
        first + Math.ceil(list.clientHeight / eventHeight) + 17,
      )
    : entries.length;
  if (!force && first === chronology.first && last === chronology.last) return;
  chronology.first = first;
  chronology.last = last;
  const focus =
    focusIndex ??
    (list.contains(document.activeElement)
      ? document.activeElement.dataset.index
      : null);
  const html = entries
    .slice(first, last)
    .map((e, i) => timelineRow(e, first + i))
    .join("");
  list.innerHTML = virtual
    ? '<div style="height:' +
      first * eventHeight +
      'px"></div>' +
      html +
      '<div style="height:' +
      (entries.length - last) * eventHeight +
      'px"></div>'
    : html || '<p class="sub">Aucun événement documenté.</p>';
  if (focus != null)
    list
      .querySelector('[data-index="' + focus + '"]')
      ?.focus({ preventScroll: true });
}
// Chaque vue propose deux styles. Le choix reste mémorisé dans ce navigateur.
const viewStyles = {};
function viewStyle(key, options) {
  if (!viewStyles[key]) {
    let stored = null;
    try {
      stored = localStorage.getItem("lignees.style." + key);
    } catch {}
    viewStyles[key] = options.some(([value]) => value === stored)
      ? stored
      : options[0][0];
  }
  const box = $("#styles");
  box.hidden = false;
  box.innerHTML = options
    .map(
      ([value, label]) =>
        '<button type="button" data-style="' +
        value +
        '" aria-pressed="' +
        (viewStyles[key] === value) +
        '">' +
        esc(label) +
        "</button>",
    )
    .join("");
  box.onclick = (e) => {
    const value = e.target.closest("[data-style]")?.dataset.style;
    if (!value || value === viewStyles[key]) return;
    viewStyles[key] = value;
    try {
      localStorage.setItem("lignees.style." + key, value);
    } catch {}
    chronology = null;
    fit = true;
    draw();
  };
  return viewStyles[key];
}
function timeline() {
  fit = false;
  const list = $("#events");
  if (
    viewStyle("time", [
      ["story", "Fil d’une vie"],
      ["lives", "Frise des vies"],
    ]) === "lives"
  )
    return lifeFrieze(list);
  list.classList.remove("frieze");
  list.classList.add("story");
  const scope = showAll ? "all" : selected;
  if (chronology?.source !== places || chronology.scope !== scope) {
    const entries = places.slice().sort(dated);
    const virtual = showAll && entries.length > 100;
    const keep = chronology?.scope === scope;
    let top = keep ? list.scrollTop : 0;
    const findPrevious = (anchor) =>
      entries.findIndex(
        (e) =>
          e.id === anchor.id &&
          e.kind === anchor.kind &&
          (e.date === anchor.date ||
            e.kind === "birthPlace" ||
            e.kind === "deathPlace") &&
          e.label === anchor.label,
      );
    const focused =
      keep &&
      list.contains(document.activeElement) &&
      chronology.entries[document.activeElement.dataset.index];
    const focusIndex = focused ? findPrevious(focused) : undefined;
    if (virtual && chronology?.virtual && keep && top > 0) {
      const i = Math.floor(top / eventHeight),
        anchor = chronology.entries[i];
      if (anchor) {
        const n = findPrevious(anchor);
        if (n >= 0) top += (n - i) * eventHeight;
      }
    }
    chronology = { entries, source: places, scope, virtual };
    list.classList.toggle("windowed", virtual);
    list.onscroll = () => {
      if (tab === "time" && chronology.virtual) paintChronology(list);
    };
    list.onkeydown = (e) => {
      if (!chronology.virtual || !e.target.matches("[data-index]")) return;
      const i = Number(e.target.dataset.index);
      const next = {
        ArrowDown: i + 1,
        ArrowUp: i - 1,
        Home: 0,
        End: entries.length - 1,
      }[e.key];
      if (!Number.isInteger(next) || !entries[next]) return;
      e.preventDefault();
      const y = next * eventHeight;
      if (
        y < list.scrollTop ||
        y + eventHeight > list.scrollTop + list.clientHeight
      )
        list.scrollTop = y;
      paintChronology(list);
      list.querySelector('[data-index="' + next + '"]')?.focus();
    };
    paintChronology(list, true, focusIndex);
    list.scrollTop = top;
    paintChronology(list, false, focusIndex);
  }
  paintChronology(list);
  const { entries } = chronology;
  $("#caption").textContent =
    entries.length + " événement" + (entries.length === 1 ? "" : "s");
  action(showAll ? "Fiche seule" : "Toutes les fiches", () => {
    showAll = !showAll;
    requestVersion++;
    refresh();
  });
}
// Frise des vies : une barre de la naissance au décès sur une règle des
// siècles. Seules les lignes visibles sont dans la page.
const friezeRow = 30;
function lifeFrieze(list) {
  list.classList.remove("story", "windowed");
  list.classList.add("frieze");
  const scope = (showAll ? "all:" : "kin:") + selected;
  if (
    chronology?.frieze &&
    chronology.source === graph &&
    chronology.places === places &&
    chronology.scope === scope
  )
    return paintFrieze(list);
  const now = new Date().getFullYear();
  let people = graph.people;
  if (!showAll) {
    // La personne, ses proches et les proches de ses proches.
    const near = new Set([selected]);
    for (let step = 0; step < 2; step++)
      for (const l of graph.links)
        if (near.has(l.from) !== near.has(l.to)) {
          if (step === 1 && !isParent(l)) continue;
          near.add(l.from);
          near.add(l.to);
        }
    people = people.filter((p) => near.has(p.id));
  }
  const rows = [];
  for (const p of people) {
    if (p.masked) continue;
    let b = Number(year(p.birth) || NaN),
      d = Number(year(p.death) || NaN);
    if (!Number.isFinite(b) && !Number.isFinite(d)) continue;
    const openStart = !Number.isFinite(b),
      openEnd = !Number.isFinite(d);
    if (openStart) b = d - 60;
    if (openEnd) d = Math.min(b + 80, now);
    rows.push({ p, b, d: Math.max(d, b + 1), openStart, openEnd });
  }
  rows.sort(
    (x, y) => x.b - y.b || x.d - y.d || frenchOrder.compare(x.p.name, y.p.name),
  );
  const lo = rows.length ? Math.min(...rows.map((r) => r.b)) : now - 100,
    hi = rows.length ? Math.max(...rows.map((r) => r.d)) : now;
  const span = hi - lo,
    step = span > 1200 ? 200 : span > 500 ? 100 : span > 160 ? 50 : 25,
    start = Math.floor((lo - 2) / step) * step,
    end = Math.ceil((hi + 2) / step) * step;
  const events = new Map();
  if (!showAll)
    for (const e of places) {
      const y = Number(year(e.gregorian || e.date) || NaN);
      // La barre commence et finit déjà à la naissance et au décès.
      if (!Number.isFinite(y) || e.kind === "birthPlace" || e.kind === "deathPlace")
        continue;
      if (!events.has(e.id)) events.set(e.id, []);
      events.get(e.id).push({ y, title: kinds[e.kind] || "Événement", e });
    }
  chronology = {
    frieze: true,
    source: graph,
    places,
    scope,
    rows,
    start,
    end,
    step,
    events,
  };
  list.onkeydown = null;
  list.onscroll = () => {
    if (tab === "time" && chronology?.frieze) paintFrieze(list);
  };
  const focus = rows.findIndex((r) => r.p.id === selected);
  paintFrieze(list, true);
  list.scrollTop = Math.max(0, (focus - 3) * friezeRow);
  paintFrieze(list, true);
  $("#caption").textContent =
    rows.length + " vie" + (rows.length === 1 ? "" : "s") + " datée" + (rows.length === 1 ? "" : "s");
  action(showAll ? "Proches seulement" : "Toutes les fiches", () => {
    showAll = !showAll;
    chronology = null;
    requestVersion++;
    refresh();
  });
}
function paintFrieze(list, force = false) {
  const { rows, start, end, step, events } = chronology;
  const first = Math.max(0, Math.floor(list.scrollTop / friezeRow) - 10),
    last = Math.min(
      rows.length,
      first + Math.ceil(list.clientHeight / friezeRow) + 20,
    );
  if (!force && first === chronology.first && last === chronology.last) return;
  chronology.first = first;
  chronology.last = last;
  const at = (y) => (((y - start) / (end - start)) * 100).toFixed(3) + "%";
  let ticks = "",
    lines = "";
  for (let y = start; y <= end; y += step) {
    ticks += '<span style="left:' + at(y) + '">' + y + "</span>";
    lines += '<i style="left:' + at(y) + '"></i>';
  }
  let html = "";
  for (let i = first; i < last; i++) {
    const { p, b, d, openStart, openEnd } = rows[i];
    const dots = (events.get(p.id) || [])
      .map(
        (e) =>
          '<b style="left:' +
          (((e.y - b) / (d - b)) * 100).toFixed(2) +
          '%" title="' +
          esc(e.y + " · " + e.title + (e.e.label ? " · " + e.e.label : "")) +
          '"></b>',
      )
      .join("");
    html +=
      '<button class="life' +
      (p.id === selected ? " selected" : "") +
      (openStart ? " openStart" : "") +
      (openEnd ? " openEnd" : "") +
      '" data-id="' +
      esc(p.id) +
      '" style="top:' +
      i * friezeRow +
      "px;left:" +
      at(b) +
      ";width:calc(" +
      (((d - b) / (end - start)) * 100).toFixed(3) +
      '% + 2px)" title="' +
      esc(named(p)) +
      '"><span>' +
      esc(p.name) +
      "</span>" +
      dots +
      "</button>";
  }
  list.innerHTML =
    '<div class="ruler">' +
    ticks +
    "</div>" +
    '<div class="lives" style="height:' +
    Math.max(1, rows.length) * friezeRow +
    'px">' +
    lines +
    html +
    "</div>" +
    (rows.length ? "" : '<p class="sub">Aucune date de naissance ou de décès connue.</p>');
}
const kinds = {
  birthPlace: "Naissance",
  deathPlace: "Décès",
  residence: "Résidence",
  workPlace: "Lieu de travail",
  burial: "Sépulture",
};
// The first marker within 30 px wins, even at a cell boundary.
function clusterEvents(points, X, Y, s, w, h) {
  const groups = new Map(),
    cells = new Map();
  const stride = Math.floor(w / 30) + 3;
  for (const p of points) {
    const x = X + s * p.lon,
      y = Y - s * p.lat;
    if (x < 0 || x > w || y < 0 || y > h) continue;
    const cell = Math.floor(x / 30) + stride * Math.floor(y / 30);
    let match;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const bin = cells.get(cell + i * stride + j);
        if (!bin) continue;
        for (const group of bin) {
          if (match && match.index < group.index) continue;
          if ((x - group.x) ** 2 + (y - group.y) ** 2 < 900) match = group;
        }
      }
    if (!match) {
      match = { x, y, events: [], index: groups.size };
      groups.set(String(match.index), match);
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell).push(match);
    }
    match.events.push(p);
  }
  return groups;
}
function atlasLayers() {
  let base = stage.querySelector("[data-geography]");
  if (!base) {
    stage.innerHTML =
      '<g data-geography=""><rect x="-180" y="-90" width="360" height="180" fill="#f0e1e5"/><path fill="#e1b1c0" stroke="#91817a" stroke-width=".34" vector-effect="non-scaling-stroke"/></g><g data-markers=""></g>';
    base = stage.firstElementChild;
  }
  if (world && base.dataset.geography !== "ready") {
    base.lastElementChild.setAttribute("d", world);
    base.dataset.geography = "ready";
  }
  return [base, base.nextElementSibling];
}
function atlas() {
  const w = Math.max(1, Math.min(width * 0.98, (height - 96) * 2));
  if (fit && places.length) {
    fit = false;
    if (!showAll) {
      const xs = places.map((p) => p.lon),
        ys = places.map((p) => p.lat);
      const minX = Math.min(...xs),
        maxX = Math.max(...xs),
        minY = Math.min(...ys),
        maxY = Math.max(...ys);
      pos.k = Math.max(
        1,
        Math.min(
          48,
          ((width - 85) * 360) / w / Math.max(1, maxX - minX),
          ((height - 142) * 360) / w / Math.max(1, maxY - minY),
        ),
      );
      pos.x = (-(minX + maxX) * w * pos.k) / 720;
      pos.y = ((minY + maxY) * w * pos.k) / 720 - 16;
    }
  }
  const s = (w * pos.k) / 360;
  const clamp = (n, m) =>
    Math.min(Math.max(0, m), Math.max(-Math.max(0, m), n));
  pos.x = clamp(pos.x, s * 180 - width / 2 + 40);
  pos.y = clamp(pos.y, s * 90 - height / 2 + 60);
  const X = width / 2 + pos.x,
    Y = height / 2 + pos.y;
  const [base, markers] = atlasLayers();
  base.setAttribute(
    "transform",
    "translate(" + X + " " + Y + ") scale(" + s + " " + -s + ")",
  );
  let html = "";
  const groups = clusterEvents(places, X, Y, s, width, height);
  if (!showAll) {
    const datedPoints = places
      .filter(
        (p) =>
          p.date &&
          !p.multiple &&
          ["birthPlace", "residence", "deathPlace"].includes(p.kind),
      )
      .sort(dated);
    for (let i = 1; i < datedPoints.length; i++) {
      const a = datedPoints[i - 1],
        b = datedPoints[i];
      if (
        Math.abs(a.lon - b.lon) < 180 &&
        year(a.gregorian || a.date) !== year(b.gregorian || b.date)
      )
        html +=
          '<path stroke="#985425" stroke-width="1.7" fill="none" stroke-dasharray="5 4" d="M' +
          (X + s * a.lon) +
          " " +
          (Y - s * a.lat) +
          "L" +
          (X + s * b.lon) +
          " " +
          (Y - s * b.lat) +
          '"/>';
    }
  }
  const boxes = [],
    markersByPosition = showAll ? [] : [...groups.values()];
  for (const [key, { x, y, events }] of groups) {
    const top = events[0];
    const labels = [...new Set(events.map((e) => e.label))];
    const title =
      labels.length === 1 ? top.label.split(",")[0] : labels.length + " lieux";
    const hint =
      labels.length === 1
        ? top.label +
          " · " +
          (events.length === 1 ? top.name : events.length + " événements")
        : title + " · " + events.length + " événements";
    const radius = showAll ? 0 : measure.measureText(title).width / 2 + 6;
    const showLabel =
      !showAll &&
      y > 38 &&
      (y > 90 || (x - radius > 226 && x + radius < width - 320)) &&
      x > radius &&
      x + radius < width &&
      !boxes.some(
        (b) => Math.abs(x - b.x) < radius + b.radius && Math.abs(y - b.y) < 19,
      ) &&
      !markersByPosition.some(
        (b) => Math.abs(b.x - x) < radius + 14 && Math.abs(b.y - y + 24) < 20,
      );
    if (showLabel) boxes.push({ x, y, radius });
    html +=
      '<g transform="translate(' +
      x +
      " " +
      y +
      ')" data-group="' +
      key +
      '" role="button" tabindex="0" aria-label="' +
      esc(hint) +
      '" style="cursor:pointer"><title>' +
      esc(hint) +
      '</title><circle r="' +
      (events.length > 1 ? 13 : 7) +
      '" fill="' +
      (events.some((p) => p.id === selected) ? "#bd6639" : "#701c37") +
      '" stroke="white" stroke-width="2"/><text text-anchor="middle" y="4" font-size="11" fill="white">' +
      (events.length > 1 ? events.length : "") +
      "</text>" +
      (showLabel
        ? '<text y="-18" fill="#552031" text-anchor="middle" font-size="13">' +
          esc(title) +
          "</text>"
        : "") +
      "</g>";
  }
  markers.innerHTML = html;
  markers.querySelectorAll("[data-group]").forEach((g) => {
    const show = () => {
      const { events, x, y } = groups.get(g.dataset.group);
      if (
        pos.k < 180 &&
        events.some(
          (p) =>
            Math.hypot(p.lon - events[0].lon, p.lat - events[0].lat) * s > 0.4,
        )
      ) {
        pos.x += width / 2 - x;
        pos.y += height / 2 - y;
        zoom(3);
        return;
      }
      modal(
        "Événements",
        groups
          .get(g.dataset.group)
          .events.map((p) =>
            row(
              p,
              [
                kinds[p.kind] || "Événement",
                p.label,
                eventDate(p),
                p.multiple ? "Plusieurs lieux cités" : "",
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          )
          .join(""),
      );
    };
    g.onclick = () => {
      if (!moved) show();
    };
    g.onkeydown = (e) => {
      if (e.key === "Enter") show();
    };
  });
  $("#caption").textContent = places.length
    ? places.length + " événements géolocalisés"
    : "Aucun lieu géolocalisé";
  action(showAll ? "Ma sélection" : "Vue mondiale", () => {
    showAll = !showAll;
    requestVersion++;
    places = [];
    reset();
    refresh();
  });
}
const saved = window.ligneesView;
if (saved) {
  selected = saved.selected;
  tab = saved.tab;
  pos = saved.pos;
  fit = false;
  zoomToSelection = saved.focus;
  freeOnly = saved.freeOnly;
  showAll = saved.showAll;
  for (const b of document.querySelectorAll("[data-tab]"))
    b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
  follow(saved.spectator);
  panel(saved.open);
  if (tab === "map") loadWorld();
  delete window.ligneesView;
}
let stream;
async function connectReader(){
vault=await api("family").catch(()=>null);
if(lifecycle.signal.aborted)return;
if(vault){
  account=await accountCall("session").catch(()=>({}));
  const rows=account.owner||account.localPreview?await accountCall("private").catch(()=>null):null;
  if(lifecycle.signal.aborted)return;
  installFamily(rows);
  familyControls();
  const back=sessionStorage.getItem("lignees-reselect");
  if(back)sessionStorage.removeItem("lignees-reselect");
  const tour=sessionStorage.getItem("lignees-spectator");
  sessionStorage.removeItem("lignees-spectator");
  if(back&&familyMember(back)){
    selected=back;
    zoomToSelection=true;
    follow(tour!=="false");
    panel(true);
  }else if((location.hash==="#famille" || (account.localPreview&&!requested&&!location.hash))&&!saved){
    selected=familyPeople[0].id;
    zoomToSelection=true;
    follow(true);
    panel(true);
  }
  familyPosition(selected);
}
else{
  // One tree: after the family joined the atlas, "Ma famille" opens the
  // owner's own card in the base instead of a separate copy.
  const home=await fetch("/api/home",{cache:"no-store"}).then(r=>r.ok?r.json():null).catch(()=>null);
  if(lifecycle.signal.aborted)return;
  if(home?.id)installHome(home.id);
}
stream = new EventSource("/api/events");
stream.onmessage = (e) => update(JSON.parse(e.data));
stream.onerror = () => setStatus("Reconnexion…", false);
api("stats")
  .then((data) => {
    if (!stats) update(data);
  })
  .catch(() => setStatus("Reconnexion…", false));
}
connectReader();
// A local UI deployment must not navigate away from the current graph.
let uiVersion,
  swapping = false;
async function checkUI() {
  if(familyOpen&&!account.localPreview)return;
  if (
    swapping ||
    dialog.open ||
    start ||
    document.hidden ||
    lifecycle.signal.aborted
  )
    return;
  swapping = true;
  try {
    const { version } = await api("ui");
    if (!uiVersion) {
      uiVersion = version;
      return;
    }
    if (version === uiVersion) return;
    const [module, html] = await Promise.all([
      import("/reader.mjs?v=" + encodeURIComponent(version)),
      fetch("/index.html").then((r) => r.text()),
    ]);
    const next = new DOMParser().parseFromString(html, "text/html");
    if (!next.querySelector("#stage") || dialog.open || start) return;
    window.ligneesView = {
      selected,
      tab,
      pos,
      focus: zoomToSelection,
      freeOnly,
      showAll,
      spectator,
      open: !detail.hidden,
    };
    requestVersion++;
    lifecycle.abort();
    stream?.close();
    observer.disconnect();
    cancelAnimationFrame(renderFrame);
    clearInterval(watchUI);
    document.querySelector("link[rel=stylesheet]").href =
      "/style.css?v=" + encodeURIComponent(version);
    document.body.replaceChildren(...next.body.childNodes);
    module.mount();
  } catch {
    /* Keep the last working interface during a server restart. */
  } finally {
    swapping = false;
  }
}
const watchUI = setInterval(checkUI, 3500);
checkUI();

$("#network").onclick = () => openWeb();
// Keep insertion order for spectator history and stable adjacency order for
// layout. The patch replaces all incident family links AND discovery mentions.
function mergeNetwork(old, patch) {
  if (patch.reset !== false || old.epoch !== patch.epoch) return patch;
  old.revision = patch.revision;
  if (!patch.people.length) return old;
  const changed = new Map(patch.people.map((p) => [p.id, p]));
  const key = (l) => l.a + "|" + l.b + "|" + l.kind;
  const pending = new Map(patch.links.map((l) => [key(l), l]));
  const links = [];
  let dirty = false;
  for (const l of old.links) {
    if (!changed.has(l.a) && !changed.has(l.b)) {
      links.push(l);
      continue;
    }
    const k = key(l),
      next = pending.get(k);
    if (!next || l.review !== next.review) dirty = true;
    if (next) links.push(next);
    pending.delete(k);
  }
  const people = old.people.map((p) => {
    const next = changed.get(p.id);
    if (!next) return p;
    changed.delete(p.id);
    if (p.name !== next.name) dirty = true;
    return next;
  });
  if (!dirty && !pending.size && !changed.size) return old;
  return {
    people: people.concat([...changed.values()]),
    links: links.concat([...pending.values()]),
    epoch: patch.epoch,
    revision: patch.revision,
  };
}
async function openWeb(id) {
  modal(
    "Réseau",
    '<section id="wikinet"><div><select aria-label="Liens affichés"><option value="all">Famille et mentions</option><option value="mention">Mentions Wikidata</option><option value="family">Famille</option><option value="review">À vérifier</option></select><button id="netWatch" aria-pressed="false">Spectateur</button><button id="bridges">Ponts</button><button id="resetNet">Vue globale</button><div class="netStyle" role="group" aria-label="Style du réseau"><button type="button" data-net="families">Constellation</button><button type="button" data-net="households">Foyers</button></div><span></span></div><section class="networkPlot"><canvas></canvas></section><footer>Chargement…</footer></section>',
  );
  const el = $("#wikinet"),
    canvas = el.querySelector("canvas"),
    ctx = canvas.getContext("2d"),
    filter = el.querySelector("select"),
    info = el.querySelector("footer");
  let data;
  try {
    data = await api("network");
  } catch {
    info.textContent = "Réseau indisponible";
    return;
  }
  if (!el.isConnected || !dialog.open) return;
  let nodes = new Map(),
    edges = [],
    zoom = 1,
    dx = 0,
    dy = 0,
    hover,
    drag,
    frame,
    cameraFrame,
    settle,
    snapshot,
    highlight = false,
    selected = id;
  let pending,
    watching = false;
  const watch = $("#netWatch");
  let recent = new Set(),
    previous;
  const trace = new Set();
  let start;
  let packed;
  // Deux styles : la constellation calculée par le moteur, ou les foyers
  // rangés par génération (un couple = un nœud, les enfants en dessous).
  let netStyle = "families",
    households = null,
    familiesStats = "";
  try {
    if (localStorage.getItem("lignees.style.network") === "households")
      netStyle = "households";
  } catch {}
  const styleButtons = el.querySelectorAll("[data-net]");
  function showStyle() {
    for (const b of styleButtons)
      b.setAttribute("aria-pressed", String(b.dataset.net === netStyle));
  }
  showStyle();
  for (const b of styleButtons)
    b.onclick = () => {
      if (b.dataset.net === netStyle) return;
      netStyle = b.dataset.net;
      try {
        localStorage.setItem("lignees.style.network", netStyle);
      } catch {}
      showStyle();
      if (netStyle === "families" && familiesStats)
        el.querySelector("span").textContent = familiesStats;
      snapshot = null;
      hover = null;
      reset();
    };
  function buildHouseholds() {
    if (households?.source === data) return households;
    const parentKinds = new Set(["parent", "adoptive"]),
      partnerKinds = new Set(["spouse", "divorce", "partner"]);
    const parents = new Map(),
      children = new Map(),
      partners = [];
    const linked = new Set();
    for (const { a, b, kind, review } of data.links) {
      if (review || a === b) continue;
      if (parentKinds.has(kind)) {
        if (!parents.has(b)) parents.set(b, []);
        parents.get(b).push(a);
        if (!children.has(a)) children.set(a, []);
        children.get(a).push(b);
      } else if (partnerKinds.has(kind)) partners.push([a, b]);
      else continue;
      linked.add(a);
      linked.add(b);
    }
    // Génération : la plus longue chaîne de parents connue. Les époux
    // partagent la plus basse des deux générations.
    const gen = new Map();
    for (let pass = 0; pass < 2; pass++) {
      const waiting = new Map();
      for (const id of linked) waiting.set(id, (parents.get(id) || []).length);
      const queue = [...linked].filter((id) => !waiting.get(id));
      for (let i = 0; i < queue.length; i++) {
        const id = queue[i],
          g = gen.get(id) || 0;
        for (const c of children.get(id) || []) {
          gen.set(c, Math.max(gen.get(c) || 0, g + 1));
          waiting.set(c, waiting.get(c) - 1);
          if (!waiting.get(c)) queue.push(c);
        }
      }
      for (const [a, b] of partners) {
        const g = Math.max(gen.get(a) || 0, gen.get(b) || 0);
        gen.set(a, g);
        gen.set(b, g);
      }
    }
    const root = new Map();
    const find = (id) => {
      while (root.has(id) && root.get(id) !== id) id = root.get(id);
      return id;
    };
    for (const [a, b] of partners) {
      const x = find(a),
        y = find(b);
      if (x !== y) root.set(y, x);
    }
    const names = new Map(data.people.map((p) => [p.id, p.name]));
    const byRoot = new Map(),
      foyerOf = new Map();
    for (const p of data.people) {
      if (!linked.has(p.id)) continue;
      const r = find(p.id);
      if (!byRoot.has(r))
        byRoot.set(r, { members: [], gen: 0, parents: new Set(), kids: new Set() });
      const f = byRoot.get(r);
      f.members.push(p.id);
      f.gen = Math.max(f.gen, gen.get(p.id) || 0);
      foyerOf.set(p.id, f);
    }
    const foyers = [...byRoot.values()];
    for (const f of foyers) {
      f.name = f.members.map((id) => names.get(id)).join(" et ");
      for (const id of f.members)
        for (const q of parents.get(id) || []) {
          const pf = foyerOf.get(q);
          if (pf && pf !== f) {
            f.parents.add(pf);
            pf.kids.add(f);
          }
        }
    }
    const rows = [];
    for (const f of foyers) (rows[f.gen] ??= []).push(f);
    for (let g = 0; g < rows.length; g++) rows[g] ??= [];
    const place = (row) => {
      row.forEach((f, i) => (f.x = (i - (row.length - 1) / 2) * 18));
    };
    const mean = (set, fallback) => {
      let sum = 0,
        n = 0;
      for (const f of set)
        if (f.x !== undefined) {
          sum += f.x;
          n++;
        }
      return n ? sum / n : fallback;
    };
    rows.forEach((row, g) => {
      if (g) row.sort((a, b) => mean(a.parents, 0) - mean(b.parents, 0));
      place(row);
    });
    for (let g = rows.length - 1; g >= 0; g--) {
      rows[g].sort((a, b) => mean(a.kids, a.x) - mean(b.kids, b.x));
      place(rows[g]);
    }
    for (let g = 1; g < rows.length; g++) {
      rows[g].sort((a, b) => mean(a.parents, a.x) - mean(b.parents, b.x));
      place(rows[g]);
    }
    const links = [];
    for (const f of foyers) for (const k of f.kids) links.push([f, k]);
    const width = Math.max(18, ...rows.map((r) => r.length * 18));
    // Les rangées s'écartent pour remplir la hauteur de la vue globale.
    const aspect = canvas.clientHeight / Math.max(1, canvas.clientWidth);
    const gap = Math.max(70, (width * aspect) / Math.max(1, rows.length));
    for (const f of foyers) f.y = f.gen * gap;
    const height = Math.max(gap, rows.length * gap);
    households = { source: data, foyers, foyerOf, rows, links, width, height, gap };
    return households;
  }
  function label(node, below, color, w = canvas.clientWidth, h = canvas.clientHeight) {
    if (!node || node.sx < 0 || node.sx > w || node.sy < 0 || node.sy > h)
      return;
    ctx.font = "600 13px 'Source Sans 3', system-ui";
    const available = Math.max(1, w - 28);
    const width = Math.min(available, ctx.measureText(node.name).width);
    const x = Math.max(14, Math.min(w - width - 14, node.sx + 8));
    const y = Math.max(19, Math.min(h - 11, node.sy + (below ? 25 : -14)));
    ctx.fillStyle = "#fffffff2";
    ctx.strokeStyle = "#ebe6e2";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - 7, y - 15, width + 14, 21, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(node.name, x, y, available);
  }
  function drawHouseholds(w, h) {
    const hh = buildHouseholds();
    const base = Math.min((w - 60) / hh.width, (h - 60) / hh.height);
    const focusNode = hover || nodes.get(selected);
    const focus = focusNode && hh.foyerOf.get(focusNode.id);
    if (watching && focus) {
      dx = -focus.x * base * zoom;
      dy = -(focus.y - hh.height / 2) * base * zoom;
    }
    const k = base * zoom,
      ox = w / 2 + dx,
      oy = h / 2 + dy - (hh.height / 2 - hh.gap / 2) * k;
    hh.view = { ox, oy, k };
    const X = (f) => ox + f.x * k,
      Y = (f) => oy + f.y * k;
    const r = Math.max(0.8, Math.min(7, k * 4.5));
    ctx.font = "12px 'Source Sans 3', sans-serif";
    ctx.fillStyle = "#7a706b";
    hh.rows.forEach((row, g) => {
      const y = oy + g * hh.gap * k;
      if (row.length && y > -10 && y < h + 10 && k * hh.gap > 22)
        ctx.fillText("Génération " + (g + 1), 10, y - Math.max(6, r + 4));
    });
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#8a2a4826";
    ctx.beginPath();
    const hot = [];
    for (const [a, b] of hh.links) {
      const x1 = X(a),
        y1 = Y(a),
        x2 = X(b),
        y2 = Y(b);
      if (
        Math.max(x1, x2) < 0 ||
        Math.min(x1, x2) > w ||
        y2 < 0 ||
        y1 > h
      )
        continue;
      if (a === focus || b === focus) {
        hot.push([x1, y1, x2, y2]);
        continue;
      }
      const m = (y1 + y2) / 2;
      ctx.moveTo(x1, y1 + r);
      ctx.bezierCurveTo(x1, m, x2, m, x2, y2 - r);
    }
    ctx.stroke();
    ctx.strokeStyle = "#8a2a48";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of hot) {
      const m = (y1 + y2) / 2;
      ctx.moveTo(x1, y1 + r);
      ctx.bezierCurveTo(x1, m, x2, m, x2, y2 - r);
    }
    ctx.stroke();
    // Un foyer : un rond par personne, une bague entre les époux.
    const couples = new Path2D(),
      singles = new Path2D(),
      rings = new Path2D();
    for (const f of hh.foyers) {
      const x = X(f),
        y = Y(f);
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20 || f === focus)
        continue;
      if (f.members.length > 1 && r > 2) {
        couples.moveTo(x - r * 0.9 + r * 0.75, y);
        couples.arc(x - r * 0.9, y, r * 0.75, 0, 7);
        couples.moveTo(x + r * 0.9 + r * 0.75, y);
        couples.arc(x + r * 0.9, y, r * 0.75, 0, 7);
        rings.moveTo(x + r * 0.35, y - r * 0.9);
        rings.arc(x, y - r * 0.9, r * 0.35, 0, 7);
      } else {
        (f.members.length > 1 ? couples : singles).moveTo(x + r * 0.8, y);
        (f.members.length > 1 ? couples : singles).arc(x, y, r * 0.8, 0, 7);
      }
    }
    ctx.fillStyle = "#ffffff";
    ctx.fill(couples);
    ctx.fill(singles);
    ctx.strokeStyle = "#7a706b";
    ctx.lineWidth = r > 2 ? 1.2 : 0.8;
    ctx.stroke(couples);
    ctx.stroke(singles);
    ctx.strokeStyle = "#8a2a48";
    ctx.stroke(rings);
    if (focus) {
      const x = X(focus),
        y = Y(focus),
        R = Math.max(r, 5);
      ctx.fillStyle = "#8a2a4826";
      ctx.beginPath();
      ctx.arc(x, y, R * 2.4, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#8a2a48";
      ctx.beginPath();
      ctx.arc(x, y, R, 0, 7);
      ctx.fill();
      label({ sx: x, sy: y, name: focus.name }, false, "#2b2523", w, h);
    }
    const stats = el.querySelector("span");
    if (!stats.textContent.includes(" foyers sur "))
      familiesStats = stats.textContent;
    stats.textContent =
      hh.foyers.length.toLocaleString("fr-FR") +
      " foyers sur " +
      hh.rows.length +
      " générations";
  }
  function pickHousehold(e) {
    const hh = households?.view && households;
    if (!hh) return;
    const { ox, oy, k } = hh.view;
    const g = Math.round((e.offsetY - oy) / (hh.gap * k));
    const row = hh.rows[g];
    if (!row?.length) return;
    const x = (e.offsetX - ox) / k;
    let lo = 0,
      hi = row.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (row[mid].x < x) lo = mid + 1;
      else hi = mid;
    }
    let best = null,
      d = Infinity;
    for (const f of [row[lo - 1], row[lo]])
      if (f) {
        const v = Math.hypot((f.x - x) * k, oy + f.y * k - e.offsetY);
        if (v < d) {
          d = v;
          best = f;
        }
      }
    if (!best || d > Math.max(10, k * 6)) return;
    return nodes.get(best.members.find((id) => id === selected) || best.members[0]);
  }
  function restoreTrace() {
    packed = null;
    for (const n of nodes.values())
      if (n.original) {
        [n.x, n.y] = n.original;
        delete n.original;
      }
  }
  function alignTrace(key) {
    restoreTrace();
    const last = data.people.findLastIndex((p) => p.id === key);
    const items = data.people
      .slice(Math.max(0, last - 7), last + 1)
      .map((p) => nodes.get(p.id));
    recent = new Set(items.map((n) => n.id));
    trace.clear();
    const chain = [items.at(-1)];
    for (let i = items.length - 2; i >= 0; i--) {
      const from = items[i],
        to = chain[0];
      if (chain.includes(from)) break;
      if (!from.adj.has(to)) {
        const via = [...from.adj.keys()].find(
          (v) => to.adj.has(v) && !chain.includes(v),
        );
        if (!via) break;
        chain.unshift(via);
        recent.add(via.id);
      }
      chain.unshift(from);
    }
    start = chain[0];
    previous = chain.at(-2);
    if (!previous) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      unit = Math.min(w, h);
    const step =
      Math.min(105, (w * 0.62) / (chain.length - 1)) /
      (unit * 0.47 * zoom * Math.min(1.7, w / unit));
    const end = chain.at(-1);
    const x = end.x,
      y = end.y;
    chain.forEach((v, i) => {
      v.original = [v.x, v.y];
      v.x = x - (chain.length - 1 - i) * step;
      v.y = y;
      if (i) trace.add(v.adj.get(chain[i - 1]));
    });
  }
  function trackLatest() {
    if (!watching) return;
    const key = nodes.has(stats?.last?.id)
      ? stats.last.id
      : data.people.at(-1)?.id;
    if (!key) return;
    hover = null;
    zoom = 5;
    alignTrace(key);
    inspect(key);
  }
  function setWatch(on) {
    const changed = watching !== on;
    watching = on;
    if (!on && changed) schedule();
    watch.setAttribute("aria-pressed", String(on));
    if (on) {
      trackLatest();
      if (!nodes.has(stats?.last?.id)) el.refreshNetwork();
    }
  }
  watch.onclick = () => setWatch(!watching);

  let queued = false;
  el.refreshNetwork = () => {
    if (!dialog.open || !el.isConnected || document.hidden) return;
    if (pending) {
      queued = true;
      return;
    }
    pending = setTimeout(
      async () => {
        queued = false;
        try {
          if (!dialog.open || !el.isConnected || document.hidden) return;
          if (drag) {
            queued = true;
            return;
          }
          const params = data.epoch
            ? { epoch: data.epoch, since: data.revision }
            : {};
          const patch = await api("network", params);
          if (!el.isConnected || !dialog.open) return;
          if (drag) {
            queued = true;
            return;
          }
          const fresh = mergeNetwork(data, patch);
          if (fresh !== data) {
            data = fresh;
            if (await layout(true)) refreshSelection();
          }
        } catch {
          queued = true;
        } finally {
          pending = null;
          if (queued) el.refreshNetwork();
        }
      },
      watching ? 2500 : 8000,
    );
  };
  let gpu;
  if (data.people.length >= 2000 && globalThis.networkRenderer) {
    globalThis
      .networkRenderer(canvas.parentElement, schedule)
      .then((renderer) => {
        if (!renderer) return;
        if (!dialog.open || !el.isConnected) return renderer.dispose();
        gpu = renderer;
        if (packed) schedule();
      })
      .catch(() => {});
  }
  let layoutGeneration = 0,
    cancelLayout;
  function compute(n, links) {
    return new Promise((resolve) => {
      if (typeof Worker === "undefined") return resolve(null);
      let worker;
      try {
        worker = new Worker("/kernel.js");
      } catch {
        return resolve(null);
      }
      function done(value) {
        worker.terminate();
        cancelLayout = null;
        resolve(value);
      }
      cancelLayout = () => done(null);
      worker.onmessage = ({ data }) => done(data);
      worker.onerror = () => done(null);
      worker.postMessage({ n, links }, [links.buffer]);
    });
  }
  async function layout(preserve = false) {
    const anchor = preserve && !watching ? nodes.get(selected) : null;
    const reviewing = filter.value === "review";
    const leads = reviewing ? data.links.filter((l) => l.review) : data.links;
    const involved = reviewing
      ? new Set(leads.flatMap((l) => [l.a, l.b]))
      : null;
    const people = reviewing
      ? data.people.filter((p) => involved.has(p.id))
      : data.people;
    const incoming = new Map(
      people.map((p, i) => [p.id, { ...p, slot: i, adj: new Map() }]),
    );
    const connections = [];
    for (const { a, b, kind, review } of leads) {
      if (reviewing && a === b) {
        const node = incoming.get(a);
        if (node) (node.reasons ??= new Set()).add(review);
        continue;
      }
      const mention = kind === "mention";
      if (
        a === b ||
        (!reviewing &&
          (review ||
            (filter.value !== "all" &&
              mention !== (filter.value === "mention"))))
      )
        continue;
      const u = incoming.get(a),
        v = incoming.get(b);
      if (!u || !v) continue;
      let e = u.adj.get(v);
      if (!e) {
        e = { u, v };
        connections.push(e);
        u.adj.set(v, e);
        v.adj.set(u, e);
      }
      if (review) {
        e.reasons ??= new Set();
        e.reasons.add(review);
      } else if (mention) e.mention = true;
      else e.family = true;
    }
    const generation = ++layoutGeneration;
    cancelLayout?.();
    const pairs = new Uint32Array(3 * connections.length);
    for (let i = 0; i < connections.length; i++) {
      const e = connections[i];
      pairs[3 * i] = e.u.slot;
      pairs[3 * i + 1] = e.v.slot;
      pairs[3 * i + 2] = Number(!!e.family);
    }
    const result = await compute(incoming.size, pairs);
    if (generation !== layoutGeneration || !dialog.open || !el.isConnected)
      return false;
    nodes = incoming;
    edges = connections;
    if (result) {
      let free = 0,
        bridges = 0;
      for (const n of nodes.values()) {
        n.x = result.xy[2 * n.slot];
        n.y = result.xy[2 * n.slot + 1];
        n.weight = Math.min(4, Math.log2(1 + n.adj.size));
        if (!n.adj.size) {
          n.free = true;
          free++;
        }
      }
      for (let i = 0; i < edges.length; i++) {
        if (result.flags[i]) {
          edges[i].bridge = true;
          bridges++;
        }
        if (result.flags[i] === 2) edges[i].cut = true;
      }
      el.dataset.engine = "rust-wasm";
      el.querySelector("span").textContent = reviewing
        ? leads.length +
          (leads.length === 1
            ? " relation à vérifier"
            : " relations à vérifier")
        : result.groups +
          " îlots · " +
          free +
          " isolés · " +
          bridges +
          " ponts";
    } else {
      el.dataset.engine = "js";
      let t = 0,
        groups = [],
        free = [];
      for (const root of nodes.values()) {
        if (root.num) continue;
        if (!root.adj.size) {
          free.push(root);
          continue;
        }
        const group = [],
          bridges = [],
          stack = [];
        function enter(n, parent) {
          n.num = n.low = ++t;
          n.size = 1;
          group.push(n);
          stack.push({ n, parent, it: n.adj.keys() });
        }
        enter(root);
        while (stack.length) {
          const { n, parent, it } = stack.at(-1),
            v = it.next().value;
          if (!v) {
            stack.pop();
            if (parent) {
              parent.low = Math.min(parent.low, n.low);
              parent.size += n.size;
              if (n.low > parent.num) {
                const e = n.adj.get(parent);
                e.bridge = true;
                bridges.push([e, n.size]);
              }
            }
          } else if (!v.num) enter(v, n);
          else if (v !== parent) n.low = Math.min(n.low, v.num);
        }
        for (const [e, size] of bridges)
          e.cut = size >= 16 && group.length - size >= 16;
        groups.push(group);
      }
      groups.sort((a, b) => b.length - a.length);
      el.querySelector("span").textContent = reviewing
        ? leads.length +
          (leads.length === 1
            ? " relation à vérifier"
            : " relations à vérifier")
        : groups.length +
          " îlots · " +
          free.length +
          " isolés · " +
          edges.filter((e) => e.bridge).length +
          " ponts";
      const clusters = [];
      for (const group of groups) {
        for (const root of group) {
          if (root.seen) continue;
          const queue = [root];
          root.seen = true;
          for (const n of queue)
            for (const [v, e] of n.adj) {
              if (v.seen || e.cut) continue;
              v.seen = true;
              queue.push(v);
            }
          clusters.push(queue);
        }
      }
      clusters.sort((a, b) => b.length - a.length);
      const placed = [];
      let extent = 1;
      for (const queue of clusters) {
        const r = Math.sqrt(queue.length) * 4 + 5;
        let x = 0,
          y = 0;
        for (
          let i = 1;
          placed.some((p) => Math.hypot(p.x - x, p.y - y) < r + p.r + 7);
          i++
        ) {
          const d = 6 * Math.sqrt(i);
          x = d * Math.cos(i * 2.4);
          y = d * Math.sin(i * 2.4);
        }
        placed.push({ x, y, r });
        extent = Math.max(extent, Math.hypot(x, y) + r);
        queue.forEach((n, i) => {
          n.weight = Math.min(4, Math.log2(1 + n.adj.size));
          n.radius = 1.35 + 0.6 * n.weight;
          const a = i * 2.39996323,
            d = Math.sqrt(i) * 4;
          n.x = x + d * Math.cos(a) + Math.sin(n.num * 413) * 1.3;
          n.y = y + d * Math.sin(a) + Math.cos(n.num * 79) * 1.3;
        });
        // Fixed work per layout, no physics loop while browsing.
        if (queue.length < 2) continue;
        const side = Math.ceil((2 * r) / 8) + 4,
          heads = new Int32Array(side * side),
          next = new Int32Array(queue.length);
        for (let pass = 0; pass < 14; pass++) {
          heads.fill(-1);
          for (let i = 0; i < queue.length; i++) {
            const n = queue[i];
            if (pass < 9) {
              let fx = (x - n.x) * 0.012 * n.weight,
                fy = (y - n.y) * 0.012 * n.weight;
              for (const [v, e] of n.adj) {
                if (e.cut) continue;
                const ax = v.x - n.x,
                  ay = v.y - n.y,
                  d = Math.hypot(ax, ay) || 1;
                const pull =
                  (Math.min(0.14, (Math.max(0, d - 9) / d) * 0.18) *
                    (e.family ? 1 : 0.6)) /
                  Math.sqrt(n.adj.size);
                fx += ax * pull;
                fy += ay * pull;
              }
              const scale = Math.min(1, 3 / (Math.hypot(fx, fy) || 1));
              n.x += fx * scale;
              n.y += fy * scale;
            }
            const dist = Math.hypot(n.x - x, n.y - y);
            if (dist > r - 2) {
              n.x = x + ((n.x - x) * (r - 2)) / dist;
              n.y = y + ((n.y - y) * (r - 2)) / dist;
            }
            const cell =
              2 +
              Math.floor((n.x - x + r) / 8) +
              side * (2 + Math.floor((n.y - y + r) / 8));
            for (let row = -side; row <= side; row += side)
              for (let k = cell + row - 1; k <= cell + row + 1; k++) {
                for (let j = heads[k]; j >= 0; j = next[j]) {
                  const v = queue[j],
                    ax = n.x - v.x,
                    ay = n.y - v.y,
                    min = n.radius + v.radius + 0.5,
                    d2 = ax * ax + ay * ay;
                  if (d2 >= min * min) continue;
                  const d = Math.sqrt(d2) || 0.001,
                    force = ((min - d) * 0.5) / d;
                  n.x += ax * force;
                  n.y += ay * force;
                  v.x -= ax * force;
                  v.y -= ay * force;
                }
              }
            next[i] = heads[cell];
            heads[cell] = i;
          }
        }
      }
      free.forEach((n, i) => {
        const a = i * 2.39996323,
          d = Math.sqrt((extent + 9) ** 2 + i * 16);
        n.x = d * Math.cos(a);
        n.y = d * Math.sin(a);
        n.free = true;
      });
      extent = Math.sqrt((extent + 9) ** 2 + free.length * 16);
      for (const n of nodes.values()) {
        n.x /= extent;
        n.y /= extent;
      }
    }
    if (preserve === true) {
      const current = nodes.get(selected);
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (
        anchor &&
        current &&
        anchor.sx >= 0 &&
        anchor.sx <= w &&
        anchor.sy >= 0 &&
        anchor.sy <= h
      ) {
        pack(w, h);
        dx = anchor.sx - w / 2 - current.px * zoom;
        dy = anchor.sy - h / 2 - current.py * zoom;
      }
      hover = null;
      schedule();
    } else reset();
    return true;
  }
  function reset() {
    zoom = 1;
    dx = dy = 0;
    hover = null;
    schedule();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  // Pack at minimum zoom. Distances then grow faster than radii.
  function pack(w, h) {
    if (packed?.nodes === nodes && packed.w === w && packed.h === h) return;
    const grid = new Map(),
      unit = Math.min(w, h),
      kx = 0.47 * Math.min(1.7 * unit, w),
      ky = 0.47 * Math.min(1.4 * unit, h);
    const order = Array.from(nodes.values()).sort(
      (a, b) =>
        Number(!!b.original) - Number(!!a.original) || b.adj.size - a.adj.size,
    );
    const scale =
      filter.value === "review"
        ? Math.min(
            3.5,
            unit / (16 * Math.sqrt(Math.max(1, order.length))),
            unit / (12 * Math.max(1, order[0]?.adj.size || 1)),
          )
        : Math.min(0.26, unit / 1250);
    packed = { nodes, w, h, scale, grid };
    for (const n of order) {
      const x = n.x * kx,
        y = n.y * ky;
      n.baseRadius = (n.adj.size || 1) * scale;
      const r = (n.padding = n.baseRadius + Math.min(0.4, scale * 1.6));
      let px = x,
        py = y;
      search: for (let i = 0; ; i++) {
        if (i) {
          const d = Math.sqrt(i) * Math.max(0.7, r);
          px = x + d * Math.cos(i * 2.39996323);
          py = y + d * Math.sin(i * 2.39996323);
        }
        const left = Math.floor((px - r) / 5),
          right = Math.floor((px + r) / 5),
          top = Math.floor((py - r) / 5),
          bottom = Math.floor((py + r) / 5);
        for (let row = top; row <= bottom; row++)
          for (let col = left; col <= right; col++) {
            const cell = grid.get(row * 65536 + col);
            if (!cell) continue;
            for (const v of cell)
              if ((v.px - px) ** 2 + (v.py - py) ** 2 < (v.padding + r) ** 2)
                continue search;
          }
        n.px = px;
        n.py = py;
        for (let row = top; row <= bottom; row++)
          for (let col = left; col <= right; col++) {
            const key = row * 65536 + col;
            if (!grid.has(key)) grid.set(key, []);
            grid.get(key).push(n);
          }
        break;
      }
    }
  }
  function draw() {
    frame = 0;
    if (!el.isConnected || !dialog.open) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    if (
      canvas.width !== Math.round(w * ratio) ||
      canvas.height !== Math.round(h * ratio)
    ) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!w || !h) return;
    if (netStyle === "households" && filter.value !== "review") {
      gpu?.hide();
      el.dataset.renderer = "canvas";
      drawHouseholds(w, h);
      keep(w, h, ratio, false, {
        nodes,
        originX: w / 2 + dx,
        originY: h / 2 + dy,
        zoom,
        households: { ...households.view },
      });
      return;
    }
    pack(w, h);
    const focus = (watching ? null : hover) || nodes.get(selected);
    if (watching && focus) {
      const prior = start || focus;
      dx = (-(focus.px + prior.px) * zoom) / 2;
      dy = (-(focus.py + prior.py) * zoom) / 2;
    }
    const radiusScale = Math.sqrt(zoom);
    packed.originX = w / 2 + dx;
    packed.originY = h / 2 + dy;
    packed.zoom = zoom;
    let accelerated = false;
    if (gpu && nodes.size >= 2000 && !watching && filter.value !== "review") {
      try {
        accelerated = gpu.draw(packed, edges, focus, highlight, ratio);
      } catch {
        gpu.dispose();
        gpu = null;
      }
    }
    el.dataset.renderer = accelerated ? "webgpu" : "canvas";
    if (!accelerated) gpu?.hide();
    function projectNode(n) {
      n.screenRadius = n.baseRadius * radiusScale;
      n.sx = packed.originX + n.px * zoom;
      n.sy = packed.originY + n.py * zoom;
      // Preserve links crossing the canvas and leave room for thick strokes.
      n.outside =
        (n.sx < -2 ? 1 : n.sx > w + 2 ? 2 : 0) |
        (n.sy < -2 ? 4 : n.sy > h + 2 ? 8 : 0);
    }
    if (accelerated) {
      if (focus) projectNode(focus);
      const anchor = nodes.get(selected);
      if (anchor && anchor !== focus) projectNode(anchor);
    } else {
      for (const n of nodes.values()) projectNode(n);
      for (const e of edges) {
        if (e.u.outside && e.v.outside) {
          if (e.u.outside & e.v.outside) continue;
          // For diagonal misses, project the padded viewport onto the line normal.
          const nx = e.v.sy - e.u.sy,
            ny = e.u.sx - e.v.sx;
          if (
            Math.abs(nx * (e.u.sx - w / 2) + ny * (e.u.sy - h / 2)) >
            Math.abs(nx) * (w / 2 + 2) + Math.abs(ny) * (h / 2 + 2)
          )
            continue;
        }
        const hot =
          (!watching || !trace.size) && (e.u === focus || e.v === focus);
        const trailEdge = watching && trace.has(e);
        ctx.strokeStyle = e.reasons
          ? hot
            ? "#a0522d"
            : "#a0522dc0"
          : trailEdge
            ? "#8a2a48"
            : hot
              ? "#8a2a48"
              : highlight && e.bridge
                ? "#a0522d"
                : highlight
                  ? "#2b252308"
                  : e.cut
                    ? e.family
                      ? "#8a2a4866"
                      : "#7a706b66"
                    : e.family
                      ? "#8a2a4814"
                      : "#7a706b14";
        if (
          watching &&
          !trailEdge &&
          (recent.has(e.u.id) || recent.has(e.v.id))
        )
          ctx.strokeStyle = "#a0522d30";
        ctx.lineWidth = trailEdge ? 2.6 : hot ? 1.6 : 0.7;
        ctx.beginPath();
        ctx.moveTo(e.u.sx, e.u.sy);
        ctx.lineTo(e.v.sx, e.v.sy);
        ctx.stroke();
      }
      for (const n of nodes.values()) {
        const x = n.sx,
          y = n.sy;
        if (
          x < -n.screenRadius ||
          x > w + n.screenRadius ||
          y < -n.screenRadius ||
          y > h + n.screenRadius
        )
          continue;
        const hot =
            n === focus || focus?.adj.has(n) || (watching && n.original),
          r = n.screenRadius;
        ctx.fillStyle =
          watching && n !== focus && recent.has(n.id)
            ? "#a0522d"
            : hot
              ? "#8a2a48"
              : n.free
                ? "#bcb5b1"
                : n.weight > 3.6
                  ? "#9d4560"
                  : "#c4909f";
        ctx.globalAlpha = 0.12;
        ctx.beginPath();
        ctx.arc(x, y, n.padding * radiusScale, 0, 7);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7);
        ctx.fill();
      }
    }
    if (watching && previous?.adj.has(focus)) label(previous, true, "#a0522d");
    label(focus, false, "#2b2523");
    keep(w, h, ratio, accelerated, packed);
  }
  // Keep the last full Canvas 2D frame. Panning and zooming move this
  // picture, then a single full frame follows once the gesture stops.
  function keep(w, h, ratio, accelerated, view) {
    if (!accelerated && nodes.size >= 2000) {
      snapshot ??= document.createElement("canvas");
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext("2d").drawImage(canvas, 0, 0);
      snapshot.view = { ...view, w, h, ratio };
    } else snapshot = null;
  }
  function moveCamera() {
    if (!snapshot || watching || snapshot.view.nodes !== nodes)
      return schedule();
    if (!cameraFrame) cameraFrame = requestAnimationFrame(drawMoved);
    clearTimeout(settle);
    settle = setTimeout(schedule, 110);
  }
  function drawMoved() {
    cameraFrame = 0;
    const view = snapshot?.view;
    if (
      frame ||
      !view ||
      !dialog.open ||
      canvas.clientWidth !== view.w ||
      canvas.clientHeight !== view.h
    )
      return schedule();
    const s = zoom / view.zoom,
      originX = view.w / 2 + dx,
      originY = view.h / 2 + dy,
      r = view.ratio;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(
      r * s,
      0,
      0,
      r * s,
      r * (originX - view.originX * s),
      r * (originY - view.originY * s),
    );
    ctx.drawImage(snapshot, 0, 0, view.w, view.h);
    if (packed) {
      packed.originX = originX;
      packed.originY = originY;
      packed.zoom = zoom;
    }
    const b = view.households;
    if (b && households)
      households.view = {
        ox: originX + (b.ox - view.originX) * s,
        oy: originY + (b.oy - view.originY) * s,
        k: b.k * s,
      };
  }
  function pick(e) {
    if (netStyle === "households" && filter.value !== "review")
      return pickHousehold(e);
    if (!packed?.zoom) return;
    // Query the last drawn frame even during a pending zoom.
    const { grid, originX, originY, zoom: k } = packed;
    const x = e.offsetX - originX,
      y = e.offsetY - originY;
    const left = Math.floor((x - 9) / (5 * k)),
      right = Math.floor((x + 9) / (5 * k)),
      top = Math.floor((y - 9) / (5 * k)),
      bottom = Math.floor((y + 9) / (5 * k));
    let best = Infinity,
      result;
    for (let row = top; row <= bottom; row++)
      for (let col = left; col <= right; col++) {
        const cell = grid.get(row * 65536 + col);
        if (!cell) continue;
        for (const n of cell) {
          const d = (x - n.px * k) ** 2 + (y - n.py * k) ** 2;
          if (d < best && d <= Math.max(81, n.baseRadius ** 2 * k)) {
            best = d;
            result = n;
          }
        }
      }
    return result;
  }
  canvas.onwheel = (e) => {
    setWatch(false);
    e.preventDefault();
    const prev = zoom;
    zoom = Math.max(1, Math.min(100, zoom * Math.exp(-e.deltaY * 0.002)));
    dx += (e.offsetX - canvas.clientWidth / 2 - dx) * (1 - zoom / prev);
    dy += (e.offsetY - canvas.clientHeight / 2 - dy) * (1 - zoom / prev);
    moveCamera();
  };
  canvas.onpointerdown = (e) => {
    setWatch(false);
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, dx, dy };
  };
  canvas.onpointermove = (e) => {
    if (drag) {
      dx = drag.dx + e.clientX - drag.x;
      dy = drag.dy + e.clientY - drag.y;
      hover = null;
      moveCamera();
    } else {
      const n = pick(e);
      if (n !== hover) {
        hover = n;
        schedule();
      }
    }
  };
  canvas.onpointerleave = () => {
    hover = null;
    schedule();
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerup = (e) => {
    if (drag && Math.hypot(dx - drag.dx, dy - drag.dy) < 4) {
      const n = pick(e);
      if (n) inspect(n.id);
    }
    drag = null;
  };
  async function inspect(key) {
    selected = key;
    schedule();
    const n = nodes.get(key);
    if (!n) return;
    info.innerHTML =
      '<button id="netPerson">' +
      esc(n.name) +
      "</button> · " +
      n.adj.size +
      (n.adj.size === 1 ? " voisin · " : " voisins · ") +
      (/^Q[1-9]\d*$/.test(key)
        ? source("https://www.wikidata.org/wiki/" + key, "Wikidata")
        : "");
    $("#netPerson").onclick = () => {
      dialog.close();
      select(key);
    };
    if (filter.value === "review") {
      const reasons = new Set(n.reasons);
      for (const edge of n.adj.values())
        for (const label of edge.reasons) reasons.add(label);
      info.append([...reasons].join(" · "));
      return;
    }
    const d = await api("web", { id: key }).catch(() => null);
    if (!d || key !== selected || !el.isConnected || nodes.get(key) !== n)
      return;
    const origin = d.incoming.find((r) => r.first);
    if (origin) {
      const b = document.createElement("button");
      b.textContent = "Découvert via " + origin.name;
      b.onclick = () => {
        setWatch(false);
        reset();
        inspect(origin.id);
      };
      info.append(b);
    }
  }
  function refreshSelection() {
    if (watching) return trackLatest();
    if (nodes.has(selected)) return inspect(selected);
    info.textContent = {
      review: nodes.size
        ? "Sélectionner un point pour voir le motif"
        : "Aucune relation à vérifier",
      all: "Bordeaux · famille     Gris · première mention Wikidata",
      family: "Liens retenus pour le calcul de parenté",
      mention: "Première mention Wikidata",
    }[filter.value];
  }
  filter.onchange = async () => {
    const reviewing = filter.value === "review";
    if (reviewing) {
      setWatch(false);
      highlight = false;
      $("#bridges").setAttribute("aria-pressed", "false");
    }
    watch.hidden = $("#bridges").hidden = reviewing;
    if (await layout()) refreshSelection();
  };
  $("#resetNet").onclick = () => {
    setWatch(false);
    restoreTrace();
    reset();
  };
  $("#bridges").onclick = (e) => {
    highlight = !highlight;
    e.currentTarget.setAttribute("aria-pressed", highlight);
    schedule();
  };
  dialog.addEventListener(
    "close",
    () => {
      cancelLayout?.();
      gpu?.dispose();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(cameraFrame);
      clearTimeout(settle);
    },
    { once: true },
  );
  if (await layout()) refreshSelection();
  if (!el.isConnected || !dialog.open) return;
  if (
    data.epoch &&
    stats &&
    (stats.epoch !== data.epoch || stats.revision > data.revision)
  )
    el.refreshNetwork();
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);
  dialog.addEventListener(
    "close",
    () => {
      clearTimeout(pending);
      observer.disconnect();
    },
    { once: true },
  );
}
$("#totalStats").onclick = () => familyList("people")||openMetrics("people");
$("#relationsStats").onclick = () => familyList("links")||openMetrics("links");
function openMetrics(kind) {
  const links = kind === "links";
  modal(
    links ? "Relations" : "Fiches individuelles",
    '<section id="metrics">Chargement…</section>',
  );
  const box = $("#metrics");
  let seq = 0,
    reviewOffset = null;
  box.refresh = async () => {
    const token = ++seq;
    try {
      const {
        total,
        free,
        retained,
        review,
        excluded,
        anonymous,
        anonymousLinks,
        parts,
        top,
        timeline,
        contributors = [],
      } = await api("metrics", {
        kind,
        masked: 1,
        ...(reviewOffset === null ? {} : { reviewOffset }),
      });
      if (!box.isConnected || seq !== token) return;
      const labels = {
        parent: "Liens parent-enfant",
        spouse: "Mariages",
        divorce: "Divorces",
        sibling: "Fratrie",
        twin: "Jumeaux",
        partner: "Partenaires",
        both: "Naissance et décès datés",
        birth: "Naissance uniquement",
        death: "Décès uniquement",
        unknown: "Années non précisées",
      };
      const fmt = (n) => format.format(n);
      const stamp = (t) =>
        new Date(t * 1000).toLocaleString("fr-FR", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          second: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Paris",
        });
      const first = timeline[0],
        last = timeline.at(-1);
      let chart = first
        ? "<p>Premier relevé le " +
          stamp(first.at) +
          ". La courbe apparaîtra au prochain changement.</p>"
        : "<p>Historique indisponible pour cette édition.</p>";
      if (last && last.at > first.at) {
        const lo = Math.min(...timeline.map((p) => p.total)),
          hi = Math.max(...timeline.map((p) => p.total));
        const points = timeline
          .map(({ at, total }) =>
            [
              +(8 + (784 * (at - first.at)) / (last.at - first.at)).toFixed(2),
              +(148 - (136 * (total - lo)) / Math.max(1, hi - lo)).toFixed(2),
            ].join(","),
          )
          .join(" ");
        const markers = points
          .split(" ")
          .map((pt, i) => {
            const [x, y] = pt.split(",");
            return (
              '<circle cx="' +
              x +
              '" cy="' +
              y +
              '" r="4" fill="transparent"><title>' +
              stamp(timeline[i].at) +
              " · " +
              fmt(timeline[i].total) +
              "</title></circle>"
            );
          })
          .join("");
        chart =
          '<svg role="img" aria-label="Évolution du total" viewBox="0 0 800 160"><polygon points="8,156 ' +
          points +
          ' 792,156" fill="#f3e6ea"/><polyline fill="none" stroke="#701c37" stroke-width="3" points="' +
          points +
          '"/>' +
          markers +
          '</svg><div class="split"><small>' +
          stamp(first.at) +
          " · " +
          fmt(first.total) +
          "</small><small>" +
          stamp(last.at) +
          " · " +
          fmt(last.total) +
          "</small></div>";
      }
      const reviewName = (p) =>
        '<button data-id="' + esc(p.id) + '">' + esc(p.name) + "</button>";
      const reviewSources = (r) => {
        const statements = r.statements || [],
          mentions = r.mentions || [];
        if (!statements.length && !mentions.length) return "";
        return (
          '<span class="reviewSources">' +
          statements
            .map((f, i) =>
              source(
                f.source,
                "Wikidata" + (statements.length > 1 ? " " + (i + 1) : ""),
              ),
            )
            .join("") +
          mentions
            .map((f, i) =>
              source(
                f.source,
                "Mention GND" + (mentions.length > 1 ? " " + (i + 1) : ""),
              ),
            )
            .join("") +
          "</span>"
        );
      };
      const reviewList =
        review && excluded
          ? '<section id="reviewLinks">' +
            review.rows
              .map(
                (r) =>
                  '<div class="reviewPair"><div>' +
                  reviewName(r.from) +
                  (r.kind === "parent" ? " → " : " · ") +
                  reviewName(r.to) +
                  "</div><small>" +
                  esc(labels[r.kind] || "Relation") +
                  " · " +
                  esc(r.reason) +
                  "</small>" +
                  reviewSources(r) +
                  "</div>",
              )
              .join("") +
            (excluded > review.size
              ? '<div class="reviewNav"><button id="reviewPrev" ' +
                (review.offset ? "" : "disabled") +
                ">Précédent</button><span>" +
                (review.offset + 1) +
                "–" +
                (review.offset + review.rows.length) +
                " / " +
                fmt(excluded) +
                '</span><button id="reviewNext" ' +
                (review.offset + review.size >= excluded ? "disabled" : "") +
                ">Suivant</button></div>"
              : "") +
            "</section>"
          : "";
      box.innerHTML =
        '<div class="metricTotal"><strong>' +
        fmt(total) +
        "</strong> " +
        (links
          ? "relations enregistrées" +
            (excluded
              ? " · " +
                fmt(retained) +
                " retenues dans l’arbre · " +
                '<button id="reviewToggle" aria-expanded="' +
                !!review +
                '">' +
                fmt(excluded) +
                " à vérifier " +
                (review ? "▴" : "▾") +
                "</button>"
              : "") +
            (anonymousLinks
              ? " · " + fmt(anonymousLinks) + " liens anonymes en plus"
              : "")
          : (stats?.progress ? "fiches visibles" : "fiches publiques") +
            (anonymous ? " · " + fmt(anonymous) + " anonymes" : "") +
            " · " +
            fmt(free) +
            " fiches libres dans l’arbre") +
        "</div>" +
        (!links && stats?.progress
          ? progressDetails(stats.progress, fmt)
          : "") +
        reviewList +
        chart +
        '<div class="metricCols"><section><h3>' +
        (links ? "Types de relations" : "Dates renseignées") +
        "</h3>" +
        parts
          .map(
            ({ kind, n }) =>
              '<div class="metricRow"><span>' +
              esc(labels[kind] || "Autres liens") +
              "</span><b>" +
              fmt(n) +
              '</b><i style="width:' +
              (100 * n) / Math.max(1, total) +
              '%"></i></div>',
          )
          .join("") +
        "</section><section><h3>" +
        (links ? "Nombre de proches distincts" : "Dernières fiches ajoutées") +
        "</h3>" +
        top
          .map(
            (p) =>
              '<button class="metricRow" data-id="' +
              esc(p.id) +
              '"><span>' +
              esc(p.name) +
              "</span><b>" +
              (links ? fmt(p.n) : stamp(p.created)) +
              "</b></button>",
          )
          .join("") +
        "</section></div>" +
        (contributors.length
          ? '<section class="contributions"><h3>Contributions depuis le ' +
            stamp(Math.min(...contributors.map((c) => c.firstAt))) +
            "</h3>" +
            contributors
              .map(
                (c) =>
                  '<div class="metricRow"><strong>' +
                  esc(
                    c.author
                      .replace(/^agent:/, "Agent · ")
                      .replace(/^humain:/, "Humain · "),
                  ) +
                  "</strong><span>Fiches " +
                  fmt(c.cards) +
                  " · Liens " +
                  fmt(c.links) +
                  " · Corrections " +
                  fmt(c.edits) +
                  " · Annulations " +
                  fmt(c.undos) +
                  "</span></div>",
              )
              .join("") +
            "</section>"
          : "");
      const changePage = (n) => {
        reviewOffset = n;
        box.refresh();
      };
      if ($("#reviewToggle"))
        $("#reviewToggle").onclick = () => changePage(review ? null : 0);
      if ($("#reviewPrev"))
        $("#reviewPrev").onclick = () =>
          changePage(review.offset - review.size);
      if ($("#reviewNext"))
        $("#reviewNext").onclick = () =>
          changePage(review.offset + review.size);
    } catch {
      box.textContent = "Statistiques indisponibles.";
    }
  };
  box.refresh();
}
