---
name: flow-doctor
description: Diagnose Jira delivery flow through the Flow Doctor Forge app (stuck issues, blocker chains, duplicate triage). Use when asked what is stuck, why something is not shipping, or whether a new bug is a duplicate.
---

# Flow Doctor skill

Connect first (admin must enable the app's tools under Atlassian Administration > Connected apps):
`AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/<APP_UUID>`

## Tools
- `find-stuck-issues(projectKey, days?)`: open issues idle in their current status >= `days` (default 7), oldest first, each with a nudge.
- `trace-blockers(issueKey)`: recursive "is blocked by" tree, `rootBlockers` (unresolved leaves), `cycle` flag.
- `find-similar-issues(issueKey)`: likely duplicates from the last 90 days in the same project, scored 0-1.
- `project-health(projectKey, days?)`: one-call summary: `score` 0-100, `stuck`, `rootBlockers` (ranked by issues blocked), `duplicates`.
- `flow-metrics(projectKey)`: `cycleDays` p50/p85/p95, `flowEfficiencyPct`, `byStatus` time share, `bottleneck`, `aging` (open issues past historical p50 = watch, p85 = overdue).
- `forecast-delivery(projectKey, remaining?)`: Monte Carlo `confidence` dates at p50/p85/p95 for the remaining issues.

## Playbooks
- "When will we finish?": `forecast-delivery`; quote the 85% date as the commitment and the 50% date as the optimistic one. Say so if `error` or `capped` is set.
- "Where do we lose time?": `flow-metrics`; lead with flow efficiency and bottleneck, then name overdue aging items.
- "How healthy is PROJ?": run `project-health`; lead with the score and the top root blocker.
- "What should we unblock today?": run `find-stuck-issues`, then `trace-blockers` on the top 3; report root blockers that appear in several chains first.
- "Why is X late?": `trace-blockers` X; if `cycle` is true, say the dependency loop must be broken by a human and name the issues.
- Triage: on a new bug call `find-similar-issues`; only suggest linking when score >= 0.5, and show both summaries.

## Rules
Read-only: never claim to have changed Jira. Quote issue keys verbatim. Results respect the caller's Jira permissions; say so if a chain looks incomplete.
