# Flow Doctor reference

The technical detail behind the [README](../README.md). How each number is counted, and what the app cannot see, is in [LIMITS.md](LIMITS.md).

## The eight tools

| Tool | Answers |
|---|---|
| `project-health(projectKey, days?)` | What do we unblock today, and how healthy is the flow |
| `trace-blockers(issueKey)` | Why is this issue late: its "is blocked by" tree, root blockers with owner and idle days, loops |
| `find-stuck-issues(projectKey, days?)` | Started issues that have not changed status for N days, oldest first; unstarted backlog that old is listed apart |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0 to 1 |
| `flow-metrics(projectKey)` | Cycle time, estimated flow efficiency, time per status, aging work in progress |
| `forecast-delivery(projectKey, remaining?)` | Delivery dates reached in 50, 85 and 95% of simulated runs |
| `standup-brief(projectKey)` | Actions, what changed in the last 24 hours, top stuck issues, as sentences to read aloud |
| `next-issue-for-agent(projectKey)` | Which ticket a coding agent should take: the first root blocker in the health ranking that nobody owns, what it frees, the higher-ranked blockers people own (`heldByPeople`), and the oldest unowned ticket it would otherwise take (`insteadOf`) |

## How it works

- `flow-doctor/src/core.js` is pure logic with no Forge imports: issue age from the changelog, a cycle-safe walk over "is blocked by" links, word-overlap similarity and the score. It is tested offline.
- `flow-doctor/src/flow.js` rebuilds each issue's status timeline from its changelog. From that it computes cycle time, flow efficiency, aging and a seeded Monte Carlo forecast.
- `flow-doctor/src/service.js` is the Jira REST glue. Every call runs as the signed-in user, so Jira permissions apply. Keys are validated before they reach JQL.
- `flow-doctor/skill.md` tells other agents which tool to call and what to say about missing data.

The tools compute the blocker graph and the ranking inside the function. The model gets a short answer, not raw issues. Root blockers are ranked by issues freed (counted over every fetched issue), then by issues further down the chain, then by issue-days of link age, then by confirmed idle time. When a ticket needs several blockers cleared together, they are grouped by what a group frees: the group that frees the most tickets goes first, and each card shows what every ticket still waits on. The top one carries its owner, so "what first?" has one name and one issue key as the answer.

The score is `100 - 50*stuck - 30*blocked - 20*duplicates`, rounded. Each factor is the share of open issues affected. Issues with unknown age count as open and are never scored as stuck. The score is a heuristic, and `scoreBreakdown` shows what cost the points.

How flow metrics are computed:
- Work starts at the first status that is not backlog. Issues with no known start are left out of cycle stats, and the excluded count is reported.
- "Done" means the Done status category, so issues without a Resolution count.
- Done issues with no completion time are left out (`excludedNoCompletion`).
- Waiting time follows one rule. A status counts as waiting if its name looks like blocked, waiting, hold, pending, review or queue (also the common Spanish words), or if it is a backlog status such as Backlog, To Do, Por hacer, Pendiente, Open or Triage. When an issue is sitting in a status now, Jira tells us that status's category, and the category decides whether it is backlog. A review or wait-like name still counts as waiting even if its category is In Progress. Jira's status list is read for the whole site and matched by status id, so a status no issue sits in today, and two statuses with one name, are classified correctly. If that list cannot be read, or a status has no category and no familiar name, it counts as work, and the report lists it in `unclassifiedStatuses` and How we count on the Flow tab says so. The statuses counted as waiting are listed in `waitingStatuses` and under How we count on the Flow and forecast tab. There is no per-site setting, so flow efficiency is an estimate from status names, not measured working time: a review status counts as waiting even while someone reviews, and a custom approval step counts as work.
- The forecast resamples weekly throughput and returns the weeks it used (`throughputWeeksUsed`, at most 12). The window starts at the oldest created issue it fetched, so a young project gets no empty weeks. Dates hold only if throughput stays like that sample and scope is fixed. A run that does not finish within two years has a null date.

## What the empty states mean

| You see | It means |
|---|---|
| Nothing to unblock | No open issue is blocked or idle past the threshold, and none waits on a hidden blocker. |
| Blockers we could not check | Some issues wait on blockers that permissions hide, or that could not be looked up in time. No action is named for them, and they are not counted as blocked. |
| No single blocker to clear | Issues are blocked but no root blocker was found. They wait on each other in a loop (break one link), or their blockers are hidden or were not reached. |
| Status history is complete for N, cut short for N and missing for N | Only complete history counts toward stuck. Truncated history gives an upper-bound age. Missing history gives none. All three still count as open. |
| No finished work to measure yet | No finished issue has a history that shows work starting. The forecast needs only completion dates, so it can still appear. |
| "No forecast yet: ..." | The forecast could not run: under one full week of history, or no issue finished in the weeks read. An open backlog too large to read gives its own message. |

A new project has no history beyond creation, so stuck counts and forecasts stay thin until issues age and get resolved. Set the threshold to 0 days to list every started issue whose age is known. [docs/demo-data.md](docs/demo-data.md) explains how we built history for the demo site.

## Apache backtest

`flow-doctor/scripts/backtest-apache.mjs` replays public Apache Jira history through the app's own code. Results: `docs/backtest-apache.json` (fetched 2026-12-18).

Data:
- Anonymous REST API of issues.apache.org, one request a second, every page cached on disk (`scripts/.apache-cache/`, not committed).
- Projects KAFKA, HADOOP, HIVE, SPARK, HBASE, FLINK and CASSANDRA. Per project: every issue with a blocker link, with its full changelog (6,611 issues, 4,196 links between issues of the same project), and the created and resolved dates of every resolved issue, for the forecast check.
- A link's dates come from "Link" entries in the changelog of either issue, removals included. A link with no entry counts from the day both issues existed. An issue counts as finished from its current Resolved date, so a reopened issue counts as open until its last resolution. Links to other projects are dropped.

