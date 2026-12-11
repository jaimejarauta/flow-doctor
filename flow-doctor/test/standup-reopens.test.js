import test from 'node:test';
import assert from 'node:assert/strict';
import { recentChanges, crossProjectDone, healthReport, standupBrief, buildGraph } from '../src/core.js';
import { flowReport } from '../src/flow.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const ago = (d) => new Date(now - d * 86400000).toISOString();
const hours = (h) => new Date(now - h * 3600000).toISOString();
const link = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
const mk = (key, o = {}) => ({
  key,
  fields: { summary: key, created: ago(60), assignee: o.assignee ? { displayName: o.assignee } : null, status: { name: o.done ? 'Done' : 'In Progress', statusCategory: { key: o.done ? 'done' : 'indeterminate' } }, issuelinks: (o.blockedBy ?? []).map(link), ...(o.fields ?? {}) },
  changelog: o.changelog ?? { total: 0, histories: o.histories ?? [] },
});
const lookup = (db) => async (k) => { if (!db[k]) { const e = new Error('nf'); e.status = 404; throw e; } return db[k]; };
const linkEv = (h, to) => ({ created: hours(h), items: [{ field: 'Link', toString: `This issue is blocked by ${to}` }] });
const unlinkEv = (h, from) => ({ created: hours(h), items: [{ field: 'Link', fromString: `This issue is blocked by ${from}` }] });
const reopenEv = (h, from = 'Done') => ({ created: hours(h), items: [{ field: 'status', fromString: from, toString: 'In Progress' }] });

// ---- #1 one timeline per ticket ----
test('a link removed while its blocker was Done, then the blocker reopens, is no unblock', () => {
  const t = mk('T-1', { histories: [unlinkEv(10, 'BK-1')] }); // link gone
  const b = mk('BK-1', { histories: [reopenEv(4)] }); // it was Done at the removal, reopened later
  const c = recentChanges([t, b], [], now);
  assert.deepEqual([c.becameBlocked, c.becameUnblocked, c.stillBlocked, c.unverified], [[], [], [], []]);
});

test('removing two links to open blockers is one line, not two', () => {
  const t = mk('T-1', { histories: [unlinkEv(5, 'BK-1'), unlinkEv(4, 'BK-2')] });
  const c = recentChanges([t, mk('BK-1'), mk('BK-2')], [], now);
  assert.equal(c.becameUnblocked.length, 1);
  assert.match(c.becameUnblocked[0].reason, /BK-1.*BK-2/);
});

test('two reopened blockers give one "became blocked" line naming both', () => {
  const t = mk('T-1', { blockedBy: ['BK-1', 'BK-2'] });
  const c = recentChanges([t, mk('BK-1', { histories: [reopenEv(5)] }), mk('BK-2', { histories: [reopenEv(4)] })], [], now);
  assert.deepEqual(c.becameBlocked, [{ issue: 'T-1', by: 'BK-1 (reopened), BK-2 (reopened)' }]);
  assert.deepEqual(c.stillBlocked, []);
});

test('a reopen from a custom Done status is seen through the cleared Resolution', () => {
  const t = mk('T-1', { blockedBy: ['BK-1'] });
  const b = mk('BK-1', { histories: [{ created: hours(3), items: [{ field: 'status', fromString: 'Accepted', toString: 'In Progress' }, { field: 'resolution', fromString: 'Fixed', toString: null }] }] });
  assert.deepEqual(recentChanges([t, b], [], now).becameBlocked, [{ issue: 'T-1', by: 'BK-1 (reopened)' }]);
});

// ---- #2 unreadable blockers ----
test('a removed link to an unreadable blocker is unverified, and the stand-up does not say nothing changed', async () => {
  const t = mk('T-1', { histories: [unlinkEv(3, 'OT-1')] });
  const cross = await crossProjectDone([t], [], lookup({}), { now }); // OT-1 answers 404
  const c = recentChanges([t], cross.issues, now);
  assert.deepEqual(c.becameUnblocked, []);
  assert.equal(c.unverified.length, 1);
  const h = await healthReport([t], lookup({}), { now });
  const brief = standupBrief({ ...h, partial: false }, c).join('\n');
  assert.doesNotMatch(brief, /Nothing needs unblocking today|No issue became blocked or unblocked/);
  assert.match(brief, /could not confirm/);
});

