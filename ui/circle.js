// Unroll the same tree drawing by continuously decreasing its curvature.
// At zero curvature the coordinates are those of the original flat layout.
function drawCircle(points, lines, rows, pitch, gap) {
  const tau = 2 * Math.PI;
  const neutral = people.some((p) => p.masked);
  const pending = lines.some((line) => line.includes("data-cousin"));
  const W = canvas.clientWidth,
    H = canvas.clientHeight;
  const radius = Math.min(W * 0.5 - 13, H * 0.5 - 25);
  const n = rows.length;
  const step = radius / (n + 1.65),
    base = step * (n / 2 + 1.08);
  const xs = [...points.values()].map(([x]) => x);
  const span = Math.max(...xs) - Math.min(...xs) + gap;
  const flatRadius = span / tau;
  const colors = ["#c9ddce", "#f4dac2", "#cbdfee", "#e1d3e4", "#d4e5c4"];
  const rings = rows.map((row, i) => {
    const y = (i - (n - 1) / 2) * pitch;
    const ordered = row
      .slice()
      .sort((a, b) => points.get(a)[0] - points.get(b)[0]);
    // Spread sparse generations over their band, preserving the left-to-right order.
    const knots = ordered.map((id, j) => {
      const x = points.get(id)[0];
      return [x, (0.28 * x) / span + 0.72 * ((j + 0.5) / ordered.length - 0.5)];
    });
    return { y, knots: [[-span / 2, -0.5], ...knots, [span / 2, 0.5]] };
  });
  function bearing(ring, x) {
    const knots = ring.knots;
    let lo = 0,
      hi = knots.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (knots[mid][0] < x) lo = mid;
      else hi = mid;
    }
    const [a, u] = knots[lo],
      [b, v] = knots[hi];
    return u + ((x - a) / (b - a)) * (v - u);
  }
  function coordinate(x, y) {
    const j = Math.max(0, Math.min(n - 1, y / pitch + (n - 1) / 2));
    return [x, y, tau * bearing(rings[Math.round(j)], x)];
  }
  const ticks = Array.from({ length: 181 }, (_, i) => (i / 180 - 0.5) * tau);
  canvas.innerHTML =
    '<div class="surface orbit"><svg width="100%" height="100%" aria-hidden="true"><g class="bands">' +
    rings
      .map(
        (_, i) =>
          '<path fill="none" stroke="' + colors[i % colors.length] + '"/>',
      )
      .join("") +
    '</g><g class="tracks">' +
    rings
      .map(
        () =>
          '<path fill="none" stroke="#799787" stroke-width="1" stroke-dasharray="2 5"/>',
      )
      .join("") +
    '</g><g class="wires">' +
    lines.join("") +
    '</g></svg><div class="orbit-center"><strong>' +
    n +
    "</strong>" +
    (neutral ? "niveaux" : "générations") +
    "</div></div>" +
    '<div class="orbit-caption">' +
    (neutral
      ? "Anneaux par distance pour les liens masqués"
      : pending
        ? "Pointillés ocre · parenté à préciser"
        : "Du centre vers le bord · des ancêtres aux descendants") +
    "</div>" +
    '<button class="circle-toggle">Déplier</button><div class="zoom"><button aria-label="Dézoomer">' +
    icon("minus") +
    '</button><span></span><button aria-label="Zoomer">' +
    icon("plus") +
    '</button><button aria-label="Recentrer">' +
    icon("focus") +
    "</button></div>";
  const surface = $(".orbit"),
    caption = $(".orbit-caption"),
    hub = $(".orbit-center");
  const bands = [...surface.querySelectorAll(".bands path")],
    tracks = [...surface.querySelectorAll(".tracks path")];
  const paths = [...surface.querySelectorAll(".wires path[stroke]")].map(
    (el) => {
      const tokens = el.getAttribute("d").match(/[MLHV]|-?[\d.]+/g);

      // A horizontal segment follows a ring. Vertical segments stay on a
      // single radius. A split between rings gets its own arc at the elbow.
      const coords = [];
      let x = 0,
        y = 0,
        last;
      function arc(to) {
        const [u, v, a] = last;
        const count = Math.max(
          1,
          Math.ceil(Math.abs(to[2] - a) * 55),
          Math.ceil(Math.abs(to[0] - u) / 10),
        );
        for (let i = 1; i <= count; i++)
          coords.push([
            "L",
            [u + ((to[0] - u) * i) / count, v, a + ((to[2] - a) * i) / count],
          ]);
        last = to;
      }
      for (let i = 0; i < tokens.length;) {
        const cmd = tokens[i++],
          u = x,
          v = y;
        if (cmd !== "V") x = Number(tokens[i++]);
        if (cmd !== "H") y = Number(tokens[i++]);
        const end = coordinate(x, y);
        if (cmd === "M") {
          if (last && last[1] === y) arc(end);
          else {
            coords.push(["M", end]);
            last = end;
          }
        } else if (cmd === "H") arc(end);
        else if (cmd === "V") {
          const childEnd = Math.abs(y - rings[0].y) % pitch === 0;
          const angle = childEnd ? end[2] : last[2];
          if (angle !== last[2]) arc([u, v, angle]);
          last = [x, y, angle];
          coords.push(["L", last]);
        } else {
          coords.push(["L", end]);
          last = end;
        }
      }
      return { el, coords };
    },
  );
  const glyphs = [...surface.querySelectorAll(".wires g[transform]")].map(
    (el) => ({
      el,
      at: coordinate(
        ...el
          .getAttribute("transform")
          .match(/-?[\d.]+/g)
          .map(Number),
      ),
    }),
  );
  const nodes = [...points].map(([id, [x, y]]) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "orbit-person";
    el.dataset.id = id;
    el.title = nameOf(id);
    el.setAttribute("aria-label", nameOf(id));
    el.innerHTML =
      "<strong>" +
      label(id) +
      "</strong><small>" +
      esc(lifespan(id)) +
      "</small>";
    if (people[id].masked) {
      el.classList.add("locked");
      el.innerHTML = icon("lock", 22);
    }
    surface.append(el);
    return { id, el, at: coordinate(x, y) };
  });
  let progress = 0,
    target = 0,
    frame = 0,
    dx = 0,
    dy = 0;
  let anchor = nodes.find((p) => p.id === focus);
  const toggle = $(".circle-toggle"),
    percent = $(".zoom span");
  function paint() {
    const t = Math.min(1, progress),
      k = 1 - t,
      scale = 1 + Math.max(0, progress - 1) * 1.6;
    const r = base * k + flatRadius * t,
      vertical = step * k + 155 * t;
    function xy(angle, y) {
      const radial = (y * vertical) / pitch;
      if (k < 0.00001) return [angle * r, radial];
      const a = angle * k;
      return [
        Math.sin(a) * (r / k + radial),
        base * k + ((Math.cos(a) - 1) * r) / k + Math.cos(a) * radial,
      ];
    }
    const raw = ([x, y, a]) => xy(k * a + (t * x) / flatRadius, y);
    const [ax, ay] = raw(anchor.at);
    const ox = W / 2 + dx - ax * t * scale,
      oy = H / 2 + dy - ay * t * scale;
    const move = ([x, y]) => [ox + x * scale, oy + y * scale];
    const project = (p) => move(raw(p));
    const pair = ([x, y]) => x.toFixed(2) + " " + y.toFixed(2);
    rings.forEach(({ y }, i) => {
      const d = "M" + ticks.map((a) => pair(move(xy(a, y)))).join("L");
      for (const el of [bands[i], tracks[i]]) el.setAttribute("d", d);
      bands[i].setAttribute("stroke-width", vertical * 0.88 * scale);
    });
    for (const { el, coords } of paths)
      el.setAttribute(
        "d",
        coords.map(([cmd, p]) => cmd + pair(project(p))).join(""),
      );
    for (const { el, at } of glyphs)
      el.setAttribute(
        "transform",
        "translate(" + pair(project(at)) + ") scale(" + (0.49 + 0.44 * t) + ")",
      );
    for (const node of nodes) {
      const { id, el, at } = node;
      const [x, y] = (node.screen = project(at));
      const turn = (k * at[2] + (t * at[0]) / flatRadius) * k;
      let deg = (-turn * 180) / Math.PI;
      if (deg > 90) deg -= 180;
      if (deg < -90) deg += 180;
      const level = Math.round(at[1] / pitch + (n - 1) / 2);
      const width = Math.min(
        Math.min(104, step * 1.65),
        (((level + 1.58) * step * tau) / rows[level].length) * 0.78,
      );
      const compact = Math.max(16, Math.min(step * 0.62, width * 0.56));
      el.style.width = width * k + 164 * t + "px";
      el.style.height = compact * k + 73 * t + "px";
      el.style.fontSize =
        Math.min(12, compact * 0.32, width * 0.15) * k + 15 * t + "px";
      el.style.transform =
        "translate(" +
        x +
        "px," +
        y +
        "px) translate(-50%,-50%) rotate(" +
        deg +
        "deg)";
      el.classList.toggle("selected", id === focus);
      el.setAttribute("aria-pressed", String(id === focus));
    }
    surface.classList.toggle("unfolded", t > 0.76);
    surface.dataset.shape = t === 1 ? "flat" : t === 0 ? "circle" : "arc";
    hub.style.opacity = Math.max(0, 1 - 6 * t);
    hub.style.fontSize = Math.min(12, step * 0.24) + "px";
    percent.textContent = Math.round(100 + progress * 300) + " %";
    toggle.textContent = t > 0.5 ? "Replier" : "Déplier";
    caption.hidden = t > 0.1;
  }
  function animate() {
    if (!surface.isConnected) return;
    progress += 0.18 * (target - progress);
    if (
      Math.abs(target - progress) < 0.002 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      progress = target;
    paint();
    frame = progress === target ? 0 : requestAnimationFrame(animate);
  }
  function zoom(to) {
    target = Math.min(2, Math.max(0, to));
    if (!target) dx = dy = 0;
    if (!frame) frame = requestAnimationFrame(animate);
  }
  const [minus, plus, reset] = canvas.querySelectorAll(".zoom button");
  minus.onclick = () => zoom(target - 0.25);
  plus.onclick = () => zoom(target + 0.25);
  reset.onclick = () => {
    dx = dy = 0;
    zoom(0);
  };
  toggle.onclick = () => {
    dx = dy = 0;
    zoom(target > 0.5 ? 0 : 1);
  };
  canvas.selectCircle = (id, center) => {
    const next = nodes.find((p) => p.id === id);
    if (!center && next !== anchor && progress >= 1) {
      dx += next.screen[0] - anchor.screen[0];
      dy += next.screen[1] - anchor.screen[1];
    } else dx = dy = 0;
    anchor = next;
    paint();
  };
  surface.onwheel = (e) => {
    e.preventDefault();
    if (progress === 0 && e.deltaY < 0) {
      const rect = surface.getBoundingClientRect();
      const dist = (p) =>
        Math.hypot(
          e.clientX - rect.left - p.screen[0],
          e.clientY - rect.top - p.screen[1],
        );
      anchor = nodes.reduce((a, b) => (dist(a) < dist(b) ? a : b));
    }
    zoom(
      target - Math.sign(e.deltaY) * Math.min(0.22, Math.abs(e.deltaY) / 480),
    );
  };
  const touch = new Map();
  const distance = () => {
    const [a, b] = [...touch.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  surface.onpointerdown = (e) => {
    if (e.target.closest("button") && e.pointerType !== "touch") return;
    touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!e.target.closest("button")) surface.setPointerCapture(e.pointerId);
  };
  surface.onpointermove = (e) => {
    const prev = touch.get(e.pointerId);
    if (!prev) return;
    const old = touch.size === 2 ? distance() : 0;
    touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (old) zoom(target + (distance() - old) / 170);
    else {
      dx += e.clientX - prev.x;
      dy += e.clientY - prev.y;
      paint();
    }
  };
  surface.onpointercancel = surface.onpointerup = (e) =>
    touch.delete(e.pointerId);
  paint();
}
