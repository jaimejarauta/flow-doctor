#!/usr/bin/env node
// Creates the "Nova Checkout" (NOVA) demo project and ~74 issues for Flow Doctor. Safe to re-run: issues are tagged `nova-seed` + `sid-<id>`
// and matched by that label, so nothing is duplicated. --dry-run makes no network calls and prints the plan.
//   JIRA_SITE=yoursite.atlassian.net JIRA_EMAIL=you@x.com JIRA_API_TOKEN=... node tools/demo_project/seed.mjs [--dry-run]
// Optional: CROSS_PROJECT (default DEMO) = project whose oldest open issue becomes the cross-project blocker;
//           NOVA_USERS="aisha=<accountId>,priya=<accountId>" assigns personas to real users (default: everyone is the token's user).
import { SPEC, PROJECT, SEED_LABEL, PIN_LABEL, CROSS, PERSONAS, analyze } from './nova-data.mjs';
import { connect, adf, ladder, moveTo, linkBlocks, die } from './lib.mjs';

const dry = process.argv.includes('--dry-run');
const RUNG_OF = { todo: 'To Do', doing: 'In Progress', review: 'In Review', done: 'Done' };
const labelsOf = (s) => [SEED_LABEL, `sid-${s.id}`, `who-${s.who}`, ...(s.pinned ? [PIN_LABEL] : [])];
const description = (s, keyOf) => `${s.desc.replace(/\{(\w+)\}/g, (_, id) => keyOf(id))}\n\nTeam member: ${PERSONAS[s.who]}.`;
const CREATE = { key: PROJECT, name: 'Nova Checkout', projectTypeKey: 'software', // team-managed kanban template
  projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-agility-kanban', assigneeType: 'PROJECT_LEAD',
  description: 'Demo project: a product team rebuilding its checkout.' };

if (dry) {
  const a = analyze(), n = new Map(SPEC.map((s, k) => [s.id, `${PROJECT}-${k + 1}`])), key = (id) => id === CROSS ? '<DEMO-n>' : n.get(id);
  const tally = (f) => Object.entries(SPEC.reduce((m, s) => ((m[f(s)] = (m[f(s)] ?? 0) + 1), m), {})).map(([k, v]) => `${k}=${v}`).join(' ');
  console.log(`[dry run] no network calls.\n1. POST /project ${JSON.stringify({ ...CREATE, leadAccountId: '<you>' })}  (skipped when ${PROJECT} exists)`);
  console.log(`2. Create ${SPEC.length} issues in order (${tally((s) => s.type)}), each labelled ${SEED_LABEL}, sid-<id>, who-<persona>`);
  console.log(`   statuses: ${tally((s) => s.st)}`);
  console.log(`   by persona: ${tally((s) => s.who)}; assignee: ${SPEC.filter((s) => s.unowned).length} unassigned, rest assigned to the token's user`);
  for (const s of SPEC) console.log(`   ${key(s.id).padEnd(8)} ${s.type.padEnd(5)} ${s.st.padEnd(6)} ${s.unowned ? '(no owner) ' : ''}${s.summary}${s.epic ? `  [epic ${key(s.epic)}]` : ''}`);
  const links = SPEC.flatMap((s) => s.blockedBy.map((b) => `${key(b)} blocks ${key(s.id)}`));
  console.log(`3. ${links.length} "Blocks" links:\n   ${links.join('\n   ')}`);
  console.log('Summary');
  console.log(`  issues: ${SPEC.length} (${SPEC.filter((s) => s.type === 'Epic').length} epics), links: ${links.length}`);
  for (const [r, f] of Object.entries(a.frees)) console.log(`  root blocker ${key(r)} frees ${f.length}: ${f.map(key).join(', ')}${a.unownedBlockers.includes(r) ? '  (unassigned)' : ''}`);
  console.log(`  longest chain: ${a.longest} issues (${a.longest - 1} hops); blocker loop: ${a.loops.map(key).join(' <-> ')}`);
  console.log(`  cross-project blocker: ${SPEC.filter((s) => s.blockedBy.includes(CROSS)).map((s) => key(s.id)).join(', ')}; unowned blockers: ${a.unownedBlockers.map(key).join(', ')}`);
  console.log(`  near-duplicate pairs (open, word overlap >= 0.25): ${a.dups.length}\n    ${a.dups.map(([x, y, sc]) => `${key(x)} ~ ${key(y)} (${sc})`).join('\n    ')}`);
  console.log(`  hidden links (key in text, no link): ${a.hidden.length}: ${a.hidden.map(key).join(', ')}`);
  process.exit(0);
}

