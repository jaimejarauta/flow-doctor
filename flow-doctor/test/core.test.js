import test from 'node:test';
import assert from 'node:assert/strict';
import { standupBrief, buildGraph, suggestedLinks, recentChanges, stuckReport, traceBlockers, similarIssues, daysInStatus, healthReport, paginate, capList, possiblyStuck, historyCoverage } from '../src/core.js';

const now = Date.parse('2026-12-01T00:00:00Z');
const mk = (key, summary, o = {}) => ({ key, fields: { summary, created: '2026-11-01T00:00:00Z', status: { name: o.status ?? 'In Progress', statusCategory: { key: o.done ? 'done' : 'indeterminate' } }, assignee: o.assignee, issuelinks: (o.blockedBy ?? []).map((k) => ({ type: { inward: 'is blocked by' }, inwardIssue: { key: k } })) }, changelog: o.changed ? { histories: [{ created: o.changed, items: [{ field: 'status' }] }] } : undefined });

test('daysInStatus uses last status change, else created', () => {
  assert.equal(daysInStatus(mk('A-1', 'x', { changed: '2026-11-21T00:00:00Z' }), now), 10);
  assert.equal(daysInStatus(mk('A-2', 'x'), now), null); // no changelog returned: unknown, not 30
  assert.equal(daysInStatus({ ...mk('A-3', 'x'), changelog: { total: 0, histories: [] } }, now), 30); // known-empty: counts from creation
});
test('stuckReport filters, sorts, nudges', () => {
  const r = stuckReport([mk('A-1', 'x', { changed: '2026-11-28T00:00:00Z', assignee: { displayName: 'Ana' } }), { ...mk('A-2', 'y'), changelog: { total: 0, histories: [] } }, mk('A-3', 'z', { changed: '2026-11-10T00:00:00Z', assignee: { displayName: 'Bo' } })], 7, now);
  assert.deepEqual(r.map((x) => x.key), ['A-2', 'A-3']);
  assert.match(r[0].nudge, /No owner/);
});
test('traceBlockers finds root blockers, survives cycles', async () => {
  const db = { 'A-1': mk('A-1', 'a', { blockedBy: ['A-2', 'A-3'] }), 'A-2': mk('A-2', 'b', { blockedBy: ['A-4'] }), 'A-3': mk('A-3', 'c', { done: true }), 'A-4': mk('A-4', 'd', { blockedBy: ['A-2'] }) };
  const r = await traceBlockers('A-1', async (k) => db[k]);
  assert.equal(r.cycle, true);
  const db2 = { 'A-1': db['A-1'], 'A-2': mk('A-2', 'b', { blockedBy: ['A-4'] }), 'A-3': db['A-3'], 'A-4': mk('A-4', 'd') };
  const r2 = await traceBlockers('A-1', async (k) => db2[k]);
  assert.deepEqual(r2.rootBlockers.map((r) => r.key), ['A-4']);
  assert.equal(r2.cycle, false);
});
test('similarIssues ranks overlap, excludes self', () => {
  const t = mk('A-1', 'Login page crashes on Safari after password reset');
  const r = similarIssues(t, [t, mk('A-2', 'Safari login crash after password reset'), mk('A-3', 'Update billing invoice template')]);
  assert.deepEqual(r.map((x) => x.key), ['A-2']);
});

import { readFileSync } from 'node:fs';
import { duplicateSuspects } from '../src/core.js';

// Build jira-shaped issues from the seed fixture so tests exercise the demo data.
const fx = JSON.parse(readFileSync(new URL('../fixtures/demo-issues.json', import.meta.url)));
const names = ['To Do', 'In Progress', 'Done'];
const seeded = () => {
  const db = {};
  fx.issues.forEach((i) => {
    db[`D-${i.id}`] = mk(`D-${i.id}`, i.summary, { changed: '2026-11-05T00:00:00Z', status: names[i.status], done: i.status === 2, assignee: i.assigned ? { displayName: 'Me' } : undefined });
  });
  fx.links.forEach(([a, b]) => db[`D-${a}`].fields.issuelinks.push({ type: { inward: 'is blocked by' }, inwardIssue: { key: `D-${b}` } }));
  return db;
};

test('duplicateSuspects flags the seeded duplicate pairs only', () => {
  const r = duplicateSuspects(Object.values(seeded()));
  const pairs = r.map((x) => `${x.a}|${x.b}`);
  assert.ok(pairs.includes('D-0|D-1'), 'safari login pair');
  assert.ok(pairs.includes('D-2|D-3'), 'checkout rounding pair');
});

test('healthReport on seed data: roots, score bounds, cycle does not hang', async () => {
  const db = seeded();
  const h = await healthReport(Object.values(db), async (k) => db[k], { minDays: 0, now: Date.parse('2026-12-01T00:00:00Z') });
  assert.ok(h.score >= 0 && h.score <= 100);
  assert.equal(h.openCount, fx.issues.filter((i) => i.status !== 2).length);
  assert.ok(h.rootBlockers.some((r) => r.key === 'D-6'), 'Kafka security review is a root blocker');
  assert.ok(h.stuck.length > 0 && h.duplicates.length >= 2);
});

test('healthReport: no issues -> score 100', async () => {
  const h = await healthReport([], async () => { throw new Error('unused'); });
  assert.equal(h.score, 100);
});

test('paginate follows nextPageToken and flags truncation at the page budget', async () => {
  const pages = { undefined: { issues: [1, 2], nextPageToken: 'a' }, a: { issues: [3], nextPageToken: 'b' }, b: { issues: [4] } };
  const all = await paginate(async (t) => pages[t], 5);
  assert.deepEqual([all.issues, all.pages, all.truncated], [[1, 2, 3, 4], 3, false]);
  const cut = await paginate(async (t) => pages[t], 2);
  assert.deepEqual([cut.issues.length, cut.truncated], [3, true]);
});

test('health: completed blockers do not penalise; open blocker behind a done one stays a root', async () => {
  const withDone = mk('A-1', 'fresh', { changed: '2026-11-30T00:00:00Z' });
  withDone.fields.issuelinks = [{ type: { inward: 'is blocked by' }, inwardIssue: { key: 'A-9', fields: { status: { statusCategory: { key: 'done' } } } } }];
  const h = await healthReport([withDone], async () => { throw new Error('no fetch needed'); }, { now });
  assert.equal(h.score, 100);
  assert.equal(h.blockedCount, 0);
  // A -> B (open) -> C (done): B is the unresolved root
  const db = { 'A-1': mk('A-1', 'a', { blockedBy: ['A-2'] }), 'A-2': mk('A-2', 'b', { blockedBy: ['A-3'] }), 'A-3': mk('A-3', 'c', { done: true }) };
  const r = await traceBlockers('A-1', async (k) => db[k]);
  assert.deepEqual(r.rootBlockers.map((r) => r.key), ['A-2']);
});

