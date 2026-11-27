import test from 'node:test';
import assert from 'node:assert/strict';
import { stuckReport, traceBlockers, similarIssues, daysInStatus } from '../src/core.js';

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