test('a new link to a blocker with no readable status is not announced as blocked', () => {
  const c = recentChanges([mk('T-1', { blockedBy: ['XX-1'], histories: [linkEv(2, 'XX-1')] })], [], now);
  assert.deepEqual(c.becameBlocked, []);
  assert.equal(c.unverified.length, 1);
});

test('an open blocker whose changelog is cut cannot prove it was not reopened', () => {
  const t = mk('T-1', { blockedBy: ['BK-1'], histories: [linkEv(2, 'BK-1')] });
  const cut = mk('BK-1', { changelog: { total: 9, histories: [] } });
  assert.deepEqual(recentChanges([t, cut], [], now).becameBlocked.length, 1); // a new link to an open blocker still blocks
  const t2 = mk('T-2', { blockedBy: ['BK-1'] });
  assert.deepEqual(recentChanges([t2, cut], [], now).stillBlocked, []); // nothing to say about a link that did not change
});

// ---- #3 ranking ----
test('a group that includes a blocker with its own action can rank first', async () => {
  const db = {};
  for (const k of ['A', 'B', 'C']) db[k] = mk(k, { assignee: k });
  db['T-1'] = mk('T-1', { blockedBy: ['A'] }); // A alone frees one
  for (const t of ['T-2', 'T-3']) db[t] = mk(t, { blockedBy: ['A', 'B'] });
  db['T-4'] = mk('T-4', { blockedBy: ['B', 'C'] });
  const h = await healthReport(['T-1', 'T-2', 'T-3', 'T-4'].map((k) => db[k]), lookup(db), { now });
  const first = h.today[0];
  assert.deepEqual([first.issue, ...first.alsoNeeded].sort(), ['A', 'B']);
  assert.deepEqual([...first.jointFrees].sort(), ['T-1', 'T-2', 'T-3']);
  assert.match(first.line, /Together they free 3 issues/);
});

test('the next action is judged by what it frees after the first', async () => {
  const db = {};
  for (const k of ['A', 'B', 'C']) db[k] = mk(k);
  db['T-1'] = mk('T-1', { blockedBy: ['A', 'B'] });
  db['T-2'] = mk('T-2', { blockedBy: ['B', 'C'] });
  const h = await healthReport([db['T-1'], db['T-2']], lookup(db), { now });
  const [first, second] = h.rootBlockers;
  assert.equal(first.together.length, 1);
  assert.deepEqual(h.rootBlockers.find((r) => r.key === 'C').frees, []);
  assert.ok(h.rootBlockers.length === 3 && second); // C is not offered a pair with B again: B is already used
});

test('a joint explanation lists only the tickets it frees, by their direct blockers', async () => {
  const db = { 'AP-1': mk('AP-1'), 'AP-2': mk('AP-2'), 'M-1': mk('M-1', { blockedBy: ['AP-1', 'AP-2'] }) };
  const t = mk('T-1', { blockedBy: ['M-1', 'AP-1', 'AP-2'] });
  const h = await healthReport([t, db['M-1']], lookup(db), { now });
  const joint = h.today.find((a) => a.alsoNeeded.length);
  assert.match(joint.needsLine, /^M-1 waits on AP-1 and AP-2$/);
  assert.doesNotMatch(joint.needsLine, /T-1/);
});

