// Pure logic: no Forge imports, so it is unit-testable offline.
const DAY = 86400000;

/** False when the changelog is absent (unknown) or Jira returned fewer entries than exist. A present, empty changelog is known-empty (complete). */
export const historyComplete = (i) => Boolean(i.changelog) && !(i.changelog.total > (i.changelog.histories?.length ?? 0));

/** Days in the current status. null = unknown (no changelog was returned). A present changelog with no status change counts from creation; a truncated one is flagged `estimated` by the callers. */
export function daysInStatus(issue, now = Date.now()) {
  if (!issue.changelog) return null;
  const hist = (issue.changelog?.histories ?? [])
    .filter((h) => h.items?.some((i) => i.field === 'status'))
    .map((h) => Date.parse(h.created));
  const since = hist.length ? Math.max(...hist) : Date.parse(issue.fields.created);
  return Math.floor((now - since) / DAY);
}

const nudge = (assignee) => (assignee === 'UNASSIGNED' ? 'No owner: assign or close' : `Ask ${assignee} for an update or split/close it`);
const stuckRow = (i, days, now) => ({ key: i.key, summary: i.fields.summary, status: i.fields.status?.name, assignee: ownerOf(i), days, nudge: nudge(ownerOf(i)) });

/** Confirmed stuck issues: complete status history (a present, empty changelog counts from creation), idle for minDays or more, oldest first. */
export function stuckReport(issues, minDays = 7, now = Date.now()) {
  return issues
    .filter(historyComplete)
    .map((i) => stuckRow(i, daysInStatus(i, now), now))
    .filter((r) => r.days >= minDays)
    .sort((a, b) => b.days - a.days);
}

/** Issues whose changelog Jira returned only in part: the age is an upper bound (`maxDays`), so they are only "possibly stuck". Kept apart from confirmed ages. */
export function possiblyStuck(issues, minDays = 7, now = Date.now()) {
  return issues
    .filter((i) => i.changelog && !historyComplete(i))
    .map((i) => { const { days, ...row } = stuckRow(i, daysInStatus(i, now), now); return { ...row, maxDays: days }; })
    .filter((r) => r.maxDays >= minDays)
    .sort((a, b) => b.maxDays - a.maxDays);
}

/** History coverage of a set of issues: complete, truncated (upper-bound age only) or missing (age unknown). */
export const historyCoverage = (issues) => ({
  complete: issues.filter(historyComplete).length,
  truncated: issues.filter((i) => i.changelog && !historyComplete(i)).length,
  missing: issues.filter((i) => i.changelog == null).length,
});


// Standard "Blocks" link type, or any type whose inward label reads "is blocked by" (a renamed or custom type keeps working when the label does).
// A custom type with a different label (e.g. "depends on") is not detected: see README, Limits.
const isBlockLink = (t) => t?.name?.toLowerCase() === 'blocks' || /is blocked by/i.test(t?.inward ?? '');
const links = (issue) => (issue.fields.issuelinks ?? []).filter((l) => isBlockLink(l.type) && l.inwardIssue);
/**
 * State of a blocker: 'open' | 'done' | 'unknown' (not visible) | 'unresolved' (not looked up).
 * One source order everywhere (count, trace, frees): the issue itself when it was fetched (null = no permission), else the status embedded in the link.
 */
const linkState = (l, cache) => {
  if (cache?.has(l.inwardIssue.key)) {
    const i = cache.get(l.inwardIssue.key);
    return i == null ? 'unknown' : isDone(i) ? 'done' : 'open';
  }
  const c = l.inwardIssue.fields?.status?.statusCategory?.key;
  return c ? (c === 'done' ? 'done' : 'open') : 'unresolved';
};
const blockersWhere = (issue, cache, keep) => [...new Set(links(issue).filter((l) => keep(linkState(l, cache))).map((l) => l.inwardIssue.key))];
const openBlockers = (issue, cache) => blockersWhere(issue, cache, (st) => st === 'open');
const maybeBlockers = (issue, cache) => blockersWhere(issue, cache, (st) => st !== 'done'); // open, unknown or unresolved: traced so restricted ones are reported

const ownerOf = (issue) => issue.fields.assignee?.displayName ?? 'UNASSIGNED';
const isDone = (issue) => issue.fields.status?.statusCategory?.key === 'done';

/** What a person needs to act on a root blocker: who owns it and how long it has sat. */
const blockerDetail = (issue, now) => ({
  key: issue.key,
  summary: issue.fields.summary,
  status: issue.fields.status?.name,
  assignee: ownerOf(issue),
  idleDays: daysInStatus(issue, now),
  ...(historyComplete(issue) ? {} : { estimated: true }),
});
const adfText = (n) => (typeof n === 'string' ? n : n?.text ?? (n?.content ?? []).map(adfText).join(' '));
const KEY = /\b[A-Z][A-Z0-9_]+-\d+\b/g;
const BLOCKED_BY = /blocked by\s+([A-Z][A-Z0-9_]+-\d+)/i;
const str = (v) => (typeof v === 'string' ? v : null); // a missing `toString` is Object's method, not text
const linkItems = (i) => (i.changelog?.histories ?? []).flatMap((h) => (h.items ?? []).filter((x) => x.field === 'Link').map((x) => ({ at: Date.parse(h.created), added: str(x.toString)?.match(BLOCKED_BY)?.[1], removed: str(x.toString) ? null : str(x.fromString)?.match(BLOCKED_BY)?.[1] })));

/** Start of the latest unbroken stretch in which `x` was blocked by `key`, from changelog link events. null = unknown: no add event, or the last event removed the link. */
function blockedSince(x, key) {
  const ev = linkItems(x).filter((l) => l.added === key || l.removed === key).sort((a, b) => a.at - b.at);
  const last = ev[ev.length - 1];
  return last?.added === key ? last.at : null;
}

/**
 * Days `x` has waited on the chain through `root`: a chain exists only once its latest link was added, so each path counts from its newest link
 * and the earliest-existing path wins. Links between other issues come from their own changelogs. No known link event on any path means unknown (null).
 * One table per root serves every issue behind it, so the cost is polynomial, not one pass per path.
 */
