// Éventail des ancêtres : la personne au centre, ses parents puis chaque
// génération d'ancêtres en demi-couronnes. Côté père à gauche, en bordeaux,
// côté mère à droite, en gris chaud. Une case vide signale un ancêtre inconnu.
function ancestorFan() {
  stage.removeAttribute("aria-busy");
  stage.dataset.shape = "fan";
  const people = new Map(graph.people.map((p) => [p.id, p]));
  const parents = new Map();
  for (const l of graph.links) {
    if (!isParent(l) || !people.has(l.from)) continue;
    if (!parents.has(l.to)) parents.set(l.to, []);
    parents.get(l.to).push(l);
  }
  const pair = (id) => {
    const ls = parents.get(id) || [];
    let father = ls.find((l) => l.role === "father")?.from,
      mother = ls.find((l) => l.role === "mother")?.from;
    for (const l of ls)
      if (l.from !== father && l.from !== mother) {
        if (!father) father = l.from;
        else if (!mother) mother = l.from;
      }
    return [father, mother];
  };
  // slots[g][i] : ancêtre à la génération g, case i (père en 2i, mère en 2i+1).
  const slots = [[selected]];
  for (let g = 1; g <= 8; g++) {
    const row = new Array(2 ** g).fill(null);
    let known = false;
    slots[g - 1].forEach((id, i) => {
      if (!id) return;
      const [f, m] = pair(id);
      row[2 * i] = f || "";
      row[2 * i + 1] = m || "";
      known ||= !!(f || m);
    });
    slots.push(row);
    if (!known) break;
  }
  const G = slots.length - 1;
  const scale = pos.k * (pos.ring || 1);
  const R = Math.max(120, Math.min(width / 2 - 24, height - 96));
  const r0 = R * 0.17,
    band = (R - r0) / Math.max(1, G);
  const cx = width / 2 + pos.x,
    cy = height - 62 + pos.y;
  const pt = (r, a) => (r * Math.cos(a)).toFixed(1) + " " + (-r * Math.sin(a)).toFixed(1);
  const father = ["#8a2a48", "#9d4560", "#b0687e", "#c4909f", "#d8b9c2"],
    mother = ["#6f6560", "#857b76", "#9c938e", "#b5aea9", "#cdc8c5"];
  let html = "";
  for (let g = 1; g <= G; g++) {
    const n = 2 ** g,
      a = r0 + (g - 1) * band,
      b = a + band - 1.5;
    slots[g].forEach((id, i) => {
      if (id === null) return;
      const a0 = Math.PI - (i * Math.PI) / n,
        a1 = Math.PI - ((i + 1) * Math.PI) / n;
      const d =
        "M" + pt(b, a0) + " A" + b + " " + b + " 0 0 1 " + pt(b, a1) +
        " L" + pt(a, a1) + " A" + a + " " + a + " 0 0 0 " + pt(a, a0) + " Z";
      const p = id && people.get(id);
      const shade = Math.min(4, Math.floor(((g - 1) * 5) / Math.max(G, 5)));
      const fill = !p ? "#f1ecea" : (i < n / 2 ? father : mother)[shade];
      const ink = !p ? "#7a706b" : shade < 3 ? "#ffffff" : "#2b2523";
      const mid = (a0 + a1) / 2,
        rm = (a + b) / 2,
        arc = ((rm * Math.PI) / n) * scale,
        depth = band * scale;
      let text = "";
      if (p && !p.masked) {
        const name = p.name || "";
        const radial = arc < 90;
        const room = (radial ? depth : arc) - 12,
          size = Math.max(9, Math.min(14, (radial ? arc : depth) * 0.45));
        const max = Math.floor(room / (size * 0.55));
        if (max >= 3 && (radial ? arc : depth) >= 11) {
          const label = name.length > max ? name.slice(0, max - 1).trimEnd() + "…" : name;
          const deg = (-mid * 180) / Math.PI;
          const rot = radial ? (mid > Math.PI / 2 ? deg + 180 : deg) : deg + 90;
          text =
            '<text transform="translate(' + pt(rm, mid) + ") rotate(" + rot.toFixed(1) +
            ") scale(" + (1 / scale).toFixed(4) + ')" text-anchor="middle" dy="0.35em" font-size="' +
            size.toFixed(1) + '" fill="' + ink + '">' + esc(label) + "</text>";
        }
      }
      html +=
        "<g" +
        (p
          ? ' role="button" tabindex="0" data-id="' + esc(id) + '" aria-label="' + esc(p.name) + '"'
          : ' aria-hidden="true"') +
        '><path d="' + d + '" fill="' + fill + '" stroke="#ffffff" stroke-width="' +
        (1.5 / scale).toFixed(2) + '"' + (p ? "" : ' stroke-dasharray="4 3"') + "/>" +
        (p ? "<title>" + esc(named(p)) + "</title>" : "<title>Ancêtre inconnu, piste à explorer</title>") +
        text + "</g>";
    });
  }
  const me = people.get(selected);
  const center = me
    ? '<g role="button" tabindex="0" data-id="' + esc(me.id) + '" aria-label="' + esc(me.name) + '">' +
      '<path d="M' + pt(r0 - 3, Math.PI) + " A" + (r0 - 3) + " " + (r0 - 3) + " 0 0 1 " + pt(r0 - 3, 0) +
      ' Z" fill="#ffffff" stroke="#8a2a48" stroke-width="' + (2 / scale).toFixed(2) + '"/>' +
      '<text text-anchor="middle" y="' + (-r0 * 0.42).toFixed(1) + '" font-size="' +
      (Math.min(16, r0 * 0.2) / scale).toFixed(1) + '" font-weight="650" fill="#2b2523">' +
      esc(cardLabel(me.name)) + "</text>" +
      '<text text-anchor="middle" y="' + (-r0 * 0.15).toFixed(1) + '" font-size="' +
      (Math.min(13, r0 * 0.16) / scale).toFixed(1) + '" fill="#7a706b">' + esc(cardYears(me)) + "</text></g>"
    : "";
  stage.innerHTML =
    '<g transform="translate(' + cx.toFixed(1) + " " + cy.toFixed(1) + ") scale(" + scale + ')">' +
    html + center + "</g>";
  const known = slots.slice(1).flat().filter(Boolean).length;
  $("#caption").textContent =
    G > 0 && known
      ? known + " ancêtre" + (known === 1 ? "" : "s") + " sur " + G + " génération" + (G === 1 ? "" : "s")
      : "Aucun parent connu pour cette fiche";
}
// Bend the same orthogonal branches onto generation rings. Each family
// occupies its own sector. Unlinked records stay outside the generations.
function radial({ components, loose }) {
  const t = pos.k >= 2.8 ? 1 : Math.max(0, (pos.k - 1) / 1.8),
    bend = 1 - t;
  const N = components.reduce((m, c) => Math.max(m, c.levels), 1);
  const R = Math.max(35, Math.min(width, height - 54) / 2 - 12);
  const step = R / (N + 4),
    tau = Math.PI * 2;
  const span = components.reduce((s, c) => s + c.w, 0) || 212;
  const scale = t === 0 ? pos.ring || 1 : 1 + Math.max(0, pos.k - 2.8);
  const spacing = step * bend + 250 * t;
  let offset = -span / 2;
  const items = [];
  for (const c of components) {
    const cx = offset + c.w / 2,
      cy = (c.levels - 1) * 125;
    offset += c.w;
    items.push({ cx, cy, c });
  }
  const compact = components[0]?.descent ? components[0] : null;
  const coords = compact
    ? []
    : items.flatMap(({ cx, cy, c }) =>
        c.nodes.map((n) => ({ x: n.x + cx, y: n.y + cy, p: n.p })),
      );
  loose.forEach((p, i) =>
    coords.push({
      x: ((i + 0.5) / loose.length - 0.5) * Math.max(span, loose.length * 212),
      y: (N + 1) * 250,
      p,
    }),
  );
  const count = compact ? compact.records.length : coords.length;
  // A wide branch must not dictate the angular density of other generations.
  // Keep the family order within each ring. Branch zoom restores exact routes.
  const dense = !compact && count >= 500 && !t;
  if (dense) {
    const rings = new Map();
    for (const n of coords) {
      if (!rings.has(n.y)) rings.set(n.y, []);
      rings.get(n.y).push(n);
    }
    for (const [y, row] of rings) {
      row.sort((a, b) => a.x - b.x);
      const width =
        y === (N + 1) * 250 ? Math.max(span, loose.length * 212) : span;
      const gap = Math.min(step, (tau * step * (2.7 + y / 250)) / row.length);
      row.forEach((n, i) => {
        n.x = ((i + 0.5) / row.length - 0.5) * width;
        n.dot = Math.min(3, gap * scale * 0.41);
      });
    }
  }
  const anchor = compact
    ? descentNode(
        compact,
        Math.max(0, descentIndex(compact, selected)),
        items[0].cy,
      )
    : coords.find((n) => n.p.id === selected) || coords[0];
  const radius = step * 2.7 * bend + (t * span) / tau;
  function project(x, y) {
    const a =
        ((x * tau) /
          (y === (N + 1) * 250 ? Math.max(span, loose.length * 212) : span)) *
        bend,
      d = (y / 250) * spacing;
    if (!bend) return [x, d];
    return [
      Math.sin(a) * (radius / bend + d),
      step * 2.7 * bend + ((Math.cos(a) - 1) * radius) / bend + Math.cos(a) * d,
    ];
  }
  if (fit) {
    fit = false;
    pos.x = pos.y = 0;
  }
  const [ax, ay] = project(anchor.x, anchor.y);
  const center = t > 0 ? 1 : 0;
  const X = width / 2 + pos.x - ax * center * scale,
    Y = (height - 44) / 2 + pos.y - ay * center * scale;
  function xy(x, y) {
    const [u, v] = project(x, y);
    return [X + u * scale, Y + v * scale];
  }
  function arc(x, y, u) {
    if (!bend || u === x) return "L" + xy(u, y);
    const r = (radius / bend + (y / 250) * spacing) * scale;
    return (
      "A" +
      r +
      " " +
      r +
      " 0 " +
      (Math.abs(u - x) * bend > span / 2 ? 1 : 0) +
      " " +
      (u > x ? 0 : 1) +
      " " +
      xy(u, y)
    );
  }
  const flatBox =
    compact && !bend
      ? {
          left: -X / scale - 110,
          right: (width - X) / scale + 110,
          top: -Y / scale - 110 - items[0].cy,
          bottom: (height - Y) / scale + 110 - items[0].cy,
        }
      : null;
  let html = "";
  if (bend)
    for (let i = 0; i < N; i++) {
      const y = i * 250;
      const d =
        "M" + xy(-span / 2, y) + arc(-span / 2, y, 0) + arc(0, y, span / 2);
      html +=
        '<path d="' +
        d +
        '" stroke="' +
        ["#eee3e6", "#f5eade", "#f0e9e4", "#eee6f0"][i % 4] +
        '" stroke-width="' +
        spacing * 0.86 * scale +
        '" fill="none"/>';
    }
  for (const { cx, cy, c } of dense ? [] : items) {
    if (
      t === 1 &&
      (X + (cx + c.w / 2) * scale < 0 || X + (cx - c.w / 2) * scale > width)
    )
      continue;
    const drawing =
      c.descent || c.ranges
        ? t === 0 && (c.descent || count > 15000)
          ? ""
          : visiblePaths(
              c,
              (l, r, top, bottom) => {
                const [u, v] = xy(cx + (l + r) / 2, cy + (top + bottom) / 2);
                const stretch = bend
                  ? ((radius + ((cy + bottom) / 250) * spacing * bend) * tau) /
                    span
                  : 1;
                const pad = (110 + spacing + ((r - l) / 2) * stretch) * scale;
                return (
                  u >= -pad &&
                  v >= -pad &&
                  u <= width + pad &&
                  v <= height + pad
                );
              },
              flatBox,
            )
        : c.lit || c.svg;
    html += drawing
      .replace(/<path fill="none" [^>]+?d="([^"]+)"\/>/g, (path, d) => {
        let x = 0,
          y = 0;
        const route = d.replace(
          /([MVHL])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g,
          (_, cmd, a, b) => {
            const old = x;
            if (cmd !== "V") x = cx + Number(a);
            if (cmd !== "H") y = cy + Number(cmd === "V" ? a : b);
            return cmd === "H"
              ? arc(old, y, x)
              : (cmd === "M" ? "M" : "L") + xy(x, y);
          },
        );
        return path
          .replace('d="' + d + '"', 'd="' + route + '"')
          .replace(
            'stroke-width="1.8"',
            'stroke-width="' + (0.36 + 1.44 * t) + '"',
          );
      })
      .replace(
        /translate\(([-.\d]+) ([-.\d]+)\)/g,
        (_, x, y) =>
          "translate(" +
          xy(cx + Number(x), cy + Number(y)) +
          ") scale(" +
          t * scale +
          ")",
      );
  }
  const cells = (compact || count > 15000) && !t ? new Set() : null;
  if (cells) stage.dataset.count = count;
  const candidates = compact
    ? !t
      ? ringCards(compact, items[0].cy, step, scale, selected)
      : descentCards(compact, items[0].cy, flatBox)
    : coords;
  for (const { x, y, p, dot } of candidates) {
    const [u, v] = xy(x, y);
    if (
      u < -110 * scale ||
      v < -110 * scale ||
      u > width + 110 * scale ||
      v > height + 110 * scale
    )
      continue;
    if (cells && p.id !== selected) {
      const key = Math.floor(u / 4) + ":" + Math.floor(v / 4);
      if (cells.has(key)) continue;
      cells.add(key);
    }
    const size =
      t < 0.02
        ? scale * Math.min(0.045, Math.max(0.026, step * 0.0016))
        : t * scale;
    if (dense) {
      const active = p.id === selected;
      const attr = p.masked
        ? p.pendingIdentity ? 'role="img" aria-label="Identité à vérifier"' : 'data-locked="true" role="img" aria-label="Fiche privée"'
        : `role="button" tabindex="0" data-id="${esc(p.id)}" aria-label="${esc(p.name)}" ${p.isolated ? 'data-free="true"' : ""}`;
      const color = p.masked
        ? "#908a87"
        : active
          ? "#ba5625"
          : p.isolated
            ? "#bb7539"
            : "#72273f";
      html += `<circle ${attr} cx="${u}" cy="${v}" r="${Math.max(0.55, dot)}" fill="${color}"/>`;
      if (active)
        html += `<circle cx="${u}" cy="${v}" r="6" stroke="#ba5625" stroke-width="2" fill="none" pointer-events="none"/>`;
      continue;
    }
    html += forestCard(
      p,
      u,
      v,
      size,
      p.id === selected,
      (-360 * x * bend) / span,
    );
  }
  stage.innerHTML = html;
  stage.dataset.shape = t === 1 ? "flat" : t ? "arc" : "circle";
  $("#caption").textContent = t
    ? "Branche sélectionnée · " + (t === 1 ? "dépliée" : "en arc")
    : N + " générations · Cliquez sur un point pour ouvrir sa branche";
  action(t > 0.5 ? "Replier" : "Déplier", () => {
    pos.ring = 1;
    pos.k = t > 0.5 ? 1 : 2.8;
    pos.x = pos.y = 0;
    draw();
  });
}
("use strict");
// A component is a real family, never a placeholder link between unrelated people.
// The full atlas has space for every person, but some edges need a continuation
// instead of a line across unrelated branches. Never draw part of a union.
function unionSymbol(x, y, broken) {
  const title = broken ? "Divorce" : "Mariage";
  return (
    '<g transform="translate(' +
    x +
    " " +
    y +
    ')" role="img" aria-label="' +
    title +
    '"><title>' +
    title +
    '</title><circle r="17" fill="#fffdf5"/><g fill="none" stroke="' +
    (broken ? "#a44737" : "#a76d1a") +
    '" stroke-width="2.8">' +
    (broken
      ? '<path d="M-5 -9A10 10 0 0 0 -5 9 M5 -9A10 10 0 0 1 5 9 M2 -12L-2 0H2L-2 12"/>'
      : '<circle r="9" cy="2"/><path d="M-5 -9L0 -14L5 -9L0 -6Z"/>') +
    "</g></g>"
  );
}
function routeOverview(nodes, links, focus = null, ranges = null) {
  let offset = 0;
  // Each group is self-contained SVG. Store its bounds once in the worker.
  function append(svg, l, r, t, b) {
    lines.push(svg);
    if (ranges) {
      offset += svg.length;
      ranges.push(offset, l, r, t, b);
    }
  }
  const at = new Map(nodes.map((n) => [n.p.id, n]));
  const pair = (a, b) => [a, b].sort().join(":");
  const unions = new Map(),
    unionLinks = new Map(),
    parents = new Map(),
    branches = new Map(),
    shown = new Set(),
    skipped = new Map();
  const segmentRows = new Map(),
    tallSegments = [],
    lines = [];
  const partners = (e) => e.kind === "spouse" || e.kind === "divorce";
  const idsOf = (e) => [e.from, e.to];
  for (const e of links) {
    if (partners(e)) {
      const key = pair(e.from, e.to);
      if (!unionLinks.has(key)) unionLinks.set(key, []);
      unionLinks.get(key).push(e);
      if (e.kind === "divorce" || !unions.has(key)) unions.set(key, e);
    }
    if (isParent(e)) {
      if (!parents.has(e.to)) parents.set(e.to, []);
      parents.get(e.to).push(e);
    }
  }
  for (const [child, edges] of parents) {
    const key = [...new Set(edges.map((e) => e.from))].sort().join(":");
    if (!branches.has(key)) branches.set(key, []);
    branches.get(key).push(child);
  }
  const path = (d, dashed = false) =>
    '<path fill="none" stroke="#a58d95" stroke-width="1.8" ' +
    (dashed ? 'stroke-dasharray="5 5" ' : "") +
    'd="' +
    d +
    '"/>';
  const positions = new Set(nodes.map((n) => n.x + "," + n.y));
  // Card positions are fixed for the duration of this routing pass.
  const cards = drawingIndex(nodes.length >= 64);
  const placed = drawingIndex(nodes.length >= 64);
  for (const n of nodes) cards(n.x, n.x, n.y, n.y, n);
  function place(svg, edges) {
    const segments = [];
    for (const [, d] of svg.matchAll(/ d="([^"]+)"/g)) {
      let x = 0,
        y = 0;
      for (const [, cmd, a, b] of d.matchAll(
        /([MVH])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g,
      )) {
        const u = cmd === "V" ? x : Number(a),
          v = cmd === "H" ? y : Number(cmd === "V" ? a : b);
        if (cmd !== "M" && (x !== u || y !== v)) {
          const rect = [
            Math.min(x, u),
            Math.min(y, v),
            Math.max(x, u),
            Math.max(y, v),
          ];
          const [l, t, r, dn] = rect;
          if (
            placed(l - 10, r + 10, t - 10, dn + 10).some(
              ([L, T, R, D]) =>
                l <= R + 10 &&
                r >= L - 10 &&
                t <= D + 10 &&
                dn >= T - 10 &&
                !(
                  (dn === T || D === t) &&
                  [l, r].some(
                    (x) =>
                      (x === L || x === R) &&
                      positions.has(x + "," + (dn === T ? dn : t)),
                  )
                ) &&
                !(l === R && r > l && T === t && D === dn) &&
                !(r === L && r > l && T === t && D === dn),
            )
          )
            return false;
          segments.push(rect);
        }
        x = u;
        y = v;
      }
    }
    if (
      !clearPaths(svg, cards, segments.length >= 64) ||
      segments.some(([l, t, r, d]) =>
        placed(l, r, t, d).some(
          ([L, T, R, D]) =>
            t === d && T === D && T === t && Math.min(R, r) > Math.max(L, l),
        ),
      )
    )
      return false;
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const rect of segments) {
      const [l, t, r, d] = rect;
      placed(l, r, t, d, rect);
      if (focus) {
        // Bucket by height so a sibling bar only scans its own row.
        const first = Math.floor((t - 10) / 100),
          last = Math.floor((d + 10) / 100);
        if (last - first > 64) tallSegments.push(rect);
        else
          for (let k = first; k <= last; k++) {
            const band = segmentRows.get(k);
            if (band) band.push(rect);
            else segmentRows.set(k, [rect]);
          }
      }
      if (ranges) {
        left = Math.min(left, l);
        right = Math.max(right, r);
        top = Math.min(top, t);
        bottom = Math.max(bottom, d);
      }
    }
    append(svg, left, right, top, bottom);
    edges.forEach((e) => shown.add(e));
    return true;
  }
  function ring(key, x, y) {
    const e = unions.get(key);
    if (!e) return;
    append(
      unionSymbol(x, y, e.kind === "divorce"),
      x - 18,
      x + 18,
      y - 18,
      y + 18,
    );
    for (const v of unionLinks.get(key)) shown.add(v);
  }
  const level = new Map();
  if (focus) {
    level.set(focus, 0);
    for (const [id, d] of level)
      for (const e of parents.get(id) || [])
        if (!level.has(e.from)) level.set(e.from, d + 1);
  }
  const rank = (kids) => Math.min(...kids.map((k) => level.get(k) ?? 999));
  for (const [key, allKids] of [...branches].sort(
    (a, b) => rank(a[1]) - rank(b[1]) || b[1].length - a[1].length,
  )) {
    const ps = key.split(":").map((id) => at.get(id)),
      // A repeated ancestor can occupy different generations along two routes.
      // Route the children on the next row and defer the other paths individually.
      kids = allKids.filter((id) => at.get(id).y - ps[0].y === 250),
      cs = kids.map((id) => at.get(id));
    const a = ps[0],
      b = ps.at(-1),
      cx = (a.x + b.x) / 2;
    if (
      !kids.length ||
      ps.length > 2 ||
      a.y !== b.y ||
      Math.abs(a.x - b.x) > 212.001
    )
      continue;
    function draw(children, offset) {
      const xs = children.map((c) => c.x),
        left = Math.min(cx, ...xs),
        right = Math.max(cx, ...xs);
      if (
        Math.abs(cx - (Math.min(...xs) + Math.max(...xs)) / 2) >
        (focus ? 1500 : 1)
      )
        return false;
      const y = a.y + offset;
      const svg =
        '<g data-parents="' +
        ps.length +
        '" data-children="' +
        children.length +
        '">' +
        (a !== b ? path("M" + a.x + " " + a.y + " H" + b.x) : "") +
        path(
          "M" +
            cx +
            " " +
            a.y +
            " V" +
            y +
            " M" +
            left +
            " " +
            y +
            " H" +
            right,
        ) +
        children
          .map((c) =>
            path(
              "M" + c.x + " " + y + " V" + c.y,
              parents
                .get(c.p.id)
                .some((e) => e.inferred || e.kind === "adoptive"),
            ),
          )
          .join("") +
        "</g>";
      if (
        place(
          svg,
          children.flatMap((n) => parents.get(n.p.id)),
        )
      ) {
        ring(key, cx, a.y);
        return true;
      }
    }

    const offsets = [125, 150, 100, 175, 75];
    if (offsets.some((offset) => draw(cs, offset))) continue;
    if (!focus || cs.length < 2) continue;
    // A neighbouring family can block one side of the sibling bar. Keep
    // accessible children together on a single bar, never duplicate the union.
    const options = [];
    for (const offset of offsets) {
      const y = a.y + offset;
      let min = -Infinity,
        max = Infinity;
      for (const [l, t, r, d] of [
        ...(segmentRows.get(Math.floor(y / 100)) || []),
        ...tallSegments,
      ]) {
        if (t > y + 10 || d < y - 10) continue;
        if (r < cx) min = Math.max(min, r + 10);
        else if (l > cx) max = Math.min(max, l - 10);
        else {
          min = Infinity;
          break;
        }
      }
      const free = cs.filter(
        (c) =>
          c.x > min &&
          c.x < max &&
          !placed(c.x - 10, c.x + 10, y - 10, c.y - 10).some(
            ([l, t, r, d]) =>
              l - 10 <= c.x && r + 10 >= c.x && d >= y - 10 && t < c.y - 10,
          ),
      );
      if (!free.length || free.length === cs.length) continue;
      options.push({ free, offset, rank: rank(free.map((n) => n.p.id)) });
    }
    options.sort((a, b) => a.rank - b.rank || b.free.length - a.free.length);
    options.some(({ free, offset }) => draw(free, offset));
  }
  for (const [key, e] of unions) {
    const [a, b] = idsOf(e).map((id) => at.get(id));
    if (shown.has(e) || a.y !== b.y || Math.abs(a.x - b.x) > 212) continue;
    if (place(path("M" + a.x + " " + a.y + " H" + b.x), [e]))
      ring(key, (a.x + b.x) / 2, a.y);
  }
  // Prefer the nearest documented sibling when a person has no visible edge.
  // Never infer a shared parent. A dashed bracket stops at the two cards.
  if (focus) {
    const attached = new Set([...shown].flatMap(idsOf));
    const distance = (e) => Math.abs(at.get(e.from).x - at.get(e.to).x);
    const siblings = links
      .filter(
        (e) =>
          e.kind === "sibling" &&
          (!attached.has(e.from) || !attached.has(e.to)),
      )
      .sort((a, b) => distance(a) - distance(b));
    for (const e of siblings) {
      if (attached.has(e.from) && attached.has(e.to)) continue;
      const [a, b] = idsOf(e).map((i) => at.get(i));
      if (a.y !== b.y || distance(e) > 212 * 10) continue;
      for (const dy of distance(e) <= 212
        ? [0, -75, 75]
        : [-75, 75, -100, 100]) {
        const d =
          "M" +
          a.x +
          " " +
          a.y +
          (dy ? " V" + (a.y + dy) : "") +
          " H" +
          b.x +
          (dy ? " V" + b.y : "");
        if (
          place(
            '<g role="img" aria-label="Fratrie"><title>Fratrie</title>' +
              path(d, true) +
              "</g>",
            [e],
          )
        ) {
          attached.add(e.from);
          attached.add(e.to);
          break;
        }
      }
    }
  }
  for (const e of links) {
    if (shown.has(e)) continue;
    if (
      e.kind === "sibling" &&
      (parents.get(e.from) || []).some(
        (a) =>
          shown.has(a) &&
          (parents.get(e.to) || []).some(
            (b) => a.from === b.from && shown.has(b),
          ),
      )
    )
      continue;
    if (e.kind === "sibling") {
      const [a, b] = idsOf(e).map((i) => at.get(i));
      if (
        a.y === b.y &&
        Math.abs(a.x - b.x) <= 212 &&
        place(path("M" + a.x + " " + a.y + " H" + b.x, true), [e])
      )
        continue;
    }
    for (const id of idsOf(e)) {
      if (!skipped.has(id)) skipped.set(id, new Set());
      skipped.get(id).add(e.from === id ? e.to : e.from);
    }
  }
  for (const n of nodes)
    if (skipped.has(n.p.id))
      n.p = {
        ...n.p,
        hiddenIds: [...skipped.get(n.p.id)],
        continued: skipped.get(n.p.id).size,
      };
  return lines.join("");
}
const componentCache = new Map();
let cachedNodes = 0;
function visiblePaths(c, visible, window) {
  if (c.descent) return descentPaths(c, visible, window);
  if (!c.ranges) return c.lit || c.svg;
  const a = c.ranges;
  let svg = "",
    start = 0;
  for (let i = 0; i < a.length; i += 5) {
    if (visible(a[i + 1], a[i + 2], a[i + 3], a[i + 4]))
      svg += c.svg.slice(start, a[i]);
    start = a[i];
  }
  return c.lineage?.size ? emphasizePaths(svg, c.lineage) : svg;
}
// A connected descent with one household per person can be laid out in two
// passes. Reject ambiguous structures before assigning any coordinates.
const largeLayouts = new WeakMap();
function descentLayout(model) {
  if (model.people.length < 4096) return;
  if (largeLayouts.has(model)) return largeLayouts.get(model);
  largeLayouts.set(model, null);
  const { people, links } = model;
  const index = new Map();
  for (let i = 0; i < people.length; i++) index.set(people[i].id, i);
  if (index.size !== people.length) return;
  const n = people.length;
  const mate = new Int32Array(n).fill(-1),
    parent = new Int32Array(n).fill(-1),
    second = new Int32Array(n).fill(-1),
    union = new Uint8Array(n),
    dashed = new Uint8Array(n);
  function pair(a, b) {
    if (
      a === b ||
      (mate[a] !== -1 && mate[a] !== b) ||
      (mate[b] !== -1 && mate[b] !== a)
    )
      return false;
    mate[a] = b;
    mate[b] = a;
    return true;
  }
  for (const e of links) {
    const a = index.get(e.from),
      b = index.get(e.to);
    if (a === undefined || b === undefined || a === b) return;
    if (isParent(e)) {
      if (parent[b] === -1) parent[b] = a;
      else if (second[b] !== -1 || !pair(parent[b], a)) return;
      else second[b] = a;
      if (e.inferred || e.kind === "adoptive") dashed[b] = 1;
    } else if (e.kind === "spouse" || e.kind === "divorce") {
      if (!pair(a, b)) return;
      union[a] = union[b] = e.kind === "divorce" ? 2 : union[a] || 1;
    } else if (e.kind !== "sibling") return;
  }
  const heads = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const m = mate[i];
    if (m !== -1 && parent[i] !== -1 && parent[m] !== -1) return;
    heads[i] =
      m === -1 || parent[i] !== -1 ? i : parent[m] !== -1 ? m : Math.min(i, m);
  }
  const starts = new Uint32Array(n + 1);
  let root = -1;
  for (let i = 0; i < n; i++) {
    if (parent[i] === -1) {
      if (heads[i] !== i) continue;
      if (root !== -1) return;
      root = i;
    } else {
      // Never show a partner as a parent without their own recorded edge.
      if (mate[parent[i]] !== second[i]) return;
      parent[i] = heads[parent[i]];
      starts[parent[i] + 1]++;
    }
  }
  if (root === -1) return;
  for (const e of links)
    if (e.kind === "sibling") {
      const a = parent[index.get(e.from)],
        b = parent[index.get(e.to)];
      if (a < 0 || b < 0 || a !== b) return;
    }
  // A single adjacency array keeps each sibship contiguous.
  for (let i = 1; i <= n; i++) starts[i] += starts[i - 1];
  const children = new Uint32Array(starts[n]);
  for (let i = 0; i < n; i++)
    if (parent[i] !== -1) children[starts[parent[i]]++] = i;
  starts.copyWithin(1, 0);
  starts[0] = 0;
  const order = new Uint32Array(children.length + 1),
    level = new Int32Array(n),
    side = new Int8Array(n);
  order[0] = root;
  let count = 0,
    tail = 1;
  side[root] = mate[root] === -1 ? 0 : 1;
  const age = (i, j) => {
    const a = String(people[i].birth || "999999"),
      b = String(people[j].birth || "999999");
    return (
      parseInt(a, 10) - parseInt(b, 10) ||
      a.padEnd(10, "9").localeCompare(b.padEnd(10, "9")) ||
      i - j
    );
  };
  for (let k = 0; k < tail; k++) {
    const i = order[k],
      start = starts[i],
      end = starts[i + 1];
    count += mate[i] === -1 ? 1 : 2;
    if (end - start > 1) children.subarray(start, end).sort(age);
    for (let a = start; a < end; a++) {
      const j = children[a];
      level[j] = level[i] + 1;
      side[j] = mate[j] === -1 ? 0 : end - start > 1 && a === start ? -1 : 1;
      order[tail++] = j;
    }
  }
  if (count !== n) return;
  const native = globalThis.Lignees?.descent?.(order, starts, children, side);
  let x = native?.x,
    width = native?.width;
  if (!native) {
    const left = new Float64Array(n),
      right = new Float64Array(n);
    x = new Float64Array(n);
    for (let k = order.length - 1; k >= 0; k--) {
      const i = order[k],
        list = children.subarray(starts[i], starts[i + 1]);
      left[i] = Math.min(0, side[i] * 212);
      right[i] = Math.max(0, side[i] * 212);
      if (!list.length) continue;
      let end = 0;
      for (const j of list) {
        x[j] = end - left[j];
        end = x[j] + right[j] + 212;
      }
      const shift = side[i] * 106 - (x[list[0]] + x[list.at(-1)]) / 2;
      for (const j of list) x[j] += shift;
      left[i] = Math.min(left[i], shift);
      right[i] = Math.max(right[i], end - 212 + shift);
    }
    x[root] = -(left[root] + right[root]) / 2;
    width = right[root] - left[root] + 340;
  }
  const levels = level[order.at(-1)] + 1,
    rows = new Uint32Array(levels + 1);
  const cards = new Uint32Array(n),
    cardRows = new Uint32Array(levels + 1);
  let card = 0;
  for (let k = 0; k < order.length; k++) {
    const i = order[k],
      m = mate[i];
    if (k === 0 || level[i] !== level[order[k - 1]]) {
      rows[level[i]] = k;
      cardRows[level[i]] = card;
    }
    if (side[i] === -1) cards[card++] = m;
    cards[card++] = i;
    if (side[i] === 1) cards[card++] = m;
    if (m !== -1) {
      x[m] = x[i] + side[i] * 212;
      level[m] = level[i];
    }
    if (!native)
      for (let j = starts[i]; j < starts[i + 1]; j++) x[children[j]] += x[i];
  }
  rows[levels] = order.length;
  cardRows[levels] = card;
  const c = {
    svg: "",
    w: width,
    h: (levels - 1) * 250 + 245,
    levels,
    descent: {
      cards,
      cardRows,
      order,
      rows,
      starts,
      children,
      mate,
      union,
      dashed,
      x,
      level,
      parent,
    },
  };
  attachDescent(c, people);
  const layout = { components: [c], loose: [] };
  largeLayouts.set(model, layout);
  return layout;
}
// Keep records out of structured clones. Audits can still request the full
// node list, but interactive views only materialize the cards they draw.
function attachDescent(c, people) {
  if (c.records === people) return;
  let nodes;
  Object.defineProperties(c, {
    records: { value: people },
    nodes: {
      get() {
        return (nodes ??= people.map((_, i) => descentNode(c, i)));
      },
    },
  });
}
function descentNode(c, i, dy = 0) {
  return {
    p: c.records[i],
    x: c.descent.x[i],
    y: c.descent.level[i] * 250 - (c.levels - 1) * 125 + dy,
  };
}
function descentIndex(c, id) {
  if (c.anchorId !== id) {
    c.anchorId = id;
    c.anchorIndex = c.records.findIndex((p) => p.id === id);
  }
  return c.anchorIndex;
}
function descentLineage(c, id) {
  const { order, starts, children, parent, mate } = c.descent;
  const selectedIndex = descentIndex(c, id);
  const direct = new Uint8Array(c.records.length);
  if (selectedIndex < 0) return direct;
  direct[selectedIndex] = 1;
  for (const i of order) {
    if (!direct[i] && !direct[mate[i]]) continue;
    for (let j = starts[i]; j < starts[i + 1]; j++) direct[children[j]] = 1;
  }
  // Mark ancestors last so their other children never become descendants.
  for (let i = parent[selectedIndex]; i >= 0; i = parent[i]) {
    direct[i] = 1;
    if (mate[i] !== -1) direct[mate[i]] = 1;
  }
  return direct;
}
// Generate only the household lines which intersect the visible window.
function descentPaths(c, visible, window) {
  const {
    order,
    starts,
    children,
    mate,
    union,
    dashed,
    x: xs,
    level,
  } = c.descent;
  const strong = (i) => c.direct?.[i];
  const path = (d, bold, dash = false) =>
    '<path fill="none" stroke="' +
    (bold ? "#701b36" : "#a58d95") +
    '" stroke-width="' +
    (bold ? "4.4" : "1.8") +
    '" ' +
    (dash ? 'stroke-dasharray="5 5" ' : "") +
    'd="' +
    d +
    '"/>';
  let svg = "";
  for (const i of window ? descentWindow(c, window, true) : order) {
    const start = starts[i],
      end = starts[i + 1],
      m = mate[i],
      single = m === -1;
    if (start === end && !union[i]) continue;
    const ax = xs[i],
      bx = single ? ax : xs[m],
      cx = (ax + bx) / 2,
      y = level[i] * 250 - (c.levels - 1) * 125,
      bar = y + 125;
    const first = start < end ? xs[children[start]] : cx,
      last = start < end ? xs[children[end - 1]] : cx;
    if (
      !visible(
        Math.min(ax, bx, first),
        Math.max(ax, bx, last),
        y,
        start < end ? y + 250 : y,
      )
    )
      continue;
    svg +=
      '<g data-parents="' +
      (single ? 1 : 2) +
      '" data-children="' +
      (end - start) +
      '">';
    if (!single) svg += path("M" + ax + " " + y + " H" + bx, false);
    if (start < end) {
      let l = cx,
        r = cx,
        bold = false;
      const active = strong(i) || (!single && strong(m));
      for (let pos = start; pos < end; pos++) {
        const j = children[pos],
          x = xs[j];
        const lit = active && strong(j);
        if (lit) {
          bold = true;
          l = Math.min(l, x);
          r = Math.max(r, x);
        }
        if (visible(x, x, bar, y + 250))
          svg += path("M" + x + " " + bar + " V" + (y + 250), lit, dashed[j]);
      }
      svg += path("M" + cx + " " + y + " V" + bar, bold);
      if (first !== last) {
        // Split the sibling bar instead of painting a second line over it.
        if (first < l) svg += path("M" + first + " " + bar + " H" + l, false);
        if (l < r) svg += path("M" + l + " " + bar + " H" + r, true);
        if (r < last) svg += path("M" + r + " " + bar + " H" + last, false);
      }
    }
    svg += "</g>";
    if (union[i]) svg += unionSymbol(cx, y, union[i] === 2);
  }
  return svg;
}
function forestLayout(model, anchorFamily = false, overview = false) {
  if (overview && !anchorFamily) {
    const large = descentLayout(model);
    if (large) return large;
  }
  const people = new Map(model.people.map((p) => [p.id, p]));
  const adj = new Map(model.people.map((p) => [p.id, []]));
  const divorces = new Set(
    model.links
      .filter((e) => e.kind === "divorce")
      .map((e) => [e.from, e.to].sort().join(":")),
  );
  for (const e of model.links) {
    if (e.kind === "spouse" && divorces.has([e.from, e.to].sort().join(":")))
      continue;
    adj.get(e.from).push(e);
    adj.get(e.to).push(e);
  }
  const components = [],
    seen = new Set(),
    loose = [];
  const other = (e, id) => (e.from === id ? e.to : e.from);
  const parentLink = (e) => e.kind === "parent" || e.kind === "adoptive";
  for (const start of people.keys()) {
    if (seen.has(start)) continue;
    const ids = new Set([start]),
      edges = new Set();
    for (const id of ids) {
      seen.add(id);
      for (const e of adj.get(id)) {
        ids.add(other(e, id));
        edges.add(e);
      }
    }
    if (ids.size === 1) {
      loose.push({ ...people.get(start), isolated: true });
      continue;
    }
    const members = [...ids].map((id) => people.get(id)),
      index = new Map(members.map((p, i) => [p.id, i]));
    const key =
      overview && !anchorFamily && members.length <= 16000
        ? JSON.stringify([members, [...edges]])
        : null;
    if (key && componentCache.has(key)) {
      components.push(componentCache.get(key));
      continue;
    }
    const links = [...edges].map((e) => ({
      ...e,
      from: index.get(e.from),
      to: index.get(e.to),
    }));
    const neighbors = members.map(() => []);
    for (const e of links) {
      neighbors[e.from].push(e);
      neighbors[e.to].push(e);
    }
    const birth = (i) => members[i].birth;
    const age = (i) => birth(i) || birthOfTwin(i) || "999999";
    function birthOfTwin(i) {
      const twin = neighbors[i].find((e) => e.kind === "twin");
      return twin && birth(other(twin, i));
    }
    // Sorting compares the same people many times. Parse each date once.
    const years = new Float64Array(members.length),
      padded = members.map((_, i) => {
        const a = age(i);
        years[i] = Number(a.match(/^-?\d+/)[0]);
        return a.padEnd(10, "9");
      });
    function byAge(i, j) {
      return years[i] - years[j] || padded[i].localeCompare(padded[j]) || i - j;
    }
    const geo = familyGeometry({
      people: members.map((p, id) => ({ id })),
      links,
      data: { start: 0, publicAtlas: true, overview },
      family: (i) => neighbors[i],
      other,
      parentLink,
      birth,
      byAge,
      focus: 0,
      wide: true,
      tab: "tree",
      graph: { kinship: () => null },
      anchorFamily,
      positionsOnly: overview,
    });
    const nodes = [...geo.points].map(([i, [x, y]]) => ({
      p: members[i],
      x,
      y,
    }));
    if (overview) spaceRows(nodes);
    if (anchorFamily && overview) alignPedigree(nodes, edges, start);
    const ranges =
      overview && !anchorFamily && nodes.length >= 2048 ? [] : null;
    components.push({
      nodes,
      svg: overview
        ? routeOverview(nodes, [...edges], anchorFamily ? start : null, ranges)
        : geo.lines.join(""),
      w: overview
        ? nodes.reduce((w, n) => Math.max(w, Math.abs(n.x)), 0) * 2 + 340
        : geo.right - geo.left + 340,
      h: (geo.rows.length - 1) * 250 + 245,
      levels: geo.rows.length,
    });
    if (ranges) components.at(-1).ranges = new Float64Array(ranges);
    if (key) {
      componentCache.set(key, components.at(-1));
      cachedNodes += nodes.length;
      while (componentCache.size > 512 || cachedNodes > 16000) {
        const oldest = componentCache.keys().next().value;
        cachedNodes -= componentCache.get(oldest).nodes.length;
        componentCache.delete(oldest);
      }
    }
  }
  components.sort((a, b) => b.h - a.h || b.w - a.w);
  loose.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return { components, loose };
}
// Search a generation by projected position, including partners at the
// outer edges. Equal screen cells can be counted without visiting every card.
function rowLowerBound(d, lo, hi, x) {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (d.x[d.cards[mid]] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function* descentGroups(c, X, Y, k, width, height, id) {
  const d = c.descent,
    { cards, cardRows, x, level } = d;
  const target = descentIndex(c, id);
  const offset = (c.levels - 1) * 125 + 25;
  const first = Math.max(0, Math.ceil((-Y / k + offset - 53) / 250));
  const last = Math.min(
    c.levels - 1,
    Math.floor(((height - Y) / k + offset + 53) / 250),
  );
  for (let row = first; row <= last; row++) {
    const end = cardRows[row + 1],
      y = row * 250 - offset;
    let lo = rowLowerBound(d, cardRows[row], end, -X / k - 90);
    while (lo < end) {
      const start = x[cards[lo]];
      if (X + k * start - 90 * k > width) break;
      const edge = (Math.floor((X + k * start) / 32) + 1) * 32;
      const stop = Math.min((edge - X) / k, (width - X) / k + 90);
      let hi = rowLowerBound(d, lo + 1, end, stop);
      if (
        hi < end &&
        X + k * x[cards[hi]] - 90 * k === width &&
        X + k * x[cards[hi]] < edge
      )
        hi++;
      const active =
        level[target] === row &&
        start <= x[target] &&
        x[target] <= x[cards[hi - 1]];
      const i = active ? target : cards[(lo + hi - 1) >>> 1];
      yield { p: c.records[i], x: x[i], y, weight: hi - lo };
      lo = hi;
    }
  }
}
function* ringCards(c, dy, step, scale, id) {
  const d = c.descent,
    { cards, cardRows, x } = d;
  const target = descentIndex(c, id);
  for (let row = 0; row < c.levels; row++) {
    const end = cardRows[row + 1];
    const spacing = c.w / (2 * Math.PI * step * (2.7 + row) * scale);
    let lo = cardRows[row];
    while (lo < end) {
      const i = cards[lo];
      if (i !== target) yield descentNode(c, i, dy);
      lo = rowLowerBound(d, lo + 1, end, x[i] + spacing);
    }
  }
  if (target >= 0) yield descentNode(c, target, dy);
}
function* descentWindow(c, box, lines = false) {
  const { rows, order, starts, children, mate, x } = c.descent;
  const offset = (c.levels - 1) * 125;
  const first = Math.max(
    0,
    Math.ceil((box.top + offset - (lines ? 250 : 0)) / 250),
  );
  const last = Math.min(c.levels - 1, Math.floor((box.bottom + offset) / 250));
  for (let row = first; row <= last; row++) {
    let lo = rows[row],
      hi = rows[row + 1];
    // Subtree bounds are disjoint and ordered left to right on every row.
    while (lo < hi) {
      const mid = (lo + hi) >>> 1,
        i = order[mid],
        m = mate[i];
      let right = m < 0 ? x[i] : Math.max(x[i], x[m]);
      if (lines && starts[i] < starts[i + 1])
        right = Math.max(right, x[children[starts[i + 1] - 1]]);
      if (right < box.left) lo = mid + 1;
      else hi = mid;
    }
    for (let k = lo; k < rows[row + 1]; k++) {
      const i = order[k],
        m = mate[i];
      let left = m < 0 ? x[i] : Math.min(x[i], x[m]);
      if (lines && starts[i] < starts[i + 1])
        left = Math.min(left, x[children[starts[i]]]);
      if (left > box.right) break;
      yield i;
      if (!lines && m >= 0) yield m;
    }
  }
}
function* descentCards(c, dy, box) {
  if (box) {
    for (const i of descentWindow(c, box)) yield descentNode(c, i, dy);
  } else {
    for (let i = 0; i < c.records.length; i++) yield descentNode(c, i, dy);
  }
}
function packForest(layout, aspect) {
  const { components, loose } = layout;
  const c0 = components[0];
  if (c0?.descent) {
    const points = {
      size: c0.records.length,
      get(id) {
        const i = descentIndex(c0, id);
        return i >= 0 ? descentNode(c0, i, -25) : undefined;
      },
      has(id) {
        return descentIndex(c0, id) >= 0;
      },
      values() {
        return descentCards(c0, -25);
      },
    };
    return {
      points,
      w: c0.w,
      h: c0.h + 50,
      freeY: c0.h + 50,
      loose,
      blocks: [{ component: c0, cx: 0, cy: -25 }],
    };
  }
  const area = components.reduce((s, c) => s + c.w * c.h, 0);
  const maxW = components.reduce((m, c) => Math.max(m, c.w), 212);
  let best;
  for (let factor = 0.55; factor <= 2.4; factor += 0.08) {
    const limit = Math.max(
      maxW,
      Math.sqrt((area + loose.length * 212 * 148) * aspect) * factor,
    );
    let x = 0,
      y = 0,
      lineHeight = 0,
      w = 0;
    const blocks = [];
    for (const c of components) {
      if (x + c.w > limit) {
        x = 0;
        y += lineHeight;
        lineHeight = 0;
      }
      blocks.push({
        component: c,
        w: c.w,
        h: c.h,
        cx: x + c.w / 2,
        cy: y + c.h / 2,
      });
      lineHeight = Math.max(lineHeight, c.h);
      x += c.w;
      w = Math.max(w, x);
    }
    const freeY = y + lineHeight + 50;
    if (!w) w = Math.min(Math.max(1, loose.length) * 212, limit);
    const cols = Math.max(1, Math.floor(w / 212));
    const h = freeY + Math.ceil(loose.length / cols) * 148;
    const score = Math.max(w / aspect, h);
    if (!best || score < best.score)
      best = { blocks, w, h, freeY, cols, score };
  }
  const { blocks, w, h, freeY, cols } = best;
  const points = new Map();
  for (const c of blocks) {
    c.cx -= w / 2;
    c.cy -= h / 2;
    for (const n of c.component.nodes)
      points.set(n.p.id, { p: n.p, x: n.x + c.cx, y: n.y + c.cy });
  }
  loose.forEach((p, i) =>
    points.set(p.id, {
      p,
      x: ((i % cols) - (cols - 1) / 2) * 212,
      y: freeY + 74 + Math.floor(i / cols) * 148 - h / 2,
    }),
  );
  return { ...best, points, loose };
}
function lockedCard(p, x, y, k, angle = 0, height = 96) {
  if(p.pendingIdentity)
    return `<g role="img" aria-label="Identité à vérifier" transform="translate(${x} ${y}) rotate(${angle}) scale(${k})"><title>Identité à vérifier</title><rect x="-85" y="${-height/2}" width="170" height="${height}" rx="12" fill="#fffbf2" stroke="#ba8950" stroke-dasharray="5 3"/><text text-anchor="middle" fill="#805620" y="5" font-size="14">Identité à vérifier</text></g>`;
  const attr = 'data-locked="true" aria-label="Fiche privée" role="img"' +
    (typeof selected !== "undefined" && p.id === selected ? ' aria-current="true"' : "");
  if (k < 0.18)
    return (
      "<circle " +
      attr +
      ' cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      Math.max(1, k * 35) +
      '" fill="white" stroke="#847b77" stroke-width=".8"/>'
    );
  return (
    "<g " +
    attr +
    ' transform="translate(' +
    x +
    " " +
    y +
    ") rotate(" +
    angle +
    ") scale(" +
    k +
    ')"><title>Fiche privée</title><rect x="-85" y="' +
    -height / 2 +
    '" width="170" height="' +
    height +
    '" rx="12" fill="#fff" stroke="#c5bdba"/><g stroke="#60534d" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M-7 -3v-5a7 7 0 0 1 14 0v5"/><rect x="-11" y="-3" width="22" height="17" rx="3"/><path d="M0 4v4"/></g></g>'
  );
}
function traditionBadge(p, y = -24) {
  if (!p.tradition) return "";
  return `<g class="traditionBadge" transform="translate(-65 ${y})"><title>Figure ${esc(p.tradition)}</title><path d="M0 -12 12 10H-12Z" fill="#ffce73" stroke="#743600" stroke-width="1.5" stroke-linejoin="round"/><path d="M0 -4V2M0 6V6.2" fill="none" stroke="#552700" stroke-width="2.8" stroke-linecap="round"/></g>`;
}
function forestCard(p, x, y, k, active, angle = 0, forceCompact = false) {
  if (p.masked) return lockedCard(p, x, y, k, angle);
  const color = p.tradition ? "#b35a08" : active ? "#ba5625" : p.isolated ? "#bb7539" : "#72273f";
  const label = p.name + (p.tradition ? " · Figure " + p.tradition : "");
  const title = esc([label, life(p)].filter(Boolean).join(" · "));
  const compact =
    k < 0.32 && (forceCompact || !(zoomToSelection && tab === "tree"));
  if (compact)
    return `<circle role="button" aria-label="${esc(p.name)}" tabindex="0" data-id="${esc(p.id)}" ${p.isolated ? 'data-free="true"' : ""} cx="${x}" cy="${y}" r="${Math.max(0.7, Math.min(11, k * (active ? 69 : 47)))}" fill="${color}"/>`;
  const symbol =
    '<rect x="-85" y="-48" width="170" height="96" rx="12" fill="' +
    (active ? "#701c37" : p.isolated ? "#fff4e6" : "#fffefa") +
    '" stroke="' +
    (p.isolated ? "#cf9357" : "#bfb5b0") +
    '"/>' +
    '<circle cy="-23" r="15" fill="' +
    (active ? "#8a3550" : "#ede1e5") +
    '"/><text fill="' +
    (active ? "white" : "#701c37") +
    '" y="-19" font-size="12" font-weight="650">' +
    initials(p) +
    "</text>" +
    '<text fill="' +
    (active ? "white" : "#562132") +
    '" font-size="14" font-weight="650" y="12">' +
    esc(cardLabel(p.name)) +
    "</text>" +
    '<text fill="' +
    (active ? "#ecd9df" : "#695f5a") +
    '" font-size="13" y="32">' +
    esc(cardYears(p)) +
    "</text>";
  return (
    '<g role="button" aria-label="' +
    esc(label) +
    '" tabindex="0" data-id="' +
    esc(p.id) +
    '" ' +
    (p.isolated ? 'data-free="true" ' : "") +
    'text-anchor="middle" transform="translate(' +
    x +
    " " +
    y +
    ") rotate(" +
    angle +
    ") scale(" +
    (compact ? 1 : k) +
    ')"><title>' +
    title +
    (p.continued
      ? " · " +
        p.continued +
        (p.continued === 1
          ? " lien supplémentaire dans la fiche"
          : " liens supplémentaires dans la fiche")
      : "") +
    "</title>" +
    symbol +
    traditionBadge(p) +
    (!compact && p.separateFamily
      ? '<g data-family-detail="true" tabindex="0" role="button" aria-label="Voir le lien familial"><title>Voir le lien familial séparément</title><rect x="47" y="-43" width="32" height="27" rx="9" fill="#eee0e4"/><path d="M63 -37V-29M55 -22V-29H71V-22" fill="none" stroke="#701c37" stroke-width="2"/></g>'
      : "") +
    (!compact && p.continued
      ? '<g class="moreKin" data-hidden="' +
        esc(p.hiddenIds.join(",")) +
        '" role="button" aria-label="Voir ' +
        p.continued +
        ' proches masqués" tabindex="0"><title>Voir les autres proches</title><rect x="42" y="-43" width="38" height="24" rx="10" fill="#fbe8ca"/><text x="61" y="-26" fill="#854416" font-size="13" font-weight="650">+' +
        p.continued +
        "</text></g>"
      : "") +
    "</g>"
  );
}
// Intersect the actual drawing, ignoring the decorative paths inside rings.
// Index only large branches. Keep exceptionally long paths in a separate
// list so a single distant ancestor cannot allocate an unbounded grid.
function drawingIndex(indexed) {
  const all = [],
    long = [],
    cells = new Map();
  function visit(l, r, t, d, add) {
    if (add) all.push(add);
    if (!indexed) return all;
    const left = Math.floor(l / 420),
      right = Math.floor(r / 420),
      top = Math.floor(t / 250),
      bottom = Math.floor(d / 250);
    if (
      !Number.isSafeInteger(left) ||
      !Number.isSafeInteger(right) ||
      !Number.isSafeInteger(top) ||
      !Number.isSafeInteger(bottom) ||
      (right - left + 1) * (bottom - top + 1) > 64
    ) {
      if (add) long.push(add);
      return all;
    }
    const result = add ? null : long.slice();
    for (let i = left; i <= right; i++)
      for (let j = top; j <= bottom; j++) {
        const key = i + ":" + j;
        const bucket = cells.get(key);
        if (add) {
          if (bucket) bucket.push(add);
          else cells.set(key, [add]);
        } else if (bucket) for (const entry of bucket) result.push(entry);
      }
    return result;
  }
  return visit;
}
// Twin forks are diagonal. A bounding box alone misses some crossings
// and rejects empty corners. Keep the fast axis-aligned checks elsewhere.
function forkConflict(a, b) {
  const side = (s, x, y) => (s.u - s.x) * (y - s.y) - (s.v - s.y) * (x - s.x);
  const p = side(a, b.x, b.y),
    q = side(a, b.u, b.v),
    r = side(b, a.x, a.y),
    s = side(b, a.u, a.v);
  if (p * q < 0 && r * s < 0) return true;
  const common = (x, y) => (x === b.x && y === b.y) || (x === b.u && y === b.v);
  const joint = common(a.x, a.y) || common(a.u, a.v);
  if (p === 0 && q === 0 && Math.min(a.r, b.r) > Math.max(a.l, b.l))
    return true;
  if (a.family === b.family && joint) return false;
  function near(line, x, y) {
    const dx = line.u - line.x,
      dy = line.v - line.y;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((x - line.x) * dx + (y - line.y) * dy) / (dx * dx + dy * dy),
      ),
    );
    return (x - line.x - t * dx) ** 2 + (y - line.y - t * dy) ** 2 <= 36;
  }
  return (
    near(a, b.x, b.y) ||
    near(a, b.u, b.v) ||
    near(b, a.x, a.y) ||
    near(b, a.u, a.v)
  );
}
function clearDrawing(component, fixed = false, attached = null) {
  let { nodes, svg, descent } = component;
  if (descent && !svg) svg = descentPaths(component, () => true);
  const cards = drawingIndex(nodes.length >= 64);
  for (const n of nodes) {
    if (!fixed)
      for (const prev of cards(n.x - 170, n.x + 170, n.y - 96, n.y + 96)) {
        if (Math.abs(n.x - prev.x) < 170 && Math.abs(n.y - prev.y) < 96)
          return false;
      }
    cards(n.x, n.x, n.y, n.y, n);
  }
  return clearPaths(svg, cards, nodes.length >= 64, attached);
}
function clearPaths(svg, cards, indexed, attached = null) {
  const segments = drawingIndex(indexed);
  let family = 0,
    depth = 0,
    parentDepth = 0;
  for (const m of svg.matchAll(
    /<g\b[^>]*>|<\/g>|<path fill="none" [^>]+?d="([^"]+)"\/>/g,
  )) {
    if (!m[1]) {
      if (m[0] === "</g>") {
        if (depth === parentDepth) parentDepth = 0;
        depth--;
      } else {
        depth++;
        if (m[0].startsWith("<g data-parents=")) {
          parentDepth = depth;
          family++;
        }
      }
      continue;
    }
    if (!parentDepth) family++;
    let x = 0,
      y = 0;
    for (const [, cmd, a, b] of m[1].matchAll(
      /([MVHL])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g,
    )) {
      const u = cmd === "V" ? x : Number(a),
        v = cmd === "H" ? y : Number(cmd === "V" ? a : b);
      if (cmd !== "M" && (x !== u || y !== v)) {
        const l = Math.min(x, u),
          r = Math.max(x, u),
          t = Math.min(y, v),
          d = Math.max(y, v);
        const diagonal = x !== u && y !== v;
        const current = { l, r, t, d, family, x, y, u, v, diagonal };
        const nearby = cards(l - 85, r + 85, t - 48, d + 48);
        for (const n of nearby) {
          if ((x === n.x && y === n.y) || (u === n.x && v === n.y)) {
            attached?.add(n);
            continue;
          }
          if (
            attached &&
            diagonal &&
            d === n.y - 48 &&
            ((x === n.x && y === d) || (u === n.x && v === d))
          )
            attached.add(n);
          // Separating axis normal to the diagonal, in addition to X and Y.
          if (
            diagonal &&
            Math.abs((u - x) * (n.y - y) - (v - y) * (n.x - x)) >=
              85 * (d - t) + 48 * (r - l)
          )
            continue;
          if (l < n.x + 85 && r > n.x - 85 && t < n.y + 48 && d > n.y - 48)
            return false;
        }
        for (const s of segments(l - 6, r + 6, t - 6, d + 6)) {
          if (diagonal || s.diagonal) {
            if (forkConflict(current, s)) return false;
            continue;
          }
          if (
            family !== s.family &&
            l <= s.r + 6 &&
            r >= s.l - 6 &&
            t <= s.d + 6 &&
            d >= s.t - 6 &&
            !nearby.some(
              (n) =>
                n.x >= l &&
                n.x <= r &&
                n.y >= t &&
                n.y <= d &&
                n.x >= s.l &&
                n.x <= s.r &&
                n.y >= s.t &&
                n.y <= s.d,
            )
          )
            return false;
          if (l > s.r || r < s.l || t > s.d || d < s.t) continue;
          if (l === r && s.l === s.r && Math.min(d, s.d) > Math.max(t, s.t))
            return false;
          if (t === d && s.t === s.d && Math.min(r, s.r) > Math.max(l, s.l))
            return false;
          if (
            l === r &&
            s.t === s.d &&
            l > s.l &&
            l < s.r &&
            t < s.t &&
            d > s.t
          )
            return false;
          if (
            t === d &&
            s.l === s.r &&
            t > s.t &&
            t < s.d &&
            l < s.l &&
            r > s.l
          )
            return false;
        }
        segments(l, r, t, d, current);
      }
      x = u;
      y = v;
    }
  }
  return true;
}
function requiredBranch(edges, id) {
  const relatives = new Set([id]);
  function follow(up) {
    const chain = new Set([id]);
    for (const p of chain)
      for (const e of edges.get(p)) {
        if (isParent(e) && (up ? e.to : e.from) === p) {
          const q = up ? e.from : e.to;
          chain.add(q);
          relatives.add(q);
        }
      }
  }
  follow(false);
  for (const e of edges.get(id)) {
    if (["sibling", "twin"].includes(e.kind))
      relatives.add(e.from === id ? e.to : e.from);
    if (isParent(e) && e.to === id)
      for (const child of edges.get(e.from))
        if (isParent(child) && child.from === e.from) relatives.add(child.to);
  }
  follow(true);
  return relatives;
}
const branchIndexes = new WeakMap();
function branchIndex(model) {
  if (branchIndexes.has(model)) return branchIndexes.get(model);
  const people = new Map(model.people.map((p) => [p.id, p]));
  const edges = new Map(model.people.map((p) => [p.id, []]));
  for (const e of model.links) {
    edges.get(e.from).push(e);
    edges.get(e.to).push(e);
  }
  const result = { people, edges };
  branchIndexes.set(model, result);
  return result;
}
// Try stable permutations of existing slots after the branch has finished
// growing. Never move a couple or a parent, or reorder a shared sibling group.
function regroupLeaves(component, links, focus) {
  const { nodes } = component;
  const old = new Map(nodes.map((n) => [n.p.id, n]));
  const parents = new Map(),
    fixed = new Set(),
    rows = new Map();
  for (const e of links) {
    if (isParent(e)) {
      fixed.add(e.from);
      if (!parents.has(e.to)) parents.set(e.to, []);
      parents.get(e.to).push(e.from);
    } else if (e.kind !== "sibling") {
      fixed.add(e.from);
      fixed.add(e.to);
    }
  }
  const options = [];
  for (const n of [...nodes].sort((a, b) => a.x - b.x)) {
    const ps = parents.get(n.p.id);
    if (!rows.has(n.y)) rows.set(n.y, []);
    if (
      fixed.has(n.p.id) ||
      !ps?.length ||
      ps.length > 2 ||
      ps.some((p) => old.get(p).y !== n.y - 250)
    ) {
      rows.get(n.y).push(null);
      continue;
    }
    rows.get(n.y).push({
      n,
      center: ps.reduce((s, p) => s + old.get(p).x, 0) / ps.length,
    });
  }
  function order(row) {
    if (
      row.length < 2 ||
      !row.some(({ n }) =>
        parents.get(n.p.id).some((id) => n.p.hiddenIds?.includes(id)),
      )
    )
      return;
    const slots = row.map(({ n }) => n.x);
    row.sort((a, b) => a.center - b.center);
    const moved = new Map();
    row.forEach(({ n }, i) => {
      if (n.x !== slots[i]) moved.set(n.p.id, slots[i]);
    });
    if (moved.size) options.push(moved);
  }
  for (const row of rows.values()) {
    let part = [];
    for (const child of row) {
      if (child) part.push(child);
      else {
        order(part);
        part = [];
      }
    }
    order(part);
  }
  if (!options.length) return;
  const sorted = [...nodes].sort((a, b) => a.y - b.y || a.x - b.x);
  function attempt(moved) {
    const x = (id) => moved.get(id) ?? old.get(id).x;
    const last = new Map();
    for (const n of sorted) {
      const id = n.p.id;
      for (const p of parents.get(id) || []) {
        const prev = last.get(p);
        if (prev && prev.y === n.y && x(prev.p.id) >= x(id)) return;
        last.set(p, n);
      }
    }
    for (const e of links)
      if (
        e.kind === "sibling" &&
        (x(e.from) - x(e.to)) * (old.get(e.from).x - old.get(e.to).x) < 0
      )
        return;
    const trial = nodes.map((n) => ({
      ...n,
      x: x(n.p.id),
      p: { ...n.p, hiddenIds: undefined, continued: 0 },
    }));
    const svg = routeOverview(trial, links, focus);
    let restored = 0;
    for (const n of trial) {
      const prior = old.get(n.p.id).p.hiddenIds || [];
      const now = n.p.hiddenIds || [];
      if (now.some((id) => !prior.includes(id))) return;
      restored += prior.length - now.length;
    }
    if (!restored) return;
    const before = new Set(),
      after = new Set();
    if (
      !clearDrawing({ nodes: trial, svg }, false, after) ||
      !clearDrawing(component, false, before) ||
      after.size <= before.size ||
      trial.some((n) => !after.has(n) && before.has(old.get(n.p.id)))
    )
      return;
    return { ...component, nodes: trial, svg };
  }
  // Keep the extra routing work bounded even on very large branches.
  for (const moved of options
    .sort((a, b) => a.size - b.size)
    .slice(0, nodes.length > 256 ? 1 : 3)) {
    const result = attempt(moved);
    if (result) return result;
  }
}
function clearBranch(model, id) {
  const large = descentLayout(model);
  if (large) return large;
  const { people, edges } = branchIndex(model);
  const core = requiredBranch(edges, id);
  const picked = new Set(core);
  const relatives = (p, links) => [
    ...new Set(links.map((e) => (e.from === p ? e.to : e.from))),
  ];
  const spouse = (e) => ["spouse", "divorce", "partner"].includes(e.kind);
  function layout(group, routed = false) {
    const links = [...group].flatMap((p) =>
      edges.get(p).filter((l) => l.from === p && group.has(l.to)),
    );
    return forestLayout(
      { people: [...group].map((i) => people.get(i)), links },
      true,
      routed,
    );
  }
  const valid = (g, size) =>
    g.components.length === 1 &&
    g.components[0].nodes.length === size &&
    clearDrawing(g.components[0]);
  let best = layout(picked);
  const mustRoute = picked.size > 1 && !valid(best, picked.size);
  if (mustRoute) best = layout(picked, true);
  let compact =
    mustRoute &&
    best.components.some((c) =>
      c.nodes.some((n) =>
        n.p.hiddenIds?.some(
          (q) =>
            core.has(q) &&
            edges
              .get(n.p.id)
              .some((e) => isParent(e) && e.from === n.p.id && e.to === q),
        ),
      ),
    )
      ? compactDescendants(id, people, edges, core, spouse)
      : null;
  const linksOf = (g) => {
    const nodes = new Map(g.components[0].nodes.map((n) => [n.p.id, n.p]));
    const reached = new Set([id]);
    for (const i of reached) {
      const p = nodes.get(i);
      for (const e of edges.get(i)) {
        const j = e.from === i ? e.to : e.from;
        if (nodes.has(j) && !p.hiddenIds?.includes(j)) reached.add(j);
      }
    }
    return reached;
  };

  if (compact && compact.reached.size < compact.components[0].nodes.length) {
    const previous = linksOf(best);
    const count = (set) => [...set].filter((i) => core.has(i)).length;
    if (count(compact.reached) <= count(previous)) compact = null;
  }
  if (compact) {
    delete compact.reached;
    best = compact;
    for (const n of best.components[0].nodes) picked.add(n.p.id);
  }
  function preserved(proposed) {
    const oldNodes = new Map(
      best.components[0].nodes.map((n) => [n.p.id, n.p]),
    );
    const protectedLinks = proposed.components[0].nodes.every(
      (n) =>
        !core.has(n.p.id) ||
        !(n.p.hiddenIds || []).some(
          (j) =>
            core.has(j) &&
            !oldNodes.get(n.p.id)?.hiddenIds?.includes(j) &&
            edges
              .get(n.p.id)
              .some((e) => isParent(e) && (e.from === j || e.to === j)),
        ),
    );
    if (!protectedLinks) return false;
    const next = linksOf(proposed);
    return (
      [...linksOf(best)].every((i) => next.has(i)) &&
      proposed.components[0].nodes.every(
        (n) => core.has(n.p.id) || next.has(n.p.id),
      )
    );
  }
  function chronological(component) {
    const positions = new Map(component.nodes.map((n) => [n.p.id, n]));
    for (const n of component.nodes) {
      const kids = edges
        .get(n.p.id)
        .filter((e) => isParent(e) && e.from === n.p.id)
        .map((e) => positions.get(e.to))
        .filter((c) => c?.p.birth)
        .sort((a, b) => a.x - b.x);
      for (let j = 1; j < kids.length; j++) {
        const a = kids[j - 1].p.birth,
          b = kids[j].p.birth;
        const years =
          Number(a.match(/^-?\d+/)?.[0]) - Number(b.match(/^-?\d+/)?.[0]);
        if (years > 0 || (years === 0 && a.padEnd(10, "9") > b.padEnd(10, "9")))
          return false;
      }
    }
    return true;
  }
  // Bound speculative layouts only. All mandatory relatives were placed above.
  let budget = compact ? 0 : 60;
  function test(ids) {
    if (!ids.length || budget <= 0) return;
    if (ids.length > 12) {
      test(ids.slice(0, 12));
      if (budget > 0) test(ids.slice(12));
      return;
    }
    budget -= Math.max(1, Math.ceil(picked.size / 48));
    const group = new Set([...picked, ...ids]);
    const proposed = layout(group, mustRoute);
    const hidden = (g) =>
      g.components.reduce(
        (s, c) =>
          s + c.nodes.reduce((n, node) => n + (node.p.continued || 0), 0),
        0,
      );
    if (
      valid(proposed, group.size) &&
      chronological(proposed.components[0]) &&
      (!mustRoute || (hidden(proposed) <= hidden(best) && preserved(proposed)))
    ) {
      for (const i of ids) picked.add(i);
      best = proposed;
    } else if (ids.length > 1) {
      const split = Math.ceil(ids.length / 2);
      test(ids.slice(0, split));
      test(ids.slice(split));
    }
  }
  // Test close unions first, then expand outwards without losing the core.
  const tested = new Set();
  let previous;
  do {
    previous = picked.size;
    for (const partners of [true, false]) {
      const candidates = new Set();
      for (const p of picked)
        for (const q of relatives(
          p,
          edges.get(p).filter((l) => spouse(l) === partners),
        ))
          if (!picked.has(q) && !tested.has(q)) candidates.add(q);
      for (const q of candidates) tested.add(q);
      test([...candidates]);
    }
  } while (picked.size > previous);
  if (mustRoute && !compact) {
    const c = best.components[0];
    if (c.nodes.some((n) => n.p.hiddenIds?.length)) {
      const links = [...picked].flatMap((p) =>
        edges.get(p).filter((l) => l.from === p && picked.has(l.to)),
      );
      const improved = regroupLeaves(c, links, id);
      if (improved) best.components[0] = improved;
    }
    const omitted = new Map(
      best.components[0].nodes.map((n) => [n.p.id, new Set(n.p.hiddenIds)]),
    );
    best.deferred = [...picked].flatMap((p) =>
      edges
        .get(p)
        .filter(
          (e) =>
            isParent(e) &&
            e.from === p &&
            picked.has(e.to) &&
            omitted.get(p)?.has(e.to),
        ),
    );
  }
  // A sibling may have no recorded parent. Do not invent a couple or
  // connect through an unrelated card when there is no clear direct path.
  if (mustRoute) {
    const cards = new Map(best.components[0].nodes.map((n) => [n.p.id, n.p]));
    const orphan = (i) =>
      edges.get(i).every((e) => {
        const j = e.from === i ? e.to : e.from;
        return (
          !cards.has(j) ||
          cards.get(i)?.hiddenIds?.includes(j) ||
          best.deferred.includes(e)
        );
      });
    for (const e of edges.get(id)) {
      if (e.kind !== "sibling" && e.kind !== "twin") continue;
      const j = e.from === id ? e.to : e.from;
      if (cards.has(j) && orphan(j)) best.deferred.push(e);
    }
  }
  const complementary = new Set(
    (best.deferred || []).flatMap((e) => [e.from, e.to]),
  );
  for (const n of best.components.flatMap((c) => c.nodes)) {
    const separateFamily =
      complementary.has(n.p.id) &&
      core.has(n.p.id) &&
      !edges.get(n.p.id).some((e) => {
        const other = e.from === n.p.id ? e.to : e.from;
        return (
          picked.has(other) &&
          !n.p.hiddenIds?.includes(other) &&
          !best.deferred.includes(e)
        );
      });
    const hiddenIds = core.has(n.p.id)
      ? []
      : [
          ...new Set([
            ...(n.p.hiddenIds || []).filter((i) => !picked.has(i)),
            ...relatives(n.p.id, edges.get(n.p.id)).filter(
              (i) => !picked.has(i),
            ),
          ]),
        ];
    n.p = { ...n.p, hiddenIds, continued: hiddenIds.length, separateFamily };
  }
  return best;
}
let focusModel, focusId, localLayout;
let landscape,
  modelRef,
  packed,
  ratio,
  zoomToSelection = false;
