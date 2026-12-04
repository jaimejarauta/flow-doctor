// Tiny deterministic force layout, no libraries. Blockers sit near the centre, the issues waiting on them in rings outward.
// Same input always gives the same picture (no random numbers), so a refresh does not reshuffle the map.

/** Distance from each node to the nearest node it does not wait on (0 = nothing open behind it). Nodes in a loop get one more than the deepest. */
export function levels(nodes, edges) {
  const waits = new Map(nodes.map((n) => [n.key, []])), level = new Map();
  for (const e of edges) waits.get(e.from)?.push(e.to);
  const queue = nodes.filter((n) => !waits.get(n.key).length).map((n) => n.key);
  queue.forEach((k) => level.set(k, 0));
  for (let i = 0; i < queue.length; i++) {
    for (const e of edges) if (e.to === queue[i] && !level.has(e.from)) { level.set(e.from, level.get(queue[i]) + 1); queue.push(e.from); }
  }
  const deepest = Math.max(0, ...level.values());
  for (const n of nodes) if (!level.has(n.key)) level.set(n.key, deepest + 1);
  return level;
}

export const radius = (n) => 7 + 5 * Math.sqrt(n.freed || 0) + (n.state === 'root' ? 3 : 0);

/** Returns Map key -> {x, y} inside a width x height box. */
export function layout(nodes, edges, { width = 900, height = 560, iterations = 320 } = {}) {
  const sorted = [...nodes].sort((a, b) => a.key.localeCompare(b.key));
  const lv = levels(nodes, edges), at = new Map();
  sorted.forEach((n, i) => {
    const a = (2 * Math.PI * i) / sorted.length, r = 40 + 90 * Math.min(lv.get(n.key), 4) + ((i * 37) % 17);
    at.set(n.key, { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0 });
  });
  const size = new Map(nodes.map((n) => [n.key, radius(n)]));
  let step = 1;
  for (let it = 0; it < iterations; it++, step *= 0.985) {
    for (let i = 0; i < sorted.length; i++) {
      const p = at.get(sorted[i].key);
      for (let j = i + 1; j < sorted.length; j++) {
        const q = at.get(sorted[j].key);
        let dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
        if (d2 < 0.01) { dx = 0.1 * (i - j); dy = 0.1; d2 = dx * dx + dy * dy; }
        const d = Math.sqrt(d2), gap = size.get(sorted[i].key) + size.get(sorted[j].key) + 22;
        const f = 2600 / (d2 + 40) + (d < gap ? (gap - d) * 0.6 : 0); // circles never overlap, and their labels keep room
        p.vx += (dx / d) * f; p.vy += (dy / d) * f; q.vx -= (dx / d) * f; q.vy -= (dy / d) * f;
      }
    }
    for (const e of edges) {
      const p = at.get(e.from), q = at.get(e.to);
      if (!p || !q) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = 0.05 * (d - (55 + size.get(e.from) + size.get(e.to)));
      p.vx += (dx / d) * f; p.vy += (dy / d) * f; q.vx -= (dx / d) * f; q.vy -= (dy / d) * f;
    }
    for (const n of sorted) {
      const p = at.get(n.key), d = Math.sqrt(p.x * p.x + p.y * p.y) || 1, want = 30 + 85 * Math.min(lv.get(n.key), 4);
      const pull = 0.05 * (want - d); // keeps the rings: blockers inside, waiting issues outside
      p.vx += (p.x / d) * pull; p.vy += (p.y / d) * pull;
      p.x += Math.max(-20, Math.min(20, p.vx)) * 0.4 * step; p.y += Math.max(-20, Math.min(20, p.vy)) * 0.4 * step;
      p.vx *= 0.5; p.vy *= 0.5;
    }
  }
  // Fit the whole picture in the box, with room for the biggest circle.
  const pad = 36, xs = [...at.values()].map((p) => p.x), ys = [...at.values()].map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((width - 2 * pad) / (x1 - x0 || 1), (height - 2 * pad) / (y1 - y0 || 1), 1.6);
  const out = new Map();
  for (const [key, p] of at) out.set(key, { x: width / 2 + (p.x - (x0 + x1) / 2) * k, y: height / 2 + (p.y - (y0 + y1) / 2) * k });
  return out;
}
