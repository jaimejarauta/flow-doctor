import test from 'node:test';
import assert from 'node:assert/strict';
import { recentChanges, standupBrief } from '../src/core.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const hours = (h) => new Date(now - h * 3600000).toISOString();
const link = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
const inProg = { name: 'In Progress', statusCategory: { key: 'indeterminate' } };
const doneSt = { name: 'Done', statusCategory: { key: 'done' } };
const mk = (key, o = {}) => ({
  key,
  fields: { summary: key, created: hours(24 * 60), status: o.status ?? inProg, statuscategorychangedate: o.doneAt, issuelinks: (o.blockedBy ?? []).map(link) },
  changelog: { total: 0, histories: o.histories ?? [] },
});

test('audit20 #1: a replacement that was Done until it reopened leaves a real gap, and the spoken result says so', () => {
  const t = mk('T-1', { blockedBy: ['OLD-1', 'NEW-1'], histories: [{ created: hours(20), items: [{ field: 'Link', toString: 'This issue is blocked by NEW-1' }] }] });
  const old = mk('OLD-1', { status: doneSt, doneAt: hours(18) });
  const nw = mk('NEW-1', { histories: [{ created: hours(10), items: [{ field: 'status', from: '3', fromString: 'Done', to: '2', toString: 'In Progress' }] }] });
  const c = recentChanges([t, nw], [old], now);
  assert.equal(c.stillBlocked.length, 1);
  assert.match(c.stillBlocked[0].reason, /briefly unblocked/);
  assert.doesNotMatch(c.stillBlocked[0].reason, /stayed blocked/);
});

test('audit20 #1: a replacement that was open the whole time still means it stayed blocked', () => {
  const t = mk('T-1', { blockedBy: ['OLD-1', 'NEW-1'], histories: [{ created: hours(20), items: [{ field: 'Link', toString: 'This issue is blocked by NEW-1' }] }] });
  const c = recentChanges([t, mk('NEW-1')], [mk('OLD-1', { status: doneSt, doneAt: hours(18) })], now);
  assert.match(c.stillBlocked[0].reason, /stayed blocked/);
});

test('audit20: the blocker scenario carries the small-sample warning', async () => {
  const { healthReport } = await import('../src/core.js');
  const lookup = async () => { const e = new Error('nf'); e.status = 404; throw e; };
  const a = { ...mk('A', {}), fields: { ...mk('A').fields, created: hours(24 * 30) } };
  const t = mk('T-1', { blockedBy: ['A'] });
  const h = await healthReport([a, t], lookup, { now, impact: () => 7, impactSmall: true });
  assert.match(h.today[0].deliveryImpactCaveat, /treat it as rough/);
});
