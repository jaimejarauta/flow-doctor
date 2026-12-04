import test from 'node:test';
import assert from 'node:assert/strict';
import { unblockImpact, timeline, cycleStats, agingWip, weeklyThroughput, forecast, flowReport, forecastFor } from '../src/flow.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const d = (n) => new Date(now - n * 86400000).toISOString(); // n days ago
// steps: [[daysAgo, from, to], ...] ; resolved = daysAgo of resolution
const mk = (key, created, steps, resolved, status = 'Done') => ({
  key,
  fields: { summary: key, created: d(created), resolutiondate: resolved == null ? undefined : d(resolved), status: { name: status, statusCategory: { key: status === 'Done' ? 'done' : status === 'To Do' ? 'new' : 'indeterminate' } } },
  changelog: { histories: steps.map(([ago, f, t]) => ({ created: d(ago), items: [{ field: 'status', fromString: f, toString: t }] })) },
});
// 10d cycle: To Do -> In Progress (day -20) -> In Review (-14) -> Done (-10). Start -20, active 6d, review (wait) 4d => FE 60%.
const a = () => mk('A-1', 25, [[20, 'To Do', 'In Progress'], [14, 'In Progress', 'In Review'], [10, 'In Review', 'Done']], 10);

test('timeline rebuilds status intervals', () => {
  const t = timeline(a(), now);
  assert.deepEqual(t.map((x) => x.status), ['To Do', 'In Progress', 'In Review', 'Done']);
  assert.equal((t[1].to - t[1].from) / 86400000, 6);
});

test('cycleStats: percentiles, flow efficiency, bottleneck', () => {
  const done = [a(), mk('A-2', 30, [[28, 'To Do', 'In Progress'], [20, 'In Progress', 'Done']], 20), mk('A-3', 12, [[11, 'To Do', 'In Progress'], [1, 'In Progress', 'Done']], 1)];
  const s = cycleStats(done, now);
  assert.equal(s.sample, 3);
  assert.deepEqual([s.cycleDays.p50, s.cycleDays.p95], [10, 10]);
  assert.equal(s.flowEfficiencyPct, Math.round((100 * 24) / 28)); // active 6+8+10, wait 4
  assert.equal(s.bottleneck, 'In Progress');
});

test('agingWip alerts on p50 / p85', () => {
  const stats = { cycleDays: { p50: 5, p85: 12 } };
  const open = [mk('O-1', 40, [[30, 'To Do', 'In Progress']], null, 'In Progress'), mk('O-2', 10, [[8, 'To Do', 'In Progress']], null, 'In Progress'), mk('O-3', 10, [[2, 'To Do', 'In Progress']], null, 'In Progress')];
  const r = agingWip(open, stats, now);
  assert.deepEqual(r.map((x) => [x.key, x.alert]), [['O-1', 'overdue'], ['O-2', 'watch']]);
});

test('weeklyThroughput buckets by week', () => {
  assert.deepEqual(weeklyThroughput([mk('x', 9, [], 1), mk('y', 9, [], 2), mk('z', 20, [], 9)], 3, now), [2, 1, 0]);
});

test('forecast is deterministic, monotonic and handles edge cases', () => {
  const w = [3, 2, 4, 0, 3, 2];
  const f1 = forecast(w, 20, { now }), f2 = forecast(w, 20, { now });
  assert.deepEqual(f1, f2);
  assert.ok(f1.weeks.p50 <= f1.weeks.p85 && f1.weeks.p85 <= f1.weeks.p95);
  assert.ok(f1.weeks.p50 >= 5 && f1.weeks.p50 <= 9, `median ~ 20/2.33 weeks, got ${f1.weeks.p50}`);
  assert.ok(forecast(w, 5, { now }).weeks.p85 < f1.weeks.p85);
  assert.equal(forecast([0, 0], 5, { now }).error.length > 0, true);
  assert.equal(forecast(w, 0, { now }).weeks.p95, 0);
  assert.equal(forecast([1], 500, { now, trials: 10 }).capped, true);
  assert.equal(forecast(w, 5, { now }).capped, false);
});

