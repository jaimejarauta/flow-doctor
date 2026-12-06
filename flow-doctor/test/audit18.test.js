import test from 'node:test';
import assert from 'node:assert/strict';
import { recentChanges, healthReport } from '../src/core.js';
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
const unlinkEv = (h, from) => ({ created: hours(h), items: [{ field: 'Link', fromString: `This issue is blocked by ${from}` }] });
const linkEv = (h, to) => ({ created: hours(h), items: [{ field: 'Link', toString: `This issue is blocked by ${to}` }] });
const kinds = (c) => [c.becameBlocked, c.becameUnblocked, c.stillBlocked, c.unverified].map((x) => x.length);

test('audit18 #1: a blocker finished, then its link removed the same day, is one unblock', () => {
  const t = mk('T-1', { histories: [unlinkEv(3, 'BK-1')] });
  const b = mk('BK-1', { done: true, fields: { statuscategorychangedate: hours(6), resolutiondate: hours(6) } });
  const c = recentChanges([t], [b], now);
  assert.equal(c.becameUnblocked.length, 1);
  assert.equal(c.becameUnblocked[0].issue, 'T-1');
});

test('audit18 #1: two links removed while a third stays is one line, not two', () => {
  const t = mk('T-1', { blockedBy: ['BK-3'], histories: [unlinkEv(5, 'BK-1'), unlinkEv(4, 'BK-2')] });
  const c = recentChanges([t, mk('BK-1'), mk('BK-2'), mk('BK-3')], [], now);
  assert.equal(c.stillBlocked.filter((x) => x.issue === 'T-1').length, 1);
  assert.match(c.stillBlocked[0].reason, /BK-1.*BK-2/);
});

test('audit18 #1: a custom Done status reopened with no Resolution change is seen', () => {
  const t = mk('T-1', { blockedBy: ['BK-1'] });
  const b = mk('BK-1', { fields: { statuscategorychangedate: hours(3) }, histories: [{ created: hours(3), items: [{ field: 'status', from: '10', fromString: 'Accepted', toString: 'In Progress' }] }] });
  const c = recentChanges([t, b], [], now, 24, { statuses: [{ id: '10', name: 'Accepted', statusCategory: { key: 'done' } }] });
  assert.equal(c.becameBlocked.length, 1);
  // Without the site's status list, "Accepted" cannot be placed: the change is unconfirmed, not a reopen (audit 19)
  const u = recentChanges([t, b], [], now);
  assert.deepEqual([u.becameBlocked.length, u.unverified.length], [0, 1]);
});

test('audit18 #2: an unreadable old blocker plus a new one is not "already blocked"', () => {
  const t = mk('T-1', { blockedBy: ['OT-1', 'BK-2'], histories: [linkEv(3, 'BK-2')] });
  const c = recentChanges([t, mk('BK-2')], [], now); // OT-1 is not fetched: unknown
  const text = JSON.stringify(c);
  assert.doesNotMatch(text, /was already blocked by/);
});

test('audit18 #3: the second action reports what it frees on top of the first', async () => {
  const db = {};
  for (const k of ['A', 'B', 'C']) db[k] = mk(k);
  const ts = [mk('T-1', { blockedBy: ['A', 'B'] }), mk('T-2', { blockedBy: ['A', 'B'] }), mk('T-3', { blockedBy: ['A', 'B'] }), mk('T-4', { blockedBy: ['B', 'C'] })];
  const h = await healthReport(ts, lookup(db), { now });
  const second = h.today[1];
  assert.equal(second.issue, 'C');
  assert.deepEqual(second.jointFrees, ['T-4']);
  assert.doesNotMatch(second.why, /frees nothing/);
});

test('audit18 #3: a later pair is judged on top of an earlier action', async () => {
  const db = {};
  for (const k of ['A', 'B', 'C', 'D']) db[k] = mk(k);
  const ts = [mk('T-1', { blockedBy: ['A', 'B'] }), mk('T-2', { blockedBy: ['A', 'B'] }), mk('T-3', { blockedBy: ['A', 'B'] }), mk('T-4', { blockedBy: ['B', 'C', 'D'] }), mk('T-5', { blockedBy: ['B', 'C', 'D'] })];
  const h = await healthReport(ts, lookup(db), { now });
  const second = h.today[1];
  assert.deepEqual([second.issue, ...second.alsoNeeded].sort(), ['C', 'D']);
  assert.equal(second.jointFrees.length, 2);
});