function waitTable(root, cache) {
  const best = new Map(); // issue key -> earliest chain start (min over paths of the newest link); a longer walk only raises the max, so loops add nothing
  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, i] of cache) {
      if (!i || isDone(i) || key === root.key) continue;
      for (const k of maybeBlockers(i, cache)) {
        const own = blockedSince(i, k);
        if (own == null) continue;
        let t;
        if (k === root.key) t = own;
        else { const next = cache.get(k); if (!next || isDone(next) || !best.has(k)) continue; t = Math.max(own, best.get(k)); }
        if (!best.has(key) || t < best.get(key)) { best.set(key, t); changed = true; }
      }
    }
  }
  return best;
}
const waitedDays = (x, table, now) => (table.has(x.key) ? Math.max(0, Math.floor((now - table.get(x.key)) / DAY)) : null);

/** Open issues whose text names another fetched open issue with no link between them, or says "blocked by"/"waiting on"/"depends on" it. Fetched issues only, no extra calls. */
export function suggestedLinks(open) {
  const keys = new Set(open.map((i) => i.key)), linked = new Set();
  for (const i of open) for (const l of i.fields.issuelinks ?? []) { const k = (l.inwardIssue ?? l.outwardIssue)?.key; if (k) { linked.add(`${i.key}|${k}`); linked.add(`${k}|${i.key}`); } }
  const out = [];
  for (const i of open) {
    const text = `${i.fields.summary ?? ''} . ${adfText(i.fields.description)}`, seen = new Set();
    for (const m of text.matchAll(KEY)) {
      const k = m[0];
      if (k === i.key || !keys.has(k) || linked.has(`${i.key}|${k}`) || seen.has(k)) continue;
      seen.add(k);
      const before = text.slice(Math.max(0, m.index - 40), m.index);
      // "no longer blocked by" and similar are only a mention: the text says the opposite of a dependency
      const blocked = /(blocked by|waiting (on|for)|depends on)[^.;\n]{0,30}$/i.test(before) && !/(no longer|not|n't|never)\s+(blocked by|waiting (on|for)|depends on)/i.test(before);
      out.push({ issue: i.key, mentions: k, kind: blocked ? 'blocked-by' : 'mentions', message: `${i.key} mentions ${k}, but they are not linked` });
    }
  }
  return out.sort((a, b) => (b.kind === 'blocked-by') - (a.kind === 'blocked-by'));
}

// Completion time as the forecast reads it: the status-category change first, then the Resolution date.
const doneAt = (d) => [d.fields.statuscategorychangedate, d.fields.resolutiondate].map((x) => Date.parse(x)).find((x) => !Number.isNaN(x)) ?? null;
const DONE_NAME = /^(done|closed|resolved|completed?|released|hecho|cerrad[oa]|resuelt[oa]|finalizad[oa])$/i; // a status an issue is reopened from (by name: the changelog has no categories)

/** Done blockers from other projects that the finished-issue search of the selected project cannot see. Looked up one by one (bounded) so their finish time is known. */
export async function crossProjectDone(open, done, getBlocker, { deadline = Infinity, limit = 10, now = Date.now(), hours = 24 } = {}) {
  const known = new Set([...open, ...done].map((i) => i.key));
  // Every blocker of another project that is linked now (a reopened one must be seen too) or whose link changed in the window (its state decides if a removal unblocked anything).
  const since = now - hours * 3600000;
  const named = open.flatMap((i) => [...links(i).map((l) => l.inwardIssue.key), ...linkItems(i).filter((x) => x.at >= since).map((x) => x.added ?? x.removed)]);
  const want = [...new Set(named.filter((k) => k && !known.has(k)))];
  const issues = [];
  let complete = want.length <= limit;
  for (const k of want.slice(0, limit)) {
    try {
      const i = await raceDeadline(() => getBlocker(k), deadline);
      if (i === TIMEOUT) { complete = false; break; }
      if (i) issues.push(i);
    } catch (e) { if (e?.status === 401) throw e; if (!restrictedErr(e)) complete = false; } // hidden from this user: nothing to report about it
  }
  return { issues, complete };
}

/** Issues that became blocked or unblocked in the last `hours`, from changelogs (link added or removed) and from blockers finished in that time. */
export function recentChanges(open, done, now = Date.now(), hours = 24) {
  const since = now - hours * 3600000, cache = new Map([...open, ...done].map((i) => [i.key, i]));
  const becameBlocked = [], becameUnblocked = [], stillBlocked = [];
  for (const i of open) {
    // Per blocker, only the net change counts: a link added and removed inside the window is neither blocked nor unblocked.
    const byBlocker = new Map();
    for (const l of linkItems(i).filter((x) => x.at >= since).sort((a, b) => a.at - b.at)) { const k = l.added ?? l.removed; byBlocker.set(k, [...(byBlocker.get(k) ?? []), l]); }
    // Net change per blocker, then the blocker set before the window (untouched blockers plus those removed) against the set now.
    const added = [], removed = [];
    for (const [k, ev] of byBlocker) {
      const wasBlocked = Boolean(ev[0].removed), cur = links(i).find((l) => l.inwardIssue.key === k), isBlocked = Boolean(cur);
      const c = cache.get(k), at = ev[ev.length - 1].at;
      // A link that is still there reads the blocker's state from the fetched issue, else from the link itself: a lookup that failed never makes a finished blocker "open".
      if (!wasBlocked && isBlocked && linkState(cur, cache) !== 'done') added.push(k);
      // A link to a blocker that was already finished when the link was removed changes nothing; a blocker we could not read leaves the removal unproven.
      if (wasBlocked && !isBlocked && c && !(isDone(c) && !(doneAt(c) > at))) removed.push(k);
    }
    const now_ = maybeBlockers(i, cache); // "unblocked" only when no blocker, open or unchecked, remains
    if (added.length && removed.length) {
      const was = [...now_.filter((k) => !byBlocker.has(k)), ...removed.filter((k) => !(cache.get(k) && isDone(cache.get(k))))];
      if (was.length) {
        // Replay the edits in order: it was briefly unblocked only if the blocker set was empty at some moment.
        const set = new Set(was), tracked = new Set([...byBlocker.keys()].filter((k) => !(cache.get(k) && isDone(cache.get(k))))); // a temporary blocker that spans the handoff counts too
        let gap = false;
        for (const l of [...byBlocker.values()].flat().filter((x) => tracked.has(x.added ?? x.removed)).sort((x, y) => x.at - y.at)) {
          if (l.added) set.add(l.added); else set.delete(l.removed);
          if (!set.size) gap = true;
        }
        const reason = gap ? `it was briefly unblocked: it waited on ${was.join(', ')}, then waited on nothing, and now waits on ${now_.join(', ')}` : `it stayed blocked: it waited on ${was.join(', ')} and now waits on ${now_.join(', ')}`;
        stillBlocked.push({ issue: i.key, reason }); continue;
      }
    }
    for (const k of removed) {
      if (now_.length) stillBlocked.push({ issue: i.key, reason: `its link to ${k} was removed, but it still waits on ${now_.join(', ')}` });
      else becameUnblocked.push({ issue: i.key, reason: `its link to ${k} was removed` });
    }
    // A blocker that was reopened in the window blocks again, though no link changed.
    for (const l of links(i)) {
      const k = l.inwardIssue.key, c = cache.get(k);
      if (byBlocker.has(k) || !c || isDone(c) || !(c.changelog?.histories ?? []).some((h) => Date.parse(h.created) >= since && h.items?.some((x) => x.field === 'status' && DONE_NAME.test(str(x.fromString) ?? '')))) continue;
      const others = now_.filter((o) => o !== k && !byBlocker.has(o));
      if (others.length) stillBlocked.push({ issue: i.key, reason: `it was already blocked by ${others.join(', ')} and ${k} was reopened` });
      else becameBlocked.push({ issue: i.key, by: `${k} (reopened)` });
    }
    if (!added.length) continue;
    // "Became blocked" means no open blocker before. A blocker that was not touched in the window was already there; a link edit on a blocked issue is only a change.
    const before = now_.filter((k) => !byBlocker.has(k));
    if (before.length) stillBlocked.push({ issue: i.key, reason: `it was already blocked by ${before.join(', ')} and now also waits on ${added.join(', ')}` });
    else becameBlocked.push({ issue: i.key, by: added.join(', ') });
  }
  const finished = new Map(); // one line per issue, even when two of its blockers finished in the window
  for (const d of done) {
    const t = doneAt(d);
    if (!isDone(d) || !(t >= since)) continue;
    // Only a link that already existed when the blocker finished makes this an unblock: a link added to a finished blocker never blocked anything.
    const existed = (i) => !linkItems(i).some((x) => x.added === d.key && x.at > t);
    for (const i of open) if (links(i).some((l) => l.inwardIssue.key === d.key) && existed(i) && !maybeBlockers(i, cache).length) finished.set(i.key, [...(finished.get(i.key) ?? []), d.key]);
  }
  for (const [issue, ks] of finished) if (!becameUnblocked.some((c) => c.issue === issue)) becameUnblocked.push({ issue, reason: `${ks.join(' and ')} ${ks.length === 1 ? 'was' : 'were'} finished` });
  return { becameBlocked, becameUnblocked, stillBlocked };
}

/**
 * The blocker web for the map: issues as nodes, "is blocked by" links as edges (from the waiting issue to its blocker).
 * Built from what was already fetched, so it costs no extra calls. Capped at `cap` nodes: roots first, then the biggest, then the rest.
 * State: root (nothing open behind it), blocked (a verified open blocker), hidden (only hidden or unchecked blockers, or not fetched), done.
 */
export function buildGraph({ open, cache, rootBlockers, now = Date.now(), cap = 150 }) {
  const byKey = new Map(rootBlockers.map((r) => [r.key, r]));
  const topKey = rootBlockers[0]?.key;
  const edges = new Map(); // "from>to" -> edge
  const keys = new Set();
  // Sources: the open search plus every open issue the trace fetched, so the map holds the whole chain Health ranked.
  const sources = new Map(open.map((i) => [i.key, i]));
  for (const [k, i] of cache) if (i && !isDone(i) && !sources.has(k)) sources.set(k, i);
  const sourceLinks = new Map([...sources.values()].flatMap((i) => links(i)).map((l) => [l.inwardIssue.key, l.inwardIssue.fields]));
  for (const i of sources.values()) for (const k of new Set(links(i).map((l) => l.inwardIssue.key))) {
    keys.add(i.key); keys.add(k);
    edges.set(`${i.key}>${k}`, { from: i.key, to: k });
  }
  const isDoneKey = (k) => (cache.has(k) && cache.get(k) != null ? isDone(cache.get(k)) : sourceLinks.get(k)?.status?.statusCategory?.key === 'done');
  // Issues in a loop: strongly connected groups of more than one node.
  const out = new Map([...keys].map((k) => [k, []]));
  for (const e of edges.values()) out.get(e.from).push(e.to);
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], loop = new Set(), loopId = new Map();
  let n = 0;
  const connect = (v) => {
    index.set(v, n); low.set(v, n++); stack.push(v); onStack.add(v);
    for (const w of out.get(v)) {
      if (!index.has(w)) { connect(w); low.set(v, Math.min(low.get(v), low.get(w))); } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) === index.get(v)) {
      const group = [];
      let w;
      do { w = stack.pop(); onStack.delete(w); group.push(w); } while (w !== v);
      if (group.length > 1) group.forEach((g) => { loop.add(g); loopId.set(g, v); });
    }
  };
  for (const k of keys) if (!index.has(k)) connect(k);
  const waitedOn = new Set([...edges.values()].map((e) => e.to));
  const embedded = sourceLinks;
  const nodeFor = (k) => {
    const issue = cache.get(k);
    const hasIssue = issue != null;
    const done = hasIssue ? isDone(issue) : embedded.get(k)?.status?.statusCategory?.key === 'done';
    let state;
    if (done) state = 'done';
    else if (!hasIssue) state = 'hidden';
    else if (openBlockers(issue, cache).length) state = 'blocked';
    else if (maybeBlockers(issue, cache).length) state = 'hidden';
    else state = waitedOn.has(k) ? 'root' : 'clear'; // a root is something an open issue waits on; an issue whose blockers are all Done is just clear
    const r = byKey.get(k);
    return {
      key: k, state, loop: loop.has(k), top: k === topKey,
      summary: hasIssue ? String(issue.fields.summary ?? '').slice(0, 90) : null,
      ...(hasIssue ? {} : { why: cache.has(k) ? 'no-access' : 'not-loaded' }), // why there is no summary: Jira hid it from this user, or we never fetched it
      owner: hasIssue ? ownerOf(issue) : null,
      idleDays: hasIssue ? daysInStatus(issue, now) : null,
      idleEstimated: hasIssue && Boolean(issue.changelog) && !historyComplete(issue), // a cut history makes the age an upper bound
      freed: r ? r.frees.length || r.groupFrees?.length || 0 : 0, // a joint group counts what the whole group frees
      ...(r?.together?.length ? { together: r.together, action: r.action, needsLine: r.needsLine } : {}),
      ...(r ? { frees: r.frees.length ? r.frees : r.groupFrees ?? [] } : {}),
    };
  };
  let nodes = [...keys].map(nodeFor);
  const degree = new Map();
  for (const e of edges.values()) for (const k of [e.from, e.to]) degree.set(k, (degree.get(k) ?? 0) + 1);
  const total = nodes.length;
  if (nodes.length > cap) {
    const lit = new Set(byKey.get(topKey)?.frees ?? []);
    const score = (x) => (x.top ? 1e6 : 0) + (lit.has(x.key) ? 1e5 : 0) + (x.state === 'root' ? 1e4 : 0) + x.freed * 100 + (degree.get(x.key) ?? 0);
    nodes = nodes.sort((a, b) => score(b) - score(a) || a.key.localeCompare(b.key)).slice(0, cap);
  }
  const shown = new Set(nodes.map((x) => x.key));
  return {
    nodes,
    edges: [...edges.values()].filter((e) => shown.has(e.from) && shown.has(e.to)).map((e) => ({ ...e, loop: loopId.has(e.from) && loopId.get(e.from) === loopId.get(e.to), done: isDoneKey(e.to) })), // loop: both ends in the same loop; done: the blocker is finished, so the arrow is history
    total, shown: nodes.length,
  };
}

