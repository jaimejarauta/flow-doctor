import test from 'node:test';
import assert from 'node:assert/strict';
import { searchRoute } from '../src/service.js';

test('search URL: expand, maxResults and nextPageToken are separate params (the %26expand%3D bug)', () => {
  const u = searchRoute('project = "DEMO" AND statusCategory != Done', 'summary,status', { expand: 'changelog', pageToken: 'abc' }).value;
  assert.ok(!u.includes('%26') && !u.includes('%3Dchangelog'), u);
  const q = new URL(u, 'https://x').searchParams;
  assert.equal(q.get('maxResults'), '100');
  assert.equal(q.get('expand'), 'changelog');
  assert.equal(q.get('nextPageToken'), 'abc');
  assert.equal(q.get('jql'), 'project = "DEMO" AND statusCategory != Done');
  assert.equal(new URL(searchRoute('x', 'f').value, 'https://x').searchParams.has('expand'), false);
});

test('the search budget leaves room under 20 s, the picker is bounded, and the Then row names every prerequisite', async () => {
  const { readFileSync } = await import('node:fs');
  const svc = readFileSync(new URL('../src/service.js', import.meta.url), 'utf8');
  assert.match(svc, /BUDGET_MS = 18000/);
  assert.match(svc, /project\/search[^\n]*deadline/);
  assert.match(readFileSync(new URL('../src/frontend/index.jsx', import.meta.url), 'utf8'), /thenText\(t\)/);
});

// Behavioural: a mocked Jira answers every search with an error status.
test('a 403 or 400 from Jira search is reported as such, not as a timeout, by every tool', async () => {
  const { default: api } = await import('@forge/api');
  const svc = await import('../src/service.js');
  const orig = api.asUser;
  try {
    for (const [status, want] of [[403, /Jira 403: no access/], [400, /status 400/], [429, /Jira 429/]]) {
      api.asUser = () => ({ requestJira: async () => ({ ok: false, status, json: async () => ({}) }) });
      const calls = [svc.stuck({ projectKey: 'AB' }), svc.health({ projectKey: 'AB' }), svc.flow({ projectKey: 'AB' }), svc.forecastDelivery({ projectKey: 'AB' })];
      for (const r of await Promise.all(calls)) assert.match(r.message, want);
    }
    api.asUser = () => ({ requestJira: async (route) => (String(route.value ?? route).includes('/search/jql') ? { ok: false, status: 403, json: async () => ({}) } : { ok: true, json: async () => ({ fields: { summary: 'x', status: { name: 'To Do' }, issuelinks: [] } }) }) });
    assert.match((await svc.similar({ issueKey: 'AB-1' })).message, /Jira 403/);
  } finally { api.asUser = orig; }
});

// Behavioural: a mocked Jira site answers by path.
const mockJira = async (api, answer, fn) => {
  const orig = api.asUser;
  api.asUser = () => ({ requestJira: async (route) => { const u = String(route.value ?? route); const r = answer(u); return r?.status ? { ok: false, status: r.status, json: async () => ({}) } : { ok: true, json: async () => r }; } });
  try { return await fn(); } finally { api.asUser = orig; }
};

test('the stand-up reads the site status list, so a custom To Do status moving on is not a reopen, and a 403 is spoken as such', async () => {
  const { default: api } = await import('@forge/api');
  const svc = await import('../src/service.js');
  const now = Date.now(), h = (x) => new Date(now - x * 3600000).toISOString();
  const st = (id, name, key) => ({ id, name, statusCategory: { key } });
  const blocker = { key: 'AB-2', fields: { summary: 'blocker', created: h(500), status: st('3', 'In Progress', 'indeterminate'), statuscategorychangedate: h(3), issuelinks: [] }, changelog: { total: 1, histories: [{ created: h(3), items: [{ field: 'status', from: '1', fromString: 'Intake', to: '3', toString: 'In Progress' }] }] } };
  const dep = { key: 'AB-1', fields: { summary: 'dependent', created: h(500), status: st('3', 'In Progress', 'indeterminate'), issuelinks: [{ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: 'AB-2' } }] }, changelog: { total: 0, histories: [] } };
  const site = (statusList) => (u) => (u.includes('/search/jql') ? { issues: /statusCategory(%20|\+)%3D(%20|\+)Done/.test(u) ? [] : [dep, blocker] } : u.includes('/rest/api/3/status') ? statusList : u.includes('issueLinkType') ? { issueLinkTypes: [] } : { status: 404 });
  const r = await mockJira(api, site([st('1', 'Intake', 'new'), st('3', 'In Progress', 'indeterminate')]), () => svc.standup({ projectKey: 'AB' }));
  assert.doesNotMatch(r.brief.join(' '), /reopened|AB-1 became blocked/);
  assert.deepEqual([r.changes.becameBlocked, r.changes.unverified], [[], []]);
  const blind = await mockJira(api, site({ status: 500 }), () => svc.standup({ projectKey: 'AB' })); // no status list: unconfirmed, never a reopen
  assert.deepEqual([blind.changes.becameBlocked.length, blind.changes.unverified.length], [0, 1]);
  const f = await mockJira(api, () => ({ status: 403 }), () => svc.standup({ projectKey: 'AB' }));
  assert.match(f.message, /Jira 403/);
  assert.match(f.brief[0], /Jira 403/);
});

