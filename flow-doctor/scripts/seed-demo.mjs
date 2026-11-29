#!/usr/bin/env node
// Seeds ~30 issues + links into a Jira Cloud project from fixtures/demo-issues.json.
// Credentials come from env only, never stored:
//   JIRA_SITE=yoursite.atlassian.net JIRA_EMAIL=you@x.com JIRA_API_TOKEN=... node scripts/seed-demo.mjs [--dry-run]
// NOTE: REST-created issues get "now" dates (no backdating, no status history). For history use the CSV import plan in DEMO_SCRIPT.md;
// "Stuck threshold" to 0d for the demo (or let the site age for a few days).
import { readFileSync } from 'node:fs';
const { JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
const dry = process.argv.includes('--dry-run');
const fx = JSON.parse(readFileSync(new URL('../fixtures/demo-issues.json', import.meta.url)));
if (!dry && !(JIRA_SITE && JIRA_EMAIL && JIRA_API_TOKEN)) { console.error('Set JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN'); process.exit(1); }
const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
async function call(method, path, body) {
  if (dry) { console.log(method, path, body ? JSON.stringify(body).slice(0, 90) : ''); return { key: `${fx.project}-DRY`, transitions: [] }; }
  const r = await fetch(`https://${JIRA_SITE}/rest/api/3${path}`, { method, headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${await r.text()}`);
  return r.status === 204 ? {} : r.json();
}
const adf = (t) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
const me = dry ? { accountId: 'dry' } : await call('GET', '/myself');
const keys = [];
for (const i of fx.issues) {
  const fields = { project: { key: fx.project }, summary: i.summary, issuetype: { name: i.type }, description: adf('Seeded demo issue for Flow Doctor.') };
  if (i.assigned) fields.assignee = { accountId: me.accountId };
  keys[i.id] = (await call('POST', '/issue', { fields })).key;
}
for (const [blocked, blocker] of fx.links)
  await call('POST', '/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: keys[blocked] }, outwardIssue: { key: keys[blocker] } });
// Move issues along the workflow (names depend on workflow; default software project: To Do/In Progress/Done).
const target = ['To Do', 'In Progress', 'Done'];
for (const i of fx.issues) {
  if (!i.status) continue;
  const { transitions } = await call('GET', `/issue/${keys[i.id]}/transitions`);
  const t = transitions.find((x) => x.to?.name === target[i.status]);
  if (t) await call('POST', `/issue/${keys[i.id]}/transitions`, { transition: { id: t.id } });
  else if (!dry) console.warn(`no transition to ${target[i.status]} for ${keys[i.id]}`);
}
console.log('Seeded', keys.filter(Boolean).length, 'issues');