Blocker pick, on the first day of each month from 2014-02 to 2025-12 (988 project snapshots with at least one blocker):
- The day's snapshot (open issues and the links standing that day) goes through the same `healthReport` the Health tab uses. Flow Doctor's pick is its first action (with the other blockers of a joint action, if any). The baseline is the open blocker with the oldest created date.
- For each pick we take the issues it frees (all their open blockers are in the pick) and count, per freed issue, the days from that day until the pick was actually resolved, or the freed issue itself was, or the data ends, at most 365 days per issue. This is a historical proxy of how much waiting clearing the pick that day could have ended. It runs the Health ranking with assignees blanked, so it does not test the agent's ownership filter.
- The last year before the fetch is left out, so the waiting it counts is over.

| | Flow Doctor | Oldest blocker first |
|---|---|---|
| Issues freed (sum over 988 snapshots) | 1,962 | 1,130 |
| Issue-days of waiting ended | 572,349 | 374,812 |
| Days it ended more waiting | 433 | 136 |

The two picks were the same on 283 days, and 419 days were ties on waiting. By project, waiting ended (Flow Doctor / oldest first): Hive 3.05, Hadoop 1.94, Kafka 1.55, Spark 1.33, Flink 1.04, HBase 0.98, Cassandra 0.89.

Read these with care:
- The number of issues freed is close to what the ranking aims for, so it favours Flow Doctor by construction. The waiting ended is the fairer measure: it comes from when the blockers were really resolved, which the ranking never sees.
- A link says one issue waits on another. It does not show the blocker caused the delay, and many Apache links stay in place long after anyone cares.
- The Flow Doctor column can hold up to six tickets per snapshot, the baseline one. A matched comparison with an equal number of oldest root blockers per snapshot gives a ratio of about 1.36 instead of 1.53. The script prints it as `matchedRatio` in the summary.
- Waiting is measured to the blocker's actual resolution, even when the link was removed earlier.
- Flow Doctor is worse than oldest-first on HBase (0.98) and Cassandra (0.89).
- Month starts overlap: a blocker that stays open for years is counted again each month.

Forecast check, on the first day of each month from 2014-02 to 2026-06 (1,035 project-days):
- `forecast()` from `flow.js` with the last 12 weeks of resolved issues, for the next N issues, where N is the project's average output for six weeks. We compare its 50, 85 and 95% dates with the day the N-th issue after that day was resolved.
- The dates held in 62%, 77% and 83% of the checks. The forecast is too sure of itself: its 85% date behaves like a 3-in-4 date. The app labels each row "share of simulated runs" and shows these hit rates next to the table. It assumes the pace of the last 12 weeks continues, and on Apache projects the pace often changes (bulk closes, releases).

## Size of the answer

On our 74-issue NOVA test project, the project-health answer is about 8 KB, while the issue and history data it is worked out from is about 53 KB, so the assistant reads the answer, not the raw data. Run `npm run bench` in `flow-doctor` to check; it is offline and measures a synthetic fixture: both sizes are of generated payloads, not live Jira responses, and the mock does not filter fields.

## MCP demo in the video

The terminal scene is a replay of real MCP client calls to the deployed app on a test project, laid out as a terminal. It is not a live screen capture. `tools/mcp_demo/record.py` makes it.

## Contributor setup (your own copy)

Judges do not need this. It builds your own copy of the app under your Atlassian account.

Tested with Forge CLI 16.0.0 (`npm i -g @forge/cli@16.0.0`) on Node 24. It was the latest npm release when we checked on 2026-12-08 (`npm view @forge/cli version`).

`forge lint` passes ("No issues found") but does not check the manifest against the schema. The schema bundled with the CLI (`@forge/manifest` 13.9.1) does not know `app.rovo`, so a schema check fails until a CLI release catches up. The `next` and `experimental` releases did not know it either on 2026-12-08. Check it yourself:

```
cd flow-doctor && node scripts/check-manifest.mjs
```

Expected output:

```
/app has an unknown property: rovo
manifest does not validate against this CLI schema
```

This is expected, not a bug in your copy. Keep the `app.rovo` block. Atlassian requires it for `rovo:mcp` apps from 2027-01-05, and `npm test` checks its length limits. Watch Atlassian's Forge changelog for the CLI release that adds it to the schema.

```
cd flow-doctor
npm ci
npm test                       # offline
npm run build                  # Blocker map page, bundled locally (no CDN)
forge login
forge register                 # new app id: rewrites app.id in manifest.yml
forge lint
forge deploy -e production     # or -e development
forge install -e production --site yoursite.atlassian.net --product jira
```

Your copy has its own app id, so its MCP endpoint is `https://mcp.atlassian.com/forge/<your app id>`, not the one above. The id is the part of `app.id` after `app/`. An admin must still turn the tools on: Atlassian Administration, then **Apps**, **Sites**, your site, **Connected apps**, **Flow Doctor**.

Two scripts build demo data. `flow-doctor/scripts/seed-demo.mjs` creates issues and links from `fixtures/demo-issues.json`. It needs `JIRA_SITE`, `JIRA_EMAIL` and `JIRA_API_TOKEN`, and `--dry-run` prints the calls offline. `age-demo.mjs` moves a few issues one status per day, so the demo project builds real history. It needs `JIRA_SITE` (there is no default) and reads the token from the macOS keychain item `jira-api-token`. Its `--dry-run` is not offline: it still reads the keychain and Jira, and only skips the status changes.