test('traceBlockers: 403/404 are restricted, shared cache, node budget, depth truncation', async () => {
  const err = (status) => Object.assign(new Error('x'), { status });
  const db = { 'A-1': mk('A-1', 'a', { blockedBy: ['A-2', 'A-3'] }), 'A-2': mk('A-2', 'b', { blockedBy: ['A-3'] }), 'A-3': mk('A-3', 'c') };
  let calls = 0;
  const get = async (k) => { calls++; if (k === 'R-1') throw err(403); return db[k]; };
  const cache = new Map();
  const r = await traceBlockers('A-1', get, { cache });
  assert.deepEqual(r.rootBlockers.map((r) => r.key), ['A-3']);
  assert.equal(calls, 3); // A-3 reached twice, fetched once, expanded once
  assert.equal(JSON.stringify(r.tree).includes('seeAbove'), true);
  await traceBlockers('A-2', get, { cache });
  assert.equal(calls, 3); // shared cache
  db['A-3'] = mk('A-3', 'c', { blockedBy: ['R-1'] });
  const rr = await traceBlockers('A-3', get);
  assert.deepEqual(rr.restricted, ['R-1']);
  await assert.rejects(traceBlockers('A-3', async () => { throw err(500); }));
  const cut = await traceBlockers('A-1', get, { budget: { nodes: 1, deadline: Date.now() + 1000 } });
  assert.equal(cut.truncated, true);
  const chain = {}; for (let i = 1; i <= 8; i++) chain[`C-${i}`] = mk(`C-${i}`, 'c', { blockedBy: [`C-${i + 1}`] });
  assert.equal((await traceBlockers('C-1', async (k) => chain[k], { maxDepth: 3 })).truncated, true);
});

test('capList reports total, returned and truncated', () => {
  const r = capList([...Array(27).keys()], 25);
  assert.deepEqual([r.total, r.returned, r.truncated, r.items.length], [27, 25, true, 25]);
  const s = capList([1, 2], 25);
  assert.deepEqual([s.total, s.returned, s.truncated], [2, 2, false]);
});

test('healthReport exposes full stuck count vs capped list', async () => {
  const old = '2020-01-01T00:00:00.000Z';
  const issues = Array.from({ length: 27 }, (_, i) => ({ key: `D-${i}`, fields: { summary: `unique thing ${i}x${i}y`, created: old, status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } }, changelog: { total: 0, histories: [] } }));
  const h = await healthReport(issues, async () => null, { minDays: 7 });
  assert.equal(h.stuckCount, 27);
  assert.equal(h.stuckReturned, 10);
  assert.equal(h.stuckTruncated, true);
});

test('truncated history is possibly stuck (upper bound), never in the confirmed list', () => {
  const mkI = (total) => ({ key: 'X-1', fields: { summary: 's', created: '2020-01-01T00:00:00.000Z', status: { name: 'In Review' } }, changelog: { total, histories: [] } });
  assert.equal(stuckReport([mkI(0)], 7)[0].key, 'X-1');
  assert.deepEqual(stuckReport([mkI(150)], 7), []);
  const [r] = possiblyStuck([mkI(150)], 7);
  assert.equal(r.maxDays > 7, true);
  assert.equal(r.days, undefined);
  assert.deepEqual(possiblyStuck([mkI(0)], 7), []);
});

test('complete-empty history, truncated history and missing history are three different things', () => {
  const absent = mk('H-1', 'no history');
  const empty = { ...mk('H-2', 'empty'), changelog: { total: 0, histories: [] } };
  const cut = { ...mk('H-3', 'cut'), changelog: { total: 150, histories: [] } };
  assert.deepEqual(stuckReport([absent, empty, cut], 0, now).map((r) => r.key), ['H-2']); // even at 0 days: only confirmed ages
  assert.deepEqual(possiblyStuck([absent, empty, cut], 0, now).map((r) => r.key), ['H-3']);
  assert.deepEqual(historyCoverage([absent, empty, cut]), { complete: 1, truncated: 1, missing: 1 });
});

test('health: the root that frees the most issues comes first, with owner and idle days', async () => {
  const db = {
    'P-1': mk('P-1', 'release a', { blockedBy: ['P-9'], changed: '2026-11-29T00:00:00Z' }),
    'P-2': mk('P-2', 'release b', { blockedBy: ['P-9'], changed: '2026-11-29T00:00:00Z' }),
    'P-3': mk('P-3', 'release c', { blockedBy: ['P-8'], changed: '2026-11-29T00:00:00Z' }),
    'P-8': mk('P-8', 'vendor sandbox', { changed: '2026-11-25T00:00:00Z', assignee: { displayName: 'Ana' } }),
    'P-9': mk('P-9', 'security review', { changed: '2026-11-11T00:00:00Z' }),
  };
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  assert.deepEqual(h.rootBlockers.map((r) => [r.key, r.blocks.length]), [['P-9', 2], ['P-8', 1]]);
  assert.equal(h.rootBlockers[0].idleDays, 20);
  assert.equal(h.today[0].issue, 'P-9');
  assert.equal(h.today[0].action, 'Assign an owner to P-9');
  assert.deepEqual(h.today[0].unblocks, ['P-1', 'P-2']);
  assert.equal(h.today[1].action, 'Ask Ana to clear P-8');
});

test('health: today falls back to stuck issues, score breakdown sums to the lost points', async () => {
  const issues = [mk('S-1', 'alpha thing', { changed: '2026-11-01T00:00:00Z' }), mk('S-2', 'beta other', { changed: '2026-11-30T00:00:00Z' })];
  const h = await healthReport(issues, async () => null, { now });
  assert.deepEqual(h.today.map((t) => t.issue), ['S-1']);
  assert.equal(h.today[0].unblocks.length, 0);
  assert.deepEqual(h.scoreBreakdown, { stuck: 25, blocked: 0, duplicates: 0 });
  assert.equal(h.score, 100 - 25);
});

test('health: a stuck issue that is itself blocked is not offered as its own action', async () => {
  const db = { 'B-1': mk('B-1', 'waits on b2', { blockedBy: ['B-2'], changed: '2026-11-01T00:00:00Z' }), 'B-2': mk('B-2', 'root', { changed: '2026-11-01T00:00:00Z' }) };
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  assert.deepEqual(h.today.map((t) => t.issue), ['B-2']);
});

test('health: unknown-age issues are counted separately and never scored as stuck', async () => {
  const h = await healthReport([mk('U-1', 'no history here')], async () => null, { now });
  assert.equal(h.unknownAgeCount, 1);
  assert.equal(h.stuckCount, 0);
  assert.equal(h.score, 100);
});

test('trace: a shared completed dependency does not hide a second branch root', async () => {
  const db = { 'A-1': mk('A-1', 'a', { blockedBy: ['A-2', 'A-3'] }), 'A-2': mk('A-2', 'b', { blockedBy: ['A-4'] }), 'A-3': mk('A-3', 'c', { blockedBy: ['A-4'] }), 'A-4': mk('A-4', 'd', { done: true }) };
  const r = await traceBlockers('A-1', async (k) => db[k]);
  assert.deepEqual(r.rootBlockers.map((x) => x.key).sort(), ['A-2', 'A-3']);
});

test('health: duplicate penalty counts distinct issues and stays within its weight', async () => {
  const issues = Array.from({ length: 7 }, (_, i) => mk(`T-${i}`, 'checkout rounding error', { changed: '2026-11-30T00:00:00Z' }));
  const h = await healthReport(issues, async () => null, { now });
  assert.equal(h.scoreBreakdown.duplicates, 20);
  assert.equal(h.score, 80);
});

