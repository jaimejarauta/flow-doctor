import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEdges, linkSince, snapshot, freedBy, waitAfter, replayDay } from '../scripts/backtest-apache.mjs';

// A tiny Apache-shaped history: X-2 blocks X-1 and X-3 from day 10; X-4 is the oldest blocker but frees only X-5. X-2 is resolved on day 40.
const D = (n) => Date.UTC(2020, 0, 1) + n * 86400000, iso = (n) => new Date(D(n)).toISOString();
const link = (at, s, add = true) => ({ created: iso(at), items: [{ field: 'Link', [add ? 'toString' : 'fromString']: s }] });
const blocker = (k) => ({ type: { name: 'Blocker', inward: 'is blocked by' }, inwardIssue: { key: k } });
const raw = [
  { key: 'X-1', fields: { created: iso(1), resolutiondate: iso(60), issuelinks: [blocker('X-2')] }, changelog: { histories: [link(10, 'This issue is blocked by X-2')] } },
  { key: 'X-2', fields: { created: iso(2), resolutiondate: iso(40), issuelinks: [] }, changelog: { histories: [link(10, 'This issue blocks X-3')] } },
  { key: 'X-3', fields: { created: iso(3), resolutiondate: null, issuelinks: [blocker('X-2')] }, changelog: { histories: [] } },
  { key: 'X-4', fields: { created: iso(0), resolutiondate: null, issuelinks: [] }, changelog: { histories: [] } },
  { key: 'X-5', fields: { created: iso(4), resolutiondate: null, issuelinks: [blocker('X-4'), blocker('OTHER-9')] }, changelog: { histories: [link(5, 'This issue is blocked by X-4'), link(8, 'This issue is blocked by X-4', false), link(9, 'This issue is blocked by X-4')] } },
];

test('backtest: links are dated from either side, removals count, other projects are dropped', () => {
  const p = buildEdges(raw);
  assert.deepEqual(p.edges.map((e) => `${e.dep}<${e.blocker}`).sort(), ['X-1<X-2', 'X-3<X-2', 'X-5<X-4']);
  const e = p.edges.find((x) => x.dep === 'X-5');
  assert.deepEqual([linkSince(e, D(6)), linkSince(e, D(8.5)), linkSince(e, D(20))], [D(5), null, D(9)]);
  assert.equal(linkSince(p.edges.find((x) => x.dep === 'X-3'), D(9)), null); // the blocks event on X-2 dates it
});

test('backtest: the snapshot frees, the waiting after a pick, and a replay day against the oldest blocker', async () => {
  const p = buildEdges(raw);
  const { openBlockersOf } = snapshot(p, D(20));
  assert.deepEqual(freedBy(openBlockersOf, ['X-2']).sort(), ['X-1', 'X-3']);
  assert.equal(waitAfter(p.issues, ['X-2'], ['X-1', 'X-3'], D(20), D(100)), 40); // both waited 20 more days until X-2 was resolved
  const r = await replayDay(p, D(20), D(100));
  assert.deepEqual([r.ours.pick, r.ours.freed, r.ours.waitDays], [['X-2'], 2, 40]);
  assert.deepEqual([r.oldest.pick, r.oldest.freed, r.oldest.waitDays], [['X-4'], 1, 80]); // X-4 is never resolved: X-5 waits to the end of the data
  assert.equal(await replayDay(p, D(50), D(100)).then((x) => x.ours.pick[0]), 'X-4'); // after X-2 is resolved, X-4 is the only blocker left
});
