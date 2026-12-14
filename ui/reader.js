const $ = (selector) => document.querySelector(selector);
const { people, facts, links, mode } = data;
restoreProfiles();
const graph = makeGraph(wasm, people, links);
const canvas = $("#canvas"),
  aside = $("#detail"),
  dialog = $("#dialog");
const strokes = {
  circle:
    "M12 2a10 10 0 1 1-10 10A10 10 0 0 1 12 2M12 6a6 6 0 1 1-6 6A6 6 0 0 1 12 6M12 10a2 2 0 1 1-2 2A2 2 0 0 1 12 10",
  tree: "M12 8v4M5 16v-4h14v4M8 3h8v5H8zM2 16h6v5H2zM16 16h6v5h-6z",
  time: "M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9M12 7v5l4 2",
  map: "M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  find: "M10 3a7 7 0 1 1-7 7 7 7 0 0 1 7-7M15 15l6 6",
  compare: "M4 3h5v5H4zM15 16h5v5h-5zM6 9v5q0 4 4 4h3M16 5h4M18 3v4",
  focus:
    "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 9a3 3 0 1 1-3 3 3 3 0 0 1 3-3",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  next: "M9 5l7 7-7 7",
  close: "M5 5l14 14M5 19 19 5",
  pin: "M12 22S4 14 4 10a8 8 0 0 1 16 0c0 4-8 12-8 12M12 7a3 3 0 1 1-3 3 3 3 0 0 1 3-3",
  person: "M12 3a4 4 0 1 1-4 4 4 4 0 0 1 4-4M4 21v-2a8 5 0 1 1 16 0v2",
  birth:
    "M3 10h18v1a7 6 0 0 1-7 6h-4a7 6 0 0 1-7-6zM3 10V4a6 6 0 0 1 6 6M8 17l-2 3m10-3 2 3M2 19q10 5 20 0",
  death: "M5 18V9a7 7 0 0 1 14 0v9M3 18h18v3H3zM9 10h6M12 7v7",
};
function icon(key, w = 18) {
  return (
    '<svg aria-hidden="true" width="' +
    w +
    '" height="' +
    w +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    strokes[key] +
    '"/></svg>'
  );
}
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const nameOf = (id) =>
  people[id].masked ? "Profil privé " + (id + 1) : people[id].name;
const label = (id) => esc(nameOf(id));
const eventsById = people.map(() => []);
for (const fact of facts) eventsById[fact.person].push(fact);
const events = (id) => eventsById[id];
const kindText = {
  birth: "Naissance",
  death: "Décès",
  residence: "Résidence",
  current: "Résidence actuelle",
};
const other = (l, id) => (l.from === id ? l.to : l.from);
const neighbors = people.map(() => []);
for (const edge of links) {
  neighbors[edge.from].push(edge);
  neighbors[edge.to].push(edge);
}
const family = (id) => neighbors[id];
let wide = true;
const parentLink = (l) => ["parent", "adoptive"].includes(l.kind);
function relation(l, id) {
  if (!l) return "Lien";
  const text = parentLink(l)
    ? (l.from === id ? "Enfant" : "Parent") +
      (l.kind === "adoptive" ? " · adoption" : "")
    : {
        spouse: "Mariage",
        divorce: "Divorce",
        twin: "Gémellité",
        sibling: "Fratrie",
        cousin: "Cousinage déclaré",
        link: "Lien privé",
      }[l.kind];
  return text + (l.inferred ? " · à confirmer" : "");
}
function date(value) {
  if (!value) return "Sans date";
  if (value.length === 4) return value;
  const [year, month, day] = value.split("-");
  return [
    day ? Number(day) : "",
    "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(
      " ",
    )[month - 1],
    year,
  ]
    .filter(Boolean)
    .join(" ");
}
const birth = (id) => events(id).find((f) => f.kind === "birth")?.date;
// Keep twins together for layout only. Never copy a date into the other profile.
const layoutDates = [];
for (const l of links)
  if (l.kind === "twin") {
    for (const id of [l.from, l.to]) {
      const date = birth(other(l, id));
      if (date && !birth(id))
        layoutDates.push({ person: id, kind: "birth", date });
    }
  }
let byAge = birthOrder(people, [...facts, ...layoutDates]);
function groupLink(edge) {
  if (parentLink(edge)) return edge.to === focus ? 0 : 3;
  if (["spouse", "divorce"].includes(edge.kind)) return 1;
  if (["sibling", "twin"].includes(edge.kind)) return 2;
  return 4;
}
function lifespan(id) {
  if (people[id].placeholder)
    return people[id].assumed ? "À confirmer" : "Identité inconnue";
  const b = birth(id)?.slice(0, 4),
    d = events(id)
      .find((f) => f.kind === "death")
      ?.date?.slice(0, 4);
  return people[id].masked
    ? "Accès limité"
    : [
        b,
        d ? "† " + d : events(id).some((e) => e.kind === "death") ? "†" : null,
      ]
        .filter(Boolean)
        .join(" – ") || "Dates inconnues";
}
function avatar(id) {
  if (people[id].placeholder && !people[id].details?.name)
    return '<span class="avatar">?</span>';
  if (people[id].photo)
    return (
      '<span class="avatar"><img alt="" src="' + people[id].photo + '"></span>'
    );
  const text = people[id].masked
    ? icon("lock", 16)
    : esc(
        nameOf(id)
          .split(/\s+/)
          .slice(0, 2)
          .map((s) => s[0])
          .join("")
          .toUpperCase(),
      );
  return '<span class="avatar tone' + (id % 4) + '">' + text + "</span>";
}
function row(id, sub = lifespan(id)) {
  return (
    '<button class="row" data-id="' +
    id +
    '">' +
    avatar(id) +
    '<span class="info">' +
    label(id) +
    "<small>" +
    esc(sub) +
    "</small></span>" +
    icon("next", 15) +
    "</button>"
  );
}
const eventIcon = (f) =>
  '<span class="eventIcon">' +
  icon(["birth", "death"].includes(f.kind) ? f.kind : "pin", 17) +
  "</span>";
