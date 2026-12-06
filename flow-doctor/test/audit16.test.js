import test from 'node:test';
import assert from 'node:assert/strict';
import { recentChanges, crossProjectDone, healthReport, standupBrief, buildGraph } from '../src/core.js';
import { flowReport } from '../src/flow.js';
import { headline } from '../static/map/src/headline.js';
import { pickerMessage } from '../static/map/src/picker.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const ago = (d) => new Date(now - d * 86400000).toISOString();
const hours = (h) => new Date(now - h * 3600000).toISOString();
const link = (k, status) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k, ...(status ? { fields: { status: { statusCategory: { key: status } } } } : {}) } });
const mk = (key, o = {}) => ({
  key,
  fields: { summary: key, created: ago(60), assignee: o.assignee ? { displayName: o.assignee } : null, status: { name: o.done ? 'Done' : 'In Progress', statusCategory: { key: o.done ? 'done' : 'indeterminate' } }, issuelinks: (o.blockedBy ?? []).map((k) => link(k, o.embedded)), ...(o.fields ?? {}) },
  changelog: { total: 0, histories: o.histories ?? [] },
});
const lookup = (db) => async (k) => { if (!db[k]) { const e = new Error('nf'); e.status = 404; throw e; } return db[k]; };
const linkEv = (h, to) => ({ created: hours(h), items: [{ field: 'Link', toString: `This issue is blocked by ${to}` }] });
const unlinkEv = (h, from) => ({ created: hours(h), items: [{ field: 'Link', fromString: `This issue is blocked by ${from}` }] });

// ---- #1 stand-up changes ----
test('audit16 #1: removing a link to a finished blocker of another project is not an unblock', async () => {
  const t = mk('T-1', { histories: [unlinkEv(3, 'OT-1')] });
  const finished = mk('OT-1', { done: true, fields: { statuscategorychangedate: hours(8) } });
  const asked = [];
  const cross = await crossProjectDone([t], [], async (k) => { asked.push(k); return finished; }, { now });
  assert.deepEqual(asked, ['OT-1']); // the removed link's blocker is looked up even though no link points at it any more
  assert.deepEqual(recentChanges([t], cross.issues, now).becameUnblocked, []);
  // when the blocker could not be read, the removal is not proven to have unblocked anything
  assert.deepEqual(recentChanges([t], [], now).becameUnblocked, []);
});

test('audit16 #1: a link that already said Done is not "became blocked" when the lookup found nothing', () => {
  const t = mk('T-1', { blockedBy: ['OT-1'], embedded: 'done', histories: [linkEv(2, 'OT-1')] });
  assert.deepEqual(recentChanges([t], [], now).becameBlocked, []);
});

test('audit16 #1: an existing cross-project blocker reopened in the window blocks again', async () => {
  const t = mk('T-1', { blockedBy: ['OT-1'], embedded: 'indeterminate' });
  const reopened = mk('OT-1', { histories: [{ created: hours(4), items: [{ field: 'status', fromString: 'Done', toString: 'In Progress' }] }] });
  const cross = await crossProjectDone([t], [], async () => reopened, { now });
  assert.equal(cross.issues.length, 1); // open blockers of other projects are read too
  assert.deepEqual(recentChanges([t], cross.issues, now).becameBlocked, [{ issue: 'T-1', by: 'OT-1 (reopened)' }]);
});

test('audit16 #1: two blockers finishing in the window announce the issue once', () => {
  const t = mk('T-1', { blockedBy: ['B-1', 'B-2'], histories: [linkEv(40, 'B-1'), linkEv(40, 'B-2')] });
  const d = ['B-1', 'B-2'].map((k, i) => mk(k, { done: true, fields: { statuscategorychangedate: hours(5 + i) } }));
  const u = recentChanges([t], d, now).becameUnblocked;
  assert.equal(u.length, 1);
  assert.match(u[0].reason, /B-1 and B-2 were finished/);
});

// ---- #2 failed lookup is not "nothing" ----
test('audit16 #2: a blocker whose lookup failed never gives "Nothing needs unblocking today"', async () => {
  const t = mk('T-1', { blockedBy: ['RL-1'], embedded: 'indeterminate' });
  const get = async () => { const e = new Error('429'); e.status = 429; throw e; };
  const h = await healthReport([t], get, { now });
  assert.equal(h.blockedCount, 1);
  const brief = standupBrief({ ...h, partial: h.timedOut }, { becameBlocked: [], becameUnblocked: [], stillBlocked: [] });
  assert.ok(!brief.some((l) => /Nothing needs unblocking/.test(l)), brief.join(' | '));
  assert.ok(brief.some((l) => /could not be followed/.test(l)) || brief.some((l) => /partial/.test(l)));
});

// ---- #3 / #4 joint actions ----
test('audit16 #3: a ticket with a hidden extra blocker is not freed by its two visible approvals', async () => {
  const db = { 'AP-1': mk('AP-1', { assignee: 'Ana' }), 'AP-2': mk('AP-2', { assignee: 'Bea' }) }; // HID-1 is a 404
  const t = mk('T-1', { blockedBy: ['AP-1', 'AP-2', 'HID-1'] });
  const h = await healthReport([t], lookup(db), { now });
  const joint = h.today.find((a) => a.alsoNeeded.length);
  assert.ok(joint);
  assert.deepEqual(joint.jointFrees, []);
  assert.doesNotMatch(joint.line, /Together they free/);
});

