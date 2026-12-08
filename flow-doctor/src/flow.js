import { historyComplete, BACKLOG_NAME, categoryMap } from './core.js';
export { categoryMap };
// Flow analytics: cycle-time distribution, flow efficiency, aging WIP, Monte Carlo forecast.
// Pure + deterministic (seeded PRNG) so it is unit-testable offline.
const DAY = 86400000;
// Statuses before work starts: whole names only, so "Ready for review" or "Renewal" are not mistaken for backlog.
const BACKLOG = BACKLOG_NAME;
const WAIT = /blocked|wait|hold|pending|review|queue|bloquead|espera|revisi[oó]n|pendiente/i; // name heuristic, no per-site config yet
// One rule for "not working on it": a waiting-type name or a backlog status. Used for efficiency, the bottleneck and the waiting flag; start detection uses BACKLOG alone.
// Where Jira told us a status's category (every fetched issue carries its current one), the category wins over the name, so a custom or localized workflow is read correctly.
// Keyed by status id (two statuses can share a name in different categories); a name key is kept only when every status with that name agrees.
/** Category of a status from Jira: by id when the id is known, else by an unambiguous name. undefined = not told. */
const catOf = (cats, name, id) => (id != null && cats?.has(`id:${id}`) ? cats.get(`id:${id}`) : cats?.get(`name:${name}`));
const isBacklog = (name, cats, id) => { const c = catOf(cats, name, id); return c ? c === 'new' : BACKLOG.test(name ?? ''); };
const isWaiting = (name, cats, id) => WAIT.test(name ?? '') || isBacklog(name, cats, id);
const known = (name, cats, id) => catOf(cats, name, id) != null || BACKLOG.test(name ?? '') || WAIT.test(name ?? '') || TERMINAL.test(name ?? '');
// Terminal (finished) statuses by name, plus the issue's own status when it is Done. Time spent there is not work.
const TERMINAL = /^(done|closed|resolved|completed?|released|hecho|cerrad[oa]|resuelt[oa]|finalizad[oa]|cancel+ed|won'?t (do|fix)|rejected)$/i;
const terminalTest = (issue, cats) => {
  const fin = issue.fields.status?.statusCategory?.key === 'done' ? issue.fields.status : null;
  return (name, id) => (fin && (id != null && fin.id != null ? id === fin.id : name === fin.name)) || (catOf(cats, name, id) ? catOf(cats, name, id) === 'done' : TERMINAL.test(name ?? ''));
};

/** Completion time of a finished issue: the last transition into its (done) status category, so a reopened-and-redone issue uses its latest completion. Falls back to Resolution date. */
export const completedAt = (i) => {
  // Each candidate is validated on its own, so an unparseable category date does not hide a valid Resolution date.
  const t = [i.fields.statuscategorychangedate, i.fields.resolutiondate].map((d) => Date.parse(d)).find((x) => !Number.isNaN(x));
  return t ?? null;
};

/** Status intervals [{status,from,to}] from the changelog. Ends at completion (finished) or now; later transitions are ignored. */
export function timeline(issue, now = Date.now()) {
  const done = issue.fields.status?.statusCategory?.key === 'done';
  const end = (done && completedAt(issue)) || now;
  const ch = (issue.changelog?.histories ?? [])
    .flatMap((h) => (h.items ?? []).filter((i) => i.field === 'status').map((i) => ({ at: Date.parse(h.created), from: i.fromString, to: i.toString, fromId: i.from, toId: i.to })))
    .filter((c) => c.at <= end)
    .sort((a, b) => a.at - b.at);
  let at = Date.parse(issue.fields.created);
  let cur = ch[0]?.from ?? issue.fields.status?.name, curId = ch[0] ? ch[0].fromId : issue.fields.status?.id;
  const out = [];
  for (const c of ch) { out.push({ status: cur, id: curId, from: at, to: c.at }); at = c.at; cur = c.to; curId = c.toId; }
  out.push({ status: cur, id: curId, from: at, to: Math.max(at, end) });
  return out;
}

/** Work start = entry into the first non-backlog status (creation if born in one). null = unknown (still in backlog, never worked, truncated history). */
function startOf(issue, tl, isTerminal, cats) {
  if (!historyComplete(issue) || issue.fields.status?.statusCategory?.key === 'new') return null;
  return tl.find((t) => !isBacklog(t.status, cats, t.id) && !isTerminal(t.status, t.id))?.from ?? null; // a ticket born in Done never shows work starting
}

/** Time from `s` spent in terminal statuses (a reopened issue's earlier Done spell). */
const terminalMs = (tl, s, isTerminal) => tl.reduce((a, t) => a + (isTerminal(t.status, t.id) ? Math.max(0, t.to - Math.max(t.from, s)) : 0), 0);

export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, i)];
}

