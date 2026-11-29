// Pure logic: no Forge imports, so it is unit-testable offline.
const DAY = 86400000;

/** False when the changelog is absent (unknown) or Jira returned fewer entries than exist. A present, empty changelog is known-empty (complete). */
export const historyComplete = (i) => Boolean(i.changelog) && !(i.changelog.total > (i.changelog.histories?.length ?? 0));

/** Days the issue has been in its current status (from changelog, else created). */
export function daysInStatus(issue, now = Date.now()) {
  const hist = (issue.changelog?.histories ?? [])
    .filter((h) => h.items?.some((i) => i.field === 'status'))
    .map((h) => Date.parse(h.created));
  const since = hist.length ? Math.max(...hist) : Date.parse(issue.fields.created);
  return Math.floor((now - since) / DAY);
}

export function stuckReport(issues, minDays = 7, now = Date.now()) {
  return issues
    .map((i) => ({
      key: i.key,
      summary: i.fields.summary,
      status: i.fields.status?.name,
      assignee: i.fields.assignee?.displayName ?? 'UNASSIGNED',
      days: daysInStatus(i, now),
      ...(historyComplete(i) ? {} : { estimated: true }), // changelog incomplete: age may be overstated
    }))
    .filter((r) => r.days >= minDays)
    .sort((a, b) => b.days - a.days)
    .map((r) => ({
      ...r,
      nudge: r.assignee === 'UNASSIGNED'
        ? 'No owner: assign or close'
        : `Ask ${r.assignee} for an update or split/close it`,
      ...(r.estimated ? { note: 'Age is an estimate (counted from creation or partial history): status history was missing or incomplete' } : {}),
    }));
}

const links = (issue) => (issue.fields.issuelinks ?? []).filter((l) => l.type?.inward === 'is blocked by' && l.inwardIssue);
const blockedBy = (issue) => links(issue).map((l) => l.inwardIssue.key);
// Links that still block: the linked issue's own status category is embedded in the link when Jira returns it.
const openBlockers = (issue) => links(issue).filter((l) => l.inwardIssue.fields?.status?.statusCategory?.key !== 'done').map((l) => l.inwardIssue.key);

const isDone = (issue) => issue.fields.status?.statusCategory?.key === 'done';
const restrictedErr = (e) => e?.status === 403 || e?.status === 404;

/**
 * Walk "is blocked by" links; getIssue(key) -> issue. Cycle-safe, depth/node/time-limited.
 * opts.cache (Map) and opts.budget ({nodes, deadline}) can be shared across calls.
 * 403/404 (no permission / not visible) => node {restricted:true}; repeated nodes are emitted once.
 */
export async function traceBlockers(rootKey, getIssue, { maxDepth = 5, cache = new Map(), budget = { nodes: 50, deadline: Date.now() + 15000 } } = {}) {
  const roots = [], restricted = new Set(), expanded = new Set();
  let cycle = false, truncated = false;
  async function fetch(key) {
    if (cache.has(key)) return cache.get(key);
    try { const i = await getIssue(key); cache.set(key, i); return i; }
    catch (e) { if (!restrictedErr(e)) throw e; cache.set(key, null); return null; }
  }
  async function visit(key, depth, path) {
    if (path.includes(key)) { cycle = true; return { key, cycle: true }; }
    if (expanded.has(key)) return { key, seeAbove: true };
    if (budget.nodes <= 0 || Date.now() > budget.deadline) { truncated = true; return { key, truncated: true }; }
    budget.nodes--;
    const issue = await fetch(key);
    if (!issue) { restricted.add(key); return { key, restricted: true }; }
    expanded.add(key);
    const node = { key, summary: issue.fields.summary, status: issue.fields.status?.name, done: isDone(issue), blockedBy: [] };
    if (node.done) return node;
    const next = depth >= maxDepth ? [] : openBlockers(issue);
    if (depth >= maxDepth && openBlockers(issue).length) { truncated = true; node.truncated = true; }
    for (const k of next) node.blockedBy.push(await visit(k, depth + 1, [...path, key]));
    if (!node.truncated && node.blockedBy.every((c) => c.done) && depth > 0) roots.push(key);
    return node;
  }
  const tree = await visit(rootKey, 0, []);
  return { tree, rootBlockers: [...new Set(roots)], restricted: [...restricted], cycle, truncated };
}