test('audit18 #4: an unfamiliar backlog status seen only on open work is flagged, not silently overdue', () => {
  const st = (id, name, cat) => ({ id, name, statusCategory: { key: cat } });
  const hist = (...rows) => rows.map(([d, f, fid, t, tid]) => ({ created: ago(d), items: [{ field: 'status', fromString: f, from: fid, toString: t, to: tid }] }));
  const done = { key: 'D-1', fields: { summary: 'd', created: ago(30), resolutiondate: ago(0), status: st('3', 'Hecho', 'done') }, changelog: { histories: hist([0.5, 'Backlog', '1', 'En curso', '2'], [0, 'En curso', '2', 'Hecho', '3']) } };
  const open = { key: 'O-1', fields: { summary: 'o', created: ago(30), status: st('2', 'En curso', 'indeterminate') }, changelog: { histories: hist([1 / 24, 'Ideas', '7', 'En curso', '2']) } };
  const r = flowReport([done], [open], { now, statusesUnread: true });
  assert.ok(r.unclassifiedStatuses.includes('Ideas'));
  assert.ok(r.aging[0].unclassified.includes('Ideas'));
  assert.match(r.aging[0].note, /may be too high/);
});

test('audit18 minor: two statuses with the same name keep separate rows', () => {
  const st = (id, name, cat) => ({ id, name, statusCategory: { key: cat } });
  const h = (d, f, fid, t, tid) => ({ created: ago(d), items: [{ field: 'status', fromString: f, from: fid, toString: t, to: tid }] });
  const done = { key: 'D-1', fields: { summary: 'd', created: ago(5), resolutiondate: ago(0), status: st('3', 'Done', 'done') }, changelog: { histories: [h(4, 'To Do', '0', 'Review', '1'), h(3.17, 'Review', '1', 'Review', '2'), h(2.33, 'Review', '2', 'Done', '3')] } };
  const r = flowReport([done], [], { now, statuses: [st('0', 'To Do', 'new'), st('1', 'Review', 'indeterminate'), st('2', 'Review', 'indeterminate'), st('3', 'Done', 'done')] });
  assert.equal(r.byStatus.filter((x) => x.status === 'Review').length, 2);
});

test('audit19: a blocker that started work and moved on inside the window is not "reopened"', () => {
  const t = mk('T-1', { blockedBy: ['BK-1'] });
  const ev = (h, f, to) => ({ created: hours(h), items: [{ field: 'status', fromString: f, toString: to }] });
  const b = mk('BK-1', { fields: { statuscategorychangedate: hours(5) }, histories: [ev(5, 'Product Backlog', 'In Progress'), ev(2, 'In Progress', 'In Review')] });
  const c = recentChanges([t, b], [], now);
  assert.doesNotMatch(JSON.stringify(c), /reopened/);
});

test('audit19: open issues are searched with statuscategorychangedate, so a custom-Done reopen can be seen', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/service.js', import.meta.url), 'utf8').match(/const FIELDS = '([^']*)'/)[1], /statuscategorychangedate/);
});

test('audit19: finish, unlink, then a new blocker is "briefly unblocked", not "stayed blocked"', () => {
  const t = mk('T-1', { blockedBy: ['BK-2'], histories: [unlinkEv(5, 'BK-1'), linkEv(1, 'BK-2')] });
  const c = recentChanges([t, mk('BK-2')], [mk('BK-1', { done: true, fields: { statuscategorychangedate: hours(8), resolutiondate: hours(8) } })], now);
  assert.match(JSON.stringify(c.stillBlocked), /briefly unblocked/);
});

test('audit19: finish plus a new blocker does not say "still waits on" the same issue twice', () => {
  const t = mk('T-1', { blockedBy: ['BK-1', 'BK-2'], histories: [linkEv(0.5, 'BK-2')] });
  const c = recentChanges([t, mk('BK-2')], [mk('BK-1', { done: true, fields: { statuscategorychangedate: hours(8), resolutiondate: hours(8) } })], now);
  const r = c.stillBlocked[0].reason;
  assert.doesNotMatch(r, /now also waits on BK-2, but it still waits on BK-2/);
});

test('audit19: a renamed or Spanish inward label is read from the changelog; other link kinds are ignored', () => {
  const sp = { created: hours(2), items: [{ field: 'Link', toString: 'Esta incidencia es bloqueada por BK-1' }] };
  const rel = { created: hours(2), items: [{ field: 'Link', toString: 'This issue relates to BK-9' }] };
  const t = mk('T-1', { blockedBy: ['BK-1'], histories: [sp, rel] });
  t.fields.issuelinks[0].type = { name: 'Blocks', inward: 'es bloqueada por' };
  const c = recentChanges([t, mk('BK-1')], [], now);
  assert.equal(c.becameBlocked.length, 1);
  assert.doesNotMatch(JSON.stringify(c), /BK-9|undefined|null/);
});
