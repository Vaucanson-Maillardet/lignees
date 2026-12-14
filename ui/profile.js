// Private additions are held on this device. Visitor builds do not load them.
const sections = [
  [
    "Identité",
    [
      ["name", "Nom complet"],
      ["birthName", "Nom de naissance"],
      ["given", "Prénoms à l’état civil"],
      ["usual", "Prénom usuel"],
      ["aliases", "Surnoms et variantes"],
      ["gender", "Genre"],
      ["nationality", "Nationalités"],
      ["languages", "Langues"],
      ["origin", "Origines familiales"],
    ],
  ],
  [
    "État civil",
    [
      ["birthTime", "Heure de naissance"],
      ["birthRecord", "Acte de naissance"],
      ["baptism", "Baptême ou cérémonie"],
      ["adoption", "Adoption et tutelle"],
      ["partnerships", "Unions et mariages"],
      ["separations", "Séparations et divorces"],
      ["deathTime", "Heure du décès"],
      ["deathRecord", "Acte de décès"],
      ["cause", "Cause du décès"],
      ["burial", "Sépulture et localisation"],
      ["memorial", "Avis de décès"],
    ],
  ],
  [
    "Parcours",
    [
      ["occupation", "Métiers"],
      ["employers", "Employeurs et activités"],
      ["education", "Études et diplômes"],
      ["military", "Service militaire"],
      ["migration", "Migrations et voyages"],
      ["awards", "Distinctions"],
      ["interests", "Centres d’intérêt"],
      ["bio", "Biographie", "long"],
      ["memories", "Souvenirs et anecdotes", "long"],
    ],
  ],
  [
    "Coordonnées et réseaux",
    [
      ["email", "Adresse électronique"],
      ["phone", "Téléphone"],
      ["address", "Adresse postale"],
      ["sites", "Sites et profils sociaux", "long"],
    ],
  ],
  [
    "Sources et archives",
    [
      ["references", "Registres et références", "long"],
      ["archives", "Documents et photographies", "long"],
      ["social", "Publications et légendes", "long"],
      ["witnesses", "Témoignages", "long"],
      ["confidence", "Incertitudes et contradictions", "long"],
      ["note", "Notes privées", "long"],
    ],
  ],
];
const storageKey = (p) => "lignees:v1:" + location.pathname + ":" + p.localId;
const photoOK = (s) =>
  typeof s === "string" && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(s);