test('duplicates of a moved issue are searched in its current project', async () => {
  const { default: api } = await import('@forge/api');
  const svc = await import('../src/service.js');
  const jqls = [];
  await mockJira(api, (u) => { if (u.includes('/search/jql')) { jqls.push(new URL(u, 'https://x').searchParams.get('jql')); return { issues: [] }; } return { key: 'NEW-7', fields: { summary: 'moved', status: { name: 'To Do' }, issuelinks: [] } }; }, () => svc.similar({ issueKey: 'OLD-1' }));
  assert.match(jqls[0], /^project = "NEW"/);
});

test('a lower-case project key is upper-cased before the JQL, and days: null means the 7-day default', async () => {
  const { default: api } = await import('@forge/api');
  const svc = await import('../src/service.js');
  const urls = [];
  const r = await mockJira(api, (u) => { urls.push(decodeURIComponent(u).replaceAll("+", " ")); return { issues: [] }; }, () => svc.stuck({ projectKey: 'ab', days: null }));
  assert.equal(r.project, 'AB');
  assert.equal(r.thresholdDays, 7);
  assert.ok(urls.some((u) => u.includes('project = "AB"')), urls.join('\n'));
  await assert.rejects(svc.stuck({ projectKey: 'a b' }), /Invalid project key/);
});

test('project-health: a cut finished-issue search is partial, with doneTruncated', async () => {
  const { default: api } = await import('@forge/api');
  const svc = await import('../src/service.js');
  const mk = (n) => ({ key: `AB-${n}`, fields: { summary: 's', created: new Date().toISOString(), status: { name: 'Done', statusCategory: { key: 'done' } }, issuelinks: [] } });
  const site = (u) => (u.includes('/search/jql') ? (/statusCategory(%20|\+)%3D(%20|\+)Done/.test(u) ? { issues: [mk(1)], nextPageToken: 'more' } : { issues: [] }) : { status: 404 });
  const r = await mockJira(api, site, () => svc.health({ projectKey: 'AB' }));
  assert.deepEqual([r.partial, r.doneTruncated, r.openCut], [true, true, undefined]);
  const ok = await mockJira(api, (u) => (u.includes('/search/jql') ? { issues: [] } : { status: 404 }), () => svc.health({ projectKey: 'AB' }));
  assert.equal(ok.partial, false);
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/frontend/index.jsx', import.meta.url), 'utf8'), /h\.doneTruncated/); // the panel shows it
  assert.match(readFileSync(new URL('../src/frontend/index.jsx', import.meta.url), 'utf8'), /search: h\.openCut/); // open-issue warning is independent of doneTruncated
});

test('the Flow tab and forecast-delivery read the same completion dates: reopened work and CSV imports alike', async () => {
  const { default: api } = await import('@forge/api');
  const svc = await import('../src/service.js');
  const now = Date.now(), d = (x) => new Date(now - x * 86400000).toISOString();
  const st = (name, key) => ({ id: name, name, statusCategory: { key } });
  // Reopened and finished again: the category stamp is real (a status change backs it), the Resolution date is old.
  const reopened = Array.from({ length: 10 }, (_, i) => ({ key: `AB-${i + 1}`, fields: { summary: 'r', created: d(200), status: st('Done', 'done'), resolutiondate: d(150), statuscategorychangedate: d(3 + i * 7) }, changelog: { histories: [{ created: d(3 + i * 7), items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] }] } }));
  // CSV import: every stamp is import day, the real finish is in Resolution.
  const imported = Array.from({ length: 10 }, (_, i) => ({ key: `AB-${i + 11}`, fields: { summary: 'c', created: d(200), status: st('Done', 'done'), resolutiondate: d(5 + i * 7), statuscategorychangedate: d(1) }, changelog: { histories: [] } }));
  const open = Array.from({ length: 15 }, (_, i) => ({ key: `AB-${i + 21}`, fields: { summary: 'o', created: d(100), status: st('To Do', 'new'), statuscategorychangedate: d(100) }, changelog: { histories: [] } }));
  const strip = (i) => ({ key: i.key, fields: i.fields }); // Jira only sends history when asked
  const site = (u) => {
    if (!u.includes('/search/jql')) return u.includes('/rest/api/3/status') ? [st('To Do', 'new'), st('Done', 'done')] : { status: 404 };
    const withLog = new URL(u, 'https://x').searchParams.get('expand') === 'changelog';
    const issues = /statusCategory(%20|\+)%3D(%20|\+)Done/.test(u) ? [...reopened, ...imported] : open;
    return { issues: withLog ? issues : issues.map(strip) };
  };
  const tab = (await mockJira(api, site, () => svc.flow({ projectKey: 'AB' }))).forecast;
  const mcp = await mockJira(api, site, () => svc.forecastDelivery({ projectKey: 'AB' }));
  assert.ok(tab.weeks?.p85 > 0, JSON.stringify(tab));
  assert.deepEqual([mcp.weeks, mcp.confidence, mcp.sample], [tab.weeks, tab.confidence, tab.sample]);
});
