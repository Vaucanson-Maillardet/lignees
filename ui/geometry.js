// Geometry shared by the standalone private reader and public atlas.
function familyGeometry({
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
  anchorFamily = false,
  positionsOnly = false,
}) {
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
    if (data.publicAtlas) {
      // Process filiation before marriage. A spouse can be one generation
      // removed from the other spouse in an intermarried family.
      const groups = people.map(({ id }) => new Set([id]));
      const sharedParents = people.flatMap(({ id }) => {
        const ps = family(id)
          .filter((e) => parentLink(e) && e.to === id)
          .map((e) => e.from);
        return ps.slice(1).map((to) => ({ from: ps[0], to, kind: "coParent" }));
      });
      for (const edge of [
        ...sharedParents,
        ...[...links].sort(
          (a, b) => Number(parentLink(b)) - Number(parentLink(a)),
        ),
      ]) {
        const { from, to } = edge,
          left = groups[from],
          right = groups[to];
        if (left === right) continue;
        const shift =
          depth.get(from) + (parentLink(edge) ? 1 : 0) - depth.get(to);
        // Only relative depths matter. Move the smaller set at each union.
        const small = right.size <= left.size ? right : left;
        const large = small === right ? left : right;
        const delta = small === right ? shift : -shift;
        for (const id of small) {
          if (delta) depth.set(id, depth.get(id) + delta);
          groups[id] = large;
          large.add(id);
        }
      }
      for (let i = 0; i < people.length; i++) {
        let changed = false;
        for (const l of links)
          if (parentLink(l) && depth.get(l.to) <= depth.get(l.from)) {
            depth.set(l.to, depth.get(l.from) + 1);
            changed = true;
          }
        if (!changed) break;
      }
      if (anchorFamily) {
        // The closest documented path to the focus owns the row when
        // a remote ancestor is reachable through several generations.
        const ranked = new Map([[focus, 0]]);
        for (const [id, level] of ranked) {
          for (const e of family(id)) {
            if (!parentLink(e) || e.to !== id || ranked.has(e.from)) continue;
            ranked.set(e.from, level - 1);
          }
        }
        const descendants = new Set([focus]);
        for (const id of descendants)
          for (const child of children(id)) {
            if (ranked.has(child)) continue;
            descendants.add(child);
            ranked.set(child, ranked.get(id) + 1);
          }
        for (const [id, level] of ranked) {
          for (const e of family(id)) {
            const next = other(e, id);
            if (!ranked.has(next))
              ranked.set(
                next,
                level + (parentLink(e) ? (e.from === id ? 1 : -1) : 0),
              );
          }
        }
        for (const [id, level] of ranked) depth.set(id, level);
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
              for (const link of family(id).filter(
                (e) => e.kind === "spouse",
              )) {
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
        return [...new Set(row)];
      });
  }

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
  if (wide || tab === "circle") {
    rows.length = 0;
    for (const row of completeRows(children)) rows.push(row);
  }
  // A deferred spouse must never disappear, even in a pedigree with intermarriage.
  if (wide || tab === "circle") {
    const included = new Set(rows.flat());
    for (const { id } of people)
      if (!included.has(id)) {
        const partner = family(id)
          .map((l) => other(l, id))
          .find((k) => included.has(k));
        (rows.find((row) => row.includes(partner)) || rows[0]).push(id);
        included.add(id);
      }
  }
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
  const longest = rows.reduce((m, r) => Math.max(m, r.length), 0);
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
  const rowKin = new Map();
  if (data.publicAtlas) {
    // Restore the birth order after moving couples. A spouse who has
    // no siblings on this row travels with their partner.
    for (const row of rows) {
      const members = new Set(row);
      const peers = new Map(row.map((id) => [id, new Set([id])]));
      for (const id of row) {
        const kin = parents(id)
          .flatMap(children)
          .concat(
            family(id)
              .filter((e) => ["sibling", "twin"].includes(e.kind))
              .map((e) => other(e, id)),
          );
        for (const v of kin)
          if (members.has(v) && peers.get(id) !== peers.get(v)) {
            const cluster = peers.get(id);
            for (const j of peers.get(v)) {
              cluster.add(j);
              peers.set(j, cluster);
            }
          }
      }
      rowKin.set(row, peers);
      const taken = new Set();
      for (const cluster of new Set(peers.values())) {
        if (cluster.size < 2) continue;
        const ordered = [...cluster].sort(byAge),
          unit = [];
        for (const id of ordered) {
          const mates = unique(
            family(id)
              .filter((e) => ["spouse", "divorce"].includes(e.kind))
              .map((e) => other(e, id)),
          ).filter(
            (i) => members.has(i) && peers.get(i).size === 1 && !taken.has(i),
          );
          for (const mate of mates) taken.add(mate);
          if (id === ordered[0]) unit.push(...mates, id);
          else unit.push(id, ...mates);
        }
        const slots = unit.map(position).sort((a, b) => a - b);
        unit.forEach((v, i) => (points.get(v)[0] = slots[i]));
      }
    }
  }
  if (data.publicAtlas) {
    // Couples form movable units. Sibling age is a hard ordering constraint.
    const allUnits = [],
      unitOf = new Map(),
      layers = [],
      sibships = [],
      childSets = new Map();
    const pairKey = (list) =>
      unique(list)
        .sort((a, b) => a - b)
        .join(",");
    for (const id of points.keys()) {
      const ps = parents(id).filter(
        (p) => points.get(p)[1] === points.get(id)[1] - pitch,
      );
      if (!ps.length) continue;
      const k = pairKey(ps);
      if (!childSets.has(k)) childSets.set(k, { ps: unique(ps), kids: [] });
      childSets.get(k).kids.push(id);
    }
    // Keep insertion order within each row so equal weights retain their order.
    const candidatesByY = new Map();
    const heightOf = (id) => points.get(id)[1];
    function candidate(pair, weight) {
      const y = heightOf(pair[0]);
      if (!candidatesByY.has(y)) candidatesByY.set(y, []);
      candidatesByY.get(y).push({ pair, weight });
    }
    for (const { ps, kids } of childSets.values())
      if (ps.length === 2) candidate(ps, 100 + kids.length);
    for (const e of links)
      if (
        ["spouse", "divorce"].includes(e.kind) &&
        heightOf(e.from) === heightOf(e.to)
      )
        candidate([e.from, e.to], 1);
    for (const row of rows) {
      if (!row.length) continue;
      const candidates = candidatesByY.get(heightOf(row[0])) || [];
      const kin = rowKin.get(row);
      const units = [];
      function unit(ids) {
        const u = {
          ids,
          prev: new Set(),
          next: new Set(),
          x: middle(ids),
          half: ((ids.length - 1) * gap) / 2,
        };
        units.push(u);
        allUnits.push(u);
        for (const id of ids) unitOf.set(id, u);
      }
      for (const { pair } of candidates.sort((a, b) => b.weight - a.weight)) {
        if (
          pair.some((id) => unitOf.has(id)) ||
          kin.get(pair[0]) === kin.get(pair[1])
        )
          continue;
        const score = (id) => {
          const sib = [...kin.get(id)].sort(byAge);
          if (sib.length === 1) return 0;
          return sib[0] === id ? 1 : sib.at(-1) === id ? -1 : 0;
        };
        unit(
          pair
            .slice()
            .sort((a, b) => score(a) - score(b) || position(a) - position(b)),
        );
      }
      for (const id of row) if (!unitOf.has(id)) unit([id]);
      for (const cluster of new Set(kin.values())) {
        const list = [...cluster].sort(byAge);
        if (list.length < 2) continue;
        sibships.push(list);
        for (let i = 1; i < list.length; i++) {
          const a = unitOf.get(list[i - 1]),
            b = unitOf.get(list[i]);
          a.next.add(b);
          b.prev.add(a);
        }
      }
      layers.push(units);
    }
    const offset = (id) => {
      const u = unitOf.get(id);
      return u.ids.indexOf(id) * gap - u.half;
    };
    const x = (id) => unitOf.get(id).x + offset(id);
    const midpoint = (list) =>
      (Math.min(...list.map(x)) + Math.max(...list.map(x))) / 2;
    const groups = [...childSets.values()];
    function compact(units) {
      let end = 0;
      for (const u of units) {
        u.x = end + u.half;
        end += gap + 2 * u.half;
      }
      for (const u of units) u.x -= (end - gap) / 2;
    }
    for (const units of layers) {
      units.sort((a, b) => a.x - b.x);
      compact(units);
    }
    function ideal(kids) {
      const ids = kids.slice().sort(byAge);
      const targets = new Map();
      let end = 0;
      for (const id of ids) {
        const u = unitOf.get(id);
        if (targets.has(u)) continue;
        targets.set(u, end + u.half);
        end += gap + 2 * u.half;
      }
      const xs = ids.map((id) => targets.get(unitOf.get(id)) + offset(id));
      const center = (Math.min(...xs) + Math.max(...xs)) / 2;
      return ids.map((id) => [
        unitOf.get(id),
        targets.get(unitOf.get(id)) - center,
      ]);
    }
    for (const g of groups) {
      g.slots = ideal(g.kids);
      g.kidsUnits = new Set(g.kids.map((i) => unitOf.get(i)));
      g.parentUnits = new Set(g.ps.map((i) => unitOf.get(i)));
      g.amount = g.kids.every(
        (k) => !children(k).length && unitOf.get(k).ids.length === 1,
      )
        ? 1
        : 0.5;
    }
    const byParents = new Map(),
      byKids = new Map();
    for (const g of groups) {
      for (const [index, ids] of [
        [byParents, g.ps],
        [byKids, g.kids],
      ]) {
        const y = heightOf(ids[0]);
        if (!index.has(y)) index.set(y, []);
        index.get(y).push(g);
      }
    }
    // Alternate downward and upward sweeps. Move only the family involved.
    for (let pass = 0; pass < 4; pass++) {
      const downward = pass % 2 === 1;
      for (const units of downward ? layers : layers.slice().reverse()) {
        if (!units.length) continue;
        const layer =
          (downward ? byKids : byParents).get(heightOf(units[0].ids[0])) || [];
        const targets = new Map();
        for (const { ps, kids, slots } of layer) {
          if (downward) {
            const center = midpoint(ps);
            for (const [u, delta] of slots) {
              if (!targets.has(u)) targets.set(u, []);
              targets.get(u).push(center + delta);
            }
            continue;
          }
          const from = downward ? ps : kids,
            to = downward ? kids : ps;
          const delta = midpoint(from) - midpoint(to);
          for (const id of to) {
            const u = unitOf.get(id);
            if (!targets.has(u)) targets.set(u, []);
            targets.get(u).push(u.x + delta);
          }
        }
        for (const u of units)
          u.target = targets.has(u)
            ? targets.get(u).reduce((a, b) => a + b, 0) / targets.get(u).length
            : u.x;
        const target = (u) => u.target;
        // Preserve the stable order of ties while unlocking siblings only
        // after their elders. Each constraint is visited once per sweep.
        const order = [],
          available = [];
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          u.index = i;
          u.pending = u.prev.size;
          if (!u.pending) available.push(u);
        }
        const compare = (a, b) => target(b) - target(a) || b.index - a.index;
        available.sort(compare);
        while (available.length) {
          const u = available.pop();
          order.push(u);
          for (const v of u.next) {
            if (--v.pending) continue;
            let lo = 0,
              hi = available.length;
            while (lo < hi) {
              const mid = (lo + hi) >>> 1;
              if (compare(available[mid], v) < 0) lo = mid + 1;
              else hi = mid;
            }
            available.splice(lo, 0, v);
          }
        }
        if (order.length !== units.length) continue;
        for (let i = 0; i < order.length; i++) units[i] = order[i];
        let right = -Infinity;
        for (const u of order) {
          u.x = Math.max(target(u), right + gap + u.half);
          right = u.x + u.half;
        }
        for (let i = order.length - 1; i >= 0; i--) {
          const u = order[i];
          const right = order[i + 1],
            left = order[i - 1];
          u.x = Math.min(
            right ? right.x - right.half - gap - u.half : Infinity,
            Math.max(
              left ? left.x + left.half + gap + u.half : -Infinity,
              target(u),
            ),
          );
        }
      }
    }
    // Project each parent/child midpoint independently, resolving collisions
    // locally. Do not shift a generation to center a single selected family.
    for (let pass = 0; pass < 8; pass++) {
      for (const { ps, kids, kidsUnits, parentUnits, amount } of groups) {
        const delta = midpoint(ps) - midpoint(kids);
        for (const u of kidsUnits) u.x += delta * amount;
        for (const u of parentUnits) u.x -= delta * (1 - amount);
      }
      for (const units of layers) {
        const ordered = units.slice().sort((a, b) => a.x - b.x);
        for (let i = 0; i < ordered.length; i++) ordered[i].index = i;
        if (ordered.every((u, i) => [...u.prev].every((v) => v.index < i)))
          for (let i = 0; i < ordered.length; i++) units[i] = ordered[i];
        for (let i = 1; i < units.length; i++) {
          const a = units[i - 1],
            b = units[i];
          if (b.x - a.x > gap * 2 + a.half + b.half && pass < 6)
            b.x = a.x + gap * 2 + a.half + b.half;
        }
        for (let i = 1; i < units.length; i++) {
          const a = units[i - 1],
            b = units[i];
          b.x = Math.max(b.x, a.x + a.half + gap + b.half);
        }
      }
    }
    // Solve midpoint equalities and minimum spacing together. Couples move
    // as one unit. Their spouses do not count as children in the midpoint.
    const constraints = [];
    for (const { ps, kids } of groups) {
      if (
        data.overview &&
        (Math.abs(midpoint(ps) - midpoint(kids)) > gap * 3 ||
          ps.some((i) => unitOf.get(i) !== unitOf.get(ps[0])))
      )
        continue;
      const coefficients = new Map();
      let constant = 0;
      for (const [ids, sign] of [
        [ps, 1],
        [kids, -1],
      ]) {
        const sorted = ids.slice().sort((a, b) => x(a) - x(b));
        for (const v of [sorted[0], sorted.at(-1)]) {
          const u = unitOf.get(v);
          coefficients.set(u, (coefficients.get(u) || 0) + sign);
          constant += sign * offset(v);
        }
      }
      const terms = [...coefficients];
      const weight = terms.reduce((s, [u, a]) => s + a * a, 0);
      if (weight) constraints.push({ terms, weight, constant });
    }
    for (let i = 0; i < (data.overview ? 32 : 100); i++) {
      let error = 0;
      for (const { terms, weight, constant } of constraints) {
        let diff = constant;
        for (const [unit, a] of terms) diff += a * unit.x;
        error = Math.max(error, Math.abs(diff));
        for (const [unit, a] of terms) unit.x -= (a * diff) / weight;
      }
      for (const units of layers) {
        // Isotonic regression projects an entire row without propagating
        // the accumulated displacement to every card on its right.
        let min = 0;
        const blocks = [];
        for (const u of units) {
          min += u.half;
          const block = { sum: u.x - min, num: 1 };
          u.min = min;
          while (
            blocks.length &&
            blocks.at(-1).sum / blocks.at(-1).num > block.sum / block.num
          ) {
            const prev = blocks.pop();
            block.sum += prev.sum;
            block.num += prev.num;
          }
          blocks.push(block);
          min += u.half + gap;
        }
        let j = 0;
        for (const { num, sum } of blocks)
          for (let k = 0; k < num; k++) {
            const u = units[j++];
            const next = u.min + sum / num;
            error = Math.max(error, Math.abs(next - u.x));
            u.x = next;
          }
      }
      if (error < 0.02) break;
    }
    for (const u of allUnits)
      for (const id of u.ids) points.get(id)[0] = Math.round(x(id) * 4) / 4;
    if (anchorFamily) {
      // Cards indexed by row and by slots of one gap: a neighbour closer
      // than the gap is always in the same slot or an adjacent one.
      const byHeight = new Map();
      const slotOf = (id) => Math.floor(position(id) / gap);
      const slots = (id) => {
        const y = points.get(id)[1];
        if (!byHeight.has(y)) byHeight.set(y, new Map());
        return byHeight.get(y);
      };
      const enter = (id) => {
        const row = slots(id),
          k = slotOf(id);
        if (row.has(k)) row.get(k).add(id);
        else row.set(k, new Set([id]));
      };
      const leave = (id) => slots(id).get(slotOf(id)).delete(id);
      for (const id of points.keys()) enter(id);
      for (const { ps, kids } of groups
        .slice()
        .sort(
          (a, b) =>
            Number(b.kids.includes(focus)) - Number(a.kids.includes(focus)),
        )) {
        const delta = middle(ps) - middle(kids);
        if (!delta) continue;
        for (const [ids, move] of [
          [kids, delta],
          [ps, -delta],
        ]) {
          const moving = new Set(ids.flatMap((i) => unitOf.get(i).ids));
          const movable = [...moving].every((id) => {
            const row = slots(id),
              target = position(id) + move,
              k = Math.floor(target / gap);
            for (let i = k - 1; i <= k + 1; i++)
              for (const j of row.get(i) || [])
                if (!moving.has(j) && Math.abs(target - position(j)) < gap)
                  return false;
            return true;
          });
          if (movable) {
            for (const id of moving) leave(id);
            for (const id of moving) points.get(id)[0] += move;
            for (const id of moving) enter(id);
            break;
          }
        }
      }
    }
    for (const list of sibships) {
      const slots = list.map(position).sort((a, b) => a - b);
      list.forEach((v, i) => (points.get(v)[0] = slots[i]));
    }
    if (anchorFamily) {
      // Anchor from the youngest row upwards, moving each couple together.
      for (const row of layers
        .filter((row) => row.length)
        .sort(
          (a, b) => points.get(b[0].ids[0])[1] - points.get(a[0].ids[0])[1],
        )) {
        const targets = new Map();
        for (const { ps, kids } of byParents.get(heightOf(row[0].ids[0])) ||
          []) {
          const u = unitOf.get(ps[0]);
          if (ps.some((i) => unitOf.get(i) !== u)) continue;
          const rank = kids.includes(focus) ? 3 : kids.length === 1 ? 2 : 1;
          if ((targets.get(u)?.rank || 0) < rank)
            targets.set(u, { rank, dx: middle(kids) - middle(ps) });
        }
        const ordered = row
          .slice()
          .sort((a, b) => middle(a.ids) - middle(b.ids));
        const shift = (u, dx) => {
          for (const i of u.ids) points.get(i)[0] += dx;
        };
        for (const [u, { dx }] of [...targets].sort(
          (a, b) => a[1].rank - b[1].rank,
        )) {
          if (!dx || Math.abs(dx) > gap) continue;
          shift(u, dx);
          const dir = Math.sign(dx);
          for (let j = ordered.indexOf(u) + dir; ordered[j]; j += dir) {
            const v = ordered[j],
              prev = ordered[j - dir];
            const overlap =
              prev.half +
              v.half +
              gap -
              dir * (middle(v.ids) - middle(prev.ids));
            if (overlap <= 0.5) break;
            shift(v, dir * overlap);
          }
        }
      }
    }
  }
  // Worker stacks are smaller than the main thread. Avoid an argument per card.
  let left = Infinity,
    right = -Infinity;
  for (const [x] of points.values()) {
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  for (const p of points.values()) p[0] -= (left + right) / 2;
  if (positionsOnly) return { points, rows, left, right };
  const lines = [];
  // L’atlas public peut imposer sa couleur de trait ; le lecteur local garde la sienne.
  const path = (
    d,
    dashed = false,
    color = globalThis.kinLineColor || "#a58d95",
  ) =>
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

  return { points, lines, rows, pitch, gap, left, right, cousinHints, down };
}