function restoreProfiles() {
  if (mode !== "owner") return;
  for (const p of people) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(p)) || "null");
      if (!saved) continue;
      p.details = saved.fields || {};
      for (const field of ["name", "birthName", "note"])
        if (typeof p.details[field] === "string") p[field] = p.details[field];
      if (p.details.name) delete p.inherited;
      if (photoOK(saved.photo)) p.photo = saved.photo;
      else delete p.photo;
      if (Array.isArray(saved.events)) {
        for (let i = facts.length - 1; i >= 0; i--)
          if (facts[i].person === p.id) facts.splice(i, 1);
        for (const item of saved.events) facts.push({ ...item, person: p.id });
      }
    } catch {
      /* Opening the source still works if browser storage is disabled. */
    }
  }
}
function profileExtras(p) {
  if (mode !== "owner") return "";
  return sections
    .map(([title, fields]) => {
      const values = fields.filter(
        ([k]) => !["name", "birthName", "note"].includes(k) && p.details?.[k],
      );
      if (!values.length) return "";
      return (
        '<details class="extra"><summary>' +
        title +
        "</summary>" +
        values
          .map(
            ([k, label]) =>
              "<p><b>" + label + "</b>" + esc(p.details[k]) + "</p>",
          )
          .join("") +
        "</details>"
      );
    })
    .join("");
}
async function portrait(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15000000
  )
    throw Error("Choisir un fichier JPEG, PNG ou WebP de moins de 15 Mo.");
  const bitmap = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = c.height = 320;
  const ctx = c.getContext("2d"),
    side = Math.min(bitmap.width, bitmap.height);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 320, 320);
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    320,
    320,
  );
  bitmap.close();
  return c.toDataURL("image/jpeg", 0.84);
}
function profileEditor(id) {
  if (mode !== "owner") return;
  const p = people[id],
    original = events(id);
  let photo = p.photo || "",
    busy = false;
  const fields = sections.map(
    ([title, items], i) =>
      "<details " +
      (!i ? "open" : "") +
      "><summary>" +
      title +
      '</summary><div class="fieldgrid">' +
      items
        .map(([k, label, type]) => {
          const val = esc(p.details?.[k] ?? p[k] ?? "");
          return (
            "<label " +
            (type ? 'class="long"' : "") +
            ">" +
            label +
            (type
              ? '<textarea rows="3" name="' + k + '">' + val + "</textarea>"
              : "<input " +
                (k === "name" ? "required" : "") +
                ' name="' +
                k +
                '" value="' +
                val +
                '">') +
            "</label>"
          );
        })
        .join("") +
      "</div></details>",
  );
  fields.splice(
    1,
    0,
    '<details open><summary>Naissance, résidences et décès</summary><div id="life"></div><button type="button" id="addLife">+ Ajouter un événement</button></details>',
  );
  modal(
    "Modifier la fiche",
    '<form id="edit" autocomplete="off"><div class="portrait-row"><div id="portrait"></div><label class="photo-pick">Choisir une photo<input type="file" id="photo" accept="image/png,image/jpeg,image/webp"></label><button type="button" id="clearPhoto">Retirer</button></div>' +
      fields.join("") +
      '<p class="muted">Ces modifications restent dans ce navigateur sur cet appareil. Les liens de parenté se modifient dans le fichier source.</p><div class="saveBar"><span role="alert"></span><button type="submit" class="primary">Enregistrer</button></div></form>',
  );
  const form = $("#edit"),
    error = $("#edit [role=alert]");
  function preview() {
    $("#portrait").innerHTML = photo
      ? '<img alt="Portrait" src="' + photo + '">'
      : icon("person", 26);
    $("#clearPhoto").hidden = !photo;
  }
  preview();
  $("#clearPhoto").onclick = () => {
    photo = "";
    $("#photo").value = "";
    preview();
  };
  $("#photo").onchange = async (e) => {
    if (!e.target.files.length) return;
    busy = true;
    error.textContent = "";
    try {
      photo = await portrait(e.target.files[0]);
      preview();
    } catch {
      error.textContent = "Image illisible. JPEG, PNG ou WebP, 15 Mo maximum.";
    } finally {
      busy = false;
    }
  };
  function add(f = {}) {
    const block = document.createElement("fieldset");
    block.innerHTML =
      '<div class="fieldgrid"><label>Événement<select class="kind">' +
      Object.entries(kindText)
        .map(
          ([v, title]) =>
            '<option value="' +
            v +
            '" ' +
            (f.kind === v ? "selected" : "") +
            ">" +
            title +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      '<label>Date<input class="when" placeholder="AAAA-MM-JJ" value="' +
      esc(f.date) +
      '"></label>' +
      '<label class="long">Lieu<input class="where" value="' +
      esc(f.place?.label) +
      '" placeholder="Commune, pays"></label>' +
      '<label>Latitude<input class="lat" type="number" step="any" min="-90" max="90" value="' +
      esc(f.place?.lat) +
      '"></label>' +
      '<label>Longitude<input class="lon" type="number" step="any" min="-180" max="180" value="' +
      esc(f.place?.lon) +
      '"></label></div>' +
      '<button type="button">Retirer cet événement</button>';
    block.querySelector("button").onclick = () => block.remove();
    block.querySelector(".where").oninput = () => {
      block.querySelector(".lat").value = block.querySelector(".lon").value =
        "";
    };
    block.original = f;
    $("#life").append(block);
  }
  original.forEach(add);
  $("#addLife").onclick = () => {
    add({ kind: "residence" });
    $("#life fieldset:last-child select").focus();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (busy) {
      error.textContent = "Chargement de la photo…";
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(p)) || "{}");
      const fields = { ...saved.fields };
      for (const [key, value] of new FormData(form)) {
        const v = String(value).trim();
        if (key === "name" && !v) throw Error("Le nom est obligatoire.");
        if (v !== (p.details?.[key] ?? p[key] ?? "")) fields[key] = v;
      }
      const edited = [...form.querySelectorAll("fieldset")].map((block) => {
        const read = (s) => block.querySelector("." + s).value.trim();
        const kind = read("kind"),
          date = read("when"),
          label = read("where"),
          lat = read("lat"),
          lon = read("lon");
        if (date) {
          if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(date))
            throw Error("Date attendue en AAAA, AAAA-MM ou AAAA-MM-JJ.");
          const iso = date + "-01-01".slice(0, 10 - date.length);
          const day = new Date(iso + "T00:00:00Z");
          if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== iso)
            throw Error("Date impossible.");
        }
        if (
          !label &&
          ((!date && kind !== "death") ||
            ["residence", "current"].includes(kind))
        )
          throw Error("Indique un lieu ou retire la ligne vide.");
        if (Boolean(lat) !== Boolean(lon) || (lat && !label))
          throw Error("Vérifie le lieu et ses deux coordonnées.");
        const f = { ...block.original, kind, person: id };
        delete f.date;
        delete f.place;
        if (date) f.date = date;
        if (label)
          f.place = lat
            ? { label, lat: Number(lat), lon: Number(lon) }
            : { label };
        return f;
      });
      const born = edited.find((f) => f.kind === "birth")?.date;
      const died = edited.find((f) => f.kind === "death")?.date;
      if (born && died && born > died + "-12-31".slice(0, 10 - died.length))
        throw Error("Le décès précède la naissance.");
      const changed =
        edited.length !== original.length ||
        edited.some(
          (f, i) =>
            f.kind !== original[i].kind ||
            f.date !== original[i].date ||
            JSON.stringify(f.place) !== JSON.stringify(original[i].place),
        );
      localStorage.setItem(
        storageKey(p),
        JSON.stringify({
          fields,
          photo,
          events: changed ? edited : saved.events,
        }),
      );
      dialog.close();
      restoreProfiles();
      for (const list of eventsById) list.length = 0;
      for (const f of facts) eventsById[f.person].push(f);
      byAge = birthOrder(people, facts);
      render();
    } catch (err) {
      error.textContent =
        err instanceof DOMException
          ? "Stockage local indisponible ou plein. La fiche n’a pas été enregistrée."
          : err.message;
    }
  };
}