function highlightLineage(layout, model, id) {
  if (layout.highlight === id) return;
  layout.highlight = id;
  const c0 = layout.components[0];
  if (c0?.descent) {
    c0.direct = descentLineage(c0, id);
    return;
  }
  const direct = new Set([id]);
  const index = syncIndex(model);
  for (const up of [true, false]) {
    const seen = new Set([id]);
    for (const a of seen) {
      incident(index, a, (i) => {
        const e = model.links[i];
        if (!isParent(e) || (up ? e.to : e.from) !== a) return;
        const b = up ? e.from : e.to;
        seen.add(b);
        direct.add(b);
      });
    }
  }
  for (const c of layout.components) {
    const at = new Map(
      c.nodes
        .filter((n) => direct.has(n.p.id))
        .map((n) => [n.x + "," + n.y, n.p.id]),
    );
    if (c.ranges) c.lineage = at;
    else c.lit = emphasizePaths(c.svg, at);
  }
}
function emphasizePaths(svg, at) {
  return svg.replace(
    /<g data-parents="(\d+)"[^>]*>(?:<g [^>]*>.*?<\/g>|<path [^>]*>)*<\/g>/g,
    (group, count) => {
      const paths = [
        ...group.matchAll(/ d="M([-\d.]+) ([-\d.]+) V([-\d.]+)([^"]*)"/g),
      ];
      const trunk = paths.find((p) => p[4].includes(" M"));
      if (!trunk) return group;
      const [, cx, y, bar] = trunk;
      const parentXs =
        count === "1"
          ? [cx]
          : group.match(/ d="M([-\d.]+) [-\d.]+ H([-\d.]+)"/)?.slice(1) || [];
      if (!parentXs.some((x) => at.has(x + "," + y))) return group;
      const xs = paths
        .filter(([, x, a, v]) => a === bar && at.has(x + "," + v))
        .map((p) => Number(p[1]));
      const strong = (path) =>
        path
          .replace('stroke-width="1.8"', 'stroke-width="4.4"')
          .replace("#a58d95", "#701b36");
      if (group.includes("Gémellité")) {
        group = group.replace(
          /<path fill="none" [^>]+?d="M([-\d.]+) [-\d.]+ L([-\d.]+) ([-\d.]+)"\/>/g,
          (path, fork, x, v) => {
            if (!at.has(x + "," + (+v + 48))) return path;
            xs.push(+fork);
            return strong(path);
          },
        );
      }
      if (!xs.length) return group;
      const d =
        "M" +
        cx +
        " " +
        y +
        " V" +
        bar +
        " M" +
        Math.min(+cx, ...xs) +
        " " +
        bar +
        " H" +
        Math.max(+cx, ...xs);
      return group.replace(
        /<path fill="none" [^>]+?d="M([-\d.]+) ([-\d.]+) V([-\d.]+)([^"]*)"\/>/g,
        (path, x, a, b, rest) => {
          return rest.includes(" M")
            ? path + strong(path).replace(/ d="[^"]+"/, ' d="' + d + '"')
            : a === bar && xs.includes(+x)
              ? strong(path)
              : path;
        },
      );
    },
  );
}
function mergeSnapshot(old, patch) {
  const { revision, epoch } = patch;
  if (!old || patch.reset)
    return { people: patch.people, links: patch.links, revision, epoch };
  const touched = new Map(patch.people.map((p) => [p.id, p]));
  const key = (e) => e.from + "|" + e.to + "|" + e.kind;
  const incoming = new Map(patch.links.map((e) => [key(e), e]));
  let dirty = false;
  const people = [];
  for (const p of old.people) {
    if (!touched.has(p.id)) {
      if (p.masked && !patch.sameLocks) dirty = true;
      else people.push(p);
      continue;
    }
    const next = touched.get(p.id);
    touched.delete(p.id);
    if (JSON.stringify(next) !== JSON.stringify(p)) dirty = true;
    people.push(next);
  }
  if (touched.size) {
    const locks = people.filter((p) => p.masked);
    const fresh = [...touched.values()];
    people.length -= locks.length;
    for (const p of fresh)
      if (p.masked) locks.push(p);
      else people.push(p);
    for (const p of locks.sort((a, b) => a.id.localeCompare(b.id)))
      people.push(p);
    dirty = true;
  }
  const changed = new Set(patch.people.map((p) => p.id));
  const links = [];
  for (const link of old.links) {
    const locked = link.from.startsWith("lock-") || link.to.startsWith("lock-");
    if (
      locked
        ? patch.sameLocks
        : !changed.has(link.from) && !changed.has(link.to)
    ) {
      links.push(link);
      continue;
    }
    const k = key(link),
      next = incoming.get(k);
    if (!next || JSON.stringify(link) !== JSON.stringify(next)) dirty = true;
    if (next) links.push(next);
    incoming.delete(k);
  }
  if (!dirty && !incoming.size) return old;
  for (const e of incoming.values()) links.push(e);
  return { people, links, revision, epoch };
}
// Changes are relative to one exact array order. Keep a short chain of
// edits without retaining earlier graphs, events, or profile details.
const graphSteps = new WeakMap();
const syncIndexes = new WeakMap();
// Two integer slots per link, one offset per person. Keep a small overlay
// for additions rather than allocating a separate JS array for each card.
function syncIndex(model) {
  if (syncIndexes.has(model)) return syncIndexes.get(model);
  const people = new Map(),
    offsets = new Uint32Array(model.people.length + 1);
  let publicCount = 0;
  for (let i = 0; i < model.people.length; i++) {
    const p = model.people[i];
    people.set(p.id, i);
    if (!p.masked) publicCount++;
  }
  for (const e of model.links) {
    offsets[people.get(e.from) + 1]++;
    offsets[people.get(e.to) + 1]++;
  }
  for (let i = 1; i < offsets.length; i++) offsets[i] += offsets[i - 1];
  const rows = new Uint32Array(model.links.length * 2);
  for (let i = 0; i < model.links.length; i++) {
    const e = model.links[i];
    rows[offsets[people.get(e.from)]++] = i;
    rows[offsets[people.get(e.to)]++] = i;
  }
  offsets.copyWithin(1, 0);
  offsets[0] = 0;
  const idx = {
    people,
    offsets,
    rows,
    publicCount,
    added: new Map(),
    extra: new Map(),
  };
  syncIndexes.set(model, idx);
  return idx;
}
function incident(index, id, visit) {
  const pos = index.people.get(id);
  if (pos !== undefined) {
    const end = index.offsets[pos + 1];
    for (let i = index.offsets[pos]; i < end; i++) visit(index.rows[i]);
  }
  const extra = index.extra.get(id);
  if (extra) for (const i of extra) visit(i);
}
function applyStep(old, edit) {
  const { cards, insert, at, replace, remove, append } = edit;
  let people = old.people,
    links = old.links;
  if (cards.length || insert.length) {
    people =
      at === old.people.length ? old.people.concat(insert) : old.people.slice();
    for (const [i, p] of cards) people[i] = p;
    if (insert.length && at !== old.people.length)
      people.splice(at, 0, ...insert);
  }
  if (replace.length || remove.length || append.length) {
    links = old.links.concat(append);
    for (const [i, e] of replace) links[i] = e;
    if (remove.length) {
      const omitted = new Set(remove);
      links = links.filter((_, i) => !omitted.has(i));
    }
  }
  return { people, links };
}
function graphStepsSince(old, next) {
  if (!old || !next) return null;
  if (old === next) return [];
  const from = graphSteps.get(old),
    to = graphSteps.get(next);
  if (!from || !to || from.log !== to.log || from.seq >= to.seq) return null;
  const n = to.seq - from.seq;
  if (n > to.log.length || to.log.at(-1)?.seq !== to.seq) return null;
  return to.log.slice(-n);
}
function graphMessage(old, model, id) {
  const steps = graphStepsSince(old, model);
  if (!steps) return { id, model };
  return { id, edits: steps.map((s) => s.edit) };
}
function mergeGraph(old, patch) {
  if (
    !old ||
    patch.reset ||
    !patch.sameLocks ||
    patch.epoch !== old.epoch ||
    patch.people.length > 128 ||
    patch.people.some((p) => p.masked)
  )
    return mergeSnapshot(old, patch);
  if (!patch.people.length && !patch.links.length) return old;
  const index = syncIndex(old),
    changed = new Set();
  const edit = {
    cards: [],
    insert: [],
    at: index.publicCount,
    replace: [],
    remove: [],
    append: [],
  };
  const key = (e) => e.from + "|" + e.to + "|" + e.kind;
  const incoming = new Map(patch.links.map((e) => [key(e), e]));
  const visit = new Set();
  for (const p of patch.people) {
    const i = index.people.get(p.id) ?? index.added.get(p.id);
    if (i === undefined) {
      edit.insert.push(p);
      changed.add(p.id);
    } else if (JSON.stringify(old.people[i]) !== JSON.stringify(p)) {
      edit.cards.push([i, p]);
      changed.add(p.id);
    }
    incident(index, p.id, (j) => visit.add(j));
  }
  for (const i of visit) {
    const e = old.links[i];
    if (e.from.startsWith("lock-") || e.to.startsWith("lock-")) continue;
    const k = key(e),
      next = incoming.get(k);
    incoming.delete(k);
    if (!next) edit.remove.push(i);
    else if (JSON.stringify(e) !== JSON.stringify(next))
      edit.replace.push([i, next]);
    else continue;
    changed.add(e.from);
    changed.add(e.to);
  }
  for (const e of incoming.values()) {
    edit.append.push(e);
    changed.add(e.from);
    changed.add(e.to);
  }
  if (!changed.size) return old;
  const model = applyStep(old, edit);
  model.revision = patch.revision;
  model.epoch = patch.epoch;
  // Only one snapshot owns a mutable index. Rebuild on removals, which
  // renumber subsequent links. Masked cards always follow the public ones.
  if (!edit.remove.length) {
    syncIndexes.delete(old);
    if (edit.insert.length) {
      edit.insert.forEach((p, i) =>
        index.added.set(p.id, index.publicCount + i),
      );
      index.publicCount += edit.insert.length;
    }
    edit.append.forEach((e, i) => {
      for (const id of [e.from, e.to]) {
        if (!index.extra.has(id)) index.extra.set(id, []);
        index.extra.get(id).push(old.links.length + i);
      }
    });
    if (
      index.added.size <= 4096 &&
      model.links.length - index.rows.length / 2 <= 8192
    )
      syncIndexes.set(model, index);
  }
  const base = graphSteps.get(old) || { log: [], seq: 0 };
  if (base.log.length && base.log.at(-1).seq !== base.seq) return model;
  if (changed.size > 1024 || patch.links.length > 2048) return model;
  graphSteps.set(old, base);
  const seq = base.seq + 1;
  base.log.push({ seq, edit, changed });
  if (base.log.length > 16) base.log.shift();
  graphSteps.set(model, { log: base.log, seq });
  return model;
}
let layoutWorker,
  busyLayout = false,
  failedWorker = false,
  workerModel;