const root = (key, o = {}) => mk(key, `root ${key}`, { changed: '2026-11-20T00:00:00Z', ...o });
const health = (issues, opts) => { const db = Object.fromEntries(issues.map((i) => [i.key, i])); return healthReport(issues, async (k) => db[k], { now, ...opts }); };

test('frees: an issue with two open blockers is not freed by either one; its chain parent is', async () => {
  const h = await health([mk('AB-1', 'one', { blockedBy: ['AB-2', 'AB-3'], changed: '2026-11-29T00:00:00Z' }), root('AB-2'), root('AB-3')]);
  assert.equal(h.today.length, 1); // both are needed: one joint action, not two "frees 0" headlines
  const t0 = h.today[0];
  assert.deepEqual([t0.unblocks, t0.downstream, t0.alsoNeeded], [[], ['AB-1'], ['AB-3']]);
  assert.match(t0.why, /frees nothing/); assert.match(t0.line, /AB-2 and AB-3/);
  const c = await health([mk('C-1', 'top', { blockedBy: ['C-2'], changed: '2026-11-29T00:00:00Z' }), mk('C-2', 'mid', { blockedBy: ['C-3'], changed: '2026-11-29T00:00:00Z' }), root('C-3')]);
  assert.deepEqual([c.today[0].unblocks, c.today[0].downstream.sort()], [['C-2'], ['C-1', 'C-2']]); // clearing C-3 frees C-2 only; C-1 waits on C-2
});

test('ranking puts the action that frees the most first, a joint pair counting what it frees together', async () => {
  const issues = [mk('R-1', 'a', { blockedBy: ['R-8', 'R-9'] }), mk('R-2', 'b', { blockedBy: ['R-8', 'R-9'] }), mk('R-3', 'c', { blockedBy: ['R-7'] }), root('R-7'), root('R-8'), root('R-9')];
  const h = await health(issues);
  assert.equal(h.rootBlockers[0].key, 'R-8'); // R-8 and R-9 together free 2 tickets, R-7 alone frees 1: the best action is first
  assert.deepEqual(h.rootBlockers[0].groupFrees, ['R-1', 'R-2']);
});

test('a renamed inward label still counts when the link type is "Blocks"; other labels are not guessed', async () => {
  const mkLinked = (type) => { const i = mk('L-1', 'x', { changed: '2026-11-29T00:00:00Z' }); i.fields.issuelinks = [{ type, inwardIssue: { key: 'L-2' } }]; return i; };
  for (const type of [{ name: 'Blocks', inward: 'is held up by' }, { name: 'Gate', inward: 'IS BLOCKED BY' }]) {
    assert.equal((await health([mkLinked(type), root('L-2')])).blockedCount, 1, JSON.stringify(type));
  }
  assert.equal((await health([mkLinked({ name: 'Relates', inward: 'relates to' }), root('L-2')])).blockedCount, 0);
});

test('a dependency loop reports cycle with blocked issues but no action', async () => {
  const h = await health([mk('Y-1', 'a', { blockedBy: ['Y-2'] }), mk('Y-2', 'b', { blockedBy: ['Y-1'] })], { minDays: 99 });
  assert.deepEqual([h.blockedCount, h.cycle, h.today.length], [2, true, 0]);
});

test('ranking covers every fetched blocked issue, even when fewer are traced', async () => {
  const issues = [root('S-9'), ...Array.from({ length: 4 }, (_, n) => mk(`S-${n}`, `w${n}`, { blockedBy: ['S-9'] }))];
  const h = await health(issues, { traceLimit: 2 });
  assert.deepEqual([h.blockedCount, h.blockedTraced, h.rankingSubset], [4, 4, false]);
  assert.equal((await health(issues)).rankingSubset, false);
});

test('score terms are decimals that add up to the score within rounding', async () => {
  const issues = [mk('Q-1', 'alpha beta', { changed: '2026-11-01T00:00:00Z' }), mk('Q-2', 'gamma delta', { changed: '2026-11-01T00:00:00Z', blockedBy: ['Q-4'] }), mk('Q-3', 'duplicate crash login', { changed: '2026-11-30T00:00:00Z' }), mk('Q-4', 'duplicate crash login', { changed: '2026-11-30T00:00:00Z' })];
  const h = await health(issues);
  const sum = h.scoreBreakdown.stuck + h.scoreBreakdown.blocked + h.scoreBreakdown.duplicates;
  assert.ok(Math.abs(100 - sum - h.score) <= 0.5, `${h.score} vs ${100 - sum}`);
  assert.notEqual(h.scoreBreakdown.blocked, Math.round(h.scoreBreakdown.blocked));
});

test('unknown age: estimated root blocker reports null idleDays and sorts last', async () => {
  const noLog = mk('N-9', 'no history'); // changelog undefined
  const h = await health([mk('N-1', 'w', { blockedBy: ['N-9'] }), noLog]);
  assert.equal(h.rootBlockers[0].idleDays, null);
  assert.match(h.today[0].why, /age unknown/);
  assert.equal(h.unknownAgeCount, 2);
});

// First-run check from the README: a new project, 3 issues, 2 standard "is blocked by" links.
const firstRun = JSON.parse(readFileSync(new URL('../fixtures/first-run.json', import.meta.url)));
test('first-run fixture: expected top action, frees and score', async () => {
  const db = {};
  firstRun.issues.forEach((summary, n) => { const i = mk(`FR-${n + 1}`, summary, { status: 'To Do' });
    i.fields.created = '2026-11-30T12:00:00Z'; // created today, as in a real first run
    db[i.key] = { ...i, changelog: { total: 0, histories: [] } }; });
  firstRun.links.forEach(([a, b]) => db[`FR-${a}`].fields.issuelinks.push({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: `FR-${b}` } }));
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  assert.equal(h.today[0].issue, firstRun.expected.topIssue);
  assert.deepEqual(h.today[0].unblocks, firstRun.expected.frees);
  assert.equal(h.today[0].action, 'Assign an owner to FR-2');
  assert.equal(h.today[0].line, 'Fix FR-2 today. It frees 2 issues. Nobody owns it.'); // the README quotes this line
  assert.equal(h.score, firstRun.expected.score);
});

test('blocker state is resolved once: a Done blocker with a bare link is not counted as blocking', async () => {
  const bare = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } }); // no embedded status
  const a = mk('SP-1', 'waits', { changed: '2026-11-29T00:00:00Z' }); a.fields.issuelinks = [bare('SP-2')];
  const b = mk('SP-3', 'waits on both', { changed: '2026-11-29T00:00:00Z' }); b.fields.issuelinks = [bare('SP-2'), bare('SP-4')];
  const db = { 'SP-2': mk('SP-2', 'finished', { done: true }), 'SP-4': root('SP-4') };
  const h = await healthReport([a, b, db['SP-4']], async (k) => db[k], { now });
  assert.equal(h.blockedCount, 1); // SP-1 is not blocked: its only blocker is Done
  assert.deepEqual(h.today[0].unblocks, ['SP-3']); // SP-4 is now SP-3's only open blocker
});

