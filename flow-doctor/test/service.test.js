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
test('audit19: a 403 or 400 from Jira search is reported as such, not as a timeout, by every tool', async () => {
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