function sameNeighborhood(previous, next, layout) {
  if (layout.components[0]?.descent) return false;
  const ids = new Set([
    ...layout.loose.map((p) => p.id),
    ...layout.components.flatMap((c) => c.nodes.map((n) => n.p.id)),
  ]);
  const steps = graphStepsSince(previous, next);
  if (steps)
    return steps.every(({ changed }) => {
      for (const id of changed) if (ids.has(id)) return false;
      return true;
    });
  const relevant = (e) => ids.has(e.from) || ids.has(e.to);
  const subset = (g) => [
    g.people.filter((p) => ids.has(p.id)),
    g.links.filter(relevant),
  ];
  return JSON.stringify(subset(previous)) === JSON.stringify(subset(next));
}
function prepareLayout(focused) {
  if (
    focused &&
    focusId === selected &&
    focusModel &&
    focusModel !== graph &&
    sameNeighborhood(focusModel, graph, localLayout)
  )
    focusModel = graph;
  const id = focused ? selected : null;
  if (focused ? focusModel === graph && focusId === id : modelRef === graph)
    return true;
  // A validated descent has identical geometry for every possible focus.
  if (focused && modelRef === graph && landscape?.components[0]?.descent) {
    focusModel = graph;
    focusId = id;
    localLayout = landscape;
    return true;
  }
  const model = graph;
  function accept(value) {
    if (value.components[0]?.descent) {
      attachDescent(value.components[0], model.people);
      landscape = value;
      modelRef = model;
    }
    if (focused) {
      focusModel = model;
      focusId = id;
      localLayout = value;
    } else {
      landscape = value;
      modelRef = model;
    }
    packed = null;
  }
  if (
    failedWorker ||
    model.people.length < 500 ||
    typeof Worker === "undefined"
  ) {
    accept(focused ? clearBranch(model, id) : forestLayout(model, false, true));
    return true;
  }
  if (!busyLayout) {
    if (!layoutWorker) {
      layoutWorker = new Worker("/forest.js");
      lifecycle.signal.addEventListener(
        "abort",
        () => layoutWorker.terminate(),
        { once: true },
      );
      layoutWorker.onerror = () => {
        failedWorker = true;
        busyLayout = false;
        layoutWorker.terminate();
        draw();
      };
    }
    busyLayout = true;
    layoutWorker.onmessage = ({ data }) => {
      busyLayout = false;
      if (model === graph) accept(data);
      draw();
    };
    layoutWorker.postMessage(graphMessage(workerModel, model, id));
    workerModel = model;
  }
  $("#caption").textContent = "Disposition en cours…";
  stage.setAttribute("aria-busy", "true");
  return false;
}
if (
  typeof WorkerGlobalScope !== "undefined" &&
  self instanceof WorkerGlobalScope
) {
  importScripts("/geometry.js", "/kernel.js");
  globalThis.kinLineColor = "#a58d95";
  self.isParent = (e) => e.kind === "parent" || e.kind === "adoptive";
  let current;
  const recent = new Map();
  self.onmessage = async ({ data: { id, model, edits } }) => {
    await globalThis.Lignees.ready;
    if (model) {
      current = model;
      recent.clear();
    } else if (edits?.length) {
      for (const edit of edits) current = applyStep(current, edit);
      recent.clear();
    }
    if (!recent.has(id)) {
      recent.set(
        id,
        id ? clearBranch(current, id) : forestLayout(current, false, true),
      );
      if (recent.size > 6) recent.delete(recent.keys().next().value);
    }
    self.postMessage(recent.get(id));
  };
}
// World-space buckets are rebuilt only when the packed layout changes.
function visiblePoints(layout, x, y, k, w, h) {
  const component = layout.blocks?.[0]?.component;
  if (component?.descent)
    return descentCards(component, -25, {
      left: -x / k - 90,
      right: (w - x) / k + 90,
      top: -y / k - 53 + 25,
      bottom: (h - y) / k + 53 + 25,
    });
  const { points } = layout;
  const size = 1024;
  const minX = Math.floor((-x / k - 90) / size),
    maxX = Math.floor(((w - x) / k + 90) / size);
  const minY = Math.floor((-y / k - 53) / size),
    maxY = Math.floor(((h - y) / k + 53) / size);
  if (
    points.size < 1000 ||
    (maxX - minX + 1) * (maxY - minY + 1) > points.size / 8
  )
    return points.values();
  if (!layout.grid) {
    const grid = (layout.grid = new Map());
    for (const p of points.values()) {
      const key = Math.floor(p.x / size) + "," + Math.floor(p.y / size);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(p);
    }
  }
  const result = [];
  for (let i = minX; i <= maxX; i++)
    for (let j = minY; j <= maxY; j++) {
      const bucket = layout.grid.get(i + "," + j);
      if (bucket) for (const p of bucket) result.push(p);
    }
  return result;
}
let familyOverview;
function tree() {
  if (
    tab === "circle" &&
    viewStyle("circle", [
      ["rings", "Anneaux des générations"],
      ["fan", "Éventail des ancêtres"],
    ]) === "fan"
  )
    return ancestorFan();
  const focused = tab === "circle" ? pos.k > 1 : zoomToSelection;
  const inFamily = tab === "tree" && typeof familyMember === "function" && !!familyMember(selected);
  const wholeFamily = inFamily && !focused;
  if (wholeFamily) {
    if (familyOverview?.people !== familyPeople) {
      const links = familyLinks.filter(e => !["godfather", "cousin"].includes(e.kind));
      familyOverview = {
        people: familyPeople,
        layout: forestLayout({people:familyPeople, links}, false, true),
      };
    }
  } else if (!prepareLayout(focused)) return;
  stage.removeAttribute("aria-busy");
  const aspect = width / Math.max(1, height - 52);
  const layout = wholeFamily ? familyOverview.layout : focused ? localLayout : landscape;
  highlightLineage(layout, graph, selected);
  if (tab === "circle") {
    radial(layout);
    showDeferred(layout);
    return;
  }
  if (!packed || packed.source !== layout || (fit && aspect !== ratio)) {
    packed = packForest(layout, aspect);
    packed.source = layout;
    ratio = aspect;
  }
  const { w, h, points, blocks, loose, freeY } = packed;
  const scale = Math.min((width - 20) / w, (height - 60) / h, 1.05);
  if (fit) {
    pos.k = scale;
    pos.x = 0;
    pos.y = -21;
    fit = false;
    if (zoomToSelection) {
      const n = points.get(selected);
      const mobile = width < 600;
      const close = mobile
        ? Math.max(
            0.58,
            Math.min(0.78, (width - 16) / 594, (height - 116) / 596),
          )
        : Math.min(0.86, width / 850);
      pos.k = Math.max(scale, close);
      pos.x = -n.x * pos.k;
      pos.y = -n.y * pos.k - (mobile ? 0 : 20);
    }
  }
  const k = pos.k,
    X = width / 2 + pos.x,
    Y = height / 2 + pos.y;
  let paths = "",
    cards = "",
    visible = 0;
  const largeTree = !!layout.components[0]?.descent || points.size > 15000;
  if (k >= 0.04 || (zoomToSelection && !largeTree))
    for (const block of blocks) {
      const c = block.component,
        x = X + block.cx * k,
        y = Y + block.cy * k;
      if (
        x + (c.w * k) / 2 < 0 ||
        x - (c.w * k) / 2 > width ||
        y + (c.h * k) / 2 < 0 ||
        y - (c.h * k) / 2 > height
      )
        continue;
      const drawing =
        c.descent || c.ranges
          ? visiblePaths(
              c,
              (l, r, t, d) =>
                x + r * k >= -20 &&
                x + l * k <= width + 20 &&
                y + d * k >= -20 &&
                y + t * k <= height + 20,
              {
                left: (-20 - x) / k,
                right: (width + 20 - x) / k,
                top: (-20 - y) / k,
                bottom: (height + 20 - y) / k,
              },
            )
          : c.lit || c.svg;
      paths +=
        '<g transform="translate(' +
        x +
        " " +
        y +
        ") scale(" +
        k +
        ')">' +
        drawing +
        "</g>";
    }

  const bins = largeTree && k < 0.015 ? new Map() : null;
  const candidates =
    bins && layout.components[0]?.descent
      ? descentGroups(layout.components[0], X, Y, k, width, height, selected)
      : zoomToSelection && !largeTree
        ? points.values()
        : visiblePoints(packed, X, Y, k, width, height);
  for (const { p, x, y, weight = 1 } of candidates) {
    const u = X + k * x,
      v = Y + k * y;
    if (
      (!zoomToSelection || largeTree) &&
      (u + 90 * k < 0 ||
        u - 90 * k > width ||
        v + 53 * k < 0 ||
        v - 53 * k > height)
    )
      continue;
    visible += weight;
    if (bins) {
      const i = Math.floor(u / 32),
        j = Math.floor(v / 20),
        key = i + ":" + j;
      let bin = bins.get(key);
      if (!bin)
        bins.set(
          key,
          (bin = { i, j, x: 0, y: 0, n: 0, active: false, free: true, p }),
        );
      bin.x += u * weight;
      bin.y += v * weight;
      bin.n += weight;
      if (p.id === selected) bin.active = true;
      if (!p.isolated) bin.free = false;
      continue;
    }
    cards += forestCard(p, u, v, k, p.id === selected, 0, largeTree);
  }
  if (bins)
    for (const b of bins.values()) {
      const u = b.x / b.n,
        v = b.y / b.n;
      cards +=
        b.n === 1
          ? forestCard(b.p, u, v, k, b.active, 0, true)
          : clusterCard(
              b.i * 32 + 16,
              b.j * 20 + 10,
              30,
              18,
              b.n,
              b.active,
              b.free,
              u,
              v,
            );
    }
  const separator = Y + (freeY - h / 2 - 24) * k;
  stage.innerHTML =
    '<g class="branches ' +
    (k < 0.32 && !zoomToSelection ? "distant" : "") +
    '">' +
    paths +
    "</g>" +
    (loose.length && blocks.length
      ? '<path stroke="#dfc5a5" stroke-dasharray="4 5" d="M' +
        (X - (w * k) / 2) +
        " " +
        separator +
        "h" +
        w * k +
        '"/>'
      : "") +
    cards;
  stage.dataset.count = points.size;
  $("#caption").textContent = zoomToSelection
    ? points.size +
      " / " +
      (inFamily ? familyPeople.length : graph.people.length) +
      " · " +
      (points.size === 1 ? "Fiche libre" : "Branche sans croisement")
    : visible +
      " / " +
      points.size +
      (wholeFamily
        ? " · " + blocks.length + (blocks.length === 1 ? " branche" : " branches") +
          (loose.length ? " · " + loose.length + " fiches libres" : "")
        : " · " + loose.length + " fiches libres en ocre");
  showDeferred(layout);
  action(zoomToSelection ? (inFamily ? "Toute ma famille" : "Tout l’arbre") : "Voir les proches", () => {
    zoomToSelection = !zoomToSelection;
    fit = true;
    draw();
  });
}

