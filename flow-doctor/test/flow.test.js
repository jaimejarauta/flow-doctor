import test from 'node:test';
import assert from 'node:assert/strict';
import { timeline, cycleStats, agingWip, weeklyThroughput, forecast, flowReport } from '../src/flow.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const d = (n) => new Date(now - n * 86400000).toISOString(); // n days ago
// steps: [[daysAgo, from, to], ...] ; resolved = daysAgo of resolution
const mk = (key, created, steps, resolved, status = 'Done') => ({
  key,
  fields: { summary: key, created: d(created), resolutiondate: resolved == null ? undefined : d(resolved), status: { name: status } },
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
});

test('flowReport combines stats, aging and forecast', () => {
  const done = [a(), mk('A-2', 30, [[28, 'To Do', 'In Progress'], [3, 'In Progress', 'Done']], 3)];
  const open = [mk('O-1', 40, [[30, 'To Do', 'In Progress']], null, 'In Progress')];
  const r = flowReport(done, open, { now });
  assert.equal(r.aging[0].key, 'O-1');
  assert.equal(r.forecast.remaining, 1);
  assert.ok(r.forecast.confidence.p85 >= '2026-12-01');
});
