import test from 'node:test';
import assert from 'node:assert/strict';
import { stuckReport, traceBlockers, similarIssues, daysInStatus, healthReport } from '../src/core.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const mk = (key, summary, o = {}) => ({ key, fields: { summary, created: '2026-11-01T00:00:00Z', status: { name: o.status ?? 'In Progress', statusCategory: { key: o.done ? 'done' : 'indeterminate' } }, assignee: o.assignee, issuelinks: (o.blockedBy ?? []).map((k) => ({ type: { inward: 'is blocked by' }, inwardIssue: { key: k } })) }, changelog: o.changed ? { histories: [{ created: o.changed, items: [{ field: 'status' }] }] } : undefined });

test('daysInStatus uses last status change, else created', () => {
  assert.equal(daysInStatus(mk('A-1', 'x', { changed: '2026-11-21T00:00:00Z' }), now), 10);
  assert.equal(daysInStatus(mk('A-2', 'x'), now), 30);
});
test('stuckReport filters, sorts, nudges', () => {
  const r = stuckReport([mk('A-1', 'x', { changed: '2026-11-28T00:00:00Z', assignee: { displayName: 'Ana' } }), mk('A-2', 'y'), mk('A-3', 'z', { changed: '2026-11-10T00:00:00Z', assignee: { displayName: 'Bo' } })], 7, now);
  assert.deepEqual(r.map((x) => x.key), ['A-2', 'A-3']);
  assert.match(r[0].nudge, /No owner/);
});
test('traceBlockers finds root blockers, survives cycles', async () => {
  const db = { 'A-1': mk('A-1', 'a', { blockedBy: ['A-2', 'A-3'] }), 'A-2': mk('A-2', 'b', { blockedBy: ['A-4'] }), 'A-3': mk('A-3', 'c', { done: true }), 'A-4': mk('A-4', 'd', { blockedBy: ['A-2'] }) };
  const r = await traceBlockers('A-1', async (k) => db[k]);
  assert.equal(r.cycle, true);
  const db2 = { 'A-1': db['A-1'], 'A-2': mk('A-2', 'b', { blockedBy: ['A-4'] }), 'A-3': db['A-3'], 'A-4': mk('A-4', 'd') };
  const r2 = await traceBlockers('A-1', async (k) => db2[k]);
  assert.deepEqual(r2.rootBlockers, ['A-4']);
  assert.equal(r2.cycle, false);
});
test('similarIssues ranks overlap, excludes self', () => {
  const t = mk('A-1', 'Login page crashes on Safari after password reset');
  const r = similarIssues(t, [t, mk('A-2', 'Safari login crash after password reset'), mk('A-3', 'Update billing invoice template')]);
  assert.deepEqual(r.map((x) => x.key), ['A-2']);
});

import { readFileSync } from 'node:fs';
import { duplicateSuspects } from '../src/core.js';

// Build jira-shaped issues from the seed fixture so tests exercise the demo data.
const fx = JSON.parse(readFileSync(new URL('../fixtures/demo-issues.json', import.meta.url)));
const names = ['To Do', 'In Progress', 'Done'];
const seeded = () => {
  const db = {};
  fx.issues.forEach((i) => {
    db[`D-${i.id}`] = mk(`D-${i.id}`, i.summary, { status: names[i.status], done: i.status === 2, assignee: i.assigned ? { displayName: 'Me' } : undefined });
  });
  fx.links.forEach(([a, b]) => db[`D-${a}`].fields.issuelinks.push({ type: { inward: 'is blocked by' }, inwardIssue: { key: `D-${b}` } }));
  return db;
};

test('duplicateSuspects flags the seeded duplicate pairs only', () => {
  const r = duplicateSuspects(Object.values(seeded()));
  const pairs = r.map((x) => `${x.a}|${x.b}`);
  assert.ok(pairs.includes('D-0|D-1'), 'safari login pair');
  assert.ok(pairs.includes('D-2|D-3'), 'checkout rounding pair');
});

test('healthReport on seed data: roots, score bounds, cycle does not hang', async () => {
  const db = seeded();
  const h = await healthReport(Object.values(db), async (k) => db[k], { minDays: 0, now: Date.parse('2026-12-01T00:00:00Z') });
  assert.ok(h.score >= 0 && h.score <= 100);
  assert.equal(h.openCount, fx.issues.filter((i) => i.status !== 2).length);
  assert.ok(h.rootBlockers.some((r) => r.key === 'D-6'), 'Kafka security review is a root blocker');
  assert.ok(h.stuck.length > 0 && h.duplicates.length >= 2);
});

test('healthReport: no issues -> score 100', async () => {
  const h = await healthReport([], async () => { throw new Error('unused'); });
  assert.equal(h.score, 100);
});

// --- regression tests for the 2026-11-29 review findings ---
import { paginate } from '../src/core.js';