test('hidden blockers are reported as unverified, not penalised, and stop "frees"', async () => {
  const bare = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
  const a = mk('HB-1', 'only hidden blocker', { changed: '2026-11-29T00:00:00Z' }); a.fields.issuelinks = [bare('HB-9')];
  const b = mk('HB-2', 'hidden + visible', { changed: '2026-11-29T00:00:00Z' }); b.fields.issuelinks = [bare('HB-9'), bare('HB-3')];
  const h = await healthReport([a, b, root('HB-3')], async () => { throw Object.assign(new Error('no'), { status: 403 }); }, { now });
  assert.equal(h.unverifiedBlockedCount, 1);
  assert.equal(h.blockedCount, 1);
  assert.deepEqual(h.rootBlockers.find((x) => x.key === 'HB-3').frees, []); // HB-2 also waits on a blocker we cannot see
});

test('frees counts direct dependents across every fetched issue, not just the traced sample', async () => {
  const waiting = Array.from({ length: 12 }, (_, n) => mk(`PP-${n + 10}`, `w${n}`, { blockedBy: ['PP-2'], changed: '2026-11-29T00:00:00Z' }));
  const mid = mk('PP-2', 'mid', { blockedBy: ['PP-3'], changed: '2026-11-29T00:00:00Z' });
  const issues = [...waiting, mid, root('PP-3')];
  const h = await health(issues, { traceLimit: 2 }); // PP-2 itself is never traced
  const r = h.rootBlockers.find((x) => x.key === 'PP-3');
  assert.deepEqual(r.frees, ['PP-2']);
  assert.ok(r.blocks.includes('PP-2')); // downstream always includes what is freed
  assert.match(h.today.find((t) => t.issue === 'PP-3').why, /frees PP-2/);
});

test('depth limit: a node cut deep is expanded again when a shorter path reaches it (either link order)', async () => {
  const chain = { 'DD-0': ['DD-1', 'DD-5'], 'DD-1': ['DD-2'], 'DD-2': ['DD-3'], 'DD-3': ['DD-4'], 'DD-4': ['DD-5'], 'DD-5': ['DD-6'], 'DD-6': [] };
  for (const reverse of [false, true]) {
    const db = Object.fromEntries(Object.entries(chain).map(([k, v]) => [k, mk(k, k, { blockedBy: reverse ? [...v].reverse() : v })]));
    const r = await traceBlockers('DD-0', async (k) => db[k]);
    assert.deepEqual(r.rootBlockers.map((x) => x.key), ['DD-6'], `reverse=${reverse}`);
  }
});

test('link order cannot hide a root: A>B>C>D>X>Y>R plus A>X gives R both ways', async () => {
  const edges = { A: ['B', 'X'], B: ['C'], C: ['D'], D: ['X'], X: ['Y'], Y: ['R'], R: [] };
  for (const reverse of [false, true]) {
    const db = Object.fromEntries(Object.entries(edges).map(([k, v]) => [k, mk(k, `issue ${k}`, { blockedBy: reverse ? [...v].reverse() : v })]));
    const r = await traceBlockers('A', async (k) => db[k]);
    assert.deepEqual(r.rootBlockers.map((x) => x.key), ['R'], `reverse=${reverse}`);
  }
});

test('an issue with an unverified blocker is not offered as "no open blocker" work', async () => {
  const bare = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
  const a = mk('UV-1', 'idle but blocked by something hidden', { changed: '2026-11-01T00:00:00Z' }); a.fields.issuelinks = [bare('UV-9')];
  const h = await healthReport([a, mk('UV-2', 'plain idle issue', { changed: '2026-11-02T00:00:00Z' })], async () => { throw Object.assign(new Error('x'), { status: 404 }); }, { now });
  assert.deepEqual(h.today.map((t) => t.issue), ['UV-2']);
  assert.equal(h.unverifiedBlockedCount, 1);
});

test('the fetched issue wins over the status embedded in the link, for the count and the trace alike', async () => {
  const a = mk('FW-1', 'waits', { changed: '2026-11-29T00:00:00Z' });
  a.fields.issuelinks = [{ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: 'FW-2', fields: { status: { statusCategory: { key: 'indeterminate' } } } } }];
  const db = { 'FW-2': mk('FW-2', 'actually finished', { done: true }) }; // the link is stale: the issue itself is Done
  const h = await healthReport([a], async (k) => db[k], { now });
  assert.deepEqual([h.blockedCount, h.score, h.today.length], [0, 100, 0]);
});

test('a confirmed idle age outranks an upper-bound age on a tie', async () => {
  const mkRoot = (key, o) => ({ ...root(key, { changed: '2026-11-25T00:00:00Z' }), ...o });
  const cut = mkRoot('TB-8', { changelog: { total: 150, histories: [{ created: '2026-11-01T00:00:00Z', items: [{ field: 'status' }] }] } }); // upper bound 30d
  const sure = mkRoot('TB-9', {}); // confirmed 6d
  const issues = [mk('TB-1', 'a', { blockedBy: ['TB-8'] }), mk('TB-2', 'b', { blockedBy: ['TB-9'] }), cut, sure];
  const h = await health(issues);
  assert.deepEqual(h.rootBlockers.map((r) => r.key), ['TB-9', 'TB-8']);
});

test('lookups run a few at a time and stop at the deadline, flagged timedOut', async () => {
  const bare = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
  const issues = Array.from({ length: 12 }, (_, n) => { const i = mk(`LK-${n}`, `w${n}`, { changed: '2026-11-29T00:00:00Z' }); i.fields.issuelinks = [bare(`EX-${n}`)]; return i; });
  let live = 0, peak = 0;
  const get = async (k) => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 5)); live--; return mk(k, k, { done: true }); };
  const ok = await healthReport(issues, get, { now });
  assert.ok(peak > 1 && peak <= 5, `peak ${peak}`);
  assert.equal(ok.timedOut, false);
  let calls = 0;
  const late = await healthReport(issues, async (k) => { calls++; return mk(k, k, { done: true }); }, { now, deadline: Date.now() - 1 });
  assert.deepEqual([calls, late.timedOut], [0, true]);
});

test('paginate stops at the deadline and says so', async () => {
  const pages = { undefined: { issues: [1], nextPageToken: 'a' }, a: { issues: [2], nextPageToken: 'b' }, b: { issues: [3] } };
  const r = await paginate(async (t) => pages[t], 5, Date.now() - 1);
  assert.deepEqual([r.issues, r.truncated], [[], true]); // the page in flight is abandoned
});

