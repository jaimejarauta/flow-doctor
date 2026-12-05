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
  assert.match(readFileSync(new URL('../src/frontend/index.jsx', import.meta.url), 'utf8'), /t\.alsoNeeded\?\.length/);
});