test('paginate follows nextPageToken and flags truncation at the page budget', async () => {
  const pages = { undefined: { issues: [1, 2], nextPageToken: 'a' }, a: { issues: [3], nextPageToken: 'b' }, b: { issues: [4] } };
  const all = await paginate(async (t) => pages[t], 5);
  assert.deepEqual([all.issues, all.pages, all.truncated], [[1, 2, 3, 4], 3, false]);
  const cut = await paginate(async (t) => pages[t], 2);
  assert.deepEqual([cut.issues.length, cut.truncated], [3, true]);
});

test('health: completed blockers do not penalise; open blocker behind a done one stays a root', async () => {
  const withDone = mk('A-1', 'fresh', { changed: '2026-11-30T00:00:00Z' });
  withDone.fields.issuelinks = [{ type: { inward: 'is blocked by' }, inwardIssue: { key: 'A-9', fields: { status: { statusCategory: { key: 'done' } } } } }];
  const h = await healthReport([withDone], async () => { throw new Error('no fetch needed'); }, { now });
  assert.equal(h.score, 100);
  assert.equal(h.blockedCount, 0);
  // A -> B (open) -> C (done): B is the unresolved root
  const db = { 'A-1': mk('A-1', 'a', { blockedBy: ['A-2'] }), 'A-2': mk('A-2', 'b', { blockedBy: ['A-3'] }), 'A-3': mk('A-3', 'c', { done: true }) };
  const r = await traceBlockers('A-1', async (k) => db[k]);
  assert.deepEqual(r.rootBlockers, ['A-2']);
});

test('traceBlockers: 403/404 are restricted, shared cache, node budget, depth truncation', async () => {
  const err = (status) => Object.assign(new Error('x'), { status });
  const db = { 'A-1': mk('A-1', 'a', { blockedBy: ['A-2', 'A-3'] }), 'A-2': mk('A-2', 'b', { blockedBy: ['A-3'] }), 'A-3': mk('A-3', 'c') };
  let calls = 0;
  const get = async (k) => { calls++; if (k === 'R-1') throw err(403); return db[k]; };
  const cache = new Map();
  const r = await traceBlockers('A-1', get, { cache });
  assert.deepEqual(r.rootBlockers, ['A-3']);
  assert.equal(calls, 3); // A-3 reached twice, fetched once, expanded once
  assert.equal(JSON.stringify(r.tree).includes('seeAbove'), true);
  await traceBlockers('A-2', get, { cache });
  assert.equal(calls, 3); // shared cache
  db['A-3'] = mk('A-3', 'c', { blockedBy: ['R-1'] });
  const rr = await traceBlockers('A-3', get);
  assert.deepEqual(rr.restricted, ['R-1']);
  await assert.rejects(traceBlockers('A-3', async () => { throw err(500); }));
  const cut = await traceBlockers('A-1', get, { budget: { nodes: 1, deadline: Date.now() + 1000 } });
  assert.equal(cut.truncated, true);
  const chain = {}; for (let i = 1; i <= 8; i++) chain[`C-${i}`] = mk(`C-${i}`, 'c', { blockedBy: [`C-${i + 1}`] });
  assert.equal((await traceBlockers('C-1', async (k) => chain[k], { maxDepth: 3 })).truncated, true);
});

import { capList, healthReport as _hr } from '../src/core.js';
test('capList reports total, returned and truncated', () => {
  const r = capList([...Array(27).keys()], 25);
  assert.deepEqual([r.total, r.returned, r.truncated, r.items.length], [27, 25, true, 25]);
  const s = capList([1, 2], 25);
  assert.deepEqual([s.total, s.returned, s.truncated], [2, 2, false]);
});

test('healthReport exposes full stuck count vs capped list', async () => {
  const old = '2020-01-01T00:00:00.000Z';
  const issues = Array.from({ length: 27 }, (_, i) => ({ key: `D-${i}`, fields: { summary: `unique thing ${i}x${i}y`, created: old, status: { name: 'To Do', statusCategory: { key: 'new' } } } }));
  const h = await _hr(issues, async () => null, { minDays: 7 });
  assert.equal(h.stuckCount, 27);
  assert.equal(h.stuckReturned, 10);
  assert.equal(h.stuckTruncated, true);
});

test('stuck rows are flagged estimated when the changelog is incomplete', () => {
  const mkI = (total) => ({ key: 'X-1', fields: { summary: 's', created: '2020-01-01T00:00:00.000Z', status: { name: 'To Do' } }, changelog: { total, histories: [] } });
  assert.equal(stuckReport([mkI(0)], 7)[0].estimated, undefined);
  const [r] = stuckReport([mkI(150)], 7);
  assert.equal(r.estimated, true);
  assert.match(r.note, /estimate/);
});

test('missing changelog is unknown (estimated), known-empty changelog is not', () => {
  const absent = mk('H-1', 'no history'); // changelog undefined: not fetched / not returned
  const empty = { ...mk('H-2', 'empty'), changelog: { total: 0, histories: [] } };
  const [a] = stuckReport([absent], 7, now);
  assert.equal(a.days, 30);
  assert.equal(a.estimated, true);
  assert.match(a.note, /estimate/);
  const [e] = stuckReport([empty], 7, now);
  assert.equal(e.estimated, undefined);
});
