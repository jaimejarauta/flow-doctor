#!/usr/bin/env node
// Backtest on public Apache Jira history. Two questions:
// 1. On past days, which blocker should the team have cleared? Flow Doctor's pick (the real healthReport, run on a rebuilt
//    snapshot of that day) against the rule "clear the oldest open blocker first". We count the issues each pick frees, and the
//    days those issues then still waited on it in real history.
// 2. Were the forecast dates right? On past days, the real forecast() for "the next six weeks of work", checked against the day
//    that work was actually done.
// Reads the anonymous REST API of issues.apache.org (no login), one request a second, every page cached under .apache-cache/.
// Usage: node scripts/backtest-apache.mjs [KAFKA HADOOP ...]   Writes ../docs/backtest-apache.json.
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { healthReport } from '../src/core.js';
import { forecast, weeklyThroughput } from '../src/flow.js';

const DAY = 86400000;
const BASE = 'https://issues.apache.org/jira/rest/api/2/search';
const CACHE = new URL('./.apache-cache/', import.meta.url);
const KEY = '([A-Z][A-Z0-9_]*-\\d+)';
const ADD_BLOCKED = new RegExp(`^This issue is blocked by ${KEY}$`), ADD_BLOCKS = new RegExp(`^This issue blocks ${KEY}$`);

async function getJson(params) {
  const url = `${BASE}?${new URLSearchParams(params)}`;
  const file = new URL(`${createHash('sha1').update(url).digest('hex')}.json`, CACHE);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  let res;
  for (const wait of [1000, 10000, 30000]) { // polite: one request a second, longer pauses after an error
    await new Promise((r) => setTimeout(r, wait));
    res = await fetch(url, { headers: { 'User-Agent': 'jira-backtest/0.1', Accept: 'application/json' } });
    if (res.ok) break;
  }
  if (!res.ok) throw new Error(`Apache Jira ${res.status} for ${url}`);
  const body = await res.json();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, JSON.stringify(body));
  return body;
}

async function searchAll(jql, fields, { expand, pageSize }) {
  const out = [];
  for (let at = 0; ; at += pageSize) {
    const r = await getJson({ jql, fields, startAt: at, maxResults: pageSize, ...(expand ? { expand } : {}) });
    out.push(...r.issues);
    if (!r.issues.length || at + r.issues.length >= r.total) return out;
  }
}

/** Issues with blocker links (full history) and every resolved issue (dates only) of one project. */
export async function fetchProject(p) {
  const linked = await searchAll(`project = ${p} AND issueLinkType in ("is blocked by", blocks) ORDER BY key ASC`, 'created,resolutiondate,issuelinks', { expand: 'changelog', pageSize: 50 });
  const resolved = await searchAll(`project = ${p} AND resolutiondate is not EMPTY ORDER BY key ASC`, 'created,resolutiondate', { pageSize: 1000 });
  return { linked, resolved };
}

const t = (s) => (s ? Date.parse(s) : null);

/**
 * Blocker links of one project as edges (dep waits on blocker), each with its add/remove events from both issues' histories.
 * Links to issues outside the fetched set (other projects) are dropped.
 */
export function buildEdges(linked) {
  const issues = new Map(linked.map((i) => [i.key, { key: i.key, created: t(i.fields.created), resolved: t(i.fields.resolutiondate) }]));
  const edges = new Map();
  const edge = (dep, blocker) => { const k = `${dep}|${blocker}`; if (!edges.has(k)) edges.set(k, { dep, blocker, events: [], now: false }); return edges.get(k); };
  for (const i of linked) {
    for (const l of i.fields.issuelinks ?? []) {
      if (!/is blocked by/i.test(l.type?.inward ?? '')) continue;
      if (l.inwardIssue) edge(i.key, l.inwardIssue.key).now = true;
      if (l.outwardIssue) edge(l.outwardIssue.key, i.key).now = true;
    }
    for (const h of i.changelog?.histories ?? []) for (const x of h.items ?? []) {
      if (x.field !== 'Link') continue;
      const at = t(h.created), add = typeof x.toString === 'string', s = (add ? x.toString : x.fromString) ?? ''; // `toString` may be Object's method, not text
      let m;
      if ((m = ADD_BLOCKED.exec(s))) edge(i.key, m[1]).events.push({ at, add });
      else if ((m = ADD_BLOCKS.exec(s))) edge(m[1], i.key).events.push({ at, add });
    }
  }
  const out = [];
  for (const e of edges.values()) {
    if (!issues.has(e.dep) || !issues.has(e.blocker) || e.dep === e.blocker) continue;
    e.events.sort((a, b) => a.at - b.at);
    e.born = Math.max(issues.get(e.dep).created, issues.get(e.blocker).created);
    out.push(e);
  }
  return { issues, edges: out };
}