test('a Jira call in flight cannot push the call past the budget: 20 ms budget, 60 ms mock', async () => {
  const slow = (v) => new Promise((r) => setTimeout(r, 60, v));
  const t0 = Date.now();
  const p = await paginate(async () => slow({ issues: [1] }), 5, Date.now() + 20);
  assert.ok(Date.now() - t0 < 50, `took ${Date.now() - t0} ms`);
  assert.deepEqual([p.issues, p.truncated], [[], true]); // the cut page says truncated
  const bare = { type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: 'SL-9' } };
  const a = mk('SL-1', 'waits', { changed: '2026-11-29T00:00:00Z' }); a.fields.issuelinks = [bare];
  const t1 = Date.now();
  const h = await healthReport([a], async (k) => slow(mk(k, k, { done: true })), { now, deadline: Date.now() + 20 });
  assert.ok(Date.now() - t1 < 50, `took ${Date.now() - t1} ms`);
  assert.equal(h.timedOut, true);
  assert.equal(h.unverifiedBlockedCount, 1); // the lookup never finished, so it is unverified, not "free"
  const tr = await traceBlockers('SL-1', async (k) => slow(mk(k, k, { done: true })), { budget: { nodes: 50, deadline: Date.now() + 20 }, cache: new Map([['SL-1', a]]) });
  assert.equal(tr.truncated, true);
});

test('trace slots go to issues still blocked after verification: first 10 blockers are Done, the 11th is traced', async () => {
  const bare = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k, fields: { status: { statusCategory: { key: 'indeterminate' } } } } }); // links claim "open"
  const issues = Array.from({ length: 11 }, (_, n) => { const i = mk(`V-${n}`, `w${n}`, { changed: '2026-11-29T00:00:00Z' }); i.fields.issuelinks = [bare(n < 10 ? `D-${n}` : 'R-1')]; return i; });
  const db = Object.fromEntries([...Array.from({ length: 10 }, (_, n) => [`D-${n}`, mk(`D-${n}`, `done ${n}`, { done: true })]), ['R-1', root('R-1')]]);
  const h = await healthReport(issues, async (k) => db[k], { now });
  assert.equal(h.blockedCount, 1);
  assert.equal(h.today[0]?.issue, 'R-1');
  assert.deepEqual([h.blockedTraced, h.rankingSubset], [1, false]);
  const many = Array.from({ length: 12 }, (_, n) => { const i = mk(`M-${n}`, `w${n}`, { changed: '2026-11-29T00:00:00Z' }); i.fields.issuelinks = [bare('R-1')]; return i; });
  const m = await healthReport(many, async (k) => db[k], { now, traceLimit: 10 });
  assert.deepEqual([m.blockedCount, m.blockedTraced, m.rankingSubset], [12, 12, false]);
});

test('hidden blockers never read as "open" in the action text, and are exposed as waitingOnHidden', async () => {
  const bare = (k) => ({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: k } });
  const a = mk('HT-1', 'visible + hidden', { changed: '2026-11-29T00:00:00Z' }); a.fields.issuelinks = [bare('HT-3'), bare('HT-9')];
  const get = async (k) => { if (k === 'HT-9') throw Object.assign(new Error('x'), { status: 404 }); return root(k); };
  const h = await healthReport([a, root('HT-3')], get, { now });
  const t = h.today[0];
  assert.deepEqual([t.issue, t.unblocks, t.waitingOnHidden], ['HT-3', [], ['HT-1']]);
  assert.match(t.why, /hidden or unverifiable/);
  assert.doesNotMatch(t.why, /other open/);
});

test('paginate: a failed first page is unavailable, a later failure is only cut', async () => {
  const first = await paginate(async () => { throw new Error('Jira 500'); }, 5);
  assert.deepEqual([first.unavailable, first.truncated, first.issues.length, first.error], [true, true, 0, 'Jira 500']);
  let n = 0;
  const later = await paginate(async () => { if (n++) throw new Error('Jira 500'); return { issues: [1], nextPageToken: 't' }; }, 5);
  assert.deepEqual([later.unavailable, later.truncated, later.issues.length], [false, true, 1]);
  assert.equal((await paginate(async () => ({ issues: [] }), 5)).unavailable, false);
});

// Nine blocked issues; the first waits on 40 open leaves, the others on one root each.
const nine = () => {
  const db = { 'S-1': mk('S-1', 'wide', { blockedBy: Array.from({ length: 40 }, (_, i) => `L-${i}`) }) };
  for (let i = 0; i < 40; i++) db[`L-${i}`] = mk(`L-${i}`, `leaf ${i}`);
  for (let i = 2; i <= 9; i++) { db[`S-${i}`] = mk(`S-${i}`, `issue ${i}`, { blockedBy: [`R-${i}`] }); db[`R-${i}`] = mk(`R-${i}`, `root ${i}`); }
  return db;
};
test('healthReport: one wide trace cannot starve the other eight', async () => {
  const db = nine();
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  assert.equal(h.blockedTraced, 9);
  assert.equal(h.rankingSubset, false);
  assert.equal(h.traceTruncated, false); // memoised leaves cost nothing the second time, so the leftover budget finishes the wide one
  assert.equal(h.rootBlockers.length, 48);
  for (let i = 2; i <= 9; i++) assert.ok(h.rootBlockers.some((r) => r.key === `R-${i}`));
});
test('healthReport: a chain that was never fetched sets rankingSubset', async () => {
  // Nine issues wait on a middle issue that waits on a root. Only the middle issues are looked up, so the roots are unknown unless a trace fetches them.
  const db = {};
  for (let i = 1; i <= 9; i++) { db[`SS-${i}`] = mk(`SS-${i}`, `waiting ${i}`, { blockedBy: [`MM-${i}`] }); db[`MM-${i}`] = mk(`MM-${i}`, `middle ${i}`, { blockedBy: [`RR-${i}`] }); db[`RR-${i}`] = mk(`RR-${i}`, `root ${i}`); }
  const open = Object.values(db).filter((i) => i.key.startsWith('SS-'));
  const full = await healthReport(open, async (k) => db[k], { now });
  assert.deepEqual([full.blockedTraced, full.rankingSubset], [9, false]);
  const cut = await healthReport(open, async (k) => db[k], { now, nodeBudget: 5 });
  assert.equal(cut.blockedCount, 9);
  assert.ok(cut.blockedTraced < 9);
  assert.equal(cut.rankingSubset, true);
});

