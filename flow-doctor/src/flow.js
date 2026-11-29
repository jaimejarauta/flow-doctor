// Flow analytics: cycle-time distribution, flow efficiency, aging WIP, Monte Carlo forecast.
// Pure + deterministic (seeded PRNG) so it is unit-testable offline.
const DAY = 86400000;
const WAIT = /blocked|wait|hold|backlog|to ?do|pending|review|queue|icebox/i; // ponytail: name heuristic; make configurable if sites use odd names

/** Status intervals [{status,from,to}] rebuilt from the changelog (to = resolution or now). */
export function timeline(issue, now = Date.now()) {
  const ch = (issue.changelog?.histories ?? [])
    .flatMap((h) => (h.items ?? []).filter((i) => i.field === 'status').map((i) => ({ at: Date.parse(h.created), from: i.fromString, to: i.toString })))
    .sort((a, b) => a.at - b.at);
  const end = issue.fields.resolutiondate ? Date.parse(issue.fields.resolutiondate) : now;
  let at = Date.parse(issue.fields.created);
  let cur = ch[0]?.from ?? issue.fields.status?.name;
  const out = [];
  for (const c of ch) { out.push({ status: cur, from: at, to: c.at }); at = c.at; cur = c.to; }
  out.push({ status: cur, from: at, to: Math.max(at, end) });
  return out;
}

/** Work start = first transition out of the initial status (creation time if never moved). */
const startOf = (tl) => (tl.length > 1 ? tl[0].to : tl[0].from);

export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, i)];
}

/** Cycle-time distribution, flow efficiency and per-status time share over resolved issues. */
export function cycleStats(done, now = Date.now()) {
  const cycles = [], share = {};
  let active = 0, total = 0;
  for (const i of done) {
    const tl = timeline(i, now), s = startOf(tl);
    const end = tl[tl.length - 1].to;
    cycles.push(+((end - s) / DAY).toFixed(2));
    for (const t of tl) {
      const d = Math.max(0, t.to - Math.max(t.from, s));
      if (!d) continue;
      share[t.status] = (share[t.status] ?? 0) + d;
      total += d;
      if (!WAIT.test(t.status)) active += d;
    }
  }
  cycles.sort((a, b) => a - b);
  const byStatus = Object.entries(share)
    .map(([status, ms]) => ({ status, days: +(ms / DAY).toFixed(1), pct: total ? Math.round((100 * ms) / total) : 0, waiting: WAIT.test(status) }))
    .sort((a, b) => b.days - a.days);
  return {
    sample: cycles.length,
    cycleDays: { p50: percentile(cycles, 50), p70: percentile(cycles, 70), p85: percentile(cycles, 85), p95: percentile(cycles, 95) },
    flowEfficiencyPct: total ? Math.round((100 * active) / total) : null,
    byStatus,
    bottleneck: byStatus.find((b) => !b.waiting)?.status ?? null,
  };
}

/** Open issues whose age since work start exceeds the historical p50 (watch) / p85 (overdue). */
export function agingWip(open, stats, now = Date.now()) {
  const { p50, p85 } = stats.cycleDays;
  if (p50 == null) return [];
  return open
    .map((i) => { const tl = timeline(i, now); return { key: i.key, summary: i.fields.summary, status: i.fields.status?.name, ageDays: +((now - startOf(tl)) / DAY).toFixed(1) }; })
    .filter((r) => r.ageDays > p50)
    .map((r) => ({ ...r, alert: r.ageDays > p85 ? 'overdue' : 'watch', note: `${r.ageDays}d old vs p50 ${p50}d / p85 ${p85}d` }))
    .sort((a, b) => b.ageDays - a.ageDays);
}

/** Resolved-per-week counts for the last `weeks` weeks (index 0 = most recent). */
export function weeklyThroughput(done, weeks = 12, now = Date.now()) {
  const w = Array(weeks).fill(0);
  for (const i of done) {
    const k = Math.floor((now - Date.parse(i.fields.resolutiondate)) / (7 * DAY));
    if (k >= 0 && k < weeks) w[k]++;
  }
  return w;
}

const mulberry32 = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Monte Carlo: bootstrap weekly throughput until `remaining` items are done. Dates at 50/85/95% confidence. */
export function forecast(weekly, remaining, { trials = 10000, seed = 42, now = Date.now(), maxWeeks = 104 } = {}) {
  const date = (w) => new Date(now + w * 7 * DAY).toISOString().slice(0, 10);
  if (remaining <= 0) return { remaining, trials: 0, weeks: { p50: 0, p85: 0, p95: 0 }, confidence: { p50: date(0), p85: date(0), p95: date(0) } };
  if (!weekly.some((x) => x > 0)) return { remaining, trials: 0, error: 'No resolved issues in the history window: cannot forecast' };
  const rnd = mulberry32(seed), res = [];
  for (let t = 0; t < trials; t++) {
    let left = remaining, w = 0;
    while (left > 0 && w < maxWeeks) { left -= weekly[Math.floor(rnd() * weekly.length)]; w++; }
    res.push(w);
  }
  res.sort((a, b) => a - b);
  const weeks = { p50: percentile(res, 50), p85: percentile(res, 85), p95: percentile(res, 95) };
  return { remaining, trials, weeklyThroughputAvg: +(weekly.reduce((a, b) => a + b, 0) / weekly.length).toFixed(2), weeks, confidence: { p50: date(weeks.p50), p85: date(weeks.p85), p95: date(weeks.p95) }, capped: weeks.p95 >= maxWeeks };
}

/** Everything in one call: stats + aging alerts + forecast of the open backlog. */
export function flowReport(done, open, { now = Date.now(), remaining = open.length } = {}) {
  const stats = cycleStats(done, now);
  return { ...stats, aging: agingWip(open, stats, now).slice(0, 10), forecast: forecast(weeklyThroughput(done, 12, now), remaining, { now }) };
}