/** Cycle-time distribution, flow efficiency and per-status time share over resolved issues. */
export function cycleStats(done, now = Date.now(), cats = categoryMap(done)) {
  const cycles = [], share = {};
  let active = 0, total = 0;
  let excluded = 0, noCompletion = 0;
  const ids = {}, unclassified = new Set();
  for (const i of done) {
    // A Done issue with no completion timestamp would be timed up to "now": leave it out rather than invent a cycle.
    if (i.fields.status?.statusCategory?.key === 'done' && completedAt(i) == null) { noCompletion++; continue; }
    const tl = timeline(i, now), isT = terminalTest(i, cats), s = startOf(i, tl, isT, cats);
    if (s == null) { excluded++; continue; }
    const end = tl[tl.length - 1].to;
    cycles.push(+((end - s - terminalMs(tl, s, isT)) / DAY).toFixed(2)); // a reopened issue's Done spell is not cycle time
    for (const t of tl) {
      const d = Math.max(0, t.to - Math.max(t.from, s));
      if (!d || isT(t.status, t.id)) continue;
      const sk = `${t.id ?? ''}\u0001${t.status}`; // two statuses may share a name: keep them apart by id
      share[sk] = (share[sk] ?? 0) + d; ids[sk] ??= t.id;
      total += d;
      if (!known(t.status, cats, t.id)) unclassified.add(t.status);
      if (!isWaiting(t.status, cats, t.id)) active += d;
    }
  }
  cycles.sort((a, b) => a - b);
  const byStatus = Object.entries(share)
    .map(([sk, ms]) => { const status = sk.split('\u0001')[1]; return { status, ...(ids[sk] != null ? { id: ids[sk] } : {}), days: +(ms / DAY).toFixed(1), pct: total ? Math.round((100 * ms) / total) : 0, waiting: isWaiting(status, cats, ids[sk]) }; })
    .sort((a, b) => b.days - a.days);
  return {
    sample: cycles.length,
    excludedUnknownStart: excluded,
    excludedNoCompletion: noCompletion,
    cycleDays: { p50: percentile(cycles, 50), p70: percentile(cycles, 70), p85: percentile(cycles, 85), p95: percentile(cycles, 95) },
    flowEfficiencyPct: total ? Math.round((100 * active) / total) : null,
    byStatus,
    unclassifiedStatuses: [...unclassified], // no category from Jira and no familiar name: counted as work, so efficiency and start times may be off
    waitingStatuses: [...new Set(byStatus.filter((x) => x.waiting).map((x) => x.status))], // the names counted as waiting, so a reader can check them against their workflow
    bottleneck: byStatus[0]?.status ?? null, // waiting statuses (Blocked, In Review) can be the bottleneck
  };
}

