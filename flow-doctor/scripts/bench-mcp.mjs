#!/usr/bin/env node
// Offline size check: how much raw Jira JSON does the project-health answer stand on, and how big is the answer?
// Builds the 74 NOVA issues as Jira-shaped JSON (with status history), serves them to the real health tool through a
// mocked Jira, and counts the bytes of every response the tool read. No network, no credentials. Usage: node scripts/bench-mcp.mjs
import { fileURLToPath } from 'node:url';
import api from '@forge/api';
import { SPEC, CROSS } from '../../tools/demo_project/nova-data.mjs';

const DAY = 86400000;
const STATUS = { todo: ['To Do', 'new'], doing: ['In Progress', 'indeterminate'], review: ['In Review', 'indeterminate'], done: ['Done', 'done'] };
const ST = (n) => ({ id: n[0], name: n[0], statusCategory: { key: n[1] } });
const adf = (t) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });

export function novaIssues(now) {
  const num = new Map(SPEC.map((s, n) => [s.id, n + 1]));
  return SPEC.map((s, n) => {
    const key = `NOVA-${n + 1}`, created = now - (40 - (n % 30)) * DAY;
    const steps = ['todo', 'doing', 'review', 'done'].slice(1, ['todo', 'doing', 'review', 'done'].indexOf(s.st) + 1);
    const histories = steps.map((k, j) => ({ id: `${n}${j}`, created: new Date(created + (j + 1) * 3 * DAY).toISOString(), author: { displayName: 'Demo user' }, items: [{ field: 'status', fromString: STATUS[j ? steps[j - 1] : 'todo'][0], toString: STATUS[k][0] }] }));
    const changed = histories.length ? histories.at(-1).created : new Date(created).toISOString();
    return { key, fields: { summary: s.summary, description: adf(s.desc), status: ST(STATUS[s.st]), assignee: s.unowned ? null : { displayName: s.who }, created: new Date(created).toISOString(), statuscategorychangedate: changed,
      issuelinks: s.blockedBy.filter((b) => b !== CROSS).map((b) => ({ type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' }, inwardIssue: { key: `NOVA-${num.get(b)}`, fields: { summary: SPEC.find((x) => x.id === b).summary, status: ST(STATUS[SPEC.find((x) => x.id === b).st]) } } })) },
      changelog: { total: histories.length, histories } };
  });
}

/** Runs the real health tool against the mocked site. Returns sizes in bytes and the number of Jira reads. */
export async function bench(now = Date.now()) {
  const all = novaIssues(now), byKey = new Map(all.map((i) => [i.key, i]));
  let rawBytes = 0, reads = 0;
  const orig = api.asUser;
  api.asUser = () => ({ requestJira: async (route) => {
    const u = String(route.value ?? route);
    const body = u.includes('/search/jql') ? { issues: all.filter((i) => /statusCategory(%20|\+)%3D(%20|\+)Done/.test(u) === (i.fields.status.statusCategory.key === 'done')) } : byKey.get(/\/issue\/([A-Z0-9-]+)/.exec(u)?.[1]);
    if (!body) return { ok: false, status: 404, json: async () => ({}) };
    reads++; rawBytes += JSON.stringify(body).length;
    return { ok: true, json: async () => body };
  } });
  try {
    const { health } = await import('../src/service.js');
    const answer = JSON.stringify(await health({ projectKey: 'NOVA' }));
    return { issues: all.length, reads, rawBytes, answerBytes: answer.length };
  } finally { api.asUser = orig; }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await bench(), kb = (b) => `${(b / 1024).toFixed(0)} KB`;
  console.log(`NOVA seed, ${r.issues} issues, project-health:`);
  console.log(`  Jira reads inside Forge:  ${r.reads}`);
  console.log(`  Raw JSON read:            ${kb(r.rawBytes)}  (about ${Math.round(r.rawBytes / 4000)}k tokens)`);
  console.log(`  Answer the assistant gets: ${kb(r.answerBytes)}  (about ${Math.round(r.answerBytes / 4000)}k tokens)`);
  console.log(`  Ratio: ${Math.round(r.rawBytes / r.answerBytes)} to 1`);
  console.log('Raw size counts only the fields Flow Doctor asks Jira for, so a plain Jira client would read more. Tokens are bytes / 4.');
}