const linkLog = (created, toString, fromString) => ({ created, items: [{ field: 'Link', toString, fromString }] });
test('health: impact, cost of delay and the spoken line for the top action', async () => {
  const db = {
    'RR-1': mk('RR-1', 'Approve review', { changed: '2026-11-21T00:00:00Z', assignee: { displayName: 'Ana' } }),
    'XX-1': { ...mk('XX-1', 'one', { blockedBy: ['RR-1'] }), changelog: { histories: [linkLog('2026-11-20T00:00:00Z', 'This issue is blocked by RR-1')] } },
    'XX-2': mk('XX-2', 'two', { blockedBy: ['RR-1'], changed: '2026-11-26T00:00:00Z' }),
  };
  const calls = [];
  const h = await healthReport(Object.values(db), async (k) => db[k], { now, impact: (f, hold) => { calls.push([f, hold]); return 14; } });
  const t = h.today[0];
  assert.deepEqual(calls, [[2, 10]]);
  assert.equal(t.issueDaysWaiting, 11); // XX-1 since its link was added; XX-2 has no link event, so its wait is unknown, not time since creation
  assert.equal(t.deliveryImpactDays, 14);
  assert.equal(t.line, 'Fix RR-1 today. It frees 2 issues. Ana owns it. Clearing it brings the delivery date about 2 weeks closer in this scenario. The links to it have stood for at least 11 issue-days, counted from when each link was added (the date is unknown for 1 of 2 issues).');
  assert.match(t.deliveryImpactCaveat, /^This is a scenario/);
  const none = await healthReport(Object.values(db), async (k) => db[k], { now });
  assert.equal(none.today[0].deliveryImpactDays, null);
  assert.match(none.today[0].deliveryImpactCaveat, /No date estimate/);
});
test('health: equal roots are ranked by issue-days waiting before idle time', async () => {
  const waiting = (key, blocker, linked) => ({ ...mk(key, key, { blockedBy: [blocker] }), changelog: { histories: [linkLog(linked, `This issue is blocked by ${blocker}`)] } });
  const db = {
    'RR-1': mk('RR-1', 'old blocker', { changed: '2026-11-01T00:00:00Z' }),
    'RR-2': mk('RR-2', 'newer blocker', { changed: '2026-11-26T00:00:00Z' }),
    'XX-1': waiting('XX-1', 'RR-1', '2026-11-29T00:00:00Z'), // waited 2 days
    'XX-2': waiting('XX-2', 'RR-2', '2026-11-05T00:00:00Z'), // waited 26 days
  };
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  assert.deepEqual(h.rootBlockers.map((r) => [r.key, r.issueDaysWaiting]), [['RR-2', 26], ['RR-1', 2]]);
});
test('issue-days: counted from the latest unbroken link, indirect waits from the newest link on their chain, unknown otherwise', async () => {
  const day = (n) => new Date(now - n * 86400000).toISOString();
  const withLog = (key, blockers, ...hist) => ({ ...mk(key, key, { blockedBy: blockers }), changelog: { histories: hist } });
  const db = {
    'RT-1': mk('RT-1', 'root'),
    'MD-1': withLog('MD-1', ['RT-1'], linkLog(day(30), 'This issue is blocked by RT-1'), linkLog(day(20), null, 'This issue is blocked by RT-1'), linkLog(day(5), 'This issue is blocked by RT-1')),
    'LW-1': withLog('LW-1', ['MD-1'], linkLog(day(12), 'This issue is blocked by MD-1')),
    'NO-1': mk('NO-1', 'no link event', { blockedBy: ['MD-1'] }),
  };
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  const r = h.rootBlockers.find((x) => x.key === 'RT-1');
  assert.deepEqual([r.issueDaysWaiting, r.issueDaysKnown, r.blocks.length], [5 + 5, 2, 3]);
});
test('union ranking: the first action is found whichever traces ran first (shared older approvals, separate newer approval)', async () => {
  const db = { 'AP-1': mk('AP-1', 'approval one'), 'AP-2': mk('AP-2', 'approval two'), 'AP-3': mk('AP-3', 'approval three') };
  for (let i = 1; i <= 10; i++) db[`PY-${i}`] = mk(`PY-${i}`, `older ${i}`, { blockedBy: ['AP-1', 'AP-2'] });
  for (let i = 11; i <= 30; i++) db[`PY-${i}`] = mk(`PY-${i}`, `newer ${i}`, { blockedBy: ['AP-3'] });
  const open = Object.values(db).filter((i) => i.key.startsWith('PY-'));
  const h = await healthReport(open, async (k) => db[k], { now });
  assert.deepEqual([h.today[0].issue, h.rootBlockers[0].frees.length, h.rootBlockers[0].blocks.length], ['AP-3', 20, 20]);
  assert.deepEqual([h.blockedTraced, h.rankingSubset], [30, false]);
});
test('delivery impact: no estimate when the blocker is new or the finished-issue search was cut, and the note says why', async () => {
  const db = { 'RR-1': mk('RR-1', 'root', { changed: '2026-11-29T00:00:00Z' }), 'XX-1': mk('XX-1', 'x', { blockedBy: ['RR-1'] }) };
  const impact = () => 21;
  const fresh = await healthReport(Object.values(db), async (k) => db[k], { now, impact });
  assert.deepEqual([fresh.today[0].deliveryImpactDays, fresh.today[0].deliveryImpactCaveat], [null, 'No date estimate: this blocker has not been stuck for a week yet.']);
  db['RR-1'] = mk('RR-1', 'root', { changed: '2026-11-01T00:00:00Z' });
  const cut = await healthReport(Object.values(db), async (k) => db[k], { now, impact, impactWhy: 'the finished-issue search was cut' });
  assert.deepEqual([cut.today[0].deliveryImpactDays, cut.today[0].deliveryImpactCaveat], [null, 'No date estimate: the finished-issue search was cut.']);
  assert.match(cut.today[0].line, /^Fix RR-1 today\. It frees 1 issue\. Nobody owns it\.$/); // no "closer" claim
});
test('suggestedLinks: unlinked mentions, "blocked by" text, ADF descriptions, unknown keys ignored', () => {
  const adf = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
  const issues = [
    mk('AA-1', 'Needs API from AA-2'),
    mk('AA-2', 'API'),
    { ...mk('AA-3', 'Report'), fields: { ...mk('AA-3', 'Report').fields, description: adf('Waiting on AA-2 before we can start') } },
    mk('AA-4', 'See CVE-2024-1234 and AA-9'),
    mk('AA-5', 'Linked already AA-2', { blockedBy: ['AA-2'] }),
    mk('AA-6', 'Was blocked, but no longer blocked by AA-2'),
  ];
  const r = suggestedLinks(issues);
  assert.deepEqual(r.map((x) => [x.issue, x.mentions, x.kind]), [['AA-3', 'AA-2', 'blocked-by'], ['AA-1', 'AA-2', 'mentions'], ['AA-6', 'AA-2', 'mentions']]);
  assert.equal(r[1].message, 'AA-1 mentions AA-2, but they are not linked');
  assert.equal(r[0].message, 'AA-3 mentions AA-2, but they are not linked'); // neutral wording for every kind
});
test('recentChanges: link added or removed and blockers finished in the last 24 hours', () => {
  const h = (n) => new Date(now - n * 3600000).toISOString();
  const withLog = (key, ...hist) => ({ ...mk(key, key), changelog: { histories: hist } });
  const open = [
    { ...withLog('XX-1', linkLog(h(2), 'This issue is blocked by RR-1')), fields: { ...mk('XX-1', 'XX-1', { blockedBy: ['RR-1'] }).fields } }, // the link is still there now
    withLog('XX-2', linkLog(h(3), null, 'This issue is blocked by RR-2')),
    withLog('XX-3', linkLog(h(120), 'This issue is blocked by RR-3')),
    { ...mk('XX-5', 'XX-5', { blockedBy: ['RR-7'] }), changelog: { histories: [linkLog(h(4), null, 'This issue is blocked by RR-6')] } }, // one link removed, another remains
    mk('XX-4', 'waits on a finished blocker', { blockedBy: ['DD-9'] }),
    { ...mk('RR-2', 'RR-2'), changelog: { histories: [] } }, { ...mk('RR-6', 'RR-6'), changelog: { histories: [] } }, // the removed blockers were read, so their state is known
  ];
  const done = [{ key: 'DD-9', fields: { summary: 'd', resolutiondate: h(1), status: { statusCategory: { key: 'done' } } } }];
  const c = recentChanges(open, done, now);
  assert.deepEqual(c.becameBlocked, []); // RR-1 was never read: a new link to it is not proven to block
  assert.deepEqual(c.unverified.map((x) => x.issue), ['XX-1']);
  assert.deepEqual(c.becameUnblocked.map((x) => x.issue), ['XX-2', 'XX-4']);
  assert.equal(c.becameUnblocked[1].reason, 'DD-9 was finished');
  assert.deepEqual(c.stillBlocked.map((x) => [x.issue, x.reason]), [['XX-5', 'its link to RR-6 was removed, but it still waits on RR-7']]);
});