// Project the original positions onto a row with a minimum card pitch.
// Pool only colliding neighbours. Existing gaps between families stay available.
function distribute(items, position, spacing) {
  if (globalThis.Lignees?.space)
    return globalThis.Lignees.space(items, position, spacing);
  const blocks = [],
    output = new Float64Array(items.length * 2);
  for (const [i, n] of items.entries()) {
    const minimum = (output[2 * i + 1] = spacing(n, i));
    const block = { sum: position(n, i) - minimum, count: 1 };
    while (
      blocks.length &&
      blocks.at(-1).sum / blocks.at(-1).count > block.sum / block.count
    ) {
      const prev = blocks.pop();
      block.sum += prev.sum;
      block.count += prev.count;
    }
    blocks.push(block);
  }
  let i = 0;
  for (const b of blocks)
    for (let j = 0; j < b.count; j++, i++)
      output[2 * i] = output[2 * i + 1] + b.sum / b.count;
  return output;
}
function spaceRows(nodes) {
  const rows = new Map();
  for (const n of nodes) {
    if (!rows.has(n.y)) rows.set(n.y, []);
    rows.get(n.y).push(n);
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    if (!row.some((n, i) => i && n.x - row[i - 1].x < 211.99)) continue;
    const positions = distribute(
      row,
      (n) => n.x,
      (_, i) => 212 * i,
    );
    for (let i = 0; i < row.length; i++) row[i].x = positions[i * 2];
  }
}