test('audit16 #3: an intermediate ticket and the ticket waiting on it are not both counted as freed', async () => {
  const db = { 'AP-1': mk('AP-1'), 'AP-2': mk('AP-2'), 'M-1': mk('M-1', { blockedBy: ['AP-1', 'AP-2'] }) };
  const t = mk('T-1', { blockedBy: ['M-1', 'AP-1', 'AP-2'] });
  const h = await healthReport([t, db['M-1']], lookup(db), { now });
  const joint = h.today.find((a) => a.alsoNeeded.length);
  assert.deepEqual(joint.jointFrees, ['M-1']); // T-1 still waits on M-1
});

test('audit16 #4: the pair that frees three tickets comes before the pair that frees two', async () => {
  const db = {};
  ['A-1', 'A-2', 'B-1', 'B-2'].forEach((k) => { db[k] = mk(k, { assignee: k }); });
  const ts = [['T-1', 'A-1', 'A-2'], ['T-2', 'A-1', 'A-2'], ['T-3', 'B-1', 'B-2'], ['T-4', 'B-1', 'B-2'], ['T-5', 'B-1', 'B-2'], ['T-6', 'T-1'], ['T-7', 'T-2']].map(([k, ...b]) => mk(k, { blockedBy: b })); // A holds up four tickets but frees two
  const h = await healthReport(ts, lookup(db), { now });
  assert.deepEqual(h.today[0].jointFrees.sort(), ['T-3', 'T-4', 'T-5']);
  assert.ok(['B-1', 'B-2'].includes(h.rootBlockers[0].key));
  assert.ok(h.graph.nodes.find((n) => n.top).key.startsWith('B-')); // the map headlines the same group
});

test('audit16 minor: joint wording and the map headline name the whole group', async () => {
  const db = { 'A-1': mk('A-1', { assignee: 'Ana' }), 'A-2': mk('A-2', { assignee: 'Bea' }), 'A-3': mk('A-3', { assignee: 'Cy' }) };
  const h = await healthReport([mk('T-1', { blockedBy: ['A-1', 'A-2', 'A-3'] })], lookup(db), { now });
  const a = h.today[0];
  assert.doesNotMatch(a.why, /Clearing it alone/);
  const top = h.graph.nodes.find((n) => n.top);
  assert.equal(top.freed, 1); // the map shows what the group frees, not zero
  assert.match(headline(top), /Together they free 1 issue/);
  assert.match(headline({ ...top, freed: 0 }), /None frees anything alone/);
});

// ---- #5 custom workflow ----
test('audit16 #5: a backlog status no fetched issue sits in is read from the site status list', () => {
  const st = (name, cat) => ({ name, statusCategory: { key: cat } });
  const done = [{ key: 'D-1', fields: { summary: 'd', created: ago(30), resolutiondate: ago(1), status: st('Hecho', 'done') }, changelog: { histories: [[29, 'Aguardando', 'En curso'], [1, 'En curso', 'Hecho']].map(([a, f, t]) => ({ created: ago(a), items: [{ field: 'status', fromString: f, toString: t }] })) } }];
  // the issue was created in Aguardando and left it on day 1 after creation... here it waited 29 days: build it so waiting is long
  done[0].changelog.histories = [[1, 'Aguardando', 'En curso'], [0.5, 'En curso', 'Hecho']].map(([a, f, t]) => ({ created: ago(a), items: [{ field: 'status', fromString: f, toString: t }] }));
  const without = flowReport(done, [], { now });
  const withList = flowReport(done, [], { now, statuses: [st('Aguardando', 'new'), st('En curso', 'indeterminate'), st('Hecho', 'done')] });
  assert.ok(withList.cycleDays.p50 <= 0.51, `cycle ${withList.cycleDays.p50}`); // half a day of work, not the 29 waiting days
  assert.ok(without.cycleDays.p50 > 20); // without the list the unknown name counts as work: the gap the list closes
});

// ---- minors ----
test('audit16: the picker names why the list is partial', () => {
  assert.match(pickerMessage({ partial: true, why: 'cap', projects: [] }), /more projects than we list/);
  assert.match(pickerMessage({ partial: true, why: 'error', projects: [] }), /failed partway/);
  assert.match(pickerMessage({ partial: true, why: 'slow', projects: [] }), /slow/);
});

test('audit16: the map age qualifier is checked on a node that exists', () => {
  const cut = mk('C-1', { blockedBy: ['C-2'] }); cut.changelog = { total: 5, histories: [] };
  const g = buildGraph({ open: [cut], cache: new Map([['C-1', cut], ['C-2', mk('C-2')]]), rootBlockers: [], now });
  assert.equal(g.nodes.find((n) => n.key === 'C-1').idleEstimated, true);
});
