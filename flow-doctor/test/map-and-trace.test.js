import test from 'node:test';
import assert from 'node:assert/strict';
import { standupBrief, recentChanges, stuckReport, healthReport, buildGraph } from '../src/core.js';
import { impactSetup } from '../src/service.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const ago = (d) => new Date(now - d * 86400000).toISOString();
// Jira-shaped issue; `embed` puts the blocker's status into the link, as Jira's search does.
const mk = (key, o = {}) => ({
  key,
  fields: {
    summary: o.summary ?? key, created: ago(60), assignee: o.assignee ? { displayName: o.assignee } : null,
    status: { name: 'In Progress', statusCategory: { key: o.done ? 'done' : 'indeterminate' } },
    issuelinks: (o.blockedBy ?? []).map((k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k, ...(o.embed ? { fields: { status: { statusCategory: { key: 'indeterminate' } } } } : {}) } })),
  },
  changelog: o.log ?? { total: 0, histories: [] },
});
const linkEv = (daysAgo, to) => ({ created: ago(daysAgo), items: [{ field: 'Link', toString: `This issue is blocked by ${to}` }] });
const lookup = (db) => async (k) => { if (!db[k]) { const e = new Error('nf'); e.status = 404; throw e; } return db[k]; };

test('the map holds the chain the trace fetched and names the same top root as Health', async () => {
  const db = { 'PAY-1': mk('PAY-1', { blockedBy: ['SEC-1'] }), 'SEC-1': mk('SEC-1', { blockedBy: ['SEC-2'], embed: true }), 'SEC-2': mk('SEC-2') };
  const h = await healthReport([db['PAY-1'], db['SEC-1']], lookup(db), { now });
  assert.equal(h.rootBlockers[0].key, 'SEC-2');
  assert.ok(h.graph.edges.some((e) => e.from === 'SEC-1' && e.to === 'SEC-2'));
  const top = h.graph.nodes.find((n) => n.top);
  assert.deepEqual([top.key, top.state], ['SEC-2', 'root']);
  const h2 = await healthReport([db['PAY-1']], lookup(db), { now }); // SEC-1 itself not in the search either
  assert.equal(h2.graph.nodes.find((n) => n.top)?.key, 'SEC-2');
});

test('embedded open link statuses do not let older tickets use up the trace slots', async () => {
  const db = { 'SEC-A': mk('SEC-A'), 'SEC-B': mk('SEC-B'), 'SEC-C': mk('SEC-C') };
  const open = [];
  for (let i = 0; i < 10; i++) open.push(mk(`OLD-${i}`, { blockedBy: [i % 2 ? 'SEC-A' : 'SEC-B'], embed: true }));
  for (let i = 0; i < 20; i++) open.push(mk(`NEW-${i}`, { blockedBy: ['SEC-C'], embed: true }));
  const h = await healthReport(open, lookup(db), { now });
  assert.equal(h.today[0].issue, 'SEC-C');
  assert.equal(h.today[0].unblocks.length, 20);
});

test('no delivery estimate when the open search was cut, and no "85%" wording', () => {
  const done = [{ key: 'D-1', fields: { created: ago(30), resolutiondate: ago(3), summary: 'd', status: { statusCategory: { key: 'done' } } } }];
  const cut = impactSetup({ issues: [mk('AA-1')], truncated: true }, { issues: done, truncated: false, unavailable: false }, now);
  assert.equal(cut.impact, null);
  assert.match(cut.impactWhy, /open/);
  const ok = impactSetup({ issues: [mk('AA-1')], truncated: false }, { issues: done, truncated: false, unavailable: false }, now);
  assert.equal(typeof ok.impact, 'function');
});

test('stand-up reads key; adding a second blocker is not "became blocked"; missing changelogs are not "no change"', () => {
  const stuck = stuckReport([{ ...mk('AA-1', { assignee: 'Ana' }), changelog: { total: 0, histories: [] } }], 7, now);
  const clean = { today: [], stuck, unverifiedBlockedCount: 0, unverifiedBlocked: [], restrictedBlockers: [], partial: false };
  const none = { becameBlocked: [], becameUnblocked: [], stillBlocked: [] };
  const lines = standupBrief(clean, none);
  assert.ok(lines.some((l) => l.startsWith('AA-1 has sat')), lines.join('|'));
  assert.ok(!lines.join(' ').includes('undefined'));
  const gaps = standupBrief({ ...clean, historyCoverage: { complete: 0, truncated: 0, missing: 2 }, unknownAgeCount: 2 }, none);
  assert.ok(!gaps.some((l) => /^No issue became/.test(l)), gaps.join('|'));
  // Already blocked by OLD-1 (open), gained a link to NEW-1 inside the window.
  const open = [mk('XX-1', { blockedBy: ['OLD-1', 'NEW-1'], embed: true, log: { total: 1, histories: [linkEv(0.1, 'NEW-1')] } })];
  const c = recentChanges(open, [], now);
  assert.deepEqual(c.becameBlocked, []);
  const fresh = [mk('XX-2', { blockedBy: ['NEW-1'], embed: true, log: { total: 1, histories: [linkEv(0.1, 'NEW-1')] } })];
  assert.deepEqual(recentChanges(fresh, [], now).becameBlocked.map((x) => x.issue), ['XX-2']);
});

test('a root counts issue-days only from when the chain through it existed', async () => {
  const db = {
    'AA-1': mk('AA-1', { blockedBy: ['BB-1'], embed: true, log: { total: 1, histories: [linkEv(30, 'BB-1')] } }),
    'BB-1': mk('BB-1', { blockedBy: ['CC-1'], embed: true, log: { total: 1, histories: [linkEv(1, 'CC-1')] } }),
    'CC-1': mk('CC-1'),
  };
  const h = await healthReport([db['AA-1'], db['BB-1'], db['CC-1']], lookup(db), { now });
  const c = h.rootBlockers.find((r) => r.key === 'CC-1');
  assert.equal(c.issueDaysWaiting, 2); // A-1 1 day, B-1 1 day; not 31
});

test('map hover lists every freed ticket; two approvals both needed are one headline', async () => {
  const db = { 'SEC-A': mk('SEC-A', { assignee: 'Ana' }) };
  const open = Array.from({ length: 26 }, (_, i) => mk(`T-${i}`, { blockedBy: ['SEC-A'], embed: true }));
  const h = await healthReport(open, lookup(db), { now });
  assert.equal(h.graph.nodes.find((n) => n.key === 'SEC-A').frees.length, 26);
  const db2 = { 'AP-1': mk('AP-1'), 'AP-2': mk('AP-2') };
  const need = [mk('T-1', { blockedBy: ['AP-1', 'AP-2'], embed: true }), mk('T-2', { blockedBy: ['AP-1', 'AP-2'], embed: true })];
  const h2 = await healthReport(need, lookup(db2), { now });
  assert.equal(h2.today.length, 1);
  assert.match(h2.today[0].line, /AP-1/);
  assert.match(h2.today[0].line, /AP-2/);
  assert.match(h2.today[0].line, /AP-1 and AP-2/);
  assert.ok(!/frees 0|frees nothing/.test(h2.today[0].line));
});

test('third-party notices cover every bundled package, iframe-resizer included', async () => {
  const { readFileSync } = await import('node:fs');
  const n = readFileSync(new URL('../static/map/dist/THIRD_PARTY_NOTICES.txt', import.meta.url), 'utf8');
  for (const p of ['lodash', 'tslib', 'iframe-resizer']) assert.match(n, new RegExp(`== ${p} ==`));
  assert.match(n, /David J\. Bradshaw[\s\S]*Permission is hereby granted/);
});
