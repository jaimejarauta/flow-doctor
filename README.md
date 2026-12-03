# Flow Doctor

A Forge app for Jira that answers "what should we unblock today?" It runs as six read-only MCP tools (`rovo:mcp`) for Rovo and any MCP client, and as a project page for people who don't use an agent.

The panel is built to look like Jira: UI Kit components and Atlassian design tokens, with status shown in lozenges and data in plain tables.

## What you get

Ask `project-health` and the first thing back is up to three actions, each with an owner, a reason and the issues it frees:

```
1. Ask Ana to clear D-6  (Approve security review for Kafka)
   Blocks 2 issues (D-4, D-5); To Do for 19d.
2. Ask Ana to clear D-13 (Cache dashboard queries)
   Blocks 1 issue (D-12); To Do for 19d.
```
Illustrative: this is the shape of the output, on the seed issues in `flow-doctor/fixtures/demo-issues.json` with made-up owners and ages.

The same call returns root blockers ranked by issues freed, stuck issues, duplicate suspects, and a 0-100 score with a breakdown of each deduction.

| Tool | Answers |
|---|---|
| `project-health(projectKey, days?)` | What do we unblock today, and how healthy is the flow |
| `trace-blockers(issueKey)` | Why is this issue late: the "is blocked by" tree, root blockers with owner and idle days, cycle flag |
| `find-stuck-issues(projectKey, days?)` | Open issues idle in their status for N days or more, oldest first |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0 to 1 |
| `flow-metrics(projectKey)` | Cycle-time percentiles, flow efficiency, time per status, aging work in progress |
| `forecast-delivery(projectKey, remaining?)` | Monte Carlo dates at 50, 85 and 95% confidence |

## Quickstart

1. Install the app on a Jira site (install link in the Devpost entry).
2. Open a project and choose **Flow health** in the project tabs (in new Jira navigation: click **+** at the end of the tabs, then **Flow health**).
3. For agents (the panel needs none of this): an admin enables the tools under Atlassian Administration, Apps, Connected apps, Flow Doctor (`rovo:mcp` is in preview). Then:

```
AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f
```

Run `/mcp`, authorize in the browser, and ask: "Give me a health check of DEMO and tell me what to unblock first."

A new project has no changelog history, so stuck counts and forecasts stay empty until issues age and get resolved. Set the threshold to 0 days to see everything now. [docs/demo-data.md](docs/demo-data.md) explains how we built history for the demo site.

## How it works

- `src/core.js` is pure logic with no Forge imports: changelog age, a cycle-safe depth-limited walk over "is blocked by" links, Jaccard similarity, the score. It is tested offline.
- `src/flow.js` rebuilds each issue's status timeline from its changelog: cycle time, flow efficiency, aging, and a seeded Monte Carlo forecast.
- `src/service.js` is the Jira REST glue. Every call runs as the invoking user, so Jira permissions apply. Keys are validated before they reach JQL.
- `skill.md` teaches third-party agents which tool to call and how to report caveats.

The tools compute the blocker graph and the ranking inside the function instead of handing raw issues to the model. A root blocker is an unresolved issue with nothing open behind it. We rank roots by how many open issues sit behind them, break ties by idle time, and attach the owner, so the answer to "what first?" is one name and one issue key.

The score is `100 - 50*stuck - 30*blocked - 20*duplicates`, where each factor is the share of open issues affected. It is a heuristic, and `scoreBreakdown` shows what cost the points.

Flow metrics details:
- Work starts at the first non-backlog status. Issues with an unknown start (still in backlog, truncated history) are left out of cycle stats and the excluded count is reported.
- "Done" means status category, so issues without a Resolution count.
- Statuses named like blocked, waiting, review or backlog count as waiting time. This is a name heuristic with no per-site setting.
- The forecast resamples weekly throughput for up to 104 weeks. Runs that don't finish within that horizon are reported as "beyond horizon" with a null date. It refuses to forecast with no completed issues.

## Limits

- Read-only. One scope: `read:jira-work`. A write action (assign, link duplicates) is not built, because confirmation semantics for `rovo:mcp` write tools are unverified.
- Each search reads at most 5 pages of 100 issues, and finished work from the last 84 days. Beyond that results are flagged `partial`, and lists say "showing N of M".
- Issues without status history have an unknown age. They are left out of the health score and cycle-time statistics.
- Duplicate detection is word overlap, not semantic. A human confirms.
- Waiting-status detection is by name. Rename your statuses oddly and flow efficiency shifts.
- `rovo:mcp` is preview. Tools need admin opt-in on each site.

## Development

```
cd flow-doctor
npm install
npm test          # offline, Node 24
forge lint
forge deploy -e development
```

`flow-doctor/scripts/seed-demo.mjs` creates demo issues and links; `age-demo.mjs` moves a few issues one status per day so the demo project builds real history. `seed-demo.mjs` reads `JIRA_SITE`, `JIRA_EMAIL` and `JIRA_API_TOKEN` from the environment. `age-demo.mjs` reads the token from the macOS keychain and defaults to the author's demo site, so set `JIRA_SITE`.

## Privacy and licence

Flow Doctor processes Jira data in Forge and stores none of it. Connected MCP clients receive the results you request: [PRIVACY.md](PRIVACY.md). MIT licence.