// A merged interval describes positions too close to an existing card.
// Boundaries remain valid, including a slot exactly between two families.
function availableSlots(occupied, rest) {
  const ranges = [];
  function locate(x) {
    let lo = 0,
      hi = ranges.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (ranges[mid][1] <= x + 0.001) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  function insert(x) {
    let left = x - 212,
      right = x + 212;
    const i = locate(left);
    let end = i;
    while (end < ranges.length && ranges[end][0] < right - 0.001) {
      left = Math.min(left, ranges[end][0]);
      right = Math.max(right, ranges[end][1]);
      end++;
    }
    ranges.splice(i, end - i, [left, right]);
  }
  for (const x of occupied) insert(x);
  const positions = [];
  for (const { x } of rest) {
    const range = ranges[locate(x)];
    const slot =
      range && range[0] < x
        ? x - range[0] <= range[1] - x
          ? range[0]
          : range[1]
        : x;
    insert(slot);
    positions.push(slot);
  }
  return positions.sort((a, b) => a - b);
}

function alignPedigree(nodes, edges, focus) {
  const byId = new Map(nodes.map((n) => [n.p.id, n]));
  const row = byId.get(focus).y;
  const parents = new Map();
  for (const e of edges)
    if (isParent(e)) {
      if (!parents.has(e.to)) parents.set(e.to, []);
      parents.get(e.to).push(e.from);
    }
  const direct = new Set([focus]);
  for (const id of direct) for (const p of parents.get(id) || []) direct.add(p);
  const top = nodes.reduce((v, n) => Math.min(v, n.y), Infinity);
  for (let y = row - 250; y >= top; y -= 250) {
    const groups = new Map();
    for (const [id, ps] of parents) {
      const c = byId.get(id);
      if (
        c.y !== y + 250 ||
        ps.some((p) => byId.get(p).y !== y) ||
        ps.length > 2
      )
        continue;
      const key = ps.slice().sort().join(":");
      if (!groups.has(key)) groups.set(key, { ps, cs: [] });
      groups.get(key).cs.push(c);
    }
    const chosen = new Set(),
      units = [];
    for (const { ps, cs } of groups.values()) {
      if (!cs.some((c) => direct.has(c.p.id)) || ps.some((p) => chosen.has(p)))
        continue;
      const xs = cs.map((c) => c.x);
      const target = (Math.min(...xs) + Math.max(...xs)) / 2;
      const members = ps.map((p) => byId.get(p)).sort((a, b) => a.x - b.x);
      units.push({ members, target, half: 106 * (ps.length - 1) });
      ps.forEach((p) => chosen.add(p));
    }
    if (!units.length) continue;
    units.sort((a, b) => a.target - b.target);
    let minimum = 0;
    const positions = distribute(
      units,
      (u) => u.target,
      (u) => {
        const left = minimum + u.half;
        minimum = left + u.half + 212;
        return left;
      },
    );
    const occupied = [];
    units.forEach((unit, j) =>
      unit.members.forEach((n, i) => {
        n.x = positions[2 * j] - unit.half + 212 * i;
        occupied.push(n.x);
      }),
    );
    const rest = nodes
      .filter((n) => n.y === y && !chosen.has(n.p.id))
      .sort((a, b) => a.x - b.x);
    const slots = availableSlots(occupied, rest);
    rest.forEach((n, i) => (n.x = slots[i]));
  }
}

// Build the visible family from its descendants upward. Reserve only the
// space occupied at each generation (not a rectangle for a whole branch).
function compactDescendants(id, people, edges, core, spouse) {
  const down = new Set([id]),
    owner = new Map(),
    families = new Map();
  const kidsOf = (p) => [
    ...new Set(
      edges
        .get(p)
        .filter((e) => isParent(e) && e.from === p)
        .map((e) => e.to),
    ),
  ];
  for (const p of down)
    for (const child of kidsOf(p))
      if (!down.has(child)) {
        down.add(child);
        owner.set(child, p);
        if (!families.has(p)) families.set(p, []);
        families.get(p).push(child);
      }
  if (down.size < 2) return;
  const used = new Set(core),
    mate = new Map();
  for (const p of down) {
    const partners = new Set();
    for (const child of families.get(p) || [])
      for (const e of edges.get(child)) {
        if (isParent(e) && e.to === child && e.from !== p) partners.add(e.from);
      }
    if (!partners.size)
      for (const e of edges.get(p))
        if (spouse(e)) partners.add(e.from === p ? e.to : e.from);
    const other = [...partners].find((q) => !used.has(q));
    if (other) {
      mate.set(p, other);
      used.add(other);
    }
  }
  const compareAge = (a, b) => {
    const x = people.get(a).birth || "999999",
      y = people.get(b).birth || "999999";
    return (
      parseInt(x, 10) - parseInt(y, 10) ||
      x.padEnd(10, "9").localeCompare(y.padEnd(10, "9")) ||
      a.localeCompare(b)
    );
  };
  const plans = new Map();
  const step = 212;
  for (const p of [...down].reverse()) {
    const kids = (families.get(p) || []).sort(compareAge);
    const left = [],
      right = [],
      children = [];
    for (const child of kids) {
      const sub = plans.get(child);
      let delta = 0;
      for (let i = 0; i < sub.left.length && i < right.length; i++)
        delta = Math.max(delta, right[i] + step - sub.left[i]);
      children.push({ child, delta });
      for (let i = 0; i < sub.left.length; i++) {
        left[i] = Math.min(left[i] ?? Infinity, delta + sub.left[i]);
        right[i] = Math.max(right[i] ?? -Infinity, delta + sub.right[i]);
      }
    }
    const siblings = families.get(owner.get(p));
    const side = mate.has(p)
      ? siblings?.length > 1 && siblings[0] === p
        ? -step
        : step
      : 0;
    const center = children.length
      ? (children[0].delta + children.at(-1).delta) / 2
      : 0;
    const shift = side / 2 - center;
    for (const c of children) c.delta += shift;
    plans.set(p, {
      children,
      side,
      left: [Math.min(0, side), ...left.map((x) => x + shift)],
      right: [Math.max(0, side), ...right.map((x) => x + shift)],
    });
  }
  const nodes = [],
    add = (p, x, y) => nodes.push({ p: people.get(p), x, y });
  const todo = [{ p: id, x: 0, y: 0 }];
  for (const { p, x, y } of todo) {
    add(p, x, y);
    const { children, side } = plans.get(p);
    if (side) add(mate.get(p), x + side, y);
    for (const { child, delta } of children)
      todo.push({ p: child, x: x + delta, y: y + 250 });
  }
  const upper = [...core].filter((p) => !down.has(p));
  if (upper.length) {
    const set = new Set([id, ...upper]);
    const above = forestLayout(
      {
        people: [...set].map((p) => people.get(p)),
        links: [...set].flatMap((p) =>
          edges.get(p).filter((e) => e.from === p && set.has(e.to)),
        ),
      },
      true,
      true,
    );
    const comp = above.components[0],
      root = comp?.nodes.find((n) => n.p.id === id);
    if (!root || comp.nodes.length !== set.size) return;
    for (const n of comp.nodes)
      if (n !== root) {
        let x = n.x - root.x,
          y = n.y - root.y;
        if (y > 0) return;
        if (!y && x > 0 && mate.has(id)) x += step;
        add(n.p.id, x, y);
      }
  }
  const at = new Map(nodes.map((n) => [n.p.id, n]));
  const links = [...used].flatMap((p) =>
    edges.get(p).filter((e) => e.from === p && used.has(e.to)),
  );
  const rendered = links.filter(
    (e) =>
      !isParent(e) ||
      !owner.has(e.to) ||
      owner.get(e.to) === e.from ||
      mate.get(owner.get(e.to)) === e.from,
  );
  const minY = Math.min(...nodes.map((n) => n.y)),
    maxY = Math.max(...nodes.map((n) => n.y));
  const minX = Math.min(...nodes.map((n) => n.x)),
    maxX = Math.max(...nodes.map((n) => n.x));
  for (const n of nodes) {
    n.x -= (minX + maxX) / 2;
    n.y -= (minY + maxY) / 2;
  }
  const svg = routeOverview(nodes, rendered, id);
  if (!clearDrawing({ nodes, svg })) return;
  const drawn = new Set(rendered);
  const seen = new Set([id]);
  for (const p of seen)
    for (const e of edges.get(p)) {
      if (!drawn.has(e) || (!isParent(e) && !spouse(e) && e.kind !== "sibling"))
        continue;
      const q = e.from === p ? e.to : e.from;
      if (!at.get(p).p.hiddenIds?.includes(q)) seen.add(q);
    }

  // An optional spouse with no visible edge must not become a floating card.
  // Never remove a member of the priority family.
  const visible = new Set(core);
  for (const e of rendered)
    if (!at.get(e.from).p.hiddenIds?.includes(e.to)) {
      visible.add(e.from);
      visible.add(e.to);
    }
  const deferred = links.filter(
    (e) =>
      isParent(e) &&
      (!drawn.has(e) || at.get(e.from).p.hiddenIds?.includes(e.to)),
  );
  return {
    components: [
      {
        nodes: nodes.filter((n) => visible.has(n.p.id)),
        svg,
        w: maxX - minX + 340,
        h: maxY - minY + 245,
        levels: (maxY - minY) / 250 + 1,
      },
    ],
    loose: [],
    reached: seen,
    deferred,
  };
}

function showDeferred(layout) {
  const pending = layout.deferred;
  if (!pending?.length) return;
  const b = document.createElement("button");
  b.id = "relatedFamilies";
  b.textContent =
    pending.length === 1
      ? "Voir le lien complémentaire"
      : "Voir les " + pending.length + " liens complémentaires";
  b.onclick = () => openFamilies(pending);
  $("#caption").append(b);
}
function familyDetail(e) {
  const badge = e.target.closest("[data-family-detail]");
  if (!badge) return false;
  const id = badge.closest("[data-id]").dataset.id;
  const matches = localLayout?.deferred?.filter(
    (l) => l.to === id || l.from === id,
  );
  if (matches?.length) openFamilies(matches);
  return true;
}
function openFamilies(pending) {
  const groups = new Map();
  for (const { to } of pending.filter(isParent)) {
    const ps = [
      ...new Set(
        graph.links
          .filter((e) => isParent(e) && e.to === to)
          .map((e) => e.from),
      ),
    ].sort();
    const key = ps.join(":");
    if (!groups.has(key)) groups.set(key, { ps, children: new Set() });
    groups.get(key).children.add(to);
  }
  const html = [...groups.values()]
    .map(({ ps, children }) => {
      const ids = new Set([...ps, ...children]);
      const people = graph.people.filter((p) => ids.has(p.id));
      const links = graph.links.filter((e) =>
        isParent(e)
          ? ps.includes(e.from) && children.has(e.to)
          : ["spouse", "divorce"].includes(e.kind) &&
            ps.includes(e.from) &&
            ps.includes(e.to),
      );
      return (
        "<h3>" +
        ps.map((id) => esc(people.find((p) => p.id === id).name)).join(" et ") +
        "</h3>" +
        comparisonTree({ people, links }, ps[0], ps[1])
      );
    })
    .join("");
  const others = pending
    .filter((e) => !isParent(e))
    .map((e) => {
      const people = graph.people.filter(
        (p) => p.id === e.from || p.id === e.to,
      );
      return (
        "<h3>Fratrie</h3>" +
        comparisonTree({ people, links: [e] }, e.from, e.to)
      );
    })
    .join("");
  modal(
    "Liens familiaux complémentaires",
    "<p>Ces liens sont présentés séparément pour éviter les croisements dans l’arbre.</p>" +
      html +
      others,
  );
}
