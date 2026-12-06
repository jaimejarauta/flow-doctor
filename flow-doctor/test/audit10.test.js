import test from 'node:test';
import assert from 'node:assert/strict';
import { recentChanges, healthReport } from '../src/core.js';
import { thenText } from '../src/frontend/then.js';
import { pickerMessage } from '../static/map/src/picker.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const ago = (d) => new Date(now - d * 86400000).toISOString();
const hours = (h) => new Date(now - h * 3600000).toISOString();
const link = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
const mk = (key, o = {}) => ({
  key,
  fields: { summary: key, created: ago(60), assignee: o.assignee ? { displayName: o.assignee } : null, status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } }, issuelinks: (o.blockedBy ?? []).map(link) },
  changelog: { total: 0, histories: o.histories ?? [] },
});
const lookup = (db) => async (k) => { if (!db[k]) { const e = new Error('nf'); e.status = 404; throw e; } return db[k]; };

test('audit10 #1/#2 (audit15 #6): a chain of joint approvals is split into pairs that each free a ticket', async () => {
  const db = {};
  ['AP-1', 'AP-2', 'AP-3', 'AP-4'].forEach((k, i) => { db[k] = mk(k, { assignee: ['Ana', 'Bea', 'Cy', 'Di'][i] }); });
  db['T-1'] = mk('T-1', { blockedBy: ['AP-1', 'AP-2'] });
  db['T-2'] = mk('T-2', { blockedBy: ['AP-2', 'AP-3'] });
  db['T-3'] = mk('T-3', { blockedBy: ['AP-3', 'AP-4'] });
  const h = await healthReport([db['T-1'], db['T-2'], db['T-3']], lookup(db), { now });
  const [first, second] = h.today; // the first card is a pair that really frees a ticket, not all four owners
  assert.deepEqual([first.issue, ...first.alsoNeeded].sort(), ['AP-1', 'AP-2']);
  assert.match(first.ownerLine, /Ana to clear AP-1/); assert.match(first.ownerLine, /Bea to clear AP-2/);
  assert.doesNotMatch(first.ownerLine, /Cy|Di/);
  assert.deepEqual(first.jointFrees, ['T-1']);
  assert.match(first.needsLine, /T-1 waits on AP-[12] and AP-[12]/);
  assert.deepEqual([second.issue, ...second.alsoNeeded].sort(), ['AP-3', 'AP-4']);
});

test('audit10 #3: issue-days stays fast on deep layered graphs', async () => {
  for (const [layers, width] of [[21, 2], [23, 2]]) { // 43 and 47 issues: each layer links to both issues of the layer below
    const db = { 'RT-0': mk('RT-0', { assignee: 'Ana' }) };
    const histories = (ks) => ks.map((k) => ({ created: ago(5), items: [{ field: 'Link', toString: `This issue is blocked by ${k}` }] }));
    let prev = ['RT-0'];
    for (let l = 1; l <= layers; l++) {
      const cur = Array.from({ length: l === layers ? 1 : width }, (_, i) => `LY${l}-${i}`);
      cur.forEach((k) => { db[k] = mk(k, { blockedBy: prev, histories: histories(prev) }); });
      prev = cur;
    }
    const open = Object.values(db).filter((i) => i.key !== 'RT-0');
    const t0 = Date.now();
    const h = await healthReport(open, lookup(db), { now, nodeBudget: 500, traceLimit: 50 });
    assert.ok(Date.now() - t0 < 200, `took ${Date.now() - t0} ms`);
    assert.equal(h.rootBlockers[0].key, 'RT-0');
    assert.ok(h.rootBlockers[0].issueDaysWaiting > 0);
  }
});

test('audit10 #4: removing the old blocker before adding the new one was briefly unblocked', () => {
  const histories = [
    { created: hours(10), items: [{ field: 'Link', fromString: 'This issue is blocked by OLD-1' }] },
    { created: hours(5), items: [{ field: 'Link', toString: 'This issue is blocked by NEW-1' }] },
  ];
  const c = recentChanges([mk('T-1', { blockedBy: ['NEW-1'], histories }), mk('NEW-1'), mk('OLD-1')], [], now);
  assert.equal(c.stillBlocked.length, 1);
  assert.match(c.stillBlocked[0].reason, /briefly unblocked/);
});