/** Open issues whose age since work start exceeds the historical p50 (watch) / p85 (overdue). */
export function agingWip(open, stats, now = Date.now(), cats = categoryMap(open)) {
  const { p50, p85 } = stats.cycleDays;
  if (p50 == null) return [];
  return open
    .map((i) => {
      const tl = timeline(i, now), isT = terminalTest(i, cats), s = startOf(i, tl, isT, cats);
      const unsure = s == null ? [] : [...new Set(tl.filter((t) => t.to > s && !isT(t.status, t.id) && !known(t.status, cats, t.id)).map((t) => t.status))]; // time in a status we could not classify counts as work
      return { key: i.key, summary: i.fields.summary, status: i.fields.status?.name, ageDays: s == null ? null : +((now - s - terminalMs(tl, s, isT)) / DAY).toFixed(1), unsure };
    })
    .filter((r) => r.ageDays != null)
    .filter((r) => r.ageDays > p50)
    .map(({ unsure, ...r }) => ({ ...r, alert: r.ageDays > p85 ? 'overdue' : 'watch', note: `${r.ageDays}d old vs p50 ${p50}d / p85 ${p85}d`, ...(unsure.length ? { unclassified: unsure, note: `${r.ageDays}d old vs p50 ${p50}d / p85 ${p85}d. The age may be too high: it counts time in ${unsure.join(', ')}, which we could not classify` } : {}) }))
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
  if (!weekly.length) return { remaining, trials: 0, error: 'No forecast yet: the history we read covers less than one full week.' };
  if (!weekly.some((x) => x > 0)) return { remaining, trials: 0, error: 'No forecast yet: no issue was finished in the weeks we read.' };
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
  const completed = weekly.reduce((a, b) => a + b, 0), nonzeroWeeks = weekly.filter((x) => x > 0).length;
  return { remaining, trials, dateBasis: 'UTC', sample: { completed, weeks: weekly.length, nonzeroWeeks, small: completed < 8 || nonzeroWeeks < 4 || weekly.length < 4 }, weeklyThroughputAvg: +(weekly.reduce((a, b) => a + b, 0) / weekly.length).toFixed(2), weeks, confidence: { p50: date(weeks.p50), p85: date(weeks.p85), p95: date(weeks.p95) }, horizonWeeks: maxWeeks, beyondHorizonPct: Math.round((100 * unfinished) / trials), capped: weeks.p95 == null };
}

/**
 * Estimate of how much clearing one blocker moves the 85% finish date, in days. null when it cannot be told.
 * Same seeded draws for both runs. Without the fix, the `freed` issues join the work queue only after `holdDays`; with it, they join now.
 * The team can only finish what is workable, so when it has plenty of other work the date does not move.
 * `blockerInBacklog`: the blocker is one of the `remaining` open issues. It is never queued work: it finishes at the hold (waiting run) or now (clear-now run),
 * and that finish is what frees the others. A blocker from another project is not in `remaining` at all.
 */
export function unblockImpact(weekly, remaining, freed, holdDays, { trials = 2000, seed = 42, maxWeeks = 104, blockerInBacklog = false } = {}) {
  // A blocker stuck under a week gives no honest estimate: the model counts whole weeks, and rounding up would invent savings.
  const work = remaining - (blockerInBacklog ? 1 : 0);
  if (!weekly.some((x) => x > 0) || !(work > 0) || !(freed > 0) || freed > work || holdDays == null || holdDays < 7) return null;
  const holdWeeks = Math.floor(holdDays / 7);
  const p85 = (hold) => {
    const res = [];
    for (let t = 0; t < trials; t++) {
      const rnd = mulberry32(seed + t);
      let left = work, ready = work - freed, held = freed, w = 0;
      while (left > 0 && w < maxWeeks) {
        if (w >= hold) { ready += held; held = 0; }
        const done = Math.min(weekly[Math.floor(rnd() * weekly.length)], ready);
        ready -= done; left -= done; w++;
      }
      res.push(left > 0 ? Infinity : w);
    }
    return percentile(res.sort((a, b) => a - b), 85);
  };
  const [base, fixed] = [p85(holdWeeks), p85(0)];
  return Number.isFinite(base) && Number.isFinite(fixed) ? Math.max(0, base - fixed) * 7 : null;
}