const jc = connect();
const me = await jc.call('GET', '/myself');
const users = Object.fromEntries((process.env.NOVA_USERS ?? '').split(',').filter(Boolean).map((p) => p.split('=')));

// 1. project
const exists = await jc.call('GET', `/project/${PROJECT}`, null, { allow: [404] });
if (exists.status === 404) {
  try { await jc.call('POST', '/project', { ...CREATE, leadAccountId: me.accountId }); console.log(`Created project ${PROJECT}`); }
  catch (e) {
    console.error(String(e.message).slice(0, 400));
    die(`Could not create the project via API. Create it by hand once: Jira > Projects > Create project > Kanban > Team-managed, name "Nova Checkout", key ${PROJECT}. Then re-run this script.`, 2);
  }
}
const proj = await jc.call('GET', `/project/${PROJECT}`);
const types = new Set(proj.issueTypes.map((t) => t.name));
const typeFor = (t) => (types.has(t) ? t : 'Task');
if (!types.has('Epic')) die('Project has no Epic issue type; use a Kanban or Scrum software template.');
const rungs = await ladder(jc);
const rungFor = (st) => (rungs.includes(RUNG_OF[st]) ? RUNG_OF[st] : st === 'review' ? 'In Progress' : RUNG_OF[st]);

// 2. issues (matched by sid label, so re-runs only create what is missing)
const keys = new Map();
for (const it of await jc.search(`project = ${PROJECT} AND labels = ${SEED_LABEL}`, ['labels'])) {
  const sid = it.fields.labels.find((l) => l.startsWith('sid-'));
  if (sid) keys.set(sid.slice(4), it.key);
}
const had = keys.size;
for (const s of SPEC) {
  if (keys.has(s.id)) continue;
  const fields = { project: { key: PROJECT }, summary: s.summary, issuetype: { name: typeFor(s.type) }, labels: labelsOf(s),
    description: adf(description(s, (id) => keys.get(id) ?? die(`Spec error: ${s.id} mentions ${id} before it exists`))) };
  if (s.epic) fields.parent = { key: keys.get(s.epic) };
  if (!s.unowned) fields.assignee = { accountId: users[s.who] ?? me.accountId };
  const { key } = await jc.call('POST', '/issue', { fields });
  keys.set(s.id, key);
  if (s.st !== 'todo') {
    // jump straight to the target; if the workflow forbids it, step through the rungs in order
    const goal = rungFor(s.st);
    if (!(await moveTo(jc, key, goal))) {
      for (const r of rungs.slice(1, rungs.indexOf(goal) + 1)) await moveTo(jc, key, r);
    }
  }
  console.log(`created ${key} ${s.summary}`);
}

// 3. links (only the missing ones)
let cross;
if (SPEC.some((s) => s.blockedBy.includes(CROSS))) {
  const proj2 = process.env.CROSS_PROJECT || 'DEMO';
  cross = (await jc.search(`project = ${proj2} AND statusCategory != Done ORDER BY created ASC`, ['summary']))[0]?.key;
  if (!cross) console.warn(`No open issue in ${proj2}: cross-project link skipped`);
}
const have = new Set();
for (const it of await jc.search(`project = ${PROJECT} AND labels = ${SEED_LABEL}`, ['issuelinks']))
  for (const l of it.fields.issuelinks) if (l.type.name === 'Blocks' && l.outwardIssue) have.add(`${l.outwardIssue.key}>${it.key}`); // outwardIssue = blocker, as created below
let linked = 0;
for (const s of SPEC) for (const b of s.blockedBy) {
  const blocker = b === CROSS ? cross : keys.get(b);
  if (!blocker || have.has(`${blocker}>${keys.get(s.id)}`)) continue;
  await linkBlocks(jc, blocker, keys.get(s.id)); linked++;
}
// Flow Doctor reads the blocker as inwardIssue on the BLOCKED issue; verify one link end to end.
const probe = SPEC.find((s) => s.blockedBy.some((b) => b !== CROSS));
if (probe) {
  const l = (await jc.call('GET', `/issue/${keys.get(probe.id)}?fields=issuelinks`)).fields.issuelinks.find((x) => x.type.name === 'Blocks');
  if (l?.inwardIssue?.key !== keys.get(probe.blockedBy.find((b) => b !== CROSS))) console.warn(`WARNING: link direction looks reversed on ${keys.get(probe.id)}. Delete the Blocks links on NOVA issues and flip linkBlocks() in lib.mjs.`);
}
console.log(`Done: ${keys.size} issues (${keys.size - had} new), ${linked} new links.`);
