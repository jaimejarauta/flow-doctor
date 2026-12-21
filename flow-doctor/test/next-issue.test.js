import test from 'node:test';
import assert from 'node:assert/strict';

// A mocked Jira site answers every search with the same issues; the finished search is empty.
const run = async (issues, down = false) => {
  const { default: api } = await import('@forge/api');
  const { nextIssue } = await import('../src/service.js');
  const orig = api.asUser;
  api.asUser = () => ({ requestJira: async (route) => { if (down) return { ok: false, status: 503, json: async () => ({}) }; const u = String(route.value ?? route); const body = u.includes('/search/jql') ? { issues: /statusCategory(%20|\+)%3D(%20|\+)Done/.test(u) ? [] : issues } : null; return body ? { ok: true, json: async () => body } : { ok: false, status: 404, json: async () => ({}) }; } });
  try { return await nextIssue({ projectKey: 'ab' }); } finally { api.asUser = orig; }
};
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const st = { name: 'In Progress', statusCategory: { key: 'indeterminate' } };
const issue = (n, { owner, blockedBy = [], age = 10 } = {}) => ({ key: `AB-${n}`, fields: { summary: `issue ${n}`, created: day(age), status: st, assignee: owner ? { displayName: owner } : null,
  issuelinks: blockedBy.map((b) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: `AB-${b}`, fields: { status: st } } })) }, changelog: { total: 0, histories: [] } });

test('next issue: the unowned root blocker that frees the most, not the oldest ticket and not one a person owns', async () => {
  // AB-1 is the oldest issue and frees nothing. AB-2 (Ana) frees three, AB-3 (nobody) frees two.
  const r = await run([issue(1, { age: 90 }), issue(2, { owner: 'Ana' }), issue(3), issue(4, { blockedBy: [2] }), issue(5, { blockedBy: [2] }), issue(6, { blockedBy: [2] }), issue(7, { blockedBy: [3] }), issue(8, { blockedBy: [3] })]);
  assert.equal(r.project, 'AB');
  assert.equal(r.pick.issue, 'AB-3');
  assert.deepEqual(r.pick.frees, ['AB-7', 'AB-8']);
  assert.match(r.pick.why, /nobody owns it\. Clearing it frees AB-7, AB-8\./);
  assert.deepEqual(r.heldByPeople, [{ issue: 'AB-2', assignee: 'Ana', frees: ['AB-4', 'AB-5', 'AB-6'], conditionalFrees: [], prerequisites: [] }]);
  assert.equal(r.state, 'clear');
  assert.equal(r.message, null);
  assert.deepEqual(r.insteadOf, { issue: 'AB-1', summary: 'issue 1', blocked: false, frees: [] });
});

test('next issue: no pick when every blocker is owned, or nothing is blocked', async () => {
  const owned = await run([issue(1, { owner: 'Ana' }), issue(2, { blockedBy: [1] })]);
  assert.equal(owned.pick, null);
  assert.match(owned.message, /owned by a person/);
  assert.equal(owned.heldByPeople[0].issue, 'AB-1');
  const byAge = await run([issue(1, { blockedBy: [2], age: 90 }), issue(2)]); // the oldest ticket waits on the pick: an agent going by age would sit blocked
  assert.deepEqual([byAge.pick.issue, byAge.insteadOf.issue, byAge.insteadOf.blocked], ['AB-2', 'AB-1', true]);
  const calm = await run([issue(1), issue(2)]);
  assert.equal(calm.pick, null);
  assert.match(calm.message, /Nothing is blocked/);
  assert.equal(calm.state, 'clear');
});

test('next issue: a loop or an unreadable blocker is never reported as "nothing is blocked"', async () => {
  const loop = await run([issue(1, { blockedBy: [2] }), issue(2, { blockedBy: [1] })]);
  assert.equal(loop.pick, null);
  assert.equal(loop.state, 'loop');
  assert.doesNotMatch(loop.message, /^Nothing is blocked/);
  assert.match(loop.message, /Ask a person/);
  const unread = await run([issue(1, { blockedBy: [99] })]); // AB-99 cannot be read (404)
  assert.equal(unread.pick, null);
  assert.equal(unread.state, 'unchecked');
  assert.match(unread.message, /Ask a person/);
});

