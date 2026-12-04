#!/usr/bin/env node
// One "day" of progress on NOVA so stuck ages, cycle times, throughput and the 24 h signal build up naturally.
// Per day: 2-3 issues move one status forward, 1-2 get resolved, sometimes one is reopened, a new blocker appears or one is removed.
// Deterministic by date (seeded) and once per day per project: the date is stored as a Jira project property, so a second run is a no-op.
// Pinned issues (label nova-pinned) and epics are never touched, so the demo's blockers, chain and loop stay stuck.
//   node tools/demo_project/daily.mjs [--dry-run] [--force] [--date YYYY-MM-DD] [--days N]
// --dry-run makes NO network calls: it simulates from the seed data (--days N shows N days in a row). Live runs use JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN.
import { SPEC, PROJECT, CROSS } from './nova-data.mjs';
import { connect, ladder, moveTo, linkBlocks, prng, planDay, applyToState, describe, RUNGS } from './lib.mjs';

const args = process.argv.slice(2), dry = args.includes('--dry-run'), force = args.includes('--force');
const val = (f) => args[args.indexOf(f) + 1];
const date = args.includes('--date') ? val('--date') : new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { console.error('--date must be YYYY-MM-DD'); process.exit(1); }

if (dry) {
  const idxOf = { todo: 0, doing: 1, review: 2, done: 3 };
  const key = new Map(SPEC.map((s, k) => [s.id, `${PROJECT}-${k + 1}`]));
  const state = new Map(SPEC.map((s) => [key.get(s.id), { idx: idxOf[s.st], pinned: s.pinned, skip: s.type === 'Epic',
    blockers: new Map(s.blockedBy.map((b) => [b === CROSS ? 'DEMO-1' : key.get(b), 'sim'])) }]));
  const days = args.includes('--days') ? +val('--days') : 1;
  console.log('[dry run] no network calls; simulated from the seed data (statuses: ' + RUNGS.join(' > ') + ')');
  for (let d = 0; d < days; d++) {
    const day = new Date(Date.parse(date) + d * 864e5).toISOString().slice(0, 10);
    const acts = planDay(state, prng(`${PROJECT}|${day}`), RUNGS);
    console.log(`${day}: ${acts.length ? acts.map(describe).join('; ') : 'nothing to do'}`);
    applyToState(state, acts, RUNGS);
  }
  const done = [...state.values()].filter((v) => v.idx === 3).length;
  console.log(`after ${days} day(s): ${done} of ${state.size} done`);
  process.exit(0);
}

const jc = connect();
const prop = `/project/${PROJECT}/properties/nova-daily`;
const last = (await jc.call('GET', prop, null, { allow: [404] })).value?.date;
if (last === date && !force) { console.log(`Already ran for ${date}. Nothing to do.`); process.exit(0); }

const rungs = await ladder(jc);
const issues = await jc.search(`project = ${PROJECT} AND labels = nova-seed`, ['status', 'issuelinks', 'labels', 'issuetype']);
const idxOf = (st) => { const i = rungs.indexOf(st.name); return i >= 0 ? i : st.statusCategory.key === 'done' ? rungs.length - 1 : st.statusCategory.key === 'new' ? 0 : 1; };
const state = new Map(issues.map((it) => [it.key, { idx: idxOf(it.fields.status), pinned: it.fields.labels.includes('nova-pinned'), skip: it.fields.issuetype.name === 'Epic',
  blockers: new Map(it.fields.issuelinks.filter((l) => l.type.name === 'Blocks' && l.outwardIssue).map((l) => [l.outwardIssue.key, l.id])) }])); // same direction as seed: outwardIssue is the blocker
const acts = planDay(state, prng(`${PROJECT}|${date}`), rungs);
for (const a of acts) {
  if (a.op === 'move') { if (!(await moveTo(jc, a.key, a.to))) { console.warn(`${a.key}: no transition to ${a.to}`); continue; } }
  else if (a.op === 'link') await linkBlocks(jc, a.blocker, a.key);
  else await jc.call('DELETE', `/issueLink/${a.id}`);
  console.log(describe(a));
}
await jc.call('PUT', prop, { date });
console.log(`${date}: ${acts.length} change(s).`);
