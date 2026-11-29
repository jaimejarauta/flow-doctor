---
name: flow-doctor
description: Diagnose Jira delivery flow with the Flow Doctor MCP tools. Use for stand-up triage ("what do we unblock today"), blocker root cause ("why is PAY-123 not shipping"), delivery confidence ("will we finish by date X") and duplicate checks ("is this bug a duplicate"). Read-only.
---

# Flow Doctor

Six read-only tools. Pass a project key (`PAY`) or an issue key (`PAY-123`). They run as the calling user, so Jira permissions apply.

## Setup
1. An admin enables the tools: Atlassian Administration, Apps, Sites, your site, Connected apps, Flow Doctor (`rovo:mcp` is in preview).
2. `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`. Any MCP client with HTTP transport works.
3. Run `/mcp`, authorize once in the browser, then ask "What should we unblock in PAY?".

## Which tool
| Question | Tool |
|---|---|
| What do we unblock today? | `project-health(projectKey, days?)` |
| Why is X late? | `trace-blockers(issueKey)` |
| What is idle? | `find-stuck-issues(projectKey, days?)` |
| Is X a duplicate? | `find-similar-issues(issueKey)` |
| Where does time go? | `flow-metrics(projectKey)` |
| When will it be done? | `forecast-delivery(projectKey, remaining?)` |

## Stand-up: what do we unblock today
1. `project-health(projectKey="PAY")`. Read `today` first: up to three actions, each with `assignee`, `action`, `why` and `unblocks`. Report them in order, with the issue key and owner. Do not reorder them; they are already ranked by issues freed, then idle time.
2. Mention `score` only with `scoreBreakdown`: say which factor (stuck, blocked, duplicates) cost the most points.
3. For one action that needs detail, call `trace-blockers(issueKey=<an issue it unblocks>)`.
Use `days=3` for a fast team.

## Why is PAY-123 late
1. `trace-blockers(issueKey="PAY-123")`. `rootBlockers` are the unresolved issues at the end of each chain, each with `assignee`, `status` and `idleDays`. Lead with the root that has an owner problem (`UNASSIGNED`) or the longest idle time.
2. `cycle: true` means a dependency loop. Name the issues in it and say a person has to break it.

## Delivery confidence
1. `flow-metrics(projectKey="PAY")`: `cycleDays`, `flowEfficiencyPct`, `bottleneck`, and `aging` (past the historical median is `watch`, past p85 is `overdue`).
2. `forecast-delivery(projectKey="PAY", remaining=N)`; omit `remaining` to count all open issues. Quote `confidence.p85` as the planning date, call p50 optimistic and p95 conservative. Say it assumes throughput like the last 12 weeks and fixed scope. Then name the bottleneck and the overdue items as the levers.

## Duplicates
1. `find-similar-issues(issueKey="PAY-456")`. Suggest linking only when `score >= 0.5`, showing both keys and summaries. Below that, say there is no strong duplicate.
2. Scores are word overlap, not meaning. Ask a person to confirm before anything is closed.
3. For a backlog sweep, take the `duplicates` from `project-health` and confirm each with this tool.

## Caveats to relay
- Lists are capped. When `truncated` is true, say "showing `returned` of `total`", never that the list is complete.
- `partial: true` means the search hit its 500-issue cap: counts are lower bounds.
- `traceTruncated`, `truncated` or `restricted` means a chain is incomplete, or contains issues the user cannot see. Say so and do not guess the missing issues.
- `estimated: true` means the issue has no usable status history: its age is unknown, not a measured number of days. `project-health` leaves those issues out of the stuck count and reports `unknownAgeCount`.
- `error` on a forecast means there is no history to forecast from. Relay it. A date after `horizonWeeks` is null, so say "beyond two years".
- New projects have no history, so stuck lists and forecasts are empty. Say that instead of reporting a healthy project.

## Rules
Never claim to have changed Jira. Propose actions for a person to take. Quote issue keys verbatim. One call per project.
