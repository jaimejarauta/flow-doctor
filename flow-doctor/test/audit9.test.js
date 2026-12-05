import test from 'node:test';
import assert from 'node:assert/strict';
import { recentChanges, healthReport } from '../src/core.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const ago = (d) => new Date(now - d * 86400000).toISOString();
const mk = (key, o = {}) => ({
  key,
  fields: {
    summary: key, created: ago(60), assignee: o.assignee ? { displayName: o.assignee } : null,
    status: { name: 'In Progress', statusCategory: { key: o.done ? 'done' : 'indeterminate' } },
    issuelinks: (o.blockedBy ?? []).map((k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } })),
  },
  changelog: { total: 0, histories: o.histories ?? [] },
});
const lookup = (db) => async (k) => { if (!db[k]) { const e = new Error('nf'); e.status = 404; throw e; } return db[k]; };
const hours = (h) => new Date(now - h * 3600000).toISOString();

test('audit9 #1: a joint action names every owner and which blockers each ticket needs', async () => {
  const db = {
    'AP-1': mk('AP-1', { assignee: 'Ana' }), 'AP-2': mk('AP-2', { assignee: 'Bea' }), 'AP-3': mk('AP-3', { assignee: 'Cy' }),
    'T-1': mk('T-1', { blockedBy: ['AP-1', 'AP-2'] }), 'T-2': mk('T-2', { blockedBy: ['AP-1', 'AP-3'] }),
  };
  const h = await healthReport([db['T-1'], db['T-2']], lookup(db), { now });
  const a = h.today[0].action;
  assert.match(a, /Ana to clear AP-1/);
  assert.match(a, /Bea to clear AP-2/);
  assert.doesNotMatch(a, /Cy/); // the pair AP-1 + AP-2 already frees T-1: Cy's approval is not asked first
  assert.match(h.today[0].line, /T-1 waits on AP-1 and AP-2/);
  assert.doesNotMatch(h.today[0].line, /both/);
  const top = h.graph.nodes.find((n) => n.top);
  assert.equal(top.action, a);
  assert.match(top.needsLine, /T-1 waits on AP-1 and AP-2/);
});

test('audit9 #2: tickets behind a cached blocker do not spend the trace budget (65 + 40)', async () => {
  // The approvals sit one step below what the tickets name, so only a trace reaches them.
  const db = { 'AP-1': mk('AP-1'), 'AP-2': mk('AP-2'), 'AP-3': mk('AP-3'), 'M-1': mk('M-1', { blockedBy: ['AP-1'] }), 'M-2': mk('M-2', { blockedBy: ['AP-2'] }), 'M-3': mk('M-3', { blockedBy: ['AP-3'] }) };
  const open = [];
  for (let i = 0; i < 65; i++) open.push(mk(`A-${i}`, { blockedBy: ['M-1'] }));
  for (let i = 0; i < 40; i++) open.push(mk(`B-${i}`, { blockedBy: ['M-2', 'M-3'] }));
  const h = await healthReport(open, lookup(db), { now });
  assert.equal(h.traceTruncated, false);
  assert.equal(h.rankingSubset, false);
  assert.equal(h.blockedTraced, 105);
  assert.deepEqual(h.rootBlockers.map((r) => r.key).sort(), ['AP-1', 'AP-2', 'AP-3']);
  assert.ok(h.today.some((t) => /AP-2/.test(t.action)));
});

test('audit9 #3: swapping one open blocker for another is a handoff, not "became blocked"', () => {
  const histories = [
    { created: hours(10), items: [{ field: 'Link', toString: 'This issue is blocked by NEW-1' }] },
    { created: hours(5), items: [{ field: 'Link', fromString: 'This issue is blocked by OLD-1' }] },
  ];
  const t = mk('T-1', { blockedBy: ['NEW-1'], histories });
  const c = recentChanges([t, mk('NEW-1'), mk('OLD-1')], [], now);
  assert.deepEqual(c.becameBlocked, []);
  assert.deepEqual(c.becameUnblocked, []);
  assert.equal(c.stillBlocked.length, 1);
  assert.match(c.stillBlocked[0].reason, /stayed blocked.*OLD-1.*NEW-1/);
});
