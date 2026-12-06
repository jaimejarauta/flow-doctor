import test from 'node:test';
import assert from 'node:assert/strict';
import { recentChanges, crossProjectDone, healthReport, buildGraph, traceBlockers } from '../src/core.js';
import { flowReport } from '../src/flow.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const ago = (d) => new Date(now - d * 86400000).toISOString();
const hours = (h) => new Date(now - h * 3600000).toISOString();
const link = (k, status) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k, ...(status ? { fields: { status: { statusCategory: { key: status } } } } : {}) } });
const mk = (key, o = {}) => ({
  key,
  fields: { summary: key, created: ago(60), assignee: o.assignee ? { displayName: o.assignee } : null, status: { name: o.done ? 'Done' : 'In Progress', statusCategory: { key: o.done ? 'done' : 'indeterminate' } }, issuelinks: (o.blockedBy ?? []).map((k) => link(k)), ...(o.fields ?? {}) },
  changelog: { total: 0, histories: o.histories ?? [] },
});
const lookup = (db) => async (k) => { if (!db[k]) { const e = new Error('nf'); e.status = 404; throw e; } return db[k]; };
const linkEv = (h, to) => ({ created: hours(h), items: [{ field: 'Link', toString: `This issue is blocked by ${to}` }] });
const unlinkEv = (h, from) => ({ created: hours(h), items: [{ field: 'Link', fromString: `This issue is blocked by ${from}` }] });

// ---- #5 stand-up changes ----
test('audit15 #5: a link added to an already finished blocker is not an unblock', () => {
  const d = mk('BK-1', { done: true, fields: { statuscategorychangedate: hours(5) } }); // finished 5 h ago
  const t = mk('T-1', { blockedBy: ['BK-1'], histories: [linkEv(2, 'BK-1')] }); // link added 2 h ago, after it finished
  const c = recentChanges([t], [d], now);
  assert.deepEqual(c.becameUnblocked, []);
  const pre = mk('T-2', { blockedBy: ['BK-1'], histories: [linkEv(9, 'BK-1')] }); // link existed when it finished
  assert.equal(recentChanges([pre], [d], now).becameUnblocked.length, 1);
});

test('audit15 #5: a blocker finished in the window and its link removed later is one unblock (audit 18)', () => {
  const d = mk('BK-1', { done: true, fields: { statuscategorychangedate: hours(8) } });
  const t = mk('T-1', { histories: [unlinkEv(3, 'BK-1')] }); // removed 3 h ago, blocker finished 8 h ago
  const c = recentChanges([t], [d], now);
  assert.deepEqual([c.becameUnblocked.length, c.stillBlocked.length], [1, 0]);
  const old = mk('BK-0', { done: true, fields: { statuscategorychangedate: hours(60) } }); // finished long before the window: removing its link frees nothing new
  assert.deepEqual(recentChanges([mk('T-0', { histories: [unlinkEv(3, 'BK-0')] })], [old], now).becameUnblocked, []);
  const open = mk('BK-2');
  const t2 = mk('T-2', { histories: [unlinkEv(3, 'BK-2')] });
  assert.equal(recentChanges([t2, open], [], now).becameUnblocked.length, 1); // an open blocker's link removed is still a real unblock
});

test('audit15 #5: a blocker reopened in the window blocks again', () => {
  const b = mk('BK-1', { histories: [{ created: hours(4), items: [{ field: 'status', fromString: 'Done', toString: 'In Progress' }] }] });
  const t = mk('T-1', { blockedBy: ['BK-1'] });
  const c = recentChanges([t, b], [], now);
  assert.deepEqual(c.becameBlocked, [{ issue: 'T-1', by: 'BK-1 (reopened)' }]);
  const old = mk('BK-2', { histories: [{ created: hours(40), items: [{ field: 'status', fromString: 'Done', toString: 'To Do' }] }] });
  assert.equal(recentChanges([mk('T-2', { blockedBy: ['BK-2'] }), old], [], now).becameBlocked.length, 0);
});

test('audit15 #5: the status-category change date outranks the Resolution date, as in the forecast', () => {
  // category change 40 h ago (outside the window), Resolution date 2 h ago (inside): the forecast would say 40 h ago
  const d = mk('BK-1', { done: true, fields: { statuscategorychangedate: hours(40), resolutiondate: hours(2) } });
  assert.equal(recentChanges([mk('T-1', { blockedBy: ['BK-1'] })], [d], now).becameUnblocked.length, 0);
});