/**
 * The stand-up as short sentences, each naming its issues. It never says "nothing" when something could not be checked:
 * hidden or unchecked blockers, a partial read, or finished blockers it could not read.
 */
export function standupBrief(h, changes, { changesChecked = true } = {}) {
  const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  const unchecked = [];
  if (h.unverifiedBlockedCount > 0) unchecked.push(`${n(h.unverifiedBlockedCount, 'issue')} (${h.unverifiedBlocked.join(', ')}) ${h.unverifiedBlockedCount === 1 ? 'waits' : 'wait'} on blockers we could not check.`);
  if (h.restrictedBlockers.length) unchecked.push(`${h.restrictedBlockers.join(', ')} ${h.restrictedBlockers.length === 1 ? 'is' : 'are'} hidden by your permissions.`);
  if (!changesChecked) unchecked.push('We could not check which blockers finished in the last 24 hours.');
  if (h.partial) unchecked.push('This read was partial, so counts may be low.');
  if (h.traceTruncated || h.rankingSubset || (h.blockedCount > 0 && !h.today.length)) unchecked.push('Some blocker chains could not be followed to the end, so a blocker may be missing here.');
  const noHistory = (h.unknownAgeCount ?? 0) > 0; // missing or cut changelogs hide link and status changes
  if (noHistory) unchecked.push(`${n(h.unknownAgeCount, 'issue')} ${h.unknownAgeCount === 1 ? 'has' : 'have'} no complete change history, so we may have missed changes.`);
  const gaps = unchecked.length > 0;
  const loop = h.cycle ? ['Some issues wait on each other in a loop. A person has to break one link.'] : [];
  const moved = [
    ...changes.becameBlocked.map((c) => `${c.issue} became blocked by ${c.by} in the last 24 hours.`),
    ...changes.becameUnblocked.map((c) => `${c.issue} was unblocked in the last 24 hours: ${c.reason}.`),
    ...changes.stillBlocked.map((c) => `${c.issue} changed in the last 24 hours: ${c.reason}.`),
  ];
  return [
    ...(h.today.length ? h.today.map((t) => t.line ?? `${t.action}. ${t.why}`) : [gaps || h.cycle ? 'No single action is clear from what we could read.' : 'Nothing needs unblocking today.']),
    ...(moved.length ? moved : [gaps ? 'We saw no change in the last 24 hours in what we could read.' : 'No issue became blocked or unblocked in the last 24 hours.']),
    ...h.stuck.slice(0, 3).map((s) => `${s.key} has sat in ${s.status} for ${n(s.days, 'day')}. ${s.assignee === 'UNASSIGNED' ? 'Nobody owns it.' : `${s.assignee} owns it.`}`),
    ...loop,
    ...unchecked,
  ];
}

