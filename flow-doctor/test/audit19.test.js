import test from 'node:test';
import assert from 'node:assert/strict';
import { healthReport, stuckReport, backlogAging, standupBrief, recentChanges, blockLabels } from '../src/core.js';
import { unblockImpact } from '../src/flow.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const ago = (d) => new Date(now - d * 86400000).toISOString();
const link = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
const mk = (key, o = {}) => ({
  key,
  fields: { summary: o.summary ?? key, created: ago(o.age ?? 60), assignee: o.assignee ? { displayName: o.assignee } : null, status: o.status ?? { name: 'In Progress', statusCategory: { key: 'indeterminate' } }, issuelinks: (o.blockedBy ?? []).map(link) },
  changelog: { total: 0, histories: [] },
});
const lookup = (db) => async (k) => { if (!db[k]) { const e = new Error('nf'); e.status = 404; throw e; } return db[k]; };
const todo = { name: 'To Do', statusCategory: { key: 'new' } };

test('audit19 #1: three old, unstarted, unlinked backlog tickets are not stuck work and get no action', async () => {
  const backlog = ['B-1', 'B-2', 'B-3'].map((k) => mk(k, { status: todo, age: 8 }));
  const h = await healthReport(backlog, lookup({}), { now });
  assert.equal(h.score, 100);
  assert.equal(h.stuckCount, 0);
  assert.deepEqual(h.today, []);
  assert.equal(h.backlogIdleCount, 3); // still there for triage
  assert.doesNotMatch(standupBrief(h, { becameBlocked: [], becameUnblocked: [], stillBlocked: [] }).join(' '), /assign or close|has sat in/);
  assert.deepEqual(stuckReport(backlog, 7, now), []);
  assert.deepEqual(backlogAging(backlog, 7, now).map((r) => r.key), ['B-1', 'B-2', 'B-3']);
  // started work with the same age is still stuck
  const started = await healthReport([mk('W-1', { age: 8 })], lookup({}), { now });
  assert.equal(started.stuckCount, 1);
  assert.match(started.today[0].action, /assign or close/);
});

test('audit19 #3: a later pair that needs the first action says so in the line, the card and the map', async () => {
  // Action one: A and D together free three tickets. Action two: B and C free T-2, and T-1 too, but T-1 also needs A from action one.
  const db = { A: mk('A'), B: mk('B'), C: mk('C'), D: mk('D') };
  const ts = [mk('X-1', { blockedBy: ['A', 'D'] }), mk('X-2', { blockedBy: ['A', 'D'] }), mk('X-3', { blockedBy: ['A', 'D'] }), mk('T-1', { blockedBy: ['A', 'B', 'C'] }), mk('T-2', { blockedBy: ['B', 'C'] })];
  const h = await healthReport(ts, lookup(db), { now });
  assert.deepEqual([h.today[0].issue, ...h.today[0].alsoNeeded].sort(), ['A', 'D']);
  const second = h.today[1];
  assert.deepEqual([second.issue, ...second.alsoNeeded].sort(), ['B', 'C']);
  assert.deepEqual(second.jointFrees.sort(), ['T-1', 'T-2']);
  assert.deepEqual(second.jointFreesAfter, ['A']);
  assert.match(second.line, /Once A is cleared, together they free 2 issues/);
  assert.match(second.why, /once A is cleared/);
  assert.doesNotMatch(second.line, /[^,] Together they free/);
  const node = h.graph.nodes.find((n) => n.key === second.issue);
  assert.deepEqual(node.after, ['A']);
  assert.equal(h.today[0].jointFreesAfter, undefined); // the first action depends on nothing
});

test('audit19 #3: a fallback group names roots further back, not as direct prerequisites', async () => {
  // T-1 waits on M (open, in turn blocked by R1 and R2) and on hidden H: no action frees it alone, so R1 and R2 form a fallback group.
  const db = { M: mk('M', { blockedBy: ['R1', 'R2'] }), R1: mk('R1'), R2: mk('R2') };
  const h = await healthReport([mk('T-1', { blockedBy: ['M', 'H-9'] })], lookup(db), { now });
  const g = h.rootBlockers.find((r) => r.together.length);
  assert.ok(g, 'a fallback group exists');
  assert.doesNotMatch(g.needsLine, /T-1 waits on R1 and R2/);
  assert.match(g.needsLine, /T-1 waits on blockers that trace back to R1 and R2/);
});

test('audit19 #4: an in-project blocker is not ready work in either run', () => {
  // One blocker, one dependent, one issue a week, held for one week: clearing now saves that week.
  assert.equal(unblockImpact([1], 2, 1, 7, { blockerInBacklog: true }), 7);
  assert.equal(unblockImpact([1], 1, 1, 7), 7); // a blocker from another project is not in the backlog at all
});

