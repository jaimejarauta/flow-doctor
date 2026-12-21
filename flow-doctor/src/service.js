import api, { route } from '@forge/api';
import { flowReport, forecastFor, throughputWeeks, weeklyThroughput, unblockImpact } from './flow.js';
import { raceDeadline, TIMEOUT, stuckReport, possiblyStuck, backlogAging, historyCoverage, traceBlockers, similarIssues, healthReport, recentChanges, crossProjectDone, blockLabels, standupBrief, paginate, capList } from './core.js';

const FIELDS = 'summary,status,assignee,created,issuelinks,statuscategorychangedate';
const PROJECT = /^[A-Z][A-Z0-9_]+$/; // validated, then quoted, before going into JQL
const ISSUE = /^([A-Z][A-Z0-9_]+)-\d+$/;
const STUCK_LIMIT = 25;
const MAX_PAGES = 5; // request budget: up to 5 pages x 100 issues per search
// Agents often send lower case ("pay"): upper-case first, then validate.
const projectKey = (k) => { const u = typeof k === 'string' ? k.toUpperCase() : k; if (!PROJECT.test(u)) throw new Error('Invalid project key'); return u; };
const issueKey = (k) => { if (!ISSUE.test(k)) throw new Error('Invalid issue key'); return k; };
const nDays = (d) => (d != null && Number.isFinite(Number(d)) ? Math.max(0, Number(d)) : 7); // null counts as unset: Number(null) is 0