/** Start of the link's current stretch at `day`, or null when the link did not stand that day. A link with no history counts from when both issues existed. */
export function linkSince(e, day) {
  if (day < e.born) return null;
  const before = e.events.filter((x) => x.at <= day);
  if (before.length) return before.at(-1).add ? before.at(-1).at : null;
  if (e.events.length) return e.events[0].add ? null : e.born; // the first event removed it: it stood from the start
  return e.now ? e.born : null;
}

const openAt = (i, day) => i.created <= day && !(i.resolved != null && i.resolved <= day);

/** The project as Jira would have shown it on `day`: open issues in a blocker link, with the links standing then. */
export function snapshot({ issues, edges }, day) {
  const st = (open) => ({ name: open ? 'Open' : 'Resolved', statusCategory: { key: open ? 'indeterminate' : 'done' } });
  const live = edges.map((e) => ({ ...e, since: linkSince(e, day) })).filter((e) => e.since != null);
  const keys = new Set(live.flatMap((e) => [e.dep, e.blocker]).filter((k) => openAt(issues.get(k), day)));
  const snap = [...keys].map((k) => {
    const mine = live.filter((e) => e.dep === k);
    return { key: k, fields: { summary: k, status: st(true), assignee: null, created: new Date(issues.get(k).created).toISOString(),
      issuelinks: mine.map((e) => ({ type: { name: 'Blocker', inward: 'is blocked by', outward: 'blocks' }, inwardIssue: { key: e.blocker, fields: { status: st(openAt(issues.get(e.blocker), day)) } } })) },
    changelog: { total: mine.length, histories: mine.map((e) => ({ created: new Date(e.since).toISOString(), items: [{ field: 'Link', toString: `This issue is blocked by ${e.blocker}` }] })) } };
  });
  const openBlockersOf = new Map(snap.map((i) => [i.key, i.fields.issuelinks.filter((l) => keys.has(l.inwardIssue.key)).map((l) => l.inwardIssue.key)]));
  return { snap, openBlockersOf };
}

/** Issues freed by clearing every issue in `group`: their open blockers are all in it. */
export const freedBy = (openBlockersOf, group) => [...openBlockersOf].filter(([k, bs]) => !group.includes(k) && bs.length && bs.every((b) => group.includes(b))).map(([k]) => k);

/** Days the freed issues still waited on the group in real history, from `day` until the last of the group was resolved (or the issue itself was, or `end`). */
export function waitAfter(issues, group, freed, day, end, capDays = 365) {
  const cleared = Math.max(...group.map((k) => issues.get(k).resolved ?? end));
  return freed.reduce((a, k) => a + Math.min(capDays, Math.max(0, (Math.min(cleared, issues.get(k).resolved ?? end, end) - day) / DAY)), 0);
}

/** One replay day: Flow Doctor's first action against the oldest open blocker. null when nothing is blocked. */
export async function replayDay(project, day, end) {
  const { snap, openBlockersOf } = snapshot(project, day);
  const blockers = [...new Set([...openBlockersOf.values()].flat())];
  if (!blockers.length) return null;
  const h = await healthReport(snap, async () => { throw Object.assign(new Error('offline'), { status: 404 }); }, { now: day, deadline: Infinity });
  const first = h.today.find((a) => a.downstream.length);
  if (!first) return null; // only loops: no root to clear
  const ours = [first.issue, ...first.alsoNeeded];
  const oldest = [blockers.sort((a, b) => project.issues.get(a).created - project.issues.get(b).created)[0]];
  // matched baseline: as many oldest root blockers (no open blocker of their own) as Flow Doctor's pick has tickets
  const roots = blockers.filter((b) => !openBlockersOf.get(b)?.length).sort((a, b) => project.issues.get(a).created - project.issues.get(b).created);
  const matched = roots.slice(0, ours.length);
  const score = (group) => { const f = freedBy(openBlockersOf, group); return { pick: group, freed: f.length, waitDays: Math.round(waitAfter(project.issues, group, f, day, end)) }; };
  return { day: new Date(day).toISOString().slice(0, 10), blocked: [...openBlockersOf.values()].filter((b) => b.length).length, ours: score(ours), oldest: score(oldest), matched: score(matched) };
}