test('audit19 #4: health passes whether the blocker sits in the selected backlog', async () => {
  const seen = [];
  const blocker = { ...mk('A'), changelog: { total: 1, histories: [{ created: ago(14), items: [{ field: 'status' }] }] } };
  await healthReport([blocker, mk('T-1', { blockedBy: ['A'] })], lookup({}), { now, impact: (f, h, inBacklog) => { seen.push(inBacklog); return 7; } });
  await healthReport([mk('T-1', { blockedBy: ['OT-1'] })], lookup({ 'OT-1': { ...blocker, key: 'OT-1' } }), { now, impact: (f, h, inBacklog) => { seen.push(inBacklog); return 7; } });
  assert.deepEqual(seen, [true, false]);
});

const hrs = (h) => new Date(now - h * 3600000).toISOString();
const withHist = (i, histories, fields = {}) => ({ ...i, fields: { ...i.fields, ...fields }, changelog: { total: histories.length, histories } });
const move = (h, from, fromString, to, toString) => ({ created: hrs(h), items: [{ field: 'status', from, fromString, to, toString }] });
const statuses = [{ id: '1', name: 'Intake', statusCategory: { key: 'new' } }, { id: '3', name: 'In Progress', statusCategory: { key: 'indeterminate' } }, { id: '5', name: 'Shipped', statusCategory: { key: 'done' } }];

test('audit19 #2: a custom To Do status moving to In Progress is not a reopen, and its dependent did not just become blocked', () => {
  const b = withHist(mk('BK-1'), [move(3, '1', 'Intake', '3', 'In Progress')], { statuscategorychangedate: hrs(3) });
  const t = mk('T-1', { blockedBy: ['BK-1'] });
  const c = recentChanges([t, b], [], now, 24, { statuses });
  assert.deepEqual(c, { becameBlocked: [], becameUnblocked: [], stillBlocked: [], unverified: [] });
  const brief = standupBrief({ today: [], stuck: [], restrictedBlockers: [], unverifiedBlockedCount: 0, blockedCount: 1 }, c).join(' ');
  assert.doesNotMatch(brief, /reopened|became blocked/);
  // Without the status list, the old status cannot be placed: unconfirmed, never "reopened"
  const u = recentChanges([t, b], [], now);
  assert.doesNotMatch(JSON.stringify(u), /reopened/);
  assert.equal(u.becameBlocked.length, 0);
});

test('audit19 #2: a blocker that starts Done, reopens and finishes again is no change', () => {
  const b = withHist(mk('BK-1', { status: { id: '5', name: 'Shipped', statusCategory: { key: 'done' } } }), [move(10, '5', 'Shipped', '3', 'In Progress'), move(2, '3', 'In Progress', '5', 'Shipped')], { statuscategorychangedate: hrs(2) });
  const c = recentChanges([mk('T-1', { blockedBy: ['BK-1'] })], [b], now, 24, { statuses });
  assert.deepEqual(c, { becameBlocked: [], becameUnblocked: [], stillBlocked: [], unverified: [] });
  // Open at the start, finished in the window: a real unblock
  const f = withHist(mk('BK-2', { status: statuses[2] }), [move(2, '3', 'In Progress', '5', 'Shipped')], { statuscategorychangedate: hrs(2) });
  assert.equal(recentChanges([mk('T-2', { blockedBy: ['BK-2'] })], [f], now, 24, { statuses }).becameUnblocked.length, 1);
});

test('audit19 #2: removing the last blocker link with a localized label is seen through the site link types', () => {
  const types = [{ name: 'Blocks', inward: 'está bloqueada por', outward: 'bloquea' }, { name: 'Relates', inward: 'relates to', outward: 'relates to' }];
  const t = withHist(mk('T-1'), [{ created: hrs(3), items: [{ field: 'Link', fromString: 'Esta incidencia está bloqueada por BK-1' }] }]);
  const open = mk('BK-1');
  assert.deepEqual(blockLabels(types), ['está bloqueada por']);
  assert.equal(recentChanges([t, open], [], now).becameUnblocked.length, 0); // what the old parser saw
  const c = recentChanges([t, open], [], now, 24, { linkLabels: blockLabels(types) });
  assert.deepEqual(c.becameUnblocked, [{ issue: 'T-1', reason: 'its link to BK-1 was removed' }]);
});

test('audit19 minor: duplicate overlap keeps accented words and capitalised acronyms', async () => {
  const { similarIssues } = await import('../src/core.js');
  const t = mk('A-1', { summary: 'Exportación falla en UI' });
  const r = similarIssues(t, [mk('A-2', { summary: 'La exportación falla en la UI' }), mk('A-3', { summary: 'Actualizar plantilla de facturas' })]);
  assert.deepEqual(r.map((x) => x.key), ['A-2']);
  assert.equal(r[0].score >= 0.5, true);
});