test('flowReport combines stats, aging and forecast', () => {
  const done = [a(), mk('A-2', 30, [[28, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3)];
  const open = [mk('O-1', 40, [[30, 'To Do', 'In Progress']], null, 'In Progress')];
  const r = flowReport(done, open, { now });
  assert.equal(r.aging[0].key, 'O-1');
  assert.equal(r.forecast.remaining, 1);
  assert.ok(r.forecast.confidence.p85 >= '2026-12-01');
});

// --- regression tests for the 2026-11-29 review findings ---
test('unfinished Monte Carlo trials are "beyond horizon", not fake dates', () => {
  const f = forecast([1], 500, { now, trials: 50 }); // 1 item/week, 500 items, 104-week horizon
  assert.deepEqual(f.weeks, { p50: null, p85: null, p95: null });
  assert.deepEqual(f.confidence, { p50: null, p85: null, p95: null });
  assert.equal(f.beyondHorizonPct, 100);
});

test('transitions after completion (Done -> Closed) do not extend the cycle', () => {
  const i = mk('P-1', 30, [[20, 'To Do', 'In Progress'], [10, 'In Progress', 'Done'], [1, 'Done', 'Closed']], 10, 'Closed');
  i.fields.status.statusCategory.key = 'done';
  const s = cycleStats([i], now);
  assert.equal(s.cycleDays.p50, 10);
  assert.equal(s.flowEfficiencyPct, 100);
});

test('Done without Resolution uses statuscategorychangedate; throughput counts it', () => {
  const i = mk('P-2', 30, [[20, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], null);
  i.fields.statuscategorychangedate = d(3);
  assert.equal(cycleStats([i], now).cycleDays.p50, 17);
  assert.deepEqual(weeklyThroughput([i], 2, now), [1, 0]);
});

test('backlog issues are not aging WIP; direct To Do -> Done has unknown start', () => {
  const stats = { cycleDays: { p50: 5, p85: 12 } };
  assert.deepEqual(agingWip([mk('B-1', 90, [], null, 'To Do')], stats, now), []);
  assert.deepEqual(agingWip([mk('B-2', 90, [], null, 'In Progress')], stats, now).map((x) => x.alert), ['overdue']); // born in progress
  const direct = mk('B-3', 30, [[5, 'To Do', 'Done']], 5);
  const s = cycleStats([direct], now);
  assert.equal(s.sample, 0);
  assert.equal(s.excludedUnknownStart, 1);
});

test('bottleneck may be a waiting status (Blocked / In Review)', () => {
  const i = mk('W-1', 30, [[20, 'To Do', 'In Progress'], [18, 'In Progress', 'Blocked'], [5, 'Blocked', 'Done']], 5);
  assert.equal(cycleStats([i], now).bottleneck, 'Blocked');
});

test('flowReport: truncated open backlog withholds the default forecast; truncated history shrinks the window', () => {
  const done = [mk('D-1', 30, [[20, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3)];
  const open = [mk('O-1', 5, [], null, 'To Do')];
  assert.match(flowReport(done, open, { now, openTruncated: true }).forecast.error, /remaining/);
  const r = flowReport(done, open, { now, doneTruncated: true });
  assert.equal(r.partial.throughputWeeksUsed, 0); // only 3 days read: no complete week
  assert.match(r.forecast.error, /less than one full week/);
  const old = [mk('D-2', 60, [[50, 'To Do', 'In Progress'], [20, 'In Progress', 'Done']], 20)];
  assert.equal(flowReport(old, open, { now, doneTruncated: true }).partial.throughputWeeksUsed, 2); // 20d = 2 full weeks, cutoff week dropped
});

test('reopened issue: latest done-category entry wins over a stale Resolution date', () => {
  const i = mk('R-1', 60, [[50, 'To Do', 'In Progress'], [40, 'In Progress', 'Done'], [30, 'Done', 'In Progress'], [5, 'In Progress', 'Done']], 40);
  i.fields.statuscategorychangedate = d(5);
  assert.deepEqual(weeklyThroughput([i], 8, now), [1, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(cycleStats([i], now).cycleDays.p50, 35); // 45 days start to finish minus the 10 days it sat Done before being reopened
});

test('aging WIP list is capped at 10 with total/returned/truncated', () => {
  const done = [mk('D-1', 40, [[30, 'To Do', 'In Progress'], [28, 'In Progress', 'Done']], 28)];
  const open = Array.from({ length: 13 }, (_, n) => mk(`O-${n}`, 90, [], null, 'In Progress'));
  const r = flowReport(done, open, { now });
  assert.deepEqual([r.agingTotal, r.agingReturned, r.agingTruncated, r.aging.length], [13, 10, true, 10]);
});

test('a Done issue with no completion timestamp is excluded from cycle stats, not timed up to now', () => {
  const noStamp = mk('X-1', 30, [], undefined); // Done, empty history, no resolutiondate, no statuscategorychangedate
  const good = a();
  const s = cycleStats([noStamp, good], now);
  assert.deepEqual([s.sample, s.excludedNoCompletion], [1, 1]);
  assert.equal(s.cycleDays.p50, 10);
  assert.notEqual(s.bottleneck, 'Done');
  assert.equal(cycleStats([noStamp], now).flowEfficiencyPct, null);
});

test('forecast results carry the throughput weeks actually used', () => {
  const done = [mk('D-1', 30, [[20, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3)];
  const open = [mk('O-1', 5, [], null, 'To Do')];
  assert.equal(flowReport(done, open, { now }).forecast.throughputWeeksUsed, 4); // oldest issue is 30 days old: 4 full weeks, not 12
  assert.equal(flowReport(done, open, { now, doneTruncated: true }).forecast.throughputWeeksUsed, 0);
});

test('reopened work: the earlier Done spell is not active time, cycle time or the bottleneck', () => {
  const i = mk('RO-1', 60, [[50, 'To Do', 'In Progress'], [44, 'In Progress', 'Done'], [11, 'Done', 'In Progress'], [10, 'In Progress', 'Done']], 10);
  const s = cycleStats([i], now);
  assert.equal(s.cycleDays.p50, 7); // 6 + 1 days of work; 33 days Done excluded
  assert.equal(s.flowEfficiencyPct, 100);
  assert.equal(s.bottleneck, 'In Progress');
  assert.ok(!s.byStatus.some((x) => x.status === 'Done'));
});

test('a ticket created directly in Done has no evidence of work and is excluded', () => {
  const i = mk('DD-1', 45, [], 0);
  const s = cycleStats([i], now);
  assert.deepEqual([s.sample, s.excludedUnknownStart], [0, 1]);
});

test('"Ready for review" is not backlog; "Ready for development" is', () => {
  const i = mk('RD-1', 30, [[20, 'Ready for development', 'In Progress'], [12, 'In Progress', 'Ready for review'], [5, 'Ready for review', 'Done']], 5);
  i.fields.created = d(30);
  const s = cycleStats([i], now);
  assert.equal(s.sample, 1);
  assert.equal(s.cycleDays.p50, 15);
  assert.equal(mk('RD-2', 30, [[20, 'Ready for review', 'Done']], 20).changelog.histories.length, 1);
  const born = mk('RD-3', 30, [[3, 'Ready for review', 'Done']], 3); // created straight in Ready for review: work started at creation
  assert.equal(cycleStats([born], now).sample, 1);
});

test('completedAt: an invalid category date falls back to a valid Resolution date', () => {
  const i = mk('CA-1', 30, [], 5);
  i.fields.statuscategorychangedate = 'not a date';
  assert.deepEqual(weeklyThroughput([i], 4, now), [1, 0, 0, 0]);
});

test('capped history with no usable timestamps gives zero weeks, not twelve', () => {
  const noStamp = mk('NS-1', 30, [], undefined);
  assert.equal(flowReport([noStamp], [mk('O-1', 5, [], null, 'To Do')], { now, doneTruncated: true }).partial.throughputWeeksUsed, 0);
});

test('forecast reports completed items and nonzero weeks, and flags a small sample', () => {
  const f = forecast([0, 1, 0, 0], 3, { now });
  assert.deepEqual([f.sample.completed, f.sample.nonzeroWeeks, f.sample.weeks, f.sample.small], [1, 1, 4, true]);
  assert.equal(forecast([3, 2, 4, 3, 5], 10, { now }).sample.small, false);
});

test('flowReport: an explicit remaining equal to the capped count is trusted; an omitted one is withheld', () => {
  const done = [mk('D-1', 30, [[20, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3)];
  const open = [mk('O-1', 5, [], null, 'To Do')];
  assert.match(flowReport(done, open, { now, openTruncated: true }).forecast.error, /remaining/);
  assert.equal(flowReport(done, open, { now, openTruncated: true, remaining: 1 }).forecast.error, undefined);
});

test('flowReport returns the counts it fetched', () => {
  const r = flowReport([], [mk('O-1', 5, [], null, 'To Do')], { now });
  assert.deepEqual([r.partial.doneFetched, r.partial.openFetched], [0, 1]);
});

test('backlog statuses are waiting, never active: Open -> In Progress -> Open -> In Progress -> Done is not 100% efficient', () => {
  const i = mk('OP-1', 40, [[30, 'Open', 'In Progress'], [25, 'In Progress', 'Open'], [15, 'Open', 'In Progress'], [10, 'In Progress', 'Done']], 10);
  const s = cycleStats([i], now);
  assert.equal(s.flowEfficiencyPct, Math.round((100 * 10) / 20)); // 5 + 5 days active, 10 days back in Open
  assert.equal(s.byStatus.find((x) => x.status === 'Open').waiting, true);
  assert.equal(cycleStats([mk('PH-1', 40, [[30, 'Por hacer', 'In Progress'], [20, 'In Progress', 'Por hacer'], [10, 'Por hacer', 'Done']], 10)], now).byStatus.find((x) => x.status === 'Por hacer').waiting, true);
});

test('forecast window starts at the first created issue, not 12 weeks back', () => {
  const young = [mk('Y-1', 21, [[15, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3), mk('Y-2', 20, [[10, 'To Do', 'In Progress'], [9, 'In Progress', 'Done']], 9)];
  const r = flowReport(young, [mk('O-1', 5, [], null, 'To Do')], { now });
  assert.equal(r.forecast.throughputWeeksUsed, 3);
  assert.equal(r.forecast.sample.weeks, 3); // no phantom zero weeks before the project existed
  assert.equal(r.forecast.sample.small, true);
  assert.equal(flowReport(young, [mk('O-0', 400, [], null, 'To Do')], { now }).forecast.throughputWeeksUsed, 12);
});

test('the same workload gets the same history window with and without `remaining`', () => {
  const done = [mk('D-1', 30, [[20, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3)];
  const open = [mk('O-1', 85, [], null, 'To Do')]; // the oldest issue is open and 85 days old
  const implicit = forecastFor(done, open, { now });
  const explicit = forecastFor(done, open, { now, remaining: open.length });
  assert.equal(implicit.throughputWeeksUsed, 12);
  assert.deepEqual([explicit.throughputWeeksUsed, explicit.weeks, explicit.sample], [implicit.throughputWeeksUsed, implicit.weeks, implicit.sample]);
});

test('a stalled open search gives no forecast, never a rosier one', () => {
  const done = [mk('D-1', 30, [[20, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3)];
  const r = forecastFor(done, [], { now, remaining: 5, openTruncated: true });
  assert.match(r.error, /open issues/);
  assert.equal(r.confidence, undefined);
  // a cut search that did return issues keeps the window set by the oldest of them
  const cut = forecastFor(done, [mk('O-1', 85, [], null, 'To Do')], { now, remaining: 5, openTruncated: true });
  assert.equal(cut.throughputWeeksUsed, 12);
});

test('unblockImpact: the freed issues join the queue now instead of after the hold', () => {
  assert.equal(unblockImpact([3], 6, 4, 28), 28); // 6 items at 3 a week: 2 weeks, against 6 weeks with 4 held for 4 weeks
  assert.equal(unblockImpact([1], 10, 2, 14), 0); // plenty of other work: the date does not move
  assert.equal(unblockImpact([3], 6, 4, null), null); // unknown idle time: no estimate
  assert.equal(unblockImpact([3], 6, 4, 6), null); // stuck under a week: no honest estimate, nothing rounded up to a week
  assert.equal(unblockImpact([0, 0], 6, 4, 14), null); // no finished issues: no estimate
});

test('a cut finished-issue search is marked estimated and small, never a normal forecast', () => {
  const done = Array.from({ length: 200 }, (_, i) => mk(`C-${i}`, 60, [[40, 'To Do', 'In Progress'], [1 + Math.floor(i / 50) * 7, 'In Progress', 'Done']], 1 + Math.floor(i / 50) * 7));
  const open = [mk('O-1', 20, [], null, 'To Do')];
  const cut = forecastFor(done, open, { now, remaining: 100, doneTruncated: true });
  assert.equal(cut.estimated, true);
  assert.equal(cut.sample.small, true);
  const full = forecastFor(done, open, { now, remaining: 100 });
  assert.equal(full.estimated, undefined);
});
