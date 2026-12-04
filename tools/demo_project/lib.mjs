// Shared by seed.mjs, daily.mjs: auth, HTTP, workflow helpers. Node 18+ (fetch), no dependencies.
import { execFileSync } from 'node:child_process';
import { PROJECT } from './nova-data.mjs';

export const RUNGS = ['To Do', 'In Progress', 'In Review', 'Done']; // ladder; rungs missing from the project's workflow are skipped
export const die = (m, code = 1) => { console.error(m); process.exit(code); };

/** Credentials from env (JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN); the macOS keychain item "jira-api-token" is an optional fallback. The token is never printed. */
export function connect() {
  const { JIRA_SITE: site } = process.env;
  let { JIRA_EMAIL: email, JIRA_API_TOKEN: token } = process.env;
  if (!token && process.platform === 'darwin') {
    try {
      const sec = (...a) => execFileSync('security', ['find-generic-password', '-s', 'jira-api-token', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      token = sec('-w').trim(); email ||= /"acct"<blob>="([^"]+)"/.exec(sec())?.[1];
    } catch { /* no keychain item */ }
  }
  const miss = [['JIRA_SITE', site], ['JIRA_EMAIL', email], ['JIRA_API_TOKEN', token]].filter(([, v]) => !v).map(([k]) => k);
  if (miss.length) die(`Missing ${miss.join(', ')}. Set JIRA_SITE (bare host like yoursite.atlassian.net), JIRA_EMAIL and JIRA_API_TOKEN.`);
  // The token is sent to this host, so it must be a bare Atlassian Cloud host.
  if (!/^[a-z0-9][a-z0-9-]*\.atlassian\.net$/i.test(site)) die('JIRA_SITE must be a bare host like yoursite.atlassian.net');
  const auth = 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
  async function call(method, path, body, { allow = [] } = {}) {
    for (let n = 0; ; n++) {
      const r = await fetch(`https://${site}/rest/api/3${path}`, { method, redirect: 'error', body: body && JSON.stringify(body),
        headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' } });
      if ((r.status === 429 || r.status >= 502) && n < 4) { await new Promise((s) => setTimeout(s, 1000 * 2 ** n)); continue; }
      const text = await r.text();
      if (allow.includes(r.status)) return { status: r.status };
      if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text.slice(0, 500)}`); // never includes headers or the token
      return text ? JSON.parse(text) : {};
    }
  }
  const search = async (jql, fields) => {
    const out = []; let token2;
    do { const r = await call('POST', '/search/jql', { jql, fields, maxResults: 100, ...(token2 && { nextPageToken: token2 }) }); out.push(...(r.issues ?? [])); token2 = r.nextPageToken; } while (token2);
    return out;
  };
  return { site, email, call, search };
}

export const adf = (text) => ({ type: 'doc', version: 1, content: text.split('\n\n').map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })) });

/** Status names of the project that are on the RUNGS ladder, in ladder order. */
export async function ladder(jc) {
  const names = new Set((await jc.call('GET', `/project/${PROJECT}/statuses`)).flatMap((t) => t.statuses.map((s) => s.name)));
  return RUNGS.filter((r) => names.has(r));
}

/** Move one issue to the named status. Returns false when no such transition is offered. */
export async function moveTo(jc, key, name) {
  const { transitions } = await jc.call('GET', `/issue/${key}/transitions`);
  const t = transitions.find((x) => x.to.name === name);
  if (!t) return false;
  await jc.call('POST', `/issue/${key}/transitions`, { transition: { id: t.id } });
  return true;
}

/** "blocker blocks blocked", on POST /issueLink Jira shows the inwardIssue as "blocks" the outwardIssue (checked on NOVA-20). */
/**
 * Blockers of an issue, read the way Jira returns them on a GET: on the waiting issue, a link with `inwardIssue` and type.inward "is blocked by"
 * means inwardIssue is the blocker. Returns [[blockerKey, linkId], ...]. The live runs and the dry run both use this.
 */
export const blockersOf = (issuelinks) => (issuelinks ?? []).filter((l) => l.type?.name === 'Blocks' && l.inwardIssue).map((l) => [l.inwardIssue.key, l.id]);

export const linkBlocks = (jc, blocker, blocked) =>
  jc.call('POST', '/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: blocker }, outwardIssue: { key: blocked } });

// ---------- the daily planner: pure, so dry-run and live use the same code ----------
/** Small deterministic PRNG (same as age-demo.mjs) seeded from a string. */
export function prng(str) {
  let s = [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) | 0), (s >>> 0) / 4294967296);
}

/**
 * state: Map key -> { idx (rung index), pinned, skip (epics), blockers: Map(blockerKey -> linkId) }.
 * Returns actions: {op:'move',key,to} | {op:'link',blocker,key} | {op:'unlink',blocker,key,id}. Never touches pinned issues or epics.
 */
export function planDay(state, rnd, rungs) {
  const last = rungs.length - 1, acts = [], used = new Set();
  const isOpen = (k) => !state.has(k) || state.get(k).idx < last; // keys outside the project (cross-project) count as open
  const openBlockers = (k) => [...state.get(k).blockers.keys()].filter(isOpen);
  const pick = (arr) => (arr.length ? arr.splice(Math.floor(rnd() * arr.length), 1)[0] : null);
  const pool = () => [...state].filter(([k, v]) => !v.pinned && !v.skip && !used.has(k)).map(([k]) => k).sort();
  const free = () => pool().filter((k) => state.get(k).idx < last && !openBlockers(k).length);
  const mv = (k, to) => { used.add(k); acts.push({ op: 'move', key: k, to: rungs[to] }); };

  for (let n = 2 + Math.floor(rnd() * 2), c; n > 0 && (c = pick(free().filter((k) => state.get(k).idx < last - 1))); n--) mv(c, state.get(c).idx + 1); // start or progress work
  for (let n = 1 + Math.floor(rnd() * 2), c; n > 0 && (c = pick(free().filter((k) => state.get(k).idx >= 1))); n--) mv(c, last); // resolve
  if (rnd() < 0.2) { const c = pick(pool().filter((k) => state.get(k).idx === last)); if (c) mv(c, 1); } // reopen
  if (rnd() < 0.25) { // new blocker: a free open issue now blocks a todo one (no loop possible, the blocker has no blockers)
    const b = pick(free().filter((k) => state.get(k).idx >= 1)), t = pick(pool().filter((k) => state.get(k).idx === 0 && k !== b));
    if (b && t) { used.add(b); acts.push({ op: 'link', blocker: b, key: t }); }
  }
  if (rnd() < 0.25) { // unblock: drop a link whose blocker is not pinned
    const c = pick(pool().filter((k) => state.get(k).idx < last && [...state.get(k).blockers.keys()].some((b) => state.has(b) && !state.get(b).pinned)));
    if (c) { const [b, id] = [...state.get(c).blockers].find(([b]) => state.has(b) && !state.get(b).pinned); acts.push({ op: 'unlink', blocker: b, key: c, id }); }
  }
  return acts;
}

export function applyToState(state, acts, rungs) {
  for (const a of acts) {
    if (a.op === 'move') state.get(a.key).idx = rungs.indexOf(a.to);
    if (a.op === 'link') state.get(a.key).blockers.set(a.blocker, 'sim');
    if (a.op === 'unlink') state.get(a.key).blockers.delete(a.blocker);
  }
}
export const describe = (a) => a.op === 'move' ? `${a.key} -> ${a.to}` : a.op === 'link' ? `${a.blocker} now blocks ${a.key}` : `${a.blocker} no longer blocks ${a.key}`;