const sortByTime = (a, b) => (a.date || "z").localeCompare(b.date || "z");
let focus = data.start,
  tab = "tree",
  all = false;
function renderDetail() {
  const p = people[focus];
  const items = [...events(focus)].sort(sortByTime);
  const vitals = items.filter((f) => ["birth", "death"].includes(f.kind));
  const homes = items
    .filter((f) => !vitals.includes(f))
    .sort(
      (a, b) => Number(b.kind === "current") - Number(a.kind === "current"),
    );
  const title = p.masked ? "Masqué" : p.private ? "Privé" : "Visible";
  aside.innerHTML =
    '<div class="split"><span class="badge">' +
    icon(p.masked || p.private ? "lock" : "person", 14) +
    title +
    "</span>" +
    (mode === "owner" ? '<button id="editProfile">Modifier</button>' : "") +
    "</div>" +
    '<div class="profile"><div class="person-head">' +
    avatar(focus) +
    "<div><h1>" +
    label(focus) +
    "</h1>" +
    (p.birthName ? "<p>Nom de naissance · " + esc(p.birthName) + "</p>" : "") +
    "</div></div>" +
    (p.inherited
      ? "<p>Nom déduit " +
        (p.inherited === "father" ? "du père" : "de la mère") +
        " · à confirmer</p>"
      : "") +
    (p.masked ? "<p>Seules les connexions sont visibles.</p>" : "") +
    (p.note ? "<p>" + esc(p.note) + "</p>" : "") +
    "</div>" +
    (vitals.length
      ? '<div class="group"><h3>Repères de vie</h3>' +
        vitals
          .map(
            (f) =>
              '<div class="row">' +
              eventIcon(f) +
              '<span class="info">' +
              kindText[f.kind] +
              (f.date
                ? " · " + date(f.date)
                : f.kind === "death"
                  ? " · date inconnue"
                  : "") +
              (f.place ? "<small>" + esc(f.place.label) + "</small>" : "") +
              "</span></div>",
          )
          .join("") +
        "</div>"
      : "") +
    (homes.length
      ? '<div class="group"><h3>Résidences</h3>' +
        homes
          .map(
            (f) =>
              '<div class="row">' +
              eventIcon(f) +
              '<span class="info">' +
              esc(f.place.label) +
              "<small>" +
              (f.kind === "current" ? "Actuelle" : "Ancienne") +
              (f.date ? " · " + date(f.date) : "") +
              "</small></span></div>",
          )
          .join("") +
        "</div>"
      : "") +
    profileExtras(p) +
    '<div class="group"><h3>Liens directs · ' +
    family(focus).length +
    "</h3>" +
    family(focus)
      .slice()
      .sort(
        (a, b) =>
          groupLink(a) - groupLink(b) ||
          byAge(other(a, focus), other(b, focus)),
      )
      .map((l) => row(other(l, focus), relation(l, focus)))
      .join("") +
    "</div>" +
    (p.source ? "<footer>Identité · " + esc(p.source) + "</footer>" : "");
  if (mode === "owner") $("#editProfile").onclick = () => profileEditor(focus);
  for (const edge of family(focus).filter((e) =>
    ["spouse", "divorce"].includes(e.kind),
  )) {
    const partner = other(edge, focus);
    const button = document.createElement("button");
    button.className = "primary";
    button.textContent = "Les deux familles · " + nameOf(partner);
    button.onclick = () => compareFamilies(focus, partner);
    aside.querySelector(".profile").after(button);
  }
  aside.scrollTop = 0;
}
function compareFamilies(first, second) {
  const parents = (id) =>
    family(id)
      .filter((e) => parentLink(e) && e.to === id)
      .map((e) => e.from);
  function side(id) {
    const seen = new Set([id]),
      siblings = new Set();
    for (const parent of parents(id))
      for (const e of family(parent)) {
        if (parentLink(e) && e.from === parent && e.to !== id)
          siblings.add(e.to);
      }
    for (const e of family(id))
      if (["twin", "sibling"].includes(e.kind)) siblings.add(other(e, id));
    let output = "<section><h2>" + label(id) + "</h2>";
    let level = [id],
      generation = 0;
    while (level.length) {
      level = [...new Set(level.flatMap(parents))].filter((p) => !seen.has(p));
      if (!level.length) break;
      level.forEach((p) => seen.add(p));
      generation++;
      const title =
        generation === 1
          ? "Parents"
          : generation === 2
            ? "Grands-parents"
            : "Ascendance · " + generation;
      const block =
        "<h3>" + title + "</h3>" + level.map((p) => row(p)).join("");
      output +=
        generation > 2
          ? "<details><summary>" +
            title +
            "</summary>" +
            level.map((p) => row(p)).join("") +
            "</details>"
          : block;
    }
    if (!generation) output += '<p class="muted">Aucun parent visible.</p>';
    if (siblings.size)
      output +=
        "<h3>Fratrie</h3>" +
        [...siblings]
          .sort(byAge)
          .map((p) => row(p))
          .join("");
    return output + "</section>";
  }
  modal(
    "Les deux familles",
    '<div class="families">' + side(first) + side(second) + "</div>",
  );
}
function modal(title, content) {
  dialog.innerHTML =
    '<div class="split"><h2 id="modal-title">' +
    title +
    '</h2><button id="close" aria-label="Fermer">' +
    icon("close") +
    "</button></div>" +
    content;
  $("#close").onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}
