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
