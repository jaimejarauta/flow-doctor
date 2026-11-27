// Pure logic: no Forge imports, so it is unit-testable offline.
const DAY = 86400000;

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
    }))
    .filter((r) => r.days >= minDays)
    .sort((a, b) => b.days - a.days)
    .map((r) => ({
      ...r,
      nudge: r.assignee === 'UNASSIGNED'
        ? 'No owner: assign or close'
        : `Ask ${r.assignee} for an update or split/close it`,
    }));
}

const blockedBy = (issue) =>
  (issue.fields.issuelinks ?? [])
    .filter((l) => l.type?.inward === 'is blocked by' && l.inwardIssue)
    .map((l) => l.inwardIssue.key);

const isDone = (issue) => issue.fields.status?.statusCategory?.key === 'done';

/** Walk "is blocked by" links; getIssue(key) -> issue. Cycle-safe, depth-limited. */
export async function traceBlockers(rootKey, getIssue, maxDepth = 5) {
  const seen = new Map();
  const roots = [];
  let cycle = false;
  async function visit(key, depth, path) {
    if (path.includes(key)) { cycle = true; return { key, cycle: true }; }
    const issue = seen.get(key) ?? (await getIssue(key));
    seen.set(key, issue);
    const node = { key, summary: issue.fields.summary, status: issue.fields.status?.name, done: isDone(issue), blockedBy: [] };
    const next = isDone(issue) ? [] : blockedBy(issue);
    if (!next.length && !isDone(issue) && depth > 0) roots.push(key);
    if (depth >= maxDepth) return node;
    for (const k of next) node.blockedBy.push(await visit(k, depth + 1, [...path, key]));
    return node;
  }
  const tree = await visit(rootKey, 0, []);
  return { tree, rootBlockers: [...new Set(roots)], cycle };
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
export async function healthReport(issues, getIssue, { minDays = 7, now = Date.now() } = {}) {
  const open = issues.filter((i) => !isDone(i));
  const stuck = stuckReport(open, minDays, now);
  const blocked = open.filter((i) => blockedBy(i).length).slice(0, 10);
  const rootMap = {};
  for (const b of blocked) {
    const { rootBlockers } = await traceBlockers(b.key, getIssue);
    for (const r of rootBlockers) (rootMap[r] ??= []).push(b.key);
  }
  const rootBlockers = Object.entries(rootMap)
    .map(([key, blocks]) => ({ key, blocks }))
    .sort((a, b) => b.blocks.length - a.blocks.length);
  const duplicates = duplicateSuspects(open);
  const pct = (n) => (open.length ? n / open.length : 0);
  const score = Math.round(100 * (1 - Math.min(1, 0.5 * pct(stuck.length) + 0.3 * pct(blocked.length) + 0.2 * pct(duplicates.length * 2))));
  return { openCount: open.length, score, stuck: stuck.slice(0, 10), rootBlockers, duplicates };
}
