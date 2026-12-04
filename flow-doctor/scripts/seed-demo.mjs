#!/usr/bin/env node
// Seeds ~30 issues + links into a Jira Cloud project from fixtures/demo-issues.json.
// Credentials come from env only, never stored:
//   JIRA_SITE=yoursite.atlassian.net JIRA_EMAIL=you@x.com JIRA_API_TOKEN=... node scripts/seed-demo.mjs [--dry-run]
// NOTE: REST-created issues get "now" dates (no backdating, no status history). For history use the CSV import plan in docs/demo-data.md;
// "Stuck threshold" to 0d for the demo (or let the site age for a few days).
import { readFileSync } from 'node:fs';
const { JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
const dry = process.argv.includes('--dry-run');
const fx = JSON.parse(readFileSync(new URL('../fixtures/demo-issues.json', import.meta.url)));
if (!dry && !(JIRA_SITE && JIRA_EMAIL && JIRA_API_TOKEN)) { console.error('Set JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN'); process.exit(1); }
// Credentials are sent to this host: require a bare Atlassian Cloud host before building the auth header.
if (!dry && !/^[a-z0-9][a-z0-9-]*\.atlassian\.net$/i.test(JIRA_SITE)) { console.error('JIRA_SITE must be a bare host like yoursite.atlassian.net'); process.exit(1); }
const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
async function call(method, path, body) {
  if (dry) { console.log(method, path, body ? JSON.stringify(body).slice(0, 90) : ''); return { key: `${fx.project}-DRY`, transitions: [] }; }
  const r = await fetch(`https://${JIRA_SITE}/rest/api/3${path}`, { method, headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' }, body: body && JSON.stringify(body), redirect: 'error' });
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${await r.text()}`);
  const txt = await r.text();
  return txt ? JSON.parse(txt) : {};
}
const adf = (t) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
const me = dry ? { accountId: 'dry' } : await call('GET', '/myself');
const keys = [];
// RESUME=1: reuse issues already created in the project (matched by summary) instead of creating duplicates.
const existing = {};
if (process.env.RESUME && !dry) {
  const res = await call('POST', '/search/jql', { jql: `project = ${fx.project}`, maxResults: 200, fields: ['summary'] });
  for (const it of res.issues || []) existing[it.fields.summary] = it.key;
}
for (const i of fx.issues) {
  if (existing[i.summary]) { keys[i.id] = existing[i.summary]; continue; }
  const fields = { project: { key: fx.project }, summary: i.summary, issuetype: { name: (process.env.TYPE_MAP ? JSON.parse(process.env.TYPE_MAP)[i.type] : null) || i.type }, description: adf('Seeded demo issue for Flow Doctor.') };
  if (i.assigned) fields.assignee = { accountId: me.accountId };
  keys[i.id] = (await call('POST', '/issue', { fields })).key;
}
for (const [blocked, blocker] of fx.links)
  await call('POST', '/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: keys[blocker] }, outwardIssue: { key: keys[blocked] } });
// Move issues along the workflow by status CATEGORY (works for software and service-management workflows):
// status 1 = in progress (indeterminate), 2 = done. Walks up to 4 transitions, preferring the target category.
const wantCat = [null, 'indeterminate', 'done'];
for (const i of fx.issues) {
  if (!i.status || dry) continue;
  for (let hop = 0; hop < 4; hop++) {
    const cur = await call('GET', `/issue/${keys[i.id]}?fields=status`);
    const curCat = cur.fields?.status?.statusCategory?.key;
    if (curCat === wantCat[i.status]) break;
    const { transitions } = await call('GET', `/issue/${keys[i.id]}/transitions`);
    const t = transitions.find((x) => x.to?.statusCategory?.key === wantCat[i.status])
      || (wantCat[i.status] === 'done' && transitions.find((x) => x.to?.statusCategory?.key === 'indeterminate' && x.to?.name !== cur.fields?.status?.name));
    if (!t) { console.warn(`no path to ${wantCat[i.status]} for ${keys[i.id]} (at ${cur.fields?.status?.name})`); break; }
    await call('POST', `/issue/${keys[i.id]}/transitions`, { transition: { id: t.id } });
  }
}
console.log('Seeded', keys.filter(Boolean).length, 'issues');