async function jira(path) {
  const res = await api.asUser().requestJira(path);
  if (!res.ok) {
    // Status only: the response body is never forwarded to the panel or an MCP client.
    const e = new Error(res.status === 401 || res.status === 403 ? `Jira ${res.status}: no access (you may need to open Flow health once to give the app consent; see README)` : res.status === 404 ? 'Jira 404: not found or not visible to you' : res.status === 429 ? 'Jira 429: rate limited, try again shortly' : `Jira request failed with status ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return res.json();
}

/** One page of enhanced JQL search. Every parameter is its own query param (the route tag would otherwise encode "&" inside a value). */
export const searchRoute = (jql, fields, { expand, pageToken } = {}) => {
  const q = new URLSearchParams({ jql, fields, maxResults: '100' });
  if (expand) q.set('expand', expand);
  if (pageToken) q.set('nextPageToken', pageToken);
  return route`/rest/api/3/search/jql?${q}`;
};
// One deadline per invocation, set at its start: the Jira UI cuts a resolver call off at 25 s, so we stop searching at 18 s, which leaves room for local work to finish under 20 s, and return what we have, flagged partial.
const BUDGET_MS = 18000;
const search = (jql, fields = FIELDS, expand, deadline) => paginate((pageToken) => jira(searchRoute(jql, fields, { expand, pageToken })), MAX_PAGES, deadline);
// changelog lets a root blocker report how long it has been idle
const getIssue = (k) => jira(route`/rest/api/3/issue/${k}?fields=${FIELDS}&expand=changelog`);

const openJql = (p) => `project = "${p}" AND statusCategory != Done`;

// No page arrived (timeout or error): the data is unavailable, which is not the same as a healthy project.
const UNAVAILABLE = (extra = {}, error) => ({ unavailable: true, partial: true, fetched: 0, message: /^Jira \d{3}|^Jira request failed/.test(error ?? '') ? error : 'Could not read the issues in time. Try again.', ...extra });

export async function stuck({ projectKey: p, days = 7 }) {
  p = projectKey(p);
  const { issues, truncated, unavailable, error } = await search(`${openJql(p)} ORDER BY updated ASC`, FIELDS, 'changelog', Date.now() + BUDGET_MS);
  if (unavailable) return UNAVAILABLE({ project: p }, error);
  const c = capList(stuckReport(issues, nDays(days)), STUCK_LIMIT);
  const maybe = capList(possiblyStuck(issues, nDays(days)), 10);
  const backlog = capList(backlogAging(issues, nDays(days)), 10); // unstarted work: old, but not stuck
  // truncated: the list was cut to STUCK_LIMIT; partial: the search itself hit its page cap. Clients must report both.
  // issues = confirmed ages only; possiblyStuck = truncated history, upper-bound ages (maxDays).
  return { project: p, thresholdDays: nDays(days), fetched: issues.length, total: c.total, returned: c.returned, truncated: c.truncated, partial: truncated, historyCoverage: historyCoverage(issues), issues: c.items, possiblyStuck: maybe.items, possiblyStuckTotal: maybe.total, backlogIdle: backlog.items, backlogIdleTotal: backlog.total };
}

export async function blockers({ issueKey: k }) {
  return traceBlockers(issueKey(k), getIssue);
}

export async function similar({ issueKey: k }) {
  issueKey(k);
  const deadline = Date.now() + BUDGET_MS; // starts before the target lookup, so both share one budget
  const target = await raceDeadline(() => getIssue(k), deadline);
  if (target === TIMEOUT) return UNAVAILABLE({ issueKey: k });
  const { issues, truncated, unavailable, error } = await search(`project = "${projectKey((target.key ?? k).split('-')[0])}" AND created >= -90d ORDER BY created DESC`, FIELDS, undefined, deadline);
  if (unavailable) return UNAVAILABLE({ issueKey: k }, error);
  const all = similarIssues(target, issues, Infinity);
  const c = capList(all, 5);
  return { issueKey: k, total: c.total, returned: c.returned, truncated: c.truncated, partial: truncated, matches: c.items };
}

/** Projects the user can see, for the map page's picker. */
export async function projects() {
  const out = [], deadline = Date.now() + BUDGET_MS;
  let partial = false, why;
  let at = 0;
  for (; at < 1000;) { // pages of 100, so a site with many projects is not cut at the first page
    let r;
    try { r = await raceDeadline(() => jira(route`/rest/api/3/project/search?maxResults=100&startAt=${at}&orderBy=name`), deadline); } catch (e) {
      if (e?.status === 401 || !out.length) throw e; // consent and a failed first page are reported; a later failure keeps the pages already read
      partial = true; why = 'error'; break;
    }
    if (r === TIMEOUT) { partial = true; why = 'slow'; break; } // out of time: show the projects we have, flagged
    out.push(...(r.values ?? []));
    if (r.isLast || !r.values?.length) break;
    at += r.values.length;
  }
  if (at >= 1000) { partial = true; why = 'cap'; } // stopped at the project cap, not at the last page
  return { partial, why, projects: out.map((p) => ({ key: p.key, name: p.name })) };
}

/** The delivery estimate needs both searches complete (the open backlog sets what is left to do); otherwise the actions carry no date and say why. */
export function impactSetup(o, d, now) {
  if (o.truncated) return { impact: null, impactWhy: 'the open search was cut, so the size of the backlog is unknown' };
  if (d.unavailable || d.truncated) return { impact: null, impactWhy: d.unavailable ? 'we could not read the finished issues' : 'the finished-issue search was cut' };
  const weekly = weeklyThroughput(d.issues, throughputWeeks(d.issues, d.truncated, now, o.issues), now);
  const small = d.issues.length < 8 || weekly.filter((x) => x > 0).length < 4 || weekly.length < 4; // same test as the main forecast
  return { impact: (freed, hold, blockerInBacklog) => unblockImpact(weekly, o.issues.length, freed, hold, { blockerInBacklog }), impactSmall: small };
}

// Shared by project-health and standup-brief. One deadline covers the open search, the finished-issue search and the blocker lookups.
// The stand-up also reads finished issues' history (a blocker that reopened and finished again is no change) and the site's status and link-type lists.
async function healthData(p, days, standup = false) {
  p = projectKey(p);
  const deadline = Date.now() + BUDGET_MS;
  const now = Date.now();
  const site = (path) => raceDeadline(() => jira(path), deadline).then((r) => (Array.isArray(r) ? r : r?.issueLinkTypes ?? null)).catch((e) => { if (e?.status === 401) throw e; return null; });
  // description is read only here, to find missing links
  const [o, d, statuses, linkTypes] = await Promise.all([search(`${openJql(p)} ORDER BY updated ASC`, `${FIELDS},description`, 'changelog', deadline), searchDone(p, deadline), standup ? site(route`/rest/api/3/status`) : null, standup ? site(route`/rest/api/3/issueLinkType`) : null]);
  if (o.unavailable) return { failed: o.error };
  const { impact, impactWhy, impactSmall } = impactSetup(o, d, now);
  const h = await healthReport(o.issues, getIssue, { minDays: nDays(days), deadline, impact, impactWhy, impactSmall, now });
  return { o, d, h, now, statuses, linkTypes };
}

// The graph is for the map page only: agents calling project-health do not get 150 nodes they did not ask for.
export async function health({ projectKey: p, days = 7, graph = false }) {
  const r = await healthData(p, days);
  if (r.failed !== undefined || !r.h) return UNAVAILABLE({ score: null, today: [] }, r.failed);
  const { graph: g, blockedKeys, unverifiedKeys, ...h } = r.h; // the per-issue lists are for next-issue-for-agent only
  return { fetched: r.o.issues.length, ...h, ...(graph ? { graph: g } : {}), partial: r.o.truncated || r.h.timedOut || r.d.truncated, ...(r.d.truncated ? { doneTruncated: true } : {}), ...(r.o.truncated || r.h.timedOut ? { openCut: true } : {}) }; // a cut finished-issue search also makes the delivery estimate unavailable
}

/**
 * For a coding agent asking for work: the first root blocker in the health ranking that nobody owns, so it never takes a person's ticket.
 * Higher-ranked blockers a person owns are named, for the agent to pass on. `insteadOf` is the oldest open unowned issue, the ticket an agent working by age would take, even when it is blocked itself.
 */
export async function nextIssue({ projectKey: p }) {
  p = projectKey(p);
  const r = await healthData(p, 7);
  if (!r.h) return UNAVAILABLE({ project: p, pick: null, state: 'partial' }, r.failed);
  const roots = r.h.rootBlockers, partial = r.o.truncated || r.h.timedOut;
  const root = (k) => roots.find((x) => x.key === k);
  // `frees`: tickets whose only blocker is this one. `conditionalFrees`: tickets that wait on it and on other blockers; `prerequisites` are those other blockers.
  const freesIf = (b) => b.conditional.map((c) => c.issue);
  const needs = (b) => [...new Map(b.conditional.flatMap((c) => c.needs).map((n) => [n.issue, n])).values()];
  const who = (n) => `${n.issue} (${n.readable === false ? 'we could not read it' : n.assignee ?? 'nobody owns it'})`;
  const at = roots.findIndex((b) => b.unassigned);
  const held = roots.slice(0, at < 0 ? 3 : at).slice(0, 3).map((b) => ({ issue: b.key, assignee: b.assignee, frees: b.frees, conditionalFrees: freesIf(b), prerequisites: needs(b) }));
  const b = roots[at];
  const list = (xs) => xs.join(', ');
  const isAre = (xs) => (xs.length === 1 ? 'is' : 'are');
  const pick = b && { issue: b.key, summary: b.summary, status: b.status, frees: b.frees, conditionalFrees: freesIf(b), prerequisites: needs(b), downstream: b.blocks, alsoNeeded: b.together, issueDaysWaiting: b.issueDaysWaiting,
    why: `It waits on nothing open, and nobody owns it. ${b.frees.length ? `Clearing it frees ${list(b.frees)}.` : 'Alone it frees nothing yet.'}${freesIf(b).length ? ` ${list(freesIf(b))} ${isAre(freesIf(b))} freed only once ${list(needs(b).map(who))} ${isAre(needs(b))} cleared too.` : b.frees.length ? '' : ` ${list(b.blocks)} also wait on other issues further down.`}` };
  // Same per-issue reading as Health: true = an open blocker, null = only blockers we could not read or follow, false = none open.
  const old = r.o.issues.filter((i) => !i.fields.assignee).sort((x, y) => Date.parse(x.fields.created) - Date.parse(y.fields.created))[0];
  const insteadOf = old && old.key !== pick?.issue ? { issue: old.key, summary: old.fields.summary, blocked: r.h.blockedKeys.includes(old.key) ? true : r.h.unverifiedKeys.includes(old.key) ? null : false, frees: root(old.key)?.frees ?? [] } : null;
  // The read is only "clear" when nothing is cut, looped or unchecked. Anything else goes to a human.
  const state = partial ? 'partial' : r.h.cycle ? 'loop' : r.h.unverifiedBlockedCount > 0 || r.h.restrictedBlockers.length || r.h.traceTruncated || r.h.rankingSubset ? 'unchecked' : 'clear';
  const doubt = { partial: 'The search was cut, so blockers may be missing.', loop: 'Some issues wait on each other in a loop.', unchecked: 'Some blockers could not be read or followed.' }[state];
  const message = pick ? (doubt ? `${doubt} Ask a person to confirm before starting.` : null)
    : roots.length ? `Every root blocker is owned by a person. Tell them, do not take their ticket.${doubt ? ` ${doubt}` : ''}`
    : state === 'clear' ? 'Nothing is blocked: no blocker to clear. Take the next issue by your team\'s usual order.'
    : `${doubt} We cannot say that nothing is blocked. Ask a person which issue to take.`;
  return { project: p, state, pick: pick ?? null, heldByPeople: held, insteadOf, message, partial, fetched: r.o.issues.length };
}

export async function standup({ projectKey: p }) {
  p = projectKey(p);
  const r = await healthData(p, 7, true);
  if (!r.h) { const u = UNAVAILABLE({ project: p }, r.failed); return { ...u, brief: [/^Jira/.test(u.message) ? `We couldn't read the issues: ${u.message}.` : "We couldn't read the issues in time. Try again."] }; } // the spoken reason matches the message
  const { h, o, d, now } = r;
  const linkLabels = blockLabels(r.linkTypes);
  // Blockers from other projects are not in this project's finished search: look the finished ones up so their finish time counts.
  const cross = d.unavailable ? { issues: [], complete: true } : await crossProjectDone(o.issues, d.issues, (k) => jira(route`/rest/api/3/issue/${k}?fields=summary,status,created,resolutiondate,statuscategorychangedate&expand=changelog`), { deadline: now + BUDGET_MS, now, linkLabels });
  const changesChecked = !d.unavailable && !d.truncated && cross.complete;
  const changes = recentChanges(o.issues, d.unavailable ? [] : [...d.issues, ...cross.issues], now, 24, { statuses: r.statuses ?? [], linkLabels });
  const stuck = h.stuck.slice(0, 3);
  const partial = o.truncated || h.timedOut;
  const brief = standupBrief({ ...h, partial }, changes, { changesChecked });
  return { project: p, partial: partial || !changesChecked || changes.unverified.length > 0, brief, actions: h.today, changes, stuck, score: h.score, openCount: h.openCount };
}

// Done-issue history is limited to 84 days and 5 pages of 100; a capped search is flagged `partial` rather than silently shortened.
const F = 'summary,status,created,resolutiondate,statuscategorychangedate';
// "Done" = status category (works without a Resolution); completion date = category-change date, else Resolution date.
const DONE_JQL = (p) => `project = "${p}" AND statusCategory = Done AND statusCategoryChangedDate >= -84d ORDER BY statusCategoryChangedDate DESC`;
// Always with changelog: completedAt needs it to tell a real re-completion from a CSV import stamp, so every forecast reads the same dates.
const searchDone = (p, deadline) => search(DONE_JQL(p), F, 'changelog', deadline);
const searchOpen = (p, expand, deadline) => search(`${openJql(p)} ORDER BY created ASC`, F, expand, deadline);

export async function flow({ projectKey: p }) {
  p = projectKey(p);
  const deadline = Date.now() + BUDGET_MS;
  const [d, o] = await Promise.all([searchDone(p, deadline), searchOpen(p, 'changelog', deadline)]);
  if (d.unavailable || o.unavailable) return UNAVAILABLE({ project: p }, d.error ?? o.error);
  const statuses = await raceDeadline(() => jira(route`/rest/api/3/status`), deadline).catch((e) => { if (e?.status === 401) throw e; return null; }); // the site's status list; without it the names are guessed
  return { project: p, ...flowReport(d.issues, o.issues, { doneTruncated: d.truncated, openTruncated: o.truncated, statuses: Array.isArray(statuses) ? statuses : [], statusesUnread: !Array.isArray(statuses) }) };
}

export async function forecastDelivery({ projectKey: p, remaining }) {
  p = projectKey(p);
  const deadline = Date.now() + BUDGET_MS;
  if (remaining != null && !(Number.isInteger(Number(remaining)) && Number(remaining) >= 0)) throw new Error('remaining must be a non-negative integer');
  const [d, o] = await Promise.all([searchDone(p, deadline), searchOpen(p, undefined, deadline)]); // the open search also runs with `remaining`: its oldest created date sets the history window
  if (d.unavailable || o.unavailable) return UNAVAILABLE({ project: p }, d.error ?? o.error);
  const fc = forecastFor(d.issues, o.issues, { remaining: remaining == null ? undefined : Number(remaining), doneTruncated: d.truncated, openTruncated: o.truncated });
  return { project: p, partial: { done: d.truncated, open: o.truncated }, ...fc };
}