test('the map cap keeps what the top group frees and its partners, and the partners say "together"', async () => {
  const db = { 'AA-1': mk('AA-1', { assignee: 'Ana' }), 'AA-2': mk('AA-2', { assignee: 'Bea' }) };
  const many = Array.from({ length: 150 }, (_, i) => mk(`SS-${i}`, { blockedBy: [`RR-${i}`] }));
  many.forEach((_, i) => { db[`RR-${i}`] = mk(`RR-${i}`); });
  const pair = ['ZZ-1', 'ZZ-2'].map((k) => mk(k, { blockedBy: ['AA-1', 'AA-2'] })); // the pair frees two, more than any single blocker
  const open = [...many, ...pair];
  Object.assign(db, Object.fromEntries(open.map((i) => [i.key, i])));
  const h = await healthReport(open, lookup(db), { now, traceLimit: 200, lookupLimit: 400, nodeBudget: 600 });
  const g = h.graph, shown = new Set(g.nodes.map((n) => n.key));
  assert.ok(g.total > g.shown);
  for (const k of ['AA-1', 'AA-2', 'ZZ-1', 'ZZ-2']) assert.ok(shown.has(k), `${k} kept`);
  const top = g.nodes.find((n) => n.top);
  assert.deepEqual([top.freed, top.together.length], [2, 1]);
});

// ---- #4 flow ----
const st = (id, name, cat) => ({ id, name, statusCategory: { key: cat } });
const hist = (...rows) => rows.map(([d, f, fid, t, tid]) => ({ created: ago(d), items: [{ field: 'status', fromString: f, from: fid, toString: t, to: tid }] }));
const doneIssue = { key: 'D-1', fields: { summary: 'd', created: ago(30), resolutiondate: ago(0), status: st('3', 'Hecho', 'done') }, changelog: { histories: hist([0.5, 'Aguardando', '1', 'En curso', '2'], [0, 'En curso', '2', 'Hecho', '3']) } };

test('with no status list the report says which statuses it could not classify', () => {
  const r = flowReport([doneIssue], [], { now, statusesUnread: true });
  assert.ok(r.unclassifiedStatuses.includes('Aguardando'));
  assert.equal(r.partial.statusesUnread, true);
  const ok = flowReport([doneIssue], [], { now, statuses: [st('1', 'Aguardando', 'new'), st('2', 'En curso', 'indeterminate'), st('3', 'Hecho', 'done')] });
  assert.deepEqual(ok.unclassifiedStatuses, []);
  assert.equal(ok.cycleDays.p50, 0.5);
});

test('an open issue in a same-named status of another category does not change the history', () => {
  const open = [{ key: 'O-1', fields: { summary: 'o', created: ago(2), status: st('99', 'Aguardando', 'indeterminate') }, changelog: { histories: [] } }];
  const statuses = [st('1', 'Aguardando', 'new'), st('99', 'Aguardando', 'indeterminate'), st('2', 'En curso', 'indeterminate'), st('3', 'Hecho', 'done')];
  const r = flowReport([doneIssue], open, { now, statuses });
  assert.equal(r.cycleDays.p50, 0.5); // the finished issue left status 1 (backlog), whatever status 99 is called
});

test('the service marks an unread status list', async () => {
  const { readFileSync } = await import('node:fs');
  const svc = readFileSync(new URL('../src/service.js', import.meta.url), 'utf8');
  assert.match(svc, /statusesUnread: !Array\.isArray\(statuses\)/);
});

test('a cut-short blocker history that may hide a reopen is unknown, not an unblock', () => {
  const t = mk('T-1', { histories: [unlinkEv(10, 'BK-1')] });
  const cut = mk('BK-1', { done: true, fields: { statuscategorychangedate: hours(3) }, changelog: { total: 5, histories: [] } }); // finished again 3 h ago; the earlier reopen is missing
  const c = recentChanges([t], [cut], now);
  assert.deepEqual(c.becameUnblocked, []);
});

test('CSV import: a category stamp at import time does not replace the real finish date', async () => {
  const { completedAt, weeklyThroughput } = await import('../src/flow.js');
  const imp = mk('IM-1', { done: true, fields: { statuscategorychangedate: ago(1), resolutiondate: ago(50) } }); // no status change in the changelog
  assert.equal(completedAt(imp), Date.parse(ago(50)));
  assert.deepEqual(weeklyThroughput([imp], 8, now).map((x) => x > 0), [false, false, false, false, false, false, false, true]);
  const reopened = mk('IM-2', { done: true, fields: { statuscategorychangedate: ago(1), resolutiondate: ago(50) }, histories: [{ created: ago(1), items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] }] });
  assert.equal(completedAt(reopened), Date.parse(ago(1))); // a real transition backs the stamp
});