const ordered = people
  .map((p) => p.id)
  .sort((a, b) => nameOf(a).localeCompare(nameOf(b), "fr", { numeric: true }));
$("#find").innerHTML =
  icon("find") + "Chercher une personne<small>" + people.length + "</small>";
$("#find").onclick = () => {
  modal(
    "Personnes",
    '<input type="search" aria-label="Nom à chercher" placeholder="Nom, prénom, nom de naissance…"><div class="results"></div>',
  );
  const input = $("dialog input");
  input.oninput = () => {
    const match = ordered.filter((id) =>
      plain(nameOf(id) + " " + (people[id].birthName || "")).includes(
        plain(input.value),
      ),
    );
    $(".results").innerHTML =
      match.map((id) => row(id)).join("") ||
      '<p class="empty">Aucune personne trouvée.</p>';
  };
  input.oninput();
  input.focus();
};
$("#compare").innerHTML = icon("compare") + "Comparer";
$("#compare").onclick = () => {
  const select = (title, id, which) =>
    "<label>" +
    title +
    '<select id="' +
    which +
    '">' +
    ordered
      .map(
        (i) =>
          '<option value="' +
          i +
          '"' +
          (id === i ? " selected" : "") +
          ">" +
          label(i) +
          "</option>",
      )
      .join("") +
    "</select></label>";
  modal(
    "Lien entre deux personnes",
    '<div class="choices">' +
      select("Départ", focus, "start") +
      select(
        "Arrivée",
        other(family(focus)[0] ?? { to: focus, from: focus }, focus),
        "end",
      ) +
      '</div><div id="path" aria-live="polite"></div>',
  );
  function compare() {
    const a = Number($("#start").value),
      b = Number($("#end").value);
    const path = graph.path(a, b),
      kin = graph.kinship(a, b);
    const count = path.length - 1;
    const steps = path
      .map((id, i) => {
        const prev = path[i - 1];
        const edge = family(id).find((l) => other(l, id) === prev);
        return (
          (i ? '<div class="step">' + relation(edge, prev) + "</div>" : "") +
          row(id)
        );
      })
      .join("");
    $("#path").innerHTML = !path.length
      ? "<p>Aucun chemin connu.</p>"
      : a === b
        ? "<p>Même personne · degré 0</p>"
        : "<strong>Plus court chemin · " +
          count +
          " lien" +
          (count === 1 ? "" : "s") +
          "</strong><div>" +
          steps +
          "</div>" +
          (kin
            ? "<h3>Filiation · degré " +
              kin.degree +
              "</h3><p>Ascendance commune la plus proche · " +
              kin.ancestors.map(label).join(", ") +
              '</p><p class="muted">Calcul selon les filiations saisies, y compris celles à confirmer et les adoptions.</p>'
            : '<p class="muted">Degré de filiation indéterminé sur les données visibles.</p>');
  }
  $("#start").onchange = $("#end").onchange = compare;
  compare();
};
$("#status").innerHTML =
  icon("lock", 16) + (mode === "owner" ? "Fichier privé" : "Vue visiteur");
