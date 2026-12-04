import { historyComplete } from './core.js';
// Flow analytics: cycle-time distribution, flow efficiency, aging WIP, Monte Carlo forecast.
// Pure + deterministic (seeded PRNG) so it is unit-testable offline.
const DAY = 86400000;
const WAIT = /blocked|wait|hold|backlog|to ?do|pending|review|queue|icebox/i; // name heuristic, no per-site config yet
const BACKLOG = /backlog|to ?do|open|icebox|new|selected|ready|triage/i; // statuses before work starts

/** Completion time of a finished issue: the last transition into its (done) status category, so a reopened-and-redone issue uses its latest completion. Falls back to Resolution date. */
export const completedAt = (i) => {
  const t = Date.parse(i.fields.statuscategorychangedate ?? i.fields.resolutiondate);
  return Number.isNaN(t) ? null : t;
};

/** Status intervals [{status,from,to}] from the changelog. Ends at completion (finished) or now; later transitions are ignored. */
export function timeline(issue, now = Date.now()) {
  const done = issue.fields.status?.statusCategory?.key === 'done';
  const end = (done && completedAt(issue)) || now;
  const ch = (issue.changelog?.histories ?? [])
    .flatMap((h) => (h.items ?? []).filter((i) => i.field === 'status').map((i) => ({ at: Date.parse(h.created), from: i.fromString, to: i.toString })))
    .filter((c) => c.at <= end)
    .sort((a, b) => a.at - b.at);
  let at = Date.parse(issue.fields.created);
  let cur = ch[0]?.from ?? issue.fields.status?.name;
  const out = [];
  for (const c of ch) { out.push({ status: cur, from: at, to: c.at }); at = c.at; cur = c.to; }
  out.push({ status: cur, from: at, to: Math.max(at, end) });
  return out;
}

/** Work start = entry into the first non-backlog status (creation if born in one). null = unknown (still in backlog, never worked, truncated history). */
function startOf(issue, tl) {
  if (!historyComplete(issue) || issue.fields.status?.statusCategory?.key === 'new') return null;
  const s = tl.find((t) => !BACKLOG.test(t.status))?.from;
  const end = tl[tl.length - 1].to;
  const done = issue.fields.status?.statusCategory?.key === 'done';
  return s == null || (done && s >= end) ? null : s;
}

export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, i)];
}

/** Cycle-time distribution, flow efficiency and per-status time share over resolved issues. */
export function cycleStats(done, now = Date.now()) {
  const cycles = [], share = {};
  let active = 0, total = 0;
  let excluded = 0, noCompletion = 0;
  for (const i of done) {
    // A Done issue with no completion timestamp would be timed up to "now": leave it out rather than invent a cycle.
    if (i.fields.status?.statusCategory?.key === 'done' && completedAt(i) == null) { noCompletion++; continue; }
    const tl = timeline(i, now), s = startOf(i, tl);
    if (s == null) { excluded++; continue; }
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
    excludedUnknownStart: excluded,
    excludedNoCompletion: noCompletion,
    cycleDays: { p50: percentile(cycles, 50), p70: percentile(cycles, 70), p85: percentile(cycles, 85), p95: percentile(cycles, 95) },
    flowEfficiencyPct: total ? Math.round((100 * active) / total) : null,
    byStatus,
    bottleneck: byStatus[0]?.status ?? null, // waiting statuses (Blocked, In Review) can be the bottleneck
  };
}

/** Open issues whose age since work start exceeds the historical p50 (watch) / p85 (overdue). */
export function agingWip(open, stats, now = Date.now()) {
  const { p50, p85 } = stats.cycleDays;
  if (p50 == null) return [];
  return open
    .map((i) => { const s = startOf(i, timeline(i, now)); return { key: i.key, summary: i.fields.summary, status: i.fields.status?.name, ageDays: s == null ? null : +((now - s) / DAY).toFixed(1) }; })
    .filter((r) => r.ageDays != null)
    .filter((r) => r.ageDays > p50)
    .map((r) => ({ ...r, alert: r.ageDays > p85 ? 'overdue' : 'watch', note: `${r.ageDays}d old vs p50 ${p50}d / p85 ${p85}d` }))
    .sort((a, b) => b.ageDays - a.ageDays);
}