test('audit15 #5: finished blockers of other projects are looked up so their finish counts', async () => {
  const t = { ...mk('T-1'), fields: { ...mk('T-1').fields, issuelinks: [link('OTH-9', 'done')] } };
  const fin = mk('OTH-9', { done: true, fields: { statuscategorychangedate: hours(3) } });
  const r = await crossProjectDone([t], [], async (k) => (k === 'OTH-9' ? fin : null));
  assert.equal(r.complete, true);
  assert.equal(recentChanges([t], r.issues, now).becameUnblocked.length, 1);
  assert.equal(recentChanges([t], [], now).becameUnblocked.length, 0); // without the lookup the finish was invisible
  const failed = await crossProjectDone([t], [], async () => { const e = new Error('rl'); e.status = 429; throw e; });
  assert.equal(failed.complete, false); // and the caller can say the check was incomplete
});

// ---- #6 joint groups ----
test('audit15 #6: a ticket waiting on A and B and another on B and C does not demand all three first', async () => {
  const db = {};
  ['A', 'B', 'C'].forEach((k, i) => { db[`AP-${k}`] = mk(`AP-${k}`, { assignee: ['Ana', 'Bea', 'Cy'][i] }); });
  db['T-1'] = mk('T-1', { blockedBy: ['AP-A', 'AP-B'] });
  db['T-2'] = mk('T-2', { blockedBy: ['AP-B', 'AP-C'] });
  const h = await healthReport([db['T-1'], db['T-2']], lookup(db), { now });
  const first = h.today[0];
  assert.equal(first.alsoNeeded.length, 1); // a pair, never the whole set of three
  assert.equal(first.jointFrees.length, 1);
  assert.match(first.needsLine, /^T-\d waits on AP-[A-C] and AP-[A-C]$/);
});

test('audit15 #6: 500 issues sharing 50 approvals give short actions that name only what each pair frees', async () => {
  const db = {};
  for (let i = 0; i < 50; i++) db[`AP-${i}`] = mk(`AP-${i}`, { assignee: `Person ${i}` });
  const open = [];
  for (let i = 0; i < 500; i++) { const t = mk(`T-${i}`, { blockedBy: [`AP-${i % 50}`, `AP-${(i + 1) % 50}`] }); open.push(t); }
  const h = await healthReport(open, lookup(db), { now, traceLimit: 500, nodeBudget: 5000 });
  for (const t of h.today) {
    assert.ok(t.line.length < 600 && t.ownerLine.length < 600, `line ${t.line.length}`);
    assert.ok(t.alsoNeeded.length <= 1, `group of ${t.alsoNeeded.length + 1}`);
  }
  assert.match(h.today[0].needsLine, /wait/);
});

// ---- #7 issue-days ----
test('audit15 #7: issue-days is worded as link age, and says when links could not be dated', async () => {
  // blocker was Done for 38 of the 40 days and reopened yesterday: the link is old, the wait was not
  const root = mk('RT-1', { assignee: 'Ana', histories: [{ created: ago(1), items: [{ field: 'status', fromString: 'Done', toString: 'In Progress' }] }] });
  const t = mk('T-1', { blockedBy: ['RT-1'], histories: [{ created: ago(40), items: [{ field: 'Link', toString: 'This issue is blocked by RT-1' }] }] });
  const h = await healthReport([t, root], lookup({ 'RT-1': root, 'T-1': t }), { now });
  const c = h.today[0];
  assert.doesNotMatch(c.line, /held up|blocked for/);
  assert.match(c.line, /links to it have stood for about 40 issue-days, counted from when each link was added/);
  const undated = await healthReport([mk('T-2', { blockedBy: ['RT-2'] })], lookup({ 'RT-2': mk('RT-2') }), { now });
  assert.deepEqual([undated.today[0].issueDaysKnown, undated.today[0].issueDaysTotal], [0, 1]);
  assert.match(undated.today[0].why, /could not date the links/);
});