test('healthReport: shared approvals are walked once, so the root that frees 20 still wins', async () => {
  const approvals = ['AP-1', 'AP-2', 'AP-3', 'AP-4', 'AP-5', 'AP-6'];
  const db = Object.fromEntries(approvals.map((k) => [k, mk(k, k)]));
  for (let i = 1; i <= 10; i++) db[`PY-${i}`] = mk(`PY-${i}`, `older ${i}`, { blockedBy: approvals });
  for (let i = 11; i <= 30; i++) db[`PY-${i}`] = mk(`PY-${i}`, `newer ${i}`, { blockedBy: ['AP-6'] });
  const open = Object.values(db).filter((i) => i.key.startsWith('PY-'));
  const calls = [];
  for (const nodeBudget of [60, 30]) {
    const h = await healthReport(open, async (k) => { calls.push(k); return db[k]; }, { now, nodeBudget });
    assert.equal(h.rootBlockers[0].key, 'AP-6');
    assert.equal(h.rootBlockers[0].frees.length, 20);
    assert.equal(h.today[0].issue, 'AP-6');
    assert.equal(h.blockedTraced, 30);
  }
});
test('traceBlockers: a shared memo spends no budget on a subtree it already walked', async () => {
  const db = { 'AA-1': mk('AA-1', 'a', { blockedBy: ['AA-3'] }), 'AA-2': mk('AA-2', 'b', { blockedBy: ['AA-3'] }), 'AA-3': mk('AA-3', 'c', { blockedBy: ['AA-4'] }), 'AA-4': mk('AA-4', 'root') };
  const memo = new Map(), budget = { nodes: 5, deadline: Date.now() + 5000 };
  const a = await traceBlockers('AA-1', async (k) => db[k], { memo, budget }); // AA-1, AA-3, AA-4
  const b = await traceBlockers('AA-2', async (k) => db[k], { memo, budget }); // AA-2 only: AA-3 comes from the memo
  assert.deepEqual([a.rootBlockers.map((r) => r.key), b.rootBlockers.map((r) => r.key), budget.nodes, b.truncated], [['AA-4'], ['AA-4'], 1, false]);
});

test('paginate: a sign-in (401) error propagates so Forge can ask for consent; other failures do not', async () => {
  const auth = Object.assign(new Error('Authentication Required'), { status: 401 });
  await assert.rejects(paginate(async () => { throw auth; }, 5), /Authentication Required/);
  const rate = await paginate(async () => { throw Object.assign(new Error('Jira 429: rate limited, try again shortly'), { status: 429 }); }, 5);
  assert.deepEqual([rate.unavailable, rate.error], [true, 'Jira 429: rate limited, try again shortly']);
  const loop = await paginate(async () => ({ issues: [], nextPageToken: 't' }), 3); // empty pages that never end
  assert.deepEqual([loop.unavailable, loop.truncated], [true, true]);
});

test('buildGraph: states, sizes, loop edges, top root and the cap', async () => {
  const db = {
    'RT-1': mk('RT-1', 'root', { assignee: { displayName: 'Ana' }, changed: '2026-11-21T00:00:00Z' }),
    'BL-1': mk('BL-1', 'one', { blockedBy: ['RT-1'] }),
    'BL-2': mk('BL-2', 'two', { blockedBy: ['RT-1', 'BL-1'] }),
    'LP-1': mk('LP-1', 'loop a', { blockedBy: ['LP-2'] }),
    'LP-2': mk('LP-2', 'loop b', { blockedBy: ['LP-3'] }),
    'LP-3': mk('LP-3', 'loop c', { blockedBy: ['LP-1'] }),
    'HD-1': mk('HD-1', 'hidden blocker', { blockedBy: ['ZZ-9'] }),
    'DN-1': mk('DN-1', 'finished', { done: true }),
    'WT-1': mk('WT-1', 'waits on a done one', { blockedBy: ['DN-1'] }),
  };
  const open = Object.values(db).filter((i) => i.key !== 'DN-1');
  const h = await healthReport(open, async (k) => (k === 'ZZ-9' ? null : db[k]), { now });
  const g = h.graph, by = Object.fromEntries(g.nodes.map((x) => [x.key, x]));
  assert.deepEqual([by['RT-1'].state, by['BL-1'].state, by['HD-1'].state, by['DN-1'].state, by['ZZ-9'].state], ['root', 'blocked', 'hidden', 'done', 'hidden']);
  assert.deepEqual([by['RT-1'].freed, by['RT-1'].frees, by['RT-1'].top, by['RT-1'].owner, by['RT-1'].idleDays], [1, ['BL-1'], true, 'Ana', 10]);
  assert.equal(by['BL-1'].top, false);
  assert.deepEqual(['LP-1', 'LP-2', 'LP-3'].map((k) => by[k].loop), [true, true, true]);
  assert.equal(g.edges.filter((e) => e.loop).length, 3);
  assert.equal(g.edges.find((e) => e.from === 'BL-2' && e.to === 'RT-1').loop, false);
  assert.deepEqual([g.total, g.shown], [g.nodes.length, g.nodes.length]);
});
test('buildGraph: over the cap, the top root and what it frees stay, and the counts are honest', async () => {
  const db = { 'TP-1': mk('TP-1', 'top root') };
  for (let i = 1; i <= 3; i++) db[`TF-${i}`] = mk(`TF-${i}`, 'freed', { blockedBy: ['TP-1'] });
  for (let i = 1; i <= 100; i++) { db[`OT-${i}`] = mk(`OT-${i}`, 'other', { blockedBy: [`OR-${i}`] }); db[`OR-${i}`] = mk(`OR-${i}`, 'other root'); }
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  const g = buildGraph({ open: Object.values(db), cache: new Map(Object.entries(db)), rootBlockers: h.rootBlockers, now, cap: 20 });
  assert.deepEqual([g.total, g.shown], [204, 20]);
  for (const k of ['TP-1', 'TF-1', 'TF-2', 'TF-3']) assert.ok(g.nodes.some((x) => x.key === k), k);
  assert.ok(g.edges.every((e) => g.nodes.some((x) => x.key === e.from) && g.nodes.some((x) => x.key === e.to)));
});