/** Resolved-per-week counts for the last `weeks` weeks (index 0 = most recent). */
export function weeklyThroughput(done, weeks = 12, now = Date.now()) {
  const w = Array(weeks).fill(0);
  for (const i of done) {
    const c = completedAt(i);
    const k = c == null ? -1 : Math.floor((now - c) / (7 * DAY));
    if (k >= 0 && k < weeks) w[k]++;
  }
  return w;
}

const mulberry32 = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Monte Carlo: bootstrap weekly throughput until `remaining` items are done. Trials not finished within maxWeeks are "beyond horizon" (null date), never a fake date. */
export function forecast(weekly, remaining, { trials = 10000, seed = 42, now = Date.now(), maxWeeks = 104 } = {}) {
  const date = (w) => (w == null ? null : new Date(now + w * 7 * DAY).toISOString().slice(0, 10)); // UTC calendar date
  if (remaining <= 0) return { remaining, trials: 0, dateBasis: 'UTC', weeks: { p50: 0, p85: 0, p95: 0 }, confidence: { p50: date(0), p85: date(0), p95: date(0) }, horizonWeeks: maxWeeks };
  if (!weekly.length) return { remaining, trials: 0, error: 'History read covers less than one full week: cannot forecast' };
  if (!weekly.some((x) => x > 0)) return { remaining, trials: 0, error: 'No completed issues in the history window: cannot forecast' };
  const rnd = mulberry32(seed), res = [];
  for (let t = 0; t < trials; t++) {
    let left = remaining, w = 0;
    while (left > 0 && w < maxWeeks) { left -= weekly[Math.floor(rnd() * weekly.length)]; w++; }
    res.push(left > 0 ? Infinity : w);
  }
  res.sort((a, b) => a - b);
  const pw = (p) => { const v = percentile(res, p); return Number.isFinite(v) ? v : null; };
  const weeks = { p50: pw(50), p85: pw(85), p95: pw(95) };
  const unfinished = res.filter((x) => x === Infinity).length;
  return { remaining, trials, dateBasis: 'UTC', weeklyThroughputAvg: +(weekly.reduce((a, b) => a + b, 0) / weekly.length).toFixed(2), weeks, confidence: { p50: date(weeks.p50), p85: date(weeks.p85), p95: date(weeks.p95) }, horizonWeeks: maxWeeks, beyondHorizonPct: Math.round((100 * unfinished) / trials), capped: weeks.p95 == null };
}

/** History window in weeks: 12, or only the span actually fetched when the fetch was cut off (newest-first). */
export function throughputWeeks(done, truncated, now = Date.now()) {
  const cs = done.map(completedAt).filter((c) => c != null);
  return truncated && cs.length ? Math.min(12, Math.floor((now - Math.min(...cs)) / (7 * DAY))) /* complete weeks only; the cutoff week is dropped */ : 12;
}

/**
 * Everything in one call: stats + aging alerts + forecast of the open backlog.
 * doneTruncated: history fetch hit the page budget, so only the newest weeks are trusted;
 * openTruncated: backlog size is a lower bound, so the default forecast is withheld.
 */
export function flowReport(done, open, { now = Date.now(), remaining = open.length, doneTruncated = false, openTruncated = false } = {}) {
  const stats = cycleStats(done, now);
  const weeks = throughputWeeks(done, doneTruncated, now);
  const fc = openTruncated && remaining === open.length
    ? { remaining, trials: 0, error: `Open backlog exceeds ${open.length} fetched issues: pass "remaining" explicitly` }
    : { ...forecast(weeklyThroughput(done, weeks, now), remaining, { now }), throughputWeeksUsed: weeks };
  const agingAll = agingWip(open, stats, now);
  return { ...stats, aging: agingAll.slice(0, 10), agingTotal: agingAll.length, agingReturned: Math.min(10, agingAll.length), agingTruncated: agingAll.length > 10, forecast: fc, partial: { done: doneTruncated, open: openTruncated, throughputWeeksUsed: weeks } };
}