const monthStarts = (from, to) => { const out = []; const d = new Date(from); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); for (d.setUTCMonth(d.getUTCMonth() + 1); d.getTime() <= to; d.setUTCMonth(d.getUTCMonth() + 1)) out.push(d.getTime()); return out; };

/**
 * Forecast check on each month start: the real forecast() of "the next N issues", N = the team's average six weeks of output over the
 * 12 weeks before, against the date the N-th issue after that day was actually resolved. Days whose N-th issue lies past `end` are skipped.
 */
export function calibrate(resolved, end, from) {
  const done = resolved.map((i) => ({ fields: { created: i.fields.created, resolutiondate: i.fields.resolutiondate } }));
  const times = done.map((i) => t(i.fields.resolutiondate)).sort((a, b) => a - b);
  const rows = [];
  for (const day of monthStarts(Math.max(from, times[0] + 12 * 7 * DAY), end)) {
    const weekly = weeklyThroughput(done, 12, day);
    const n = Math.round((weekly.reduce((a, b) => a + b, 0) / 12) * 6);
    if (n < 1) continue;
    const after = times.filter((x) => x > day);
    if (after.length < n) continue;
    const f = forecast(weekly, n, { now: day, trials: 2000 });
    if (!f.weeks) continue;
    const actualWeeks = (after[n - 1] - day) / (7 * DAY);
    rows.push({ day: new Date(day).toISOString().slice(0, 10), n, actualWeeks: +actualWeeks.toFixed(1), p50: f.weeks.p50, p85: f.weeks.p85, p95: f.weeks.p95 });
  }
  return rows;
}

const pct = (xs, f) => (xs.length ? Math.round((100 * xs.filter(f).length) / xs.length) : null);
const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);

export async function run(projects, { from = Date.parse('2014-01-01'), end = Date.now() } = {}) {
  const out = { source: 'issues.apache.org public REST API, anonymous', fetchedAt: new Date(end).toISOString().slice(0, 10), from: new Date(from).toISOString().slice(0, 10), waitCapDays: 365, projects: {} };
  for (const p of projects) {
    const { linked, resolved } = await fetchProject(p);
    const project = buildEdges(linked);
    const days = [];
    for (const day of monthStarts(from, end - 365 * DAY)) { const r = await replayDay(project, day, end); if (r) days.push(r); } // the last year is left out: its waiting is not over yet
    const cal = calibrate(resolved, end - 182 * DAY, from); // stop half a year before the data ends, so the actual dates are in it
    out.projects[p] = { linkedIssues: linked.length, links: project.edges.length, resolvedIssues: resolved.length, days, calibration: cal };
    console.error(`${p}: ${linked.length} linked issues, ${project.edges.length} links, ${days.length} replay days, ${cal.length} forecast checks`);
  }
  const days = Object.values(out.projects).flatMap((x) => x.days), cal = Object.values(out.projects).flatMap((x) => x.calibration);
  out.summary = {
    replayDays: days.length,
    freed: { ours: sum(days, (d) => d.ours.freed), oldest: sum(days, (d) => d.oldest.freed) },
    waitDays: { ours: sum(days, (d) => d.ours.waitDays), oldest: sum(days, (d) => d.oldest.waitDays) },
    matchedWaitDays: { ours: sum(days, (d) => d.ours.waitDays), oldestRoots: sum(days, (d) => d.matched.waitDays) },
    matchedRatio: +(sum(days, (d) => d.ours.waitDays) / sum(days, (d) => d.matched.waitDays)).toFixed(2),
    daysOursFreesMore: days.filter((d) => d.ours.freed > d.oldest.freed).length,
    daysOldestFreesMore: days.filter((d) => d.oldest.freed > d.ours.freed).length,
    samePick: days.filter((d) => d.ours.pick.join() === d.oldest.pick.join()).length,
    forecastChecks: cal.length,
    hitPct: { p50: pct(cal, (r) => r.actualWeeks <= r.p50), p85: pct(cal, (r) => r.actualWeeks <= r.p85), p95: pct(cal, (r) => r.actualWeeks <= r.p95) },
  };
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const projects = process.argv.slice(2).length ? process.argv.slice(2) : ['KAFKA', 'HADOOP', 'HIVE', 'SPARK', 'HBASE', 'FLINK', 'CASSANDRA'];
  const r = await run(projects);
  writeFileSync(new URL('../../docs/backtest-apache.json', import.meta.url), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r.summary, null, 1));
}
