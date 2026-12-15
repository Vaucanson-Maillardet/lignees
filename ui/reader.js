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
function tree() {
  const { points, lines, rows, pitch, gap, left, right, cousinHints, down } =
    familyGeometry({
      people,
      links,
      data,
      family,
      other,
      parentLink,
      birth,
      byAge,
      focus,
      wide,
      tab,
      graph,
    });
  if (tab === "circle") return drawCircle(points, lines, rows, pitch, gap);
  const cards = [...points]
    .map(
      ([id, [x, y]]) =>
        '<button class="node' +
        (people[id].masked ? " locked" : id === focus ? " active" : "") +
        '" data-id="' +
        id +
        '" title="' +
        label(id) +
        '" style="left:' +
        (x - 85) +
        "px;top:" +
        (y - 48) +
        'px">' +
        (people[id].masked
          ? icon("lock", 26)
          : avatar(id) +
            "<strong>" +
            label(id) +
            "</strong><small>" +
            esc(lifespan(id)) +
            "</small>") +
        "</button>",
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