const STOP = new Set('the a an and or of to in on for with is are be this that it as at by from not no when after'.split(' '));
const tokens = (s) => new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !STOP.has(w)) ?? []);

export function similarIssues(target, candidates, limit = 5, minScore = 0.25) {
  const t = tokens(target.fields.summary);
  return candidates
    .filter((c) => c.key !== target.key)
    .map((c) => {
      const o = tokens(c.fields.summary);
      const inter = [...t].filter((w) => o.has(w)).length;
      const score = inter / (t.size + o.size - inter || 1);
      return { key: c.key, summary: c.fields.summary, status: c.fields.status?.name, score: +score.toFixed(2) };
    })
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Pairwise duplicate suspects across a list of issues (O(n^2), n<=100). */
export function duplicateSuspects(issues, limit = 5, minScore = 0.5) {
  const out = [];
  for (let i = 0; i < issues.length; i++)
    for (let j = i + 1; j < issues.length; j++) {
      const [m] = similarIssues(issues[i], [issues[j]], 1, minScore);
      if (m) out.push({ a: issues[i].key, b: issues[j].key, summaryA: issues[i].fields.summary, summaryB: issues[j].fields.summary, score: m.score });
    }
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}

/** Project health summary: stuck list, blocked-issue roots, duplicate suspects, 0-100 score. */
export async function healthReport(issues, getIssue, { minDays = 7, now = Date.now(), traceLimit = 10 } = {}) {
  const open = issues.filter((i) => !isDone(i));
  const stuck = stuckReport(open, minDays, now);
  const blockedAll = open.filter((i) => openBlockers(i).length);
  const cache = new Map(open.map((i) => [i.key, i])); // shared: search results double as the issue cache
  const budget = { nodes: 60, deadline: Date.now() + 15000 };
  const rootMap = {}, restricted = new Set();
  let truncated = false;
  for (const b of blockedAll.slice(0, traceLimit)) {
    const r = await traceBlockers(b.key, getIssue, { cache, budget });
    truncated ||= r.truncated;
    r.restricted.forEach((k) => restricted.add(k));
    for (const k of r.rootBlockers) (rootMap[k] ??= []).push(b.key);
  }
  const rootBlockers = Object.entries(rootMap)
    .map(([key, blocks]) => ({ key, blocks }))
    .sort((a, b) => b.blocks.length - a.blocks.length);
  const dupAll = duplicateSuspects(open, Infinity);
  const pct = (n) => (open.length ? n / open.length : 0);
  const score = Math.round(100 * (1 - Math.min(1, 0.5 * pct(stuck.length) + 0.3 * pct(blockedAll.length) + 0.2 * pct(dupAll.length * 2))));
  return { openCount: open.length, score, blockedCount: blockedAll.length, stuckCount: stuck.length, stuckReturned: Math.min(stuck.length, 10), stuckTruncated: stuck.length > 10, stuck: stuck.slice(0, 10), rootBlockers, restrictedBlockers: [...restricted], duplicates: dupAll.slice(0, 5), duplicateCount: dupAll.length, duplicatesTruncated: dupAll.length > 5, traceTruncated: truncated || blockedAll.length > traceLimit };
}

/** Follow nextPageToken until exhausted or `maxPages` reached. fetchPage(token) -> {issues, nextPageToken}. */
export async function paginate(fetchPage, maxPages = 5) {
  const issues = [];
  let token, pages = 0;
  do {
    const r = await fetchPage(token);
    issues.push(...(r.issues ?? []));
    token = r.nextPageToken;
    pages++;
  } while (token && pages < maxPages);
  return { issues, pages, truncated: Boolean(token) };
}

/** Cap a list and say so: {items, total, returned, truncated}. */
export function capList(rows, limit) {
  const items = rows.slice(0, limit);
  return { items, total: rows.length, returned: items.length, truncated: items.length < rows.length };
}