const restrictedErr = (e) => e?.status === 403 || e?.status === 404;
export const TIMEOUT = Symbol('timeout');
/** Run fn() but stop waiting for it at `deadline` (ms epoch): resolves TIMEOUT instead. The late call is abandoned, its result and any error ignored. */
export function raceDeadline(fn, deadline) {
  const ms = deadline - Date.now();
  if (!Number.isFinite(ms)) return Promise.resolve().then(fn);
  if (ms <= 0) return Promise.resolve(TIMEOUT);
  let timer;
  const call = Promise.resolve().then(fn);
  call.catch(() => {});
  return Promise.race([call, new Promise((res) => { timer = setTimeout(res, ms, TIMEOUT); })]).finally(() => clearTimeout(timer));
}

/** Fetch once into a shared cache; 403/404 are cached as null (not visible). Returns TIMEOUT, uncached, when the deadline wins or the lookup failed for another reason (401 still throws). */
async function fetchInto(cache, getIssue, key, deadline = Infinity, hard = false) {
  if (cache.has(key)) return cache.get(key);
  try {
    const i = await raceDeadline(() => getIssue(key), deadline);
    if (i !== TIMEOUT) cache.set(key, i);
    return i;
  } catch (e) {
    if (e?.status === 401) throw e; // Forge shows its consent prompt only when this error is not caught
    if (!restrictedErr(e)) { if (hard) throw e; return TIMEOUT; } // rate limit or server error: this one blocker stays unchecked, the rest of the report is kept
    cache.set(key, null); return null;
  }
}