// ---- #8 workflow names ----
test('audit15 #8: a localized or custom backlog status is not active work', () => {
  const st = (name, cat) => ({ name, statusCategory: { key: cat } });
  const mkd = (key, steps, status) => ({ key, fields: { summary: key, created: ago(30), resolutiondate: ago(3), status }, changelog: { histories: steps.map(([a, f, t]) => ({ created: ago(a), items: [{ field: 'status', fromString: f, toString: t }] })) } });
  // Backlog 17 days, started 3 days before completion. "Aguardando" is in no name list: its category comes from an open issue sitting in it.
  const done = [mkd('D-1', [[13, 'Aguardando', 'En curso'], [10, 'En curso', 'En revision'], [3, 'En revision', 'Hecho']], st('Hecho', 'done'))];
  const open = [{ key: 'O-1', fields: { summary: 'o', created: ago(5), status: st('Aguardando', 'new') }, changelog: { histories: [] } }, { key: 'O-2', fields: { summary: 'p', created: ago(5), status: st('En curso', 'indeterminate') }, changelog: { histories: [] } }];
  const r = flowReport(done, open, { now });
  assert.equal(r.sample, 1);
  assert.ok(r.cycleDays.p50 <= 10.01, `cycle ${r.cycleDays.p50}`); // work started 10 days before completion, never at creation (27 days)
  assert.equal(r.flowEfficiencyPct, 30); // 3 days of work, 7 days in review; the backlog days count as neither
  assert.deepEqual(r.waitingStatuses, ['En revision']); // the names counted as waiting are exposed
  assert.ok(Array.isArray(r.waitingStatuses));
  // The plain localized names work with no help from Jira.
  const plain = flowReport([mkd('D-2', [[13, 'Pendiente', 'En curso'], [3, 'En curso', 'Hecho']], st('Hecho', 'done'))], [], { now });
  assert.ok(plain.cycleDays.p50 <= 10.01);
});

// ---- #9 one failed lookup ----
test('audit15 #9: a rate-limited blocker lookup keeps the rest of the report and marks that blocker unchecked', async () => {
  const db = { 'AP-1': mk('AP-1', { assignee: 'Ana' }) };
  const t1 = { ...mk('T-1'), fields: { ...mk('T-1').fields, issuelinks: [link('AP-1')] } };
  const t2 = { ...mk('T-2'), fields: { ...mk('T-2').fields, issuelinks: [link('RL-1')] } };
  const get = async (k) => { if (k === 'RL-1') { const e = new Error('Jira 429'); e.status = 429; throw e; } return lookup(db)(k); };
  const h = await healthReport([t1, t2], get, { now });
  assert.equal(h.rootBlockers[0].key, 'AP-1'); // what was read is kept
  assert.deepEqual(h.unverifiedBlocked, ['T-2']); // and the failed one is flagged, not hidden or dropped
  assert.equal(h.timedOut, true);
  const consent = async () => { const e = new Error('Jira 401'); e.status = 401; throw e; };
  await assert.rejects(() => healthReport([t2], consent, { now }), /401/); // consent still reaches Forge
  await assert.rejects(() => traceBlockers('RL-1', get), /429|rate/i); // the issue asked about reports its own error
});

// ---- #10 / #13 map ----
test('audit15 #10: a Done blocker is marked as finished on its edge', async () => {
  const open = [mk('T-1', { blockedBy: ['BK-1', 'BK-2'] })];
  const cache = new Map([['T-1', open[0]], ['BK-1', mk('BK-1', { done: true })], ['BK-2', mk('BK-2')]]);
  const g = buildGraph({ open, cache, rootBlockers: [], now });
  assert.deepEqual(g.edges.map((e) => [e.to, e.done]).sort(), [['BK-1', true], ['BK-2', false]]);
});

test('audit15 #13: the map keeps the age qualifier and colours only edges inside one loop', () => {
  const cut = mk('C-1'); cut.changelog = { total: 5, histories: [] }; // history cut short
  const g = buildGraph({ open: [cut], cache: new Map([['C-1', cut]]), rootBlockers: [], now });
  assert.equal(g.nodes.find((n) => n.key === 'C-1')?.idleEstimated ?? true, true);
  // two separate loops (A<->B, C<->D) joined by one arrow B -> C
  const o = [mk('A', { blockedBy: ['B'] }), mk('B', { blockedBy: ['A', 'C'] }), mk('C', { blockedBy: ['D'] }), mk('D', { blockedBy: ['C'] })];
  const g2 = buildGraph({ open: o, cache: new Map(o.map((i) => [i.key, i])), rootBlockers: [], now });
  const e = (f, t) => g2.edges.find((x) => x.from === f && x.to === t);
  assert.equal(e('B', 'C').loop, false);
  assert.equal(e('A', 'B').loop, true);
  assert.equal(e('C', 'D').loop, true);
});

// ---- #14 partial states ----
test('audit15 #14: a hidden blocker is reported even when it is the only blocker', async () => {
  const t = { ...mk('T-1'), fields: { ...mk('T-1').fields, issuelinks: [link('HID-1')] } };
  const h = await healthReport([t], lookup({}), { now }); // 404 for HID-1
  assert.deepEqual(h.restrictedBlockers, ['HID-1']);
});