test('audit11 #1: reach walk stays fast with six release stages, many links and one backward link', async () => {
  const db = { 'RT-0': mk('RT-0', { assignee: 'Ana' }) };
  const stages = Array.from({ length: 6 }, (_, s) => Array.from({ length: 6 }, (_, i) => `S${s}-${i}`)); // 36 issues, fully linked stage to stage
  let prev = ['RT-0'];
  for (const st of stages) { st.forEach((k) => { db[k] = mk(k, { blockedBy: prev }); }); prev = st; }
  db['S0-0'] = mk('S0-0', { blockedBy: ['RT-0', 'S5-0'] }); // one backward link closes a loop
  const open = Object.values(db).filter((i) => i.key !== 'RT-0');
  const t0 = Date.now();
  const h = await healthReport(open, lookup(db), { now, nodeBudget: 500, traceLimit: 50 });
  assert.ok(Date.now() - t0 < 200, `took ${Date.now() - t0} ms`);
  assert.equal(h.cycle, true);
});

test('audit11 #2: a joint action lists every prerequisite of each ticket, even one with its own action', async () => {
  const db = {};
  ['AP-1', 'AP-2', 'AP-3'].forEach((k, i) => { db[k] = mk(k, { assignee: ['Ana', 'Bea', 'Cy'][i] }); });
  db['T-1'] = mk('T-1', { blockedBy: ['AP-1'] });
  db['T-2'] = mk('T-2', { blockedBy: ['AP-1', 'AP-2', 'AP-3'] });
  const h = await healthReport([db['T-1'], db['T-2']], lookup(db), { now });
  const joint = h.rootBlockers.find((r) => r.needsLine);
  assert.match(joint.needsLine, /T-2 waits on AP-1, AP-2 and AP-3/);
});

test('audit11 #3: a second old blocker removed later means the ticket never was unblocked', () => {
  const histories = [
    { created: hours(10), items: [{ field: 'Link', fromString: 'This issue is blocked by OLD-1' }] },
    { created: hours(7), items: [{ field: 'Link', toString: 'This issue is blocked by NEW-1' }] },
    { created: hours(5), items: [{ field: 'Link', fromString: 'This issue is blocked by OLD-2' }] },
  ];
  const c = recentChanges([mk('T-1', { blockedBy: ['NEW-1'], histories }), mk('NEW-1'), mk('OLD-1'), mk('OLD-2')], [], now);
  assert.equal(c.stillBlocked.length, 1);
  assert.match(c.stillBlocked[0].reason, /stayed blocked/);
});

test('audit12: a temporary blocker spanning the whole handoff means it stayed blocked', () => {
  const histories = [
    { created: hours(12), items: [{ field: 'Link', toString: 'This issue is blocked by TMP-1' }] },
    { created: hours(10), items: [{ field: 'Link', fromString: 'This issue is blocked by OLD-1' }] },
    { created: hours(5), items: [{ field: 'Link', toString: 'This issue is blocked by NEW-1' }] },
    { created: hours(3), items: [{ field: 'Link', fromString: 'This issue is blocked by TMP-1' }] },
  ];
  const c = recentChanges([mk('T-1', { blockedBy: ['NEW-1'], histories }), mk('NEW-1'), mk('OLD-1'), mk('TMP-1')], [], now);
  assert.equal(c.stillBlocked.length, 1);
  assert.match(c.stillBlocked[0].reason, /stayed blocked/);
});

test('audit12: the Health Then row names every approval each ticket needs, as the stand-up does', async () => {
  const db = {};
  ['AP-1', 'AP-2', 'AP-3'].forEach((k, i) => { db[k] = mk(k, { assignee: ['Ana', 'Bea', 'Cy'][i] }); });
  db['T-1'] = mk('T-1', { blockedBy: ['AP-2', 'AP-3'] });
  db['T-2'] = mk('T-2', { blockedBy: ['AP-1', 'AP-2', 'AP-3'] });
  db['T-0'] = mk('T-0', { blockedBy: ['AP-1'] });
  const h = await healthReport(['T-0', 'T-1', 'T-2'].map((k) => db[k]), lookup(db), { now });
  const [first] = h.today; // clearing all three frees the most (T-0, T-1 and T-2), so it leads even though AP-1 also frees T-0 alone
  const text = thenText(first);
  for (const k of ['AP-1', 'AP-2', 'AP-3']) assert.match(text, new RegExp(`T-2 waits on[^;]*${k}`));
  assert.match(text, /^Clear AP-1, AP-2 and AP-3 together|^Clear AP-[123] and AP-[123]/);
});

test('audit12: the map picker says Jira was slow instead of "No projects found" on a partial read', () => {
  const slow = 'Jira was slow; the project list may be incomplete';
  assert.equal(pickerMessage({ partial: true, projects: [] }), slow);
  assert.equal(pickerMessage({ partial: true, projects: [{ key: 'A' }] }), slow);
  assert.equal(pickerMessage({ partial: false, projects: [] }), 'No projects found for your account.');
  assert.equal(pickerMessage({ partial: false, projects: [{ key: 'A' }] }), null);
});