/**
 * Walk "is blocked by" links; getIssue(key) -> issue. Cycle-safe, depth/node/time-limited.
 * opts.cache (Map) and opts.budget ({nodes, deadline}) can be shared across calls.
 * 403/404 (no permission / not visible) => node {restricted:true}; repeated nodes are emitted once.
 */
export async function traceBlockers(rootKey, getIssue, { maxDepth = 5, now = Date.now(), cache = new Map(), budget = { nodes: 50, deadline: Date.now() + 15000 }, memo = new Map() } = {}) {
  // memo (shared across traces): a finished subtree is walked once. Later traces reuse its roots and spend no budget on it.
  const roots = new Map(), restricted = new Set(), expanded = new Map(); // key -> node, so a repeat keeps its done flag
  const below = new Map(), belowRestricted = new Map(); // key -> roots / restricted keys found anywhere under that node
  let cycle = false, truncated = false;
  const fetch = (key, hard) => fetchInto(cache, getIssue, key, budget.deadline, hard);
  async function visit(key, depth, path) {
    if (path.includes(key)) { cycle = true; return { key, cycle: true }; }
    const seen = expanded.get(key);
    // A node whose subtree was cut is expanded again when a shorter path reaches it, so link order cannot hide a reachable root.
    // `cut` marks a node whose subtree was cut anywhere (depth, budget, time), not only the node itself.
    if (seen && !(seen.node.cut && depth < seen.depth)) return { key, seeAbove: true, done: seen.node.done, cut: seen.node.cut };
    const m = memo.get(key);
    if (m) {
      below.set(key, m.roots); belowRestricted.set(key, m.restricted);
      m.roots.forEach((v, k) => roots.set(k, v));
      m.restricted.forEach((k) => restricted.add(k));
      return { key, seeAbove: true, done: m.done, cut: false };
    }
    // Only a new fetch spends budget: an issue already in the cache (search results, earlier traces) costs nothing.
    if (!cache.has(key)) {
      if (budget.nodes <= 0 || Date.now() > budget.deadline) { truncated = true; return { key, truncated: true }; }
      budget.nodes--;
    }
    const issue = await fetch(key, depth === 0); // the issue asked about must be readable: its error is reported, not hidden
    if (issue === TIMEOUT) { truncated = true; return { key, truncated: true }; }
    if (!issue) { restricted.add(key); below.set(key, new Map()); belowRestricted.set(key, new Set([key])); return { key, restricted: true }; }
    const node = { key, summary: issue.fields.summary, status: issue.fields.status?.name, done: isDone(issue), blockedBy: [] };
    expanded.set(key, { node, depth });
    if (node.done) { memo.set(key, { done: true, roots: new Map(), restricted: new Set() }); return node; }
    const all = maybeBlockers(issue, cache);
    const next = depth >= maxDepth ? [] : all;
    if (depth >= maxDepth && all.length) { truncated = true; node.truncated = true; }
    for (const k of next) node.blockedBy.push(await visit(k, depth + 1, [...path, key]));
    node.cut = Boolean(node.truncated || node.blockedBy.some((c) => c.cut || c.truncated));
    const mine = new Map(), mineR = new Set();
    for (const c of node.blockedBy) { below.get(c.key)?.forEach((v, k) => mine.set(k, v)); belowRestricted.get(c.key)?.forEach((k) => mineR.add(k)); }
    if (!node.truncated && node.blockedBy.every((c) => c.done) && depth > 0) { roots.set(key, blockerDetail(issue, now)); mine.set(key, blockerDetail(issue, now)); }
    below.set(key, mine); belowRestricted.set(key, mineR);
    node.cyc = node.blockedBy.some((c) => c.cycle || c.cyc); // a subtree that touches a loop is not reusable
    if (!node.cut && !node.cyc && depth > 0) memo.set(key, { done: false, roots: mine, restricted: mineR });
    return node;
  }
  const tree = await visit(rootKey, 0, []);
  return { tree, rootBlockers: [...roots.values()], restricted: [...restricted], cycle, truncated };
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

// Weights of the 0-100 flow score. Stuck work matters most because it is the only factor the team controls today.
const WEIGHTS = { stuck: 0.5, blocked: 0.3, duplicates: 0.2 };

/** Up to three concrete actions: root blockers first (most issues freed, then most downstream), then the oldest stuck issues not already covered. */
function todayList(rootBlockers, stuck, blocked, limit = 3) { // blocked: keys of issues blocked or with an unverified blocker
  const age = (days, estimated) => (days == null ? 'age unknown' : `for ${estimated ? 'at most ' : ''}${days}d`);
  const skip = new Set(); // a partner already named inside an earlier joint action gets no action of its own
  const lead = rootBlockers.filter((r) => { if (skip.has(r.key)) return false; (r.together ?? []).forEach((k) => skip.add(k)); return true; });
  const fromRoots = lead.slice(0, limit).map((r) => {
    const group = [r.key, ...(r.together ?? [])];
    const later = r.blocks.filter((k) => !r.frees.includes(k));
    const hidden = later.filter((k) => r.hidden.includes(k)); // these also wait on blockers we cannot see or verify: never called "open"
    const hiddenNote = hidden.length ? ` (${hidden.join(', ')} also wait${hidden.length === 1 ? 's' : ''} on hidden or unverifiable issues)` : '';
    const partners = (r.together ?? []).join(' and ');
    const effect = partners
      ? (r.groupFrees.length ? `Alone it frees nothing; with ${partners} it frees ${r.groupFrees.join(', ')}` : `Alone it frees nothing, and even with ${partners} the issues behind it still wait on other issues`)
      : r.frees.length
      ? `Clearing it frees ${r.frees.join(', ')}${later.length ? `; ${later.join(', ')} stay blocked further down` : ''}${hiddenNote}`
      : `Clearing it alone frees nothing: ${r.blocks.join(', ')} also wait${r.blocks.length === 1 ? 's' : ''} on other issues${hiddenNote}`;
    const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
    const unknown = r.blocks.length - r.issueDaysKnown; // issues whose blocked time cannot be read from the changelog
    // Link age, not proof of blocked time: the blocker may have been Done for part of it.
    const waited = r.issueDaysWaiting > 0 ? ` The links to it have stood for ${unknown ? 'at least' : 'about'} ${n(r.issueDaysWaiting, 'issue-day')}, counted from when each link was added${unknown ? ` (the date is unknown for ${unknown} of ${n(r.blocks.length, 'issue')})` : ''}.`   : '';
    const undated = r.issueDaysKnown === 0 && r.blocks.length ? ` We could not date the links of ${r.blocks.length === 1 ? 'the issue' : `the ${r.blocks.length} issues`} behind it.` : ''; // the card says so; the spoken line stays short
    const impact = r.deliveryImpactDays > 0 ? ` Clearing it brings the delivery date about ${r.deliveryImpactDays % 7 === 0 ? n(r.deliveryImpactDays / 7, 'week') : n(r.deliveryImpactDays, 'day')} closer in this scenario.` : '';
    return {
      issue: r.key,
      summary: r.summary,
      assignee: r.assignee,
      action: r.action ?? (r.assignee === 'UNASSIGNED' ? `Assign an owner to ${r.key}` : `Ask ${r.assignee} to clear ${r.key}`),
      alsoNeeded: r.together ?? [],
      needsLine: r.needsLine, // per ticket, every approval it waits on: the same text the stand-up uses
      ownerLine: group.length > 1 ? `${r.action}.` : r.assignee === 'UNASSIGNED' ? 'Nobody owns it.' : `${r.assignee} owns it.`,
      line: `Fix ${group.join(' and ')} today.${r.frees.length ? ` It frees ${n(r.frees.length, 'issue')}.` : group.length > 1 ? ` ${group.length > 2 ? 'None' : 'Neither'} frees anything alone${r.groupFrees.length ? `. Together they free ${n(r.groupFrees.length, 'issue')}` : ''}: ${r.needsLine}.` : ''} ${group.length > 1 ? `${r.action}.` : r.assignee === 'UNASSIGNED' ? 'Nobody owns it.' : `${r.assignee} owns it.`}${impact}${waited}`,
      why: `${effect}. ${r.status} ${age(r.idleDays, r.estimated)}.${waited}${undated}`,
      issueDaysWaiting: r.issueDaysWaiting,
      deliveryImpactDays: r.deliveryImpactDays,
      deliveryImpactCaveat: r.deliveryImpactCaveat,
      unblocks: r.frees, // issues whose only open blocker is this one
      jointFrees: r.groupFrees ?? [], // issues freed once this joint group is cleared (every prerequisite of theirs is in the group)
      issueDaysKnown: r.issueDaysKnown,
      issueDaysTotal: r.blocks.length,
      downstream: r.blocks, // every traced issue that waits on it, directly or not
      waitingOnHidden: r.hidden, // downstream issues that also wait on blockers that are hidden or unverifiable
    };
  });
  const covered = new Set([...rootBlockers.map((r) => r.key), ...blocked]); // a blocked issue is not the thing to chase
  const fromStuck = stuck.filter((s) => !covered.has(s.key)).slice(0, limit - fromRoots.length)
    .map((s) => ({ issue: s.key, summary: s.summary, assignee: s.assignee, action: s.nudge, why: `${s.status} for ${s.days}d, no open blocker.`, unblocks: [], downstream: [] }));
  return [...fromRoots, ...fromStuck];
}

/** Run fn over items with at most `n` in flight. */
async function pool(items, n, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) await fn(items[next++]); }));
}