/** History window in weeks: 12, or only the span actually fetched when the fetch was cut off (newest-first). */
export function throughputWeeks(done, truncated, now = Date.now(), open = []) {
  const cs = done.map(completedAt).filter((c) => c != null);
  // Weeks before the first issue was created are not zero-throughput weeks: the project did not exist yet.
  const born = [...done, ...open].map((i) => Date.parse(i.fields.created)).filter((t) => !Number.isNaN(t));
  const sinceBirth = born.length ? Math.floor((now - Math.min(...born)) / (7 * DAY)) : 12;
  if (!truncated) return Math.max(0, Math.min(12, sinceBirth));
  // A capped fetch with no usable timestamp gives no trustworthy window at all.
  return cs.length ? Math.max(0, Math.min(12, sinceBirth, Math.floor((now - Math.min(...cs)) / (7 * DAY)))) /* complete weeks only; the cutoff week is dropped */ : 0;
}

/**
 * Everything in one call: stats + aging alerts + forecast of the open backlog.
 * doneTruncated: history fetch hit the page budget, so only the newest weeks are trusted;
 * openTruncated: backlog size is a lower bound, so the default forecast is withheld.
 */
/** The forecast for the open backlog, shared by flow-metrics and forecast-delivery. The history window comes from the oldest created issue among done and open, whether or not `remaining` is passed. */
export function forecastFor(done, open, { now = Date.now(), remaining, doneTruncated = false, openTruncated = false } = {}) {
  const weeks = throughputWeeks(done, doneTruncated, now, open);
  const explicit = remaining != null; // an omitted size is a lower bound when the open search was capped; an explicit one is trusted
  const n = explicit ? remaining : open.length;
  // A cut open search never makes the forecast rosier: with nothing read, the history window is unknown, so we return no forecast.
  const fc = openTruncated && !open.length
    ? { remaining: n, trials: 0, error: 'Could not read the open issues in time. Try again.' }
    : openTruncated && !explicit
    ? { remaining: n, trials: 0, error: `There are more than ${open.length} open issues, more than we can read. To forecast, pass "remaining", the number of open issues.` }
    : forecast(weeklyThroughput(done, weeks, now), n, { now });
  // A cut history read keeps only the newest weeks, which can look much faster than the whole period. Never present that as a normal forecast.
  if (doneTruncated && fc.sample) return { ...fc, estimated: true, sample: { ...fc.sample, small: true }, throughputWeeksUsed: weeks };
  return { ...fc, throughputWeeksUsed: weeks };
}

/** `statuses`: the site's status list from Jira ({name, statusCategory}), so a workflow status no fetched issue sits in today still has its category. */
export function flowReport(done, open, { now = Date.now(), remaining, doneTruncated = false, openTruncated = false, statuses = [], statusesUnread = false } = {}) {
  const cats = categoryMap([...statuses.map((st) => ({ fields: { status: st } })), ...done, ...open]) // one pass: a name shared by statuses of different categories stays ambiguous;
  const stats = cycleStats(done, now, cats);
  const fc = forecastFor(done, open, { now, remaining, doneTruncated, openTruncated });
  const weeks = fc.throughputWeeksUsed;
  const agingAll = agingWip(open, stats, now, cats);
  // A status seen only in open work still needs its warning: it can make a young ticket look overdue.
  const unclassifiedStatuses = [...new Set([...stats.unclassifiedStatuses, ...agingAll.flatMap((r) => r.unclassified ?? [])])];
  return { ...stats, unclassifiedStatuses, aging: agingAll.slice(0, 10), agingTotal: agingAll.length, agingReturned: Math.min(10, agingAll.length), agingTruncated: agingAll.length > 10, forecast: fc, partial: { statusesUnread, done: doneTruncated, open: openTruncated, doneFetched: done.length, openFetched: open.length, throughputWeeksUsed: weeks } };
}
