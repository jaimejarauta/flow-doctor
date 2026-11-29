---
name: flow-doctor
description: Diagnose Jira delivery flow with the Flow Doctor MCP tools. Use for daily stand-up triage ("what is stuck / what do we unblock today"), blocker root-cause ("why is PAY-123 not shipping"), sprint delivery confidence ("will we finish by date X", Monte Carlo forecast) and duplicate cleanup ("is this bug a duplicate"). Read-only.
---

# Flow Doctor skill

Six read-only tools, always called with a Jira project key (`PAY`) or issue key (`PAY-123`). They run as the calling user, so Jira permissions apply.

## Setup (30 seconds)
1. Admin: Atlassian Administration > Apps > Sites > your site > Connected apps > Flow Doctor > enable tools (`rovo:mcp` is Preview and needs admin opt-in).
2. Client: `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f` (any MCP client with HTTP transport works; use that URL).
3. Run `/mcp`, authorize in the browser once, then ask: "What is stuck in PAY?".

## Which tool?
| Question | Tool |
|---|---|
| What is idle? | `find-stuck-issues(projectKey, days?)` |
| What blocks issue X? | `trace-blockers(issueKey)` |
| Is X a duplicate? | `find-similar-issues(issueKey)` |
| One-shot overview | `project-health(projectKey, days?)` |
| Where does time go? | `flow-metrics(projectKey)` |
| When will it be done? | `forecast-delivery(projectKey, remaining?)` |

## Playbook 1: Daily stand-up triage
When: "what should we unblock today?", "stand-up for PAY".
1. `project-health(projectKey="PAY")`: lead with `score` (0-100) and counts.
2. `find-stuck-issues(projectKey="PAY", days=7)` (use 3 for a fast team): oldest first, each with a `nudge` (assign / ask / split).
3. `trace-blockers(issueKey=<top 3 stuck>)`. Report `rootBlockers` that recur across chains first: one root unblocks several issues.
Output: top 3 actions, each with owner, issue key and the nudge.
Caveats: `find-stuck-issues` returns `total`, `returned` and `truncated`: lists are capped (stuck 25, health stuck 10, similar 5), so when `truncated: true` say "showing `returned` of `total`", never present the list as complete. `partial: true` means the search hit its cap (5 pages x 100 issues): say the list is a lower bound. `traceTruncated` or `restrictedBlockers` means some blockers were unreadable or too deep: say the chain may be incomplete, never invent them.
Prompt: "Run stand-up triage for PAY: what is stuck over 5 days and what do we unblock first?"

## Playbook 2: Blocker root-cause
When: "why is PAY-123 late / not shipping?".
1. `trace-blockers(issueKey="PAY-123")`: tree of "is blocked by" links; `rootBlockers` are unresolved leaves.
2. For each root blocker, `find-stuck-issues(projectKey=<its project>, days=0)` is optional; only use it to check whether the root is itself idle.
Interpret: `cycle: true` means a dependency loop; name the issues in it and say a human must break it. `truncated: true` means depth/node/time budget reached. `restricted` lists blockers the user cannot see: say so and ask someone with access.
Prompt: "Why is PAY-123 not shipping? Show the chain and who owns the root blocker."

## Playbook 3: Sprint delivery confidence
When: "will we make the date?", "when will the N open issues be done?".
1. `flow-metrics(projectKey="PAY")`: `cycleDays` p50/p85/p95, `flowEfficiencyPct`, `bottleneck`, `aging` (open issues past historical p50 = `watch`, past p85 = `overdue`).
2. `forecast-delivery(projectKey="PAY", remaining=N)` (omit `remaining` to use all open issues). Monte Carlo: 10,000 runs over the last 12 weeks of throughput, seeded (same data, same answer).
3. Compare to the target date. Quote `confidence.p85` as the planning date; call `p50` optimistic and `p95` conservative. These are estimates that assume throughput stays like the last 12 weeks and scope stays fixed; say so. Then name the `bottleneck` and `overdue` aging items as the levers.
Caveats: `error` set (no history, or backlog bigger than fetched: pass `remaining`) means no forecast; relay it, do not guess. `capped: true` or `beyondHorizonPct > 0` means some runs did not finish within 104 weeks (that date is null). `partial` means history was truncated and fewer weeks were used. Dates are UTC.
Prompt: "Will we finish the 12 open PAY issues by Dec 20? Give 50/85/95% dates and what to fix first."

## Playbook 4: Duplicate cleanup
When: a new bug arrives, or backlog grooming.
1. `find-similar-issues(issueKey="PAY-456")`: matches from the last 90 days in the same project, scored 0-1.
2. Suggest linking only when `score >= 0.5`; show both summaries and keys side by side. Below that, say "no strong duplicate".
3. Backlog sweep: `project-health` lists top `duplicates` (`duplicateCount` is the full number); call `find-similar-issues` on each to confirm.
Caveats: `partial: true` means the 90-day window was capped. Scores are token overlap, not semantic: ask the human to confirm before they close anything.
Prompt: "Is PAY-456 a duplicate of something open?"

## Rules
Read-only: never claim to have changed Jira; propose actions for a human. Quote issue keys verbatim. Cross-project: only same-project projectKey, one call per project. If a result looks empty on a new project, say history is missing (stuck lists and forecasts need aged and resolved issues).
