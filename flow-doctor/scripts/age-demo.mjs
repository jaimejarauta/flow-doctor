#!/usr/bin/env node
// One "day" of realistic progress on the DEMO project, so flow metrics and the forecast get real status history.
// Moves 2-4 unlinked issues one status-category step (new -> indeterminate -> done). Issues with "blocks" links are left
// alone so stuck/blocker detection keeps targets. Idempotent per site, project and calendar day via scripts/.age-state.json (gitignored).
// Usage: JIRA_SITE=yoursite.atlassian.net node scripts/age-demo.mjs [--dry-run] [--force]
// Token + email come from the macOS Keychain item "jira-api-token" (never printed). --dry-run is NOT offline: it reads the Keychain,
// authenticates to Jira and searches and lists transitions; it only skips the transitions that change issues.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const SITE = process.env.JIRA_SITE, PROJECT = process.env.JIRA_PROJECT || 'DEMO';
// The Keychain token is sent to this host, so it must be a bare Atlassian Cloud host (no scheme, path, port or userinfo).
if (!/^[a-z0-9][a-z0-9-]*\.atlassian\.net$/i.test(SITE ?? '')) { console.error('Set JIRA_SITE to a bare host like yoursite.atlassian.net; there is no default site'); process.exit(1); }
const dry = process.argv.includes('--dry-run'), force = process.argv.includes('--force');
const STATE = new URL('./.age-state.json', import.meta.url);
const today = new Date().toISOString().slice(0, 10), runKey = `${SITE}|${PROJECT}|${today}`;
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { days: {} };
if (state.days[runKey] && !force) { console.log(`Already ran on ${today} for ${PROJECT}: moved ${state.days[runKey].join(', ')}. Nothing to do.`); process.exit(0); }

const sec = (...a) => execFileSync('security', ['find-generic-password', '-s', 'jira-api-token', ...a], { encoding: 'utf8' });
const token = sec('-w').trim();
const email = process.env.JIRA_EMAIL || /"acct"<blob>="([^"]+)"/.exec(sec())?.[1];
if (!token || !email) { console.error('Keychain item jira-api-token (or its account) not found'); process.exit(1); }
const auth = 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
async function call(method, path, body) {
  const r = await fetch(`https://${SITE}/rest/api/3${path}`, { method, headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' }, body: body && JSON.stringify(body), redirect: 'error' }); // never follow a redirect with credentials attached
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}`); // body omitted on purpose
  const t = await r.text();
  return t ? JSON.parse(t) : {};
}
// Small deterministic PRNG seeded by the date: the same day always picks the same issues.
let seed = [...today].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9) | 0), (seed >>> 0) / 4294967296);

const res = await call('POST', '/search/jql', { jql: `project = ${PROJECT} AND statusCategory != Done ORDER BY key ASC`, maxResults: 100, fields: ['summary', 'status', 'issuelinks'] });
const eligible = (res.issues ?? []).filter((i) => !(i.fields.issuelinks ?? []).some((l) => /block/i.test(`${l.type?.inward} ${l.type?.outward}`)));
// Prefer issues already in progress for the "done" step (about 1 in 3 moves), the rest start work.
const inProg = eligible.filter((i) => i.fields.status.statusCategory.key === 'indeterminate');
const todo = eligible.filter((i) => i.fields.status.statusCategory.key === 'new');
const n = 2 + Math.floor(rnd() * 3);
const pick = (arr) => arr.splice(Math.floor(rnd() * arr.length), 1)[0];
const chosen = [];
for (let k = 0; k < n; k++) {
  const i = (rnd() < 0.35 && inProg.length) ? pick(inProg) : todo.length ? pick(todo) : inProg.length ? pick(inProg) : null;
  if (i) chosen.push(i);
}
const moved = [];
for (const i of chosen) {
  const cat = i.fields.status.statusCategory.key, want = cat === 'new' ? 'indeterminate' : 'done';
  const { transitions } = await call('GET', `/issue/${i.key}/transitions`);
  // Prefer the target category; if the workflow has no direct path to done, step to another in-progress status (e.g. In Review).
  const t = transitions.find((x) => x.to?.statusCategory?.key === want)
    ?? (want === 'done' ? transitions.find((x) => x.to?.statusCategory?.key === 'indeterminate' && x.to.name !== i.fields.status.name) : null);
  if (!t) { console.warn(`${i.key}: no transition to ${want}`); continue; }
  console.log(`${dry ? '[dry] ' : ''}${i.key}: ${i.fields.status.name} -> ${t.to.name}`);
  if (!dry) await call('POST', `/issue/${i.key}/transitions`, { transition: { id: t.id } });
  moved.push(i.key);
}
if (!dry) { state.days[runKey] = moved; writeFileSync(STATE, JSON.stringify(state, null, 1)); }
console.log(`${dry ? '[dry run, authenticated reads only] ' : ''}${moved.length} issue(s) ${dry ? 'would be moved' : 'moved'} (${eligible.length} eligible, ${(res.issues ?? []).length - eligible.length} left alone for stuck/blocker demos).`);