document.addEventListener("click", (e) => {
  const target = e.target.closest("[data-id]");
  if (!target) return;
  if (dialog.open) dialog.close();
  focus = Number(target.dataset.id);
  if (tab === "circle" && canvas.selectCircle) {
    canvas.selectCircle(focus, !target.classList.contains("orbit-person"));
    renderDetail();
    return;
  }
  if (tab === "tree" && wide && target.classList.contains("node")) {
    $(".node.active")?.classList.remove("active");
    target.classList.add("active");
    renderDetail();
    return;
  }
  if (tab === "map" && !events(focus).some((f) => f.place)) all = false;
  render();
  if (window.innerWidth <= 800) window.scrollTo(0, 0);
});
for (const button of document.querySelectorAll("nav button")) {
  button.innerHTML = icon(button.dataset.tab) + button.textContent;
  button.onclick = () => {
    tab = button.dataset.tab;
    render();
  };
}
function installPan(surface, plot, startScale, resize) {
  let x = 0,
    y = 0,
    z = startScale,
    drag;
  const zoom = document.createElement("div");
  zoom.className = "zoom";
  zoom.innerHTML =
    '<button aria-label="Dézoomer">' +
    icon("minus") +
    '</button><span></span><button aria-label="Zoomer">' +
    icon("plus") +
    '</button><button aria-label="Recentrer">' +
    icon("focus") +
    "</button>";
  canvas.append(zoom);
  function paint() {
    plot.style.transform =
      "translate(" + x + "px," + y + "px) scale(" + z + ")";
    zoom.querySelector("span").textContent = Math.round(100 * z) + " %";
    if (resize) resize(z, x, y);
    plot.classList.toggle("overview", !resize && z < 0.72);
  }
  function change(factor, event) {
    const next = Math.max(
      Math.min(startScale, 0.15),
      Math.min(resize ? 120 : 2.5, z * factor),
    );
    const bounds = plot.getBoundingClientRect();
    const ratio = next / z;
    x = event ? x + (event.clientX - bounds.left) * (1 - ratio) : x * ratio;
    y = event ? y + (event.clientY - bounds.top) * (1 - ratio) : y * ratio;
    z = next;
    paint();
  }
  const [minus, plus, reset] = zoom.querySelectorAll("button");
  if (resize)
    surface.centerPlaces = (cx, cy, factor) => {
      z = Math.min(120, z * factor);
      x = -cx * z;
      y = -cy * z;
      paint();
    };
  minus.onclick = () => change(0.82);
  plus.onclick = () => change(1.25);
  reset.onclick = () => {
    x = y = 0;
    z = startScale;
    paint();
  };
  surface.onwheel = (e) => {
    e.preventDefault();
    change(e.deltaY < 0 ? 1.12 : 0.9, e);
  };
  surface.onpointerdown = (e) => {
    if (e.target.closest("button")) return;
    drag = [e.clientX - x, e.clientY - y];
    surface.setPointerCapture(e.pointerId);
    surface.classList.add("drag");
  };
  surface.onpointermove = (e) => {
    if (drag) {
      x = e.clientX - drag[0];
      y = e.clientY - drag[1];
      paint();
    }
  };
  surface.onpointerup = surface.onpointercancel = () => {
    drag = null;
    surface.classList.remove("drag");
  };
  paint();
}
// Keep the same layout when a different person is selected. Neutral connections
// in the visitor edition describe graph distance, never inferred parenthood.
function completeRows(children) {
  const depth = new Map(),
    buckets = new Map();
  for (const start of [data.start, ...people.map((p) => p.id)]) {
    if (depth.has(start)) continue;
    depth.set(start, 0);
    const queue = [start];
    for (const id of queue) {
      for (const edge of family(id)) {
        const next = other(edge, id);
        if (depth.has(next)) continue;
        const delta = parentLink(edge)
          ? edge.from === id
            ? 1
            : -1
          : edge.kind === "link"
            ? 1
            : 0;
        depth.set(next, depth.get(id) + delta);
        queue.push(next);
      }
    }
  }
  const root = people.map((p) => p.id);
  function group(i) {
    while (root[i] !== i) {
      root[i] = root[root[i]];
      i = root[i];
    }
    return i;
  }
  function join(a, b) {
    const x = group(a),
      y = group(b);
    root[Math.max(x, y)] = Math.min(x, y);
  }
  for (const { id } of people) {
    const kids = children(id);
    for (const kid of kids) join(kids[0], kid);
  }
  for (const edge of links)
    if (["sibling", "twin"].includes(edge.kind)) join(edge.from, edge.to);
  for (const { id } of people) {
    const level = depth.get(id);
    if (!buckets.has(level)) buckets.set(level, new Map());
    const groups = buckets.get(level),
      key = group(id);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  return [...buckets.keys()]
    .sort((a, b) => a - b)
    .map((level) => {
      const groups = buckets.get(level),
        row = [],
        placed = new Set();
      for (const group of groups.values()) {
        group.sort(byAge);
        for (const id of group) {
          if (placed.has(id)) continue;
          if (id === group[0] && group.length > 1) {
            for (const link of family(id).filter((e) => e.kind === "spouse")) {
              const mate = other(link, id),
                branch = groups.get(root[mate]);
              if (
                !branch ||
                branch === group ||
                branch.length < 2 ||
                branch.some((v) => placed.has(v))
              )
                continue;
              branch.sort(byAge);
              if (branch.at(-1) !== mate && birth(mate)) continue;
              row.push(...branch.filter((v) => v !== mate), mate);
              branch.forEach((v) => placed.add(v));
            }
          }
          if (
            group.length === 1 &&
            family(id).some(
              (e) =>
                ["spouse", "divorce"].includes(e.kind) &&
                groups.get(root[other(e, id)])?.length > 1 &&
                !placed.has(other(e, id)),
            )
          )
            continue;
          const spouses = family(id)
            .filter((e) => ["spouse", "divorce"].includes(e.kind))
            .map((e) => other(e, id))
            .filter(
              (v) =>
                depth.get(v) === level &&
                !placed.has(v) &&
                groups.get(root[v])?.length === 1,
            );
          if ((group.length > 1 && id === group[0]) || row.length === 0)
            row.push(...spouses, id);
          else row.push(id, ...spouses);
          for (const v of spouses) placed.add(v);
          placed.add(id);
        }
      }
      return row;
    });
}
function tree() {
  const edges = family(focus);
  const parents = (id) =>
    family(id)
      .filter((l) => parentLink(l) && l.to === id)
      .map((l) => l.from);
  const children = (id) =>
    family(id)
      .filter((l) => parentLink(l) && l.from === id)
      .map((l) => l.to);
  const up = parents(focus),
    down = children(focus);
  const partners = edges
    .filter((l) => ["spouse", "divorce"].includes(l.kind))
    .map((l) => other(l, focus));
  // Show the other parent of visible children, even without a recorded union.
  for (const id of down.flatMap(parents)) {
    if (
      id !== focus &&
      !partners.includes(id) &&
      !up.includes(id) &&
      !down.includes(id)
    )
      partners.push(id);
  }
  const peers = edges
    .filter(
      (l) =>
        !parentLink(l) && !["spouse", "divorce", "cousin"].includes(l.kind),
    )
    .map((l) => other(l, focus));
  const unique = (list) => [...new Set(list)];
  const side = unique([...up.flatMap(children), ...peers]).filter(
    (id) =>
      id !== focus &&
      !partners.includes(id) &&
      !up.includes(id) &&
      !down.includes(id),
  );
  const siblings = new Set([
    ...up.flatMap(children),
    ...edges
      .filter((l) => ["sibling", "twin"].includes(l.kind))
      .map((l) => other(l, focus)),
  ]);
  const mid = [focus, ...side.filter((id) => siblings.has(id))].sort(byAge);
  const anchor = mid.indexOf(focus);
  mid.splice(anchor === 0 ? 0 : anchor + 1, 0, ...partners);
  mid.push(...side.filter((id) => !siblings.has(id)));
  const rows = [
    unique(up.flatMap(parents)),
    unique(up),
    mid,
    unique(down).sort(byAge),
  ].filter((r) => r.length);
  if (!wide) {
    const seen = new Set(rows.flat());
    let generation = unique(down).sort(byAge);
    while (generation.length) {
      const next = [];
      for (const id of generation)
        for (const child of children(id).sort(byAge)) {
          if (!seen.has(child)) {
            next.push(child);
            seen.add(child);
          }
        }
      if (next.length) rows.push(next);
      generation = next;
    }
  }
  if (
    !up.length &&
    !down.length &&
    mid.length > 2 &&
    edges.every((e) => e.kind === "link")
  ) {
    const split = side.length > 3 ? Math.ceil(side.length / 2) : 0;
    rows.splice(
      0,
      1,
      ...[side.slice(0, split), [focus], side.slice(split)].filter(
        (r) => r.length,
      ),
    );
  }
  if (wide || tab === "circle")
    rows.splice(0, rows.length, ...completeRows(children));
  const points = new Map(),
    gap = 212,
    pitch = wide || tab === "circle" ? 250 : 162;
  rows.forEach((row, i) =>
    row.forEach((id, j) =>
      points.set(id, [
        (j - (row.length - 1) / 2) * gap,
        (i - (rows.length - 1) / 2) * pitch,
      ]),
    ),
  );

  // Move couples as units. Align the midpoint of their gap with the span of their children.
  const longest = Math.max(...rows.map((r) => r.length));
  const center = rows.findIndex((r) => r.length === longest);
  // Reserve space above short sibling groups for both parents.
  const spans = new Map();
  rows[center].forEach((id, i) => {
    const pair = unique(parents(id).filter((v) => points.has(v))).sort(
      (a, b) => a - b,
    );
    if (!pair.length) return;
    const key = pair.join(",");
    if (!spans.has(key))
      spans.set(key, { start: i, end: i, count: pair.length });
    spans.get(key).end = i;
  });
  let endOfParents = -Infinity,
    extra = 0;
  const shifts = new Map();
  for (const { start, end, count } of spans.values()) {
    const left = (start + end - count + 1) / 2 + extra;
    const shift = Math.max(0, endOfParents + 1 - left);
    shifts.set(start, shift);
    extra += shift;
    endOfParents = left + shift + count - 1;
  }
  let padding = 0;
  rows[center].forEach((id, i) => {
    padding += shifts.get(i) || 0;
    points.get(id)[0] += padding * gap;
  });
  const position = (id) => points.get(id)[0];
  const middle = (ids) => {
    const xs = ids.map(position);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  };
  function align(row, relatives, ascending) {
    const groups = new Map();
    for (const id of row) {
      const rel = unique(relatives(id).filter((v) => points.has(v))).sort(
        (a, b) => a - b,
      );
      const key = rel.length ? rel.join(",") : "single-" + id;
      if (!groups.has(key))
        groups.set(key, {
          members: [],
          target: rel.length ? middle(rel) : position(id),
        });
      groups.get(key).members.push(id);
    }
    const units = [...groups.values()];
    if (ascending) {
      const byId = new Map(
        units.flatMap((unit) => unit.members.map((id) => [id, unit])),
      );
      const visited = new Set();
      for (const unit of units) {
        if (visited.has(unit)) continue;
        const kin = new Set([unit]);
        for (const entry of kin) {
          visited.add(entry);
          for (const id of entry.members) {
            for (const edge of family(id)) {
              const next = byId.get(other(edge, id));
              if (next && ["twin", "sibling"].includes(edge.kind))
                kin.add(next);
            }
          }
        }
        const anchored = [...kin].filter((u) =>
          u.members.some((id) => relatives(id).length),
        );
        const anchor = anchored[0] || unit;
        for (const entry of kin) entry.order = anchor.target;
      }
      units.sort((a, b) => a.order - b.order);
    }
    let right = -Infinity;
    for (const { members, target } of units) {
      const start = Math.max(
        right + gap,
        target - ((members.length - 1) * gap) / 2,
      );
      members.forEach((v, i) => {
        points.get(v)[0] = start + i * gap;
      });
      right = position(members.at(-1));
    }
  }
  for (let i = center - 1; i >= 0; i--) align(rows[i], children, true);
  for (let i = center + 1; i < rows.length; i++) align(rows[i], parents, false);
  const xsAll = [...points.values()].map((p) => p[0]);
  const left = Math.min(...xsAll),
    right = Math.max(...xsAll);
  for (const p of points.values()) p[0] -= (left + right) / 2;
  const lines = [];
  const path = (d, dashed = false, color = "#709585") =>
    lines.push(
      '<path fill="none" stroke="' +
        color +
        '" stroke-width="1.8" stroke-linejoin="round" ' +
        (dashed ? 'stroke-dasharray="5 5"' : "") +
        ' d="' +
        d +
        '"/>',
    );
  // One junction per visible parent set. The joining line denotes co-parenthood.
  const branches = new Map(),
    rendered = new Set(),
    couples = new Set();
  for (const [child, [x, y]] of points) {
    const incoming = family(child).filter(
      (l) => parentLink(l) && l.to === child && points.has(l.from),
    );
    if (!incoming.length) continue;
    const ids = unique(incoming.map((l) => l.from)).sort((a, b) => a - b);
    if (ids.length > 2 || ids.some((i) => points.get(i)[1] !== y - pitch))
      continue;
    const key = ids.join(",");
    if (!branches.has(key)) branches.set(key, { ids, kids: [], y });
    branches.get(key).kids.push({
      child,
      x,
      dashed: incoming.some((l) => l.inferred || l.kind === "adoptive"),
    });
    incoming.forEach((l) => rendered.add(l));
  }
  const junctions = new Map();
  let bridgeLane = 0;
  for (const [key, { ids, kids, y }] of branches) {
    const [a, py] = points.get(ids[0]),
      b = points.get(ids.at(-1))[0],
      center = (a + b) / 2;
    const bridge = Math.abs(a - b) > gap;
    const origin = bridge
      ? py + 65 + (bridgeLane++ % 3) * (pitch > 200 ? 16 : 4)
      : py;
    const bar = y - pitch * 0.46;
    lines.push(
      '<g data-parents="' +
        ids.length +
        '" data-children="' +
        kids.length +
        '">',
    );
    if (ids.length === 2) {
      path(
        bridge
          ? "M" + a + " " + py + " V" + origin + " H" + b + " V" + py
          : "M" + a + " " + py + " H" + b,
      );
      junctions.set(key, origin);
      couples.add(key);
    }
    const members = new Map(kids.map((k) => [k.child, k]));
    const paired = new Set();
    const xs = [];
    for (const kid of kids) {
      if (paired.has(kid.child)) continue;
      const twin = family(kid.child).find(
        (l) =>
          l.kind === "twin" &&
          members.has(other(l, kid.child)) &&
          !paired.has(other(l, kid.child)),
      );
      if (!twin) {
        xs.push(kid.x);
        continue;
      }
      const sibling = members.get(other(twin, kid.child));
      paired.add(kid.child);
      paired.add(sibling.child);
      rendered.add(twin);
      const fork = (kid.x + sibling.x) / 2;
      xs.push(fork);
      const apex = bar + (y - 48 - bar) * 0.22;
      lines.push(
        '<g aria-label="Gémellité" role="img"><title>Gémellité</title>',
      );
      path("M" + fork + " " + bar + " V" + apex);
      for (const arm of [kid, sibling])
        path(
          "M" + fork + " " + apex + " L" + arm.x + " " + (y - 48),
          arm.dashed,
        );
      lines.push("</g>");
    }
    path(
      "M" +
        center +
        " " +
        origin +
        " V" +
        bar +
        " M" +
        Math.min(center, ...xs) +
        " " +
        bar +
        " H" +
        Math.max(center, ...xs),
    );
    for (const kid of kids)
      if (!paired.has(kid.child))
        path("M" + kid.x + " " + bar + " V" + y, kid.dashed);
    lines.push("</g>");
  }
  let lane = 0;
  const cousinHints = [];
  function oldestVisible(id, via) {
    const seen = new Set(
        via
          ? family(id)
              .filter((e) => parentLink(e) && e.to === id && e.role === via)
              .map((e) => e.from)
          : [id],
      ),
      tops = [];
    for (const node of seen) {
      const up = parents(node);
      if (!up.length && node !== id && points.has(node))
        tops.push(points.get(node));
      up.forEach((v) => seen.add(v));
    }
    if (!tops.length) return null;
    const y = Math.min(...tops.map((p) => p[1]));
    const xs = tops.filter((p) => p[1] === y).map((p) => p[0]);
    return {
      y: y - 66,
      left: Math.min(...xs) - 42,
      right: Math.max(...xs) + 42,
    };
  }
  for (const l of links) {
    if (l.kind === "cousin") {
      if (
        !points.has(l.from) ||
        !points.has(l.to) ||
        graph.kinship(l.from, l.to)
      )
        continue;
      const a = oldestVisible(l.from, l.viaFrom),
        b = oldestVisible(l.to, l.viaTo);
      if (!a || !b) continue;
      const top = Math.min(a.y, b.y) - 52;
      const mid = (s) => (s.left + s.right) / 2;
      lines.push('<g data-cousin="unknown"><title>Parenté à préciser</title>');
      for (const s of [a, b])
        path(
          "M" +
            s.left +
            " " +
            (s.y + 12) +
            " V" +
            s.y +
            " H" +
            s.right +
            " V" +
            (s.y + 12),
          false,
          "#a76d1a",
        );
      path(
        "M" + mid(a) + " " + a.y + " V" + top + " H" + mid(b) + " V" + b.y,
        true,
        "#a76d1a",
      );
      lines.push("</g>");
      cousinHints.push(
        l.viaFrom === "mother"
          ? "Côté maternel · parenté à préciser"
          : "Parenté à préciser",
      );
      continue;
    }
    if (
      rendered.has(l) ||
      (["spouse", "divorce"].includes(l.kind) &&
        couples.has([l.from, l.to].sort((a, b) => a - b).join(",")))
    )
      continue;
    if (!points.has(l.from) || !points.has(l.to)) continue;
    const [x, y] = points.get(l.from),
      [u, v] = points.get(l.to);
    if (y !== v) {
      const halfway =
        (y + v) / 2 +
        (parentLink(l) ? ((Math.abs(x) % 475) / 475 - 0.5) * 40 : 0);
      path(
        "M" + x + " " + y + " V" + halfway + " H" + u + " V" + v,
        l.inferred || l.kind === "adoptive",
      );
    } else {
      if (
        l.kind === "sibling" &&
        parents(l.from).some((p) => parents(l.to).includes(p) && points.has(p))
      )
        continue;
      if (l.kind === "twin") {
        const fork = (x + u) / 2;
        path(
          "M" +
            x +
            " " +
            (y - 48) +
            " L" +
            fork +
            " " +
            (y - 78) +
            " L" +
            u +
            " " +
            (y - 48),
        );
      } else if (
        Math.abs(u - x) <= gap &&
        ["spouse", "divorce"].includes(l.kind)
      ) {
        path("M" + x + " " + y + " H" + u, false, "#b17f54");
      } else {
        const height = y + 57 + (lane++ % 4) * 6;
        path(
          "M" + x + " " + y + " V" + height + " H" + u + " V" + v,
          true,
          "#8e7757",
        );
      }
    }
  }

  for (const l of links) {
    if (
      !["spouse", "divorce"].includes(l.kind) ||
      !points.has(l.from) ||
      !points.has(l.to)
    )
      continue;
    const [x, y] = points.get(l.from),
      [u, v] = points.get(l.to);
    const broken = l.kind === "divorce";
    const title = broken ? "Divorce" : "Mariage";
    const glyph = broken
      ? '<path d="M-5 -9A10 10 0 0 0 -5 9 M5 -9A10 10 0 0 1 5 9 M2 -12L-2 0H2L-2 12"/>'
      : '<circle r="9" cy="2"/><path d="M-5 -9L0 -14L5 -9L0 -6Z"/>';
    const cy =
      junctions.get([l.from, l.to].sort((a, b) => a - b).join(",")) ??
      (Math.abs(x - u) > gap ? y + 57 : (y + v) / 2);
    lines.push(
      '<g transform="translate(' +
        (x + u) / 2 +
        " " +
        cy +
        ')" role="img" aria-label="' +
        title +
        '"><title>' +
        title +
        '</title><circle r="17" fill="#fffdf5"/><g fill="none" stroke="' +
        (broken ? "#a44737" : "#a76d1a") +
        '" stroke-width="2.8" stroke-linejoin="round">' +
        glyph +
        "</g></g>",
    );
  }
  if (tab === "circle") return drawCircle(points, lines, rows, pitch, gap);
  const cards = [...points]
    .map(
      ([id, [x, y]]) =>
        '<button class="node' +
        (id === focus ? " active" : "") +
        '" data-id="' +
        id +
        '" title="' +
        label(id) +
        '" style="left:' +
        (x - 85) +
        "px;top:" +
        (y - 48) +
        'px">' +
        avatar(id) +
        "<strong>" +
        label(id) +
        "</strong><small>" +
        esc(lifespan(id)) +
        "</small></button>",
    )
    .join("");
  canvas.innerHTML =
    '<div class="surface"><div class="plot" style="left:50%;top:46%"><svg width="1" height="1" aria-hidden="true">' +
    lines.join("") +
    "</svg>" +
    cards +
    "</div></div>" +
    (cousinHints.length
      ? '<div class="legend"><span><i class="dashed" style="border-color:#a76d1a"></i>' +
        cousinHints[0] +
        "</span></div>"
      : "");
  canvas.insertAdjacentHTML(
    "beforeend",
    '<button id="breadth" style="position:absolute;top:8px;left:15px;background:var(--paper);border:1px solid var(--stroke)">' +
      icon(wide ? "focus" : "tree", 16) +
      (wide ? "Voir les proches" : "Tout l’arbre · " + people.length) +
      "</button>",
  );
  $("#breadth").onclick = () => {
    wide = !wide;
    render();
  };
  const width = right - left + gap;
  const z = Math.min(
    1.12,
    (canvas.clientWidth - 18) / width,
    (canvas.clientHeight - 135) / ((rows.length - 1) * pitch + 106),
  );
  const min =
    canvas.clientWidth < 540
      ? Math.min(0.78, (canvas.clientWidth - 12) / (3 * gap))
      : 0.5;
  const plot = $(".plot");
  if (wide) plot.style.top = "49%";
  if (!wide && z < min && !down.length)
    plot.style.left = "calc(50% - " + points.get(focus)[0] * min + "px)";
  installPan(
    $(".surface"),
    plot,
    wide || down.length ? Math.max(0.01, z) : Math.max(min, z),
  );
}
function scopeTitle() {
  const title = all ? "Toute la famille" : label(focus);
  return (
    '<div class="view-head"><h2>' +
    title +
    '</h2><button id="scope">' +
    icon(all ? "person" : "tree", 16) +
    (all ? "Fiche seule" : "Toute la famille") +
    "</button></div>"
  );
}
function timeline() {
  const entries = (all ? [...facts] : events(focus)).sort(sortByTime);
  canvas.innerHTML =
    scopeTitle() +
    '<div class="timeline">' +
    (entries
      .map(
        (f) =>
          '<button class="row" data-id="' +
          f.person +
          '"><span class="when">' +
          date(f.date) +
          "</span>" +
          eventIcon(f) +
          '<span class="info">' +
          kindText[f.kind] +
          (f.place ? " · " + esc(f.place.label) : "") +
          "<small>" +
          label(f.person) +
          "</small></span>" +
          icon("next", 16) +
          "</button>",
      )
      .join("") || '<p class="empty">Aucun événement visible.</p>') +
    "</div>";
  $("#scope").onclick = () => {
    all = !all;
    render();
  };
}
function atlas() {
  const entries = (all ? [...facts] : events(focus))
    .filter(
      (f) => Number.isFinite(f.place?.lat) && Number.isFinite(f.place?.lon),
    )
    .sort(sortByTime);
  canvas.innerHTML =
    scopeTitle() +
    '<div class="surface map"><div class="plot" style="left:50%;top:46%"></div></div>';
  $("#scope").onclick = () => {
    all = !all;
    render();
  };
  if (!entries.length) {
    $(".map").innerHTML =
      '<p class="empty">Aucun lieu visible dans cette sélection.</p>';
    return;
  }
  const plot = $(".plot"),
    surface = $(".map");
  const lat = (y) =>
    (-180 / Math.PI) *
    Math.log(
      Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(y, 80)) * Math.PI) / 360),
    );
  const x = entries.map((f) => f.place.lon),
    y = entries.map((f) => lat(f.place.lat));
  const center = (a) => (Math.min(...a) + Math.max(...a)) / 2;
  const span = (a) => Math.max(4, Math.max(...a) - Math.min(...a));
  const factor = Math.min(
    (surface.clientWidth - 135) / span(x),
    (surface.clientHeight - 124) / span(y),
  );
  const cx = center(x),
    cy = center(y);
  const coord = (a, b) => [
    ((a - cx) * factor).toFixed(2),
    ((lat(b) - cy) * factor).toFixed(2),
  ];
  const rings = land
    .map((r) => {
      let prev = r[0][0];
      return (
        "M" +
        r
          .map(([a, b]) => {
            a += 360 * Math.round((prev - a) / 360);
            prev = a;
            return coord(a, b).join(",");
          })
          .join("L") +
        "Z"
      );
    })
    .join("");
  const lines = [];
  const places = new Map();
  let prev;
  for (const f of entries) {
    const { lon, lat: latitude, label: title } = f.place;
    const pos = coord(lon, latitude);
    const key = pos.join(",");
    if (!places.has(key)) places.set(key, { title, pos, list: [] });
    places.get(key).list.push(f);
    if (
      !all &&
      f.date &&
      prev?.date &&
      prev.date.slice(0, 4) !== f.date.slice(0, 4)
    )
      lines.push("M" + prev.pos + "L" + pos);
    prev = { date: f.date, pos };
  }
  plot.innerHTML =
    '<svg width="1" height="1" aria-hidden="true"><path d="' +
    rings +
    '" fill="#fffdf3" stroke="#b4c6bc" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="' +
    lines.join("") +
    '" fill="none" stroke="#9e6843" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/></svg>';
  for (const {
    title,
    pos: [a, b],
    list,
  } of places.values()) {
    const pin = document.createElement("button");
    pin.className = "pin" + (a > 0 ? " west" : "");
    pin.style.left = a + "px";
    pin.style.top = b + "px";
    pin.innerHTML =
      (list.length > 1 ? list.length : icon("pin", 14)) +
      "<b>" +
      esc(title) +
      "</b>";
    pin.setAttribute("aria-label", title);
    pin.onclick = () =>
      modal(
        esc(title),
        list
          .map((f) => row(f.person, kindText[f.kind] + " · " + date(f.date)))
          .join(""),
      );
    plot.append(pin);
  }
  canvas.insertAdjacentHTML(
    "beforeend",
    '<div class="mapnote">' +
      (lines.length ? "Étapes datées, trajet indicatif" : "Lieux documentés") +
      " · Natural Earth</div>",
  );
  installPan(surface, plot, 1, (z, dx, dy) => {
    for (const cluster of plot.querySelectorAll(".cluster")) cluster.remove();
    const pins = [...plot.querySelectorAll(".pin")];
    const groups = [];
    for (const pin of pins) {
      pin.hidden = false;
      const a = parseFloat(pin.style.left),
        b = parseFloat(pin.style.top);
      let group = groups.find((g) => Math.hypot(g.a - a, g.b - b) * z < 29);
      if (!group) {
        group = { a, b, members: [] };
        groups.push(group);
      }
      group.members.push(pin);
    }
    for (const { a, b, members } of groups) {
      if (members.length < 2) continue;
      members.forEach((pin) => (pin.hidden = true));
      const cluster = document.createElement("button");
      cluster.className = "cluster";
      cluster.textContent = members.length;
      cluster.setAttribute("aria-label", members.length + " lieux proches");
      cluster.style.cssText =
        "left:" +
        a +
        "px;top:" +
        b +
        "px;transform:translate(-50%,-50%) scale(" +
        1 / z +
        ")";
      cluster.onclick = () => {
        modal("Lieux proches", '<div class="location-list"></div>');
        for (const pin of members) {
          const button = document.createElement("button");
          button.className = "row";
          button.textContent = pin.title || pin.getAttribute("aria-label");
          button.onclick = () => {
            surface.centerPlaces(
              parseFloat(pin.style.left),
              parseFloat(pin.style.top),
              4,
            );
            pin.onclick();
          };
          $(".location-list").append(button);
        }
      };
      plot.append(cluster);
    }
    const used = [...plot.querySelectorAll(".pin:not([hidden]),.cluster")].map(
      (pin) => {
        const x = parseFloat(pin.style.left) * z,
          y = parseFloat(pin.style.top) * z;
        return [x - 12, x + 12, y - 12, y + 12];
      },
    );
    for (const pin of pins) {
      if (pin.hidden) continue;
      pin.style.transform = "translate(-50%,-50%) scale(" + 1 / z + ")";
      const text = pin.querySelector("b");
      const px = parseFloat(pin.style.left) * z,
        py = parseFloat(pin.style.top) * z;
      const w = text.offsetWidth,
        west = px > 0;
      text.style.opacity = "0";
      pin.title = text.textContent;
      for (const [left, dy] of [
        [west, 0],
        [!west, 0],
        [west, 23],
        [!west, -23],
        [west, -23],
        [!west, 23],
      ]) {
        const x1 = left ? px - 15 - w : px + 15,
          x2 = x1 + w,
          y1 = py + dy - 11,
          y2 = y1 + 22;
        if (
          x1 + dx < -surface.clientWidth / 2 + 3 ||
          x2 + dx > surface.clientWidth / 2 - 3 ||
          y1 + dy < -surface.clientHeight * 0.46 ||
          y2 + dy > surface.clientHeight * 0.54
        )
          continue;
        if (used.some(([a, b, c, d]) => a < x2 && b > x1 && c < y2 && d > y1))
          continue;
        pin.classList.toggle("west", left);
        text.style.transform = "translateY(" + dy + "px)";
        text.style.opacity = "1";
        used.push([x1, x2, y1, y2]);
        break;
      }
    }
  });
}
function render() {
  $("#controls").replaceChildren();
  for (const b of document.querySelectorAll("nav button"))
    b.setAttribute("aria-pressed", String(tab === b.dataset.tab));
  renderDetail();
  canvas.selectCircle = null;
  ({ tree, circle: tree, time: timeline, map: atlas })[tab]();
  $("#controls").replaceChildren(
    ...canvas.querySelectorAll("#breadth, #scope, .zoom, .circle-toggle"),
  );
}
window.addEventListener("resize", () => {
  if (!dialog.open) render();
});
render();