test('next issue: a pick that frees nothing alone names its prerequisites and their owners', async () => {
  // AB-6 waits on AB-2 (Ana) and AB-3 (nobody): AB-3 frees AB-6 only once Ana's ticket is cleared. AB-4 waits on Ana alone: no credit to AB-3.
  const r = await run([issue(2, { owner: 'Ana' }), issue(3), issue(4, { blockedBy: [2] }), issue(6, { blockedBy: [2, 3] })]);
  assert.equal(r.pick.issue, 'AB-3');
  assert.deepEqual(r.pick.frees, []);
  assert.deepEqual(r.pick.conditionalFrees, ['AB-6']);
  assert.deepEqual(r.pick.prerequisites, [{ issue: 'AB-2', assignee: 'Ana' }]);
  assert.match(r.pick.why, /only once AB-2 \(Ana\) is cleared too/);
});

test('next issue: a pick gets its own frees now and only the conditional frees that need it', async () => {
  // Ana's AB-1 frees AB-7 and AB-8 alone. AB-3 frees AB-5 alone; AB-6 waits on AB-3 and AB-1.
  const r = await run([issue(1, { owner: 'Ana' }), issue(3), issue(5, { blockedBy: [3] }), issue(6, { blockedBy: [3, 1] }), issue(7, { blockedBy: [1] }), issue(8, { blockedBy: [1] })]);
  assert.equal(r.pick.issue, 'AB-3');
  assert.deepEqual(r.pick.frees, ['AB-5']);
  assert.deepEqual(r.pick.conditionalFrees, ['AB-6']);
  assert.deepEqual(r.pick.prerequisites, [{ issue: 'AB-1', assignee: 'Ana' }]);
  assert.match(r.pick.why, /Clearing it frees AB-5\. AB-6 is freed only once AB-1 \(Ana\) is cleared too\./);
  assert.deepEqual(r.heldByPeople, [{ issue: 'AB-1', assignee: 'Ana', frees: ['AB-7', 'AB-8'], conditionalFrees: ['AB-6'], prerequisites: [{ issue: 'AB-3', assignee: null }] }]);
});

test('next issue: the oldest ticket in a loop or behind an unreadable blocker is never reported as unblocked', async () => {
  const loop = await run([issue(1, { blockedBy: [2], age: 90 }), issue(2, { blockedBy: [1] }), issue(3), issue(4, { blockedBy: [3] })]);
  assert.equal(loop.pick.issue, 'AB-3');
  assert.equal(loop.state, 'loop');
  assert.deepEqual([loop.insteadOf.issue, loop.insteadOf.blocked], ['AB-1', true]);
  const unread = await run([issue(1, { blockedBy: [99], age: 90 }), issue(3), issue(4, { blockedBy: [3] })]); // AB-99 cannot be read (404)
  assert.deepEqual([unread.insteadOf.issue, unread.insteadOf.blocked], ['AB-1', null]);
  assert.equal(unread.state, 'unchecked');
});

test('next issue: a person whose display name is "UNASSIGNED" still owns the ticket', async () => {
  const r = await run([issue(2, { owner: 'UNASSIGNED' }), issue(3), issue(4, { blockedBy: [2] }), issue(5, { blockedBy: [2] }), issue(6, { blockedBy: [3] })]);
  assert.equal(r.pick.issue, 'AB-3');
  assert.deepEqual(r.heldByPeople.map((h) => h.issue), ['AB-2']);
});

test('next issue: an unreadable project says partial, not clear', async () => {
  const r = await run([], true);
  assert.equal(r.pick, null);
  assert.equal(r.state, 'partial');
});