/** Project health: what to do today, the score with its breakdown, and the evidence behind both. `deadline` (ms epoch) bounds lookups and tracing; past it the result is flagged `timedOut`. */
export async function healthReport(issues, getIssue, { minDays = 7, now = Date.now(), traceLimit = 10, deadline = Date.now() + 20000, lookupLimit = 30, concurrency = 5, nodeBudget = 60, impact = null, impactWhy } = {}) { // impact(freedCount, holdDays) -> days | null, supplied by the caller (needs finished-issue history)
  const open = issues.filter((i) => !isDone(i));
  // Confirmed ages only: truncated or missing history is reported as coverage, never scored as stuck.
  const stuck = stuckReport(open, minDays, now);
  const coverage = historyCoverage(open);
  const cache = new Map(open.map((i) => [i.key, i])); // shared: search results double as the issue cache
  // Look up blockers we know nothing about (bounded, a few at a time, before the deadline).
  const unresolved = [...new Set(open.flatMap((i) => links(i)).filter((l) => linkState(l, cache) === 'unresolved').map((l) => l.inwardIssue.key))];
  let timedOut = unresolved.length > lookupLimit;
  await pool(unresolved.slice(0, lookupLimit), concurrency, async (k) => {
    if (await fetchInto(cache, getIssue, k, deadline) === TIMEOUT) timedOut = true;
  });
  // Blocked / unverified are derived from the cache, so they are recomputed once tracing has fetched more.
  const classify = () => ({
    blocked: open.filter((i) => openBlockers(i, cache).length),
    unverified: open.filter((i) => !openBlockers(i, cache).length && maybeBlockers(i, cache).length), // only hidden or unlooked-up blockers: not penalised, not "free of blockers"
  });
  let { blocked: blockedAll } = classify();
  const rootMap = {}, restricted = new Set();
  let truncated = false, cycle = false;
  // Each traced issue gets a fair share of the node budget, so one long chain cannot starve the rest. Unspent nodes are pooled for a second pass over the cut traces.
  let spare = nodeBudget;
  const share = Math.max(1, Math.floor(nodeBudget / Math.max(1, Math.min(traceLimit, blockedAll.length))));
  const memo = new Map();
  const run = async (b, nodes) => {
    const budget = { nodes: Math.min(nodes, spare), deadline };
    const start = budget.nodes;
    const r = await traceBlockers(b.key, getIssue, { cache, budget, now, memo });
    spare -= start - budget.nodes;
    return r;
  };
  // Trace slots go to issues that are still blocked once the lookups have verified their blockers. An issue counts as traced only if its own start node was visited.
  const visited = (r) => Array.isArray(r.tree.blockedBy);
  // Spend slots where they matter: direct frees are counted over the whole fetched backlog first, and issues behind the biggest blockers are traced first.
  const direct = new Map();
  for (const i of blockedAll) { const m = maybeBlockers(i, cache); if (m.length === 1) direct.set(m[0], (direct.get(m[0]) ?? 0) + 1); }
  const lead = (i) => Math.max(0, ...openBlockers(i, cache).map((k) => direct.get(k) ?? 0));
  const results = [];
  let traced = 0;
  for (const b of [...blockedAll].sort((x, y) => lead(y) - lead(x))) {
    if (traced >= traceLimit || spare <= 0) break;
    const known = cache.size;
    const r = await run(b, share);
    results.push({ b, r });
    // A slot is used only when the trace fetched something new: tickets behind an already-fetched blocker cost nothing.
    if (visited(r) && openBlockers(b, cache).length && cache.size > known) traced++;
  }
  for (const e of results) if ((e.r.truncated || !visited(e.r)) && spare > 0 && Date.now() <= deadline) e.r = await run(e.b, spare);
  for (const { r } of results) {
    truncated ||= r.truncated;
    cycle ||= r.cycle;
    r.restricted.forEach((k) => restricted.add(k));
  }
  const { blocked, unverified } = classify();
  blockedAll = blocked;
  for (const [k, v] of cache) if (v === null) restricted.add(k); // a hidden blocker is reported even when it is the only blocker and no trace reached it
  // Ranking runs on the union of everything fetched, not on whichever traces ran first: for every verified-blocked issue, walk the cached graph to its roots.
  // The traces above only fetch what is missing. A blocked issue counts as traced when its whole chain is known.
  // One walk per blocked issue with a visited set (gray = on the current path, so a gray hit is a loop): O(issues + links) each, never revisits a node.
  const reach = (start) => {
    const res = { roots: new Map(), incomplete: false, restricted: new Set(), cycle: false }, color = new Map();
    const walk = (key) => {
      color.set(key, 1);
      const issue = cache.get(key);
      if (issue === undefined) res.incomplete = true; // not fetched: nothing is known below it
      else if (issue === null) res.restricted.add(key);
      else if (!isDone(issue)) {
        const next = maybeBlockers(issue, cache);
        if (!next.length) res.roots.set(key, blockerDetail(issue, now));
        for (const k of next) {
          if (Date.now() > deadline) { res.incomplete = true; timedOut = true; break; } // out of time: partial, marked
          const c = color.get(k);
          if (c === 1) res.cycle = true; else if (!c) walk(k);
        }
      }
      color.set(key, 2);
    };
    walk(start);
    return res;
  };
  traced = 0;
  for (const b of blockedAll) {
    const r = reach(b.key);
    if (r.incomplete) truncated = true; else traced++;
    cycle ||= r.cycle;
    r.restricted.forEach((k) => restricted.add(k));
    for (const [k, d] of r.roots) (rootMap[k] ??= { ...d, blocks: [] }).blocks.push(b.key);
  }
  // Direct frees over every fetched open issue (not just the traced sample): X is freed by clearing R when R is its only blocker still standing, hidden ones included.
  for (const root of Object.values(rootMap)) root.frees = blockedAll.filter((i) => { const m = maybeBlockers(i, cache); return m.length === 1 && m[0] === root.key; }).map((i) => i.key);
  for (const root of Object.values(rootMap)) root.blocks = [...new Set([...root.blocks, ...root.frees])]; // downstream always includes what is freed
  const byKey = new Map(open.map((i) => [i.key, i]));
  const hasHiddenBlocker = (i) => links(i).some((l) => ['unknown', 'unresolved'].includes(linkState(l, cache)));
  for (const root of Object.values(rootMap)) root.hidden = root.blocks.filter((k) => byKey.has(k) && hasHiddenBlocker(byKey.get(k)));
  // Most issues freed first, then most downstream; ties go to the longest confirmed idle time. An upper-bound or unknown age ranks below any confirmed one.
  const confirmed = (r) => (r.estimated || r.idleDays == null ? -1 : r.idleDays);
  // Cost of delay: days each issue behind this blocker has waited, where known.
  for (const root of Object.values(rootMap)) {
    const late = Date.now() > deadline;
    if (late) timedOut = true; // past the deadline: the wait is left unknown and the result says it is partial
    const table = late ? new Map() : waitTable(root, cache);
    const w = root.blocks.map((k) => waitedDays(byKey.get(k), table, now)).filter((d) => d != null);
    root.issueDaysWaiting = w.reduce((a, b) => a + b, 0);
    root.issueDaysKnown = w.length;
  }
  const rootBlockers = Object.values(rootMap).sort((a, b) => b.frees.length - a.frees.length || b.blocks.length - a.blocks.length || b.issueDaysWaiting - a.issueDaysWaiting || confirmed(b) - confirmed(a));
  // A root that frees nothing alone is grouped only with the roots some ticket actually needs together with it.
  // A ticket waiting on roots S can be freed by clearing exactly S, so candidate groups are those sets. Greedy: the group freeing the most tickets goes first (ties: fewest roots),
  // its roots are used, and the next group is chosen among the rest. Every other root keeps its own action.
  const zero = new Set(rootBlockers.filter((p) => !p.frees.length).map((p) => p.key));
  for (const r of rootBlockers) { r.together = []; r.groupFrees = []; r.groupTickets = []; }
  const needOf = (t) => rootBlockers.filter((p) => p.blocks.includes(t)).map((p) => p.key);
  // part: the roots of the ticket that free nothing alone. A root with its own action is cleared by that action, so it is not part of the group.
  const tickets = [...new Set(rootBlockers.filter((p) => zero.has(p.key)).flatMap((p) => p.blocks))].map((t) => ({ t, need: needOf(t), part: needOf(t).filter((k) => zero.has(k)) })).filter((x) => x.part.length > 1);
  for (let pool = new Set(zero), left = tickets; left.length;) {
    const cands = new Map();
    for (const x of left) if (x.part.every((k) => pool.has(k))) cands.set(x.part.join('|'), x.part);
    const best = [...cands.values()].map((part) => { const mine = left.filter((x) => x.part.every((k) => part.includes(k))); return { part, tickets: mine.map((x) => x.t), frees: blockedAll.filter((i) => { const m = maybeBlockers(i, cache); return m.length > 0 && m.every((k) => part.includes(k)); }).map((i) => i.key) }; })
      .sort((x, y) => y.frees.length - x.frees.length || y.tickets.length - x.tickets.length || x.part.length - y.part.length || x.part.join().localeCompare(y.part.join()))[0];
    if (!best) break;
    for (const k of best.part) { const r = rootBlockers.find((p) => p.key === k); r.together = best.part.filter((o) => o !== k); r.groupFrees = best.frees; r.groupTickets = best.tickets; pool.delete(k); }
    left = left.filter((x) => !best.tickets.includes(x.t));
  }
  // The list is read top-down, so a group ranks by what clearing the whole group frees, not by its lead root's own count.
  const worth = (r) => (r.together.length ? r.groupFrees.length : r.frees.length);
  rootBlockers.sort((a, b) => worth(b) - worth(a)); // stable: ties keep the order above
  // A joint action names every owner (a long list is cut) and, per freed ticket, exactly which of the blockers it waits on.
  const listOf = (xs) => (xs.length > 2 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs.join(' and '));
  for (const r of rootBlockers.filter((x) => x.together.length)) {
    const group = [r, ...r.together.map((k) => rootBlockers.find((p) => p.key === k))];
    const nm = (xs) => (xs.length > 5 ? [...xs.slice(0, 5), `${xs.length - 5} more`] : xs);
    const asks = nm(group.filter((p) => p.assignee !== 'UNASSIGNED').map((p) => `${p.assignee} to clear ${p.key}`)), none = nm(group.filter((p) => p.assignee === 'UNASSIGNED').map((p) => p.key));
    r.action = [asks.length ? `Ask ${listOf(asks)}` : '', none.length ? `Assign an owner to ${listOf(none)}` : ''].filter(Boolean).join('. ');
    const needs = new Map(); // per ticket this group frees: every approval it needs
    for (const t of r.groupTickets) { const w = listOf(needOf(t)); needs.set(w, [...(needs.get(w) ?? []), t]); }
    r.needsLine = [...needs].map(([w, ts]) => `${ts.slice(0, 3).join(', ')}${ts.length > 3 ? ` and ${ts.length - 3} more` : ''} wait${ts.length === 1 ? 's' : ''} on ${w}`).join('; ');
  }
  // Delivery impact for the actions we show.
  const CAVEAT = 'This is a scenario, not a forecast. It assumes all other open work is ready to start, that the blocker would stay stuck about as long again as it already has, and that the team keeps its recent weekly pace. It counts whole weeks.';
  for (const root of rootBlockers.slice(0, 3)) {
    const hold = root.estimated || root.idleDays == null ? null : root.idleDays;
    const days = impact && !impactWhy && root.frees.length && hold != null && hold >= 7 ? impact(root.frees.length, hold) : null; // under a week stuck: nothing honest to estimate
    root.deliveryImpactDays = days == null ? null : Math.round(days);
    root.deliveryImpactCaveat = days == null ? `No date estimate: ${impactWhy ?? (hold == null ? 'we need a confirmed idle time for this blocker' : hold < 7 ? 'this blocker has not been stuck for a week yet' : 'we need finished issues from the last 12 weeks')}.` : days === 0 ? 'In this scenario clearing it does not move the finish date: the team has other work to do meanwhile.' : CAVEAT;
  }
  const dupAll = duplicateSuspects(open, Infinity);
  const links3 = suggestedLinks(open);
  const pct = (n) => (open.length ? n / open.length : 0);
  // Each factor is the share of open issues affected (each issue in a duplicate pair counts once), times its weight.
  const lost = {
    stuck: WEIGHTS.stuck * pct(stuck.length),
    blocked: WEIGHTS.blocked * pct(blockedAll.length),
    duplicates: WEIGHTS.duplicates * pct(new Set(dupAll.flatMap((d) => [d.a, d.b])).size),
  };
  // One decimal, so the displayed terms add up to the rounded score within 0.2.
  const scoreBreakdown = Object.fromEntries(Object.entries(lost).map(([k, v]) => [k, +(100 * Math.min(v, 1)).toFixed(1)]));
  const score = Math.round(100 * (1 - Math.min(1, lost.stuck + lost.blocked + lost.duplicates)));
  timedOut ||= Date.now() > deadline;
  return { openCount: open.length, score, scoreBreakdown, historyCoverage: coverage, unknownAgeCount: coverage.truncated + coverage.missing, unverifiedBlockedCount: unverified.length, unverifiedBlocked: unverified.slice(0, 10).map((i) => i.key), today: todayList(rootBlockers, stuck, [...blockedAll, ...unverified].map((i) => i.key)), blockedCount: blockedAll.length, blockedTraced: traced, cycle, stuckCount: stuck.length, stuckReturned: Math.min(stuck.length, 10), stuckTruncated: stuck.length > 10, stuck: stuck.slice(0, 10), rootBlockers, graph: buildGraph({ open, cache, rootBlockers, now }), suggestedLinks: links3.slice(0, 10), suggestedLinksTotal: links3.length, restrictedBlockers: [...restricted], duplicates: dupAll.slice(0, 5), duplicateCount: dupAll.length, duplicatesTruncated: dupAll.length > 5, traceTruncated: truncated, timedOut, rankingSubset: blockedAll.length > traced };
}

/** Follow nextPageToken until exhausted or `maxPages` reached. fetchPage(token) -> {issues, nextPageToken}. */
export async function paginate(fetchPage, maxPages = 5, deadline = Infinity) {
  const issues = [];
  let token, pages = 0, error;
  do {
    let r;
    try { r = await raceDeadline(() => fetchPage(token), deadline); } catch (e) {
      if (e.status === 401) throw e; // Forge shows its consent prompt only when this error is not caught
      r = TIMEOUT; error = e.message; // any other failed page is a cut search, never an empty project
    }
    if (r === TIMEOUT) return { issues, pages, truncated: true, unavailable: !issues.length, error }; // the page in flight is abandoned, and the result says it is cut
    issues.push(...(r.issues ?? []));
    token = r.nextPageToken;
    pages++;
  } while (token && pages < maxPages && Date.now() < deadline); // out of time: stop, and say so through `truncated`
  return { issues, pages, truncated: Boolean(token), unavailable: Boolean(token) && !issues.length }
}

/** Cap a list and say so: {items, total, returned, truncated}. */
export function capList(rows, limit) {
  const items = rows.slice(0, limit);
  return { items, total: rows.length, returned: items.length, truncated: items.length < rows.length };
}