import { layout, levels } from '../static/map/src/layout.js';
test('map layout: deterministic, inside the box, blockers nearer the centre than the issues waiting on them', () => {
  const nodes = [
    { key: 'RT-1', state: 'root', freed: 2 }, { key: 'BL-1', state: 'blocked' }, { key: 'BL-2', state: 'blocked' }, { key: 'BL-3', state: 'blocked' },
    { key: 'LP-1', state: 'blocked', loop: true }, { key: 'LP-2', state: 'blocked', loop: true },
  ];
  const edges = [{ from: 'BL-1', to: 'RT-1' }, { from: 'BL-2', to: 'BL-1' }, { from: 'BL-3', to: 'BL-2' }, { from: 'LP-1', to: 'LP-2' }, { from: 'LP-2', to: 'LP-1' }];
  assert.deepEqual([...levels(nodes, edges)].filter(([k]) => k.startsWith('BL') || k === 'RT-1').map(([, v]) => v), [0, 1, 2, 3]);
  const a = layout(nodes, edges), b = layout(nodes, edges);
  assert.deepEqual([...a], [...b]);
  for (const p of a.values()) assert.ok(p.x >= 0 && p.x <= 900 && p.y >= 0 && p.y <= 560 && Number.isFinite(p.x + p.y));
  const dist = (k) => Math.hypot(a.get(k).x - 450, a.get(k).y - 280);
  assert.ok(dist('RT-1') < dist('BL-3'));
});

test('standupBrief: never says "nothing" when something could not be checked, and names issue keys', () => {
  const none = { becameBlocked: [], becameUnblocked: [], stillBlocked: [] };
  const clean = { today: [], stuck: [], unverifiedBlockedCount: 0, unverifiedBlocked: [], restrictedBlockers: [], partial: false };
  assert.deepEqual(standupBrief(clean, none), ['Nothing needs unblocking today.', 'No issue became blocked or unblocked in the last 24 hours.']);
  const gaps = standupBrief({ ...clean, unverifiedBlockedCount: 2, unverifiedBlocked: ['PQ-1', 'PQ-2'], restrictedBlockers: ['ZZ-9'], partial: true }, none, { changesChecked: false });
  assert.ok(!gaps.some((l) => /^Nothing needs|^No issue became/.test(l)));
  assert.deepEqual(gaps.slice(0, 2), ['No single action is clear from what we could read.', 'We saw no change in the last 24 hours in what we could read.']);
  assert.ok(gaps.includes('2 issues (PQ-1, PQ-2) wait on blockers we could not check.'));
  assert.ok(gaps.includes('ZZ-9 is hidden by your permissions.'));
  assert.ok(gaps.includes('We could not check which blockers finished in the last 24 hours.'));
  const moved = standupBrief(clean, { becameBlocked: [{ issue: 'AA-1', by: 'BB-2' }], becameUnblocked: [{ issue: 'AA-3', reason: 'BB-4 was finished' }], stillBlocked: [{ issue: 'AA-5', reason: 'its link to BB-6 was removed, but it still waits on BB-7' }] });
  assert.deepEqual(moved.slice(1), ['AA-1 became blocked by BB-2 in the last 24 hours.', 'AA-3 was unblocked in the last 24 hours: BB-4 was finished.', 'AA-5 changed in the last 24 hours: its link to BB-6 was removed, but it still waits on BB-7.']);
});

test('buildGraph: an issue whose blockers are all Done is "clear", not a root; only what an open issue waits on is a root', async () => {
  const db = {
    'DD-1': mk('DD-1', 'finished', { done: true }),
    'AA-1': mk('AA-1', 'only blocker is done', { blockedBy: ['DD-1'] }),
    'BB-1': mk('BB-1', 'waits on a real blocker', { blockedBy: ['RR-1'] }),
    'RR-1': mk('RR-1', 'the root'),
  };
  const open = Object.values(db).filter((i) => i.key !== 'DD-1');
  const h = await healthReport(open, async (k) => db[k], { now });
  const by = Object.fromEntries(h.graph.nodes.map((n) => [n.key, n.state]));
  assert.deepEqual(by, { 'DD-1': 'done', 'AA-1': 'clear', 'BB-1': 'blocked', 'RR-1': 'root' });
  assert.equal(h.graph.nodes.filter((n) => n.state === 'root').length, 1);
});
test('buildGraph: a node with no summary says why (hidden by permissions, or never fetched)', () => {
  const open = [mk('AA-1', 'a', { blockedBy: ['ZZ-1', 'YY-1'] })];
  const cache = new Map([['AA-1', open[0]], ['ZZ-1', null]]);
  const g = buildGraph({ open, cache, rootBlockers: [], now });
  assert.deepEqual([g.nodes.find((n) => n.key === 'ZZ-1').why, g.nodes.find((n) => n.key === 'YY-1').why], ['no-access', 'not-loaded']);
});
test('recentChanges: a link added and removed inside the window is neither, and a Done blocker is never "became blocked by"', () => {
  const h = (n) => new Date(now - n * 3600000).toISOString();
  const withLog = (key, blockers, ...hist) => ({ ...mk(key, key, { blockedBy: blockers }), changelog: { histories: hist } });
  const open = [
    withLog('XX-1', [], linkLog(h(5), 'This issue is blocked by RR-1'), linkLog(h(3), null, 'This issue is blocked by RR-1')), // there and gone
    withLog('XX-2', ['DD-9'], linkLog(h(2), 'This issue is blocked by DD-9')),
  ];
  const done = [{ key: 'DD-9', fields: { summary: 'd', resolutiondate: h(30), status: { statusCategory: { key: 'done' } } } }];
  const c = recentChanges(open, done, now);
  assert.deepEqual([c.becameBlocked, c.becameUnblocked, c.stillBlocked], [[], [], []]);
});
test('standupBrief: a loop is mentioned and never reads as "nothing needs unblocking"', () => {
  const none = { becameBlocked: [], becameUnblocked: [], stillBlocked: [] };
  const lines = standupBrief({ today: [], stuck: [], unverifiedBlockedCount: 0, unverifiedBlocked: [], restrictedBlockers: [], partial: false, cycle: true }, none);
  assert.ok(!lines.some((l) => /^Nothing needs unblocking/.test(l)));
  assert.ok(lines.includes('Some issues wait on each other in a loop. A person has to break one link.'));
});

test('audit19: an independent second root blocker is not called dependent on earlier actions', async () => {
  const db = {
    'P-1': mk('P-1', 'release a', { blockedBy: ['P-9'], changed: '2026-11-29T00:00:00Z' }),
    'P-2': mk('P-2', 'release b', { blockedBy: ['P-9'], changed: '2026-11-29T00:00:00Z' }),
    'P-3': mk('P-3', 'release c', { blockedBy: ['P-8'], changed: '2026-11-29T00:00:00Z' }),
    'P-8': mk('P-8', 'vendor sandbox', { changed: '2026-11-11T00:00:00Z', assignee: { displayName: 'Ana' } }),
    'P-9': mk('P-9', 'security review', { changed: '2026-11-11T00:00:00Z' }),
  };
  const h = await healthReport(Object.values(db), async (k) => db[k], { now });
  assert.ok(!/earlier actions/.test(h.today[1].why + h.today[1].line));
  assert.match(h.today[1].why, /^Clearing it frees P-3/);
  assert.ok(!/depends on other actions/.test(h.today[1].deliveryImpactCaveat));
});
