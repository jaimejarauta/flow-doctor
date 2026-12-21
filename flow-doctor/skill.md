---
name: flow-doctor
description: Diagnose Jira delivery flow with the Flow Doctor MCP tools. Use for stand-up triage, picking the next ticket for a coding agent ("what do we unblock today"), blocker root cause ("why is PAY-123 not shipping"), delivery confidence ("will we finish by date X") and duplicate checks ("is this bug a duplicate"). Read-only.
---

# Flow Doctor

Eight read-only tools. Pass a project key (`PAY`) or an issue key (`PAY-123`). Project keys are upper-cased for you (`pay` works); issue keys must be upper case. They run as the calling user, so Jira permissions apply.

## Setup
1. An admin enables the tools: Atlassian Administration, Apps, Sites, your site, Connected apps, Flow Doctor, then turn on each tool you want (`rovo:mcp` is in preview). Tools are off until then. Atlassian also requires that each user has an app consent entry under Connected apps (https://id.atlassian.com/manage-profile/apps). Without it, calls made from a client can fail. Open **Flow health** once as that user before you connect a client.
2. Add the server URL `https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f` to your MCP client's server settings (HTTP transport). In a JSON config this is usually `{"mcpServers": {"flow-doctor": {"type": "http", "url": "<that URL>"}}}`; the exact keys vary by client.
3. Connect, authorize once in the browser and select the same site you enabled the tools on, then ask "What should we unblock in PAY?".

## Which tool
| Question | Tool |
|---|---|
| What do we unblock today? | `project-health(projectKey, days?)` |
| Why is X late? | `trace-blockers(issueKey)` |
| Give me the stand-up | `standup-brief(projectKey)` |
| What is idle? | `find-stuck-issues(projectKey, days?)` |
| Is X a duplicate? | `find-similar-issues(issueKey)` |
| Where does time go? | `flow-metrics(projectKey)` |
| When will it be done? | `forecast-delivery(projectKey, remaining?)` |
| Which ticket should a coding agent take? | `next-issue-for-agent(projectKey)` |

## Stand-up: what do we unblock today
1. `project-health(projectKey="PAY")`. Read `today` first: zero to three actions, each with `assignee`, `action`, `why`, `unblocks` and `downstream`. If `today` is empty and `blockedCount` is above 0, report that: with `cycle: true` the blocked issues wait on each other in a loop and a person has to break a link. Report them in order, with the issue key and owner. Do not reorder them; they are ranked by issues freed, then downstream issues, then issue-days of link age, then confirmed idle time. `unblocks` counts every fetched issue; `downstream` only the followed chains. When several blockers are needed together, `alsoNeeded` lists the others and `needsLine` what each ticket still waits on: say that, never "all of them first". `jointFrees` lists what this action frees on top of the earlier ones (a group, or a later single blocker). When `jointFreesAfter` is present, that gain holds only once those earlier blockers are cleared too: say "once X is cleared". `unblocks` are the issues that become unblocked once that issue is cleared. `downstream` also lists issues further down the chain or with other open blockers: do not say those are freed.
2. Mention `score` only with `scoreBreakdown`: say which factor (stuck, blocked, duplicates) cost the most points. The score is rounded and the terms are approximate.
3. For one action that needs detail, call `trace-blockers(issueKey=<an issue from unblocks, or from jointFrees when unblocks is empty>)`.
4. `backlogIdleCount` and `backlogIdle` are unstarted tickets (To Do category) idle past the threshold. They are for backlog triage only: never call them stuck, and they do not lower the score.
Use `days=3` for a fast team. Leave `days` out (or `null`) for the 7-day default.

## Picking work for a coding agent
1. Before an agent starts on a project, call `next-issue-for-agent(projectKey="PAY")`. Read `state` first: `clear`, `loop`, `unchecked` or `partial`. When it is not `clear`, Flow Doctor could not read every blocker. Say that in one line and ask a person which issue to take. Never say "nothing is blocked" unless `state` is `clear`.
2. `pick` is a recommendation, not a reservation. It waits on nothing open and nobody owned it when we read it. Tell the team why in one line, using `pick.why`. Before starting, check in Jira that it is still unassigned: another agent or a person may have taken it since.
3. If the pick is an approval, a review or a decision (for example "Approve the security review"), it needs a person. Do not do it. Tell the team who should act.
4. `pick.frees` are the issues freed by clearing the pick alone. `pick.conditionalFrees` wait on the pick and on other blockers, so they are freed only once the `pick.prerequisites` are cleared too. Each prerequisite has an `assignee` (`null` means nobody owns it; `readable: false` means we could not read it): name them and say "only once X (owner) is cleared". Never present conditional frees as certain.
5. Never take an issue in `heldByPeople`. A person owns it. Tell the team it ranks higher and who owns it. Its `frees`, `conditionalFrees` and `prerequisites` follow the same rule.
6. `insteadOf` is the oldest open unowned issue, the one an agent working by age would have taken. `blocked: true` means it waits on other open issues, so work on it would stall. `blocked: null` means some of its blockers could not be read, so we cannot say. `false` means no open blocker. Mention it only to explain the choice.
7. `pick: null` means there is nothing for an agent to take: relay `message`.
8. This tool only reads and does not reserve anything. Two agents asking at the same time can get the same pick. Assign the ticket first, with another tool, and re-check ownership.

## Stand-up brief
1. `standup-brief(projectKey="PAY")`. Read `brief` aloud, in order. Each sentence is short and complete: the actions first, then what became blocked or unblocked in the last 24 hours, then the top stuck issues.
2. The brief names what it could not check (blockers of other projects past the lookup limit, a cut search). Relay those sentences. `actions` holds the same actions in full. `line` is the spoken sentence. `deliveryImpactDays` is a scenario: how many days sooner the finish date comes if that blocker is cleared and all other open work is ready. Say "scenario", not forecast, and relay `deliveryImpactCaveat` once. `null` means no scenario, for example because a search was cut. `0` means the 85% finish date does not move by a whole week in this scenario.
3. `issueDaysWaiting` is the sum of the age of the links behind a blocker, where the history is known (`issueDaysKnown` of `issueDaysTotal` issues). It is link age, not proof of blocked time. Say "the links to it have stood for about N issue-days", and "at least" when some are unknown.
4. `project-health` also returns `suggestedLinks`: open issues that mention another open issue without a link. Say "D-12 mentions D-4 but they are not linked" and ask a person to link them. Do not call them blockers.

## Why is PAY-123 late
1. `trace-blockers(issueKey="PAY-123")`. `rootBlockers` are the unresolved issues at the end of each chain, each with `assignee`, `status` and `idleDays`. Lead with the root that has an owner problem (`UNASSIGNED`) or the longest idle time.
2. `cycle: true` means a dependency loop. Name the issues in it and say a person has to break it.

## Delivery confidence
1. `flow-metrics(projectKey="PAY")`: `cycleDays` (Done issues with no completion date are skipped and counted in `excludedNoCompletion`), `flowEfficiencyPct` (an estimate from status names, not measured working time: say "about" and relay `waitingStatuses`, the statuses counted as waiting), `bottleneck`, and `aging` (past the historical median is `watch`, past p85 is `overdue`).
2. `forecast-delivery(projectKey="PAY", remaining=N)`; omit `remaining` to count all open issues. Quote `confidence.p85` as the planning date, call p50 optimistic and p95 conservative. Say: if throughput stays like the last `throughputWeeksUsed` weeks and scope stays fixed, the work is done by that date in 85% of simulated runs. Use `throughputWeeksUsed`, not 12: a capped search shortens it. Then name the bottleneck and the overdue items as the levers.

## Duplicates
1. `find-similar-issues(issueKey="PAY-456")`. Suggest linking only when `score >= 0.5`, showing both keys and summaries. Below that, say there is no strong duplicate.
2. Scores are word overlap, not meaning. Ask a person to confirm before anything is closed.
3. For a backlog sweep, take the `duplicates` from `project-health` and confirm each with this tool.

## Caveats to relay
- Lists are capped. `find-stuck-issues` and `find-similar-issues` return `total`, `returned`, `truncated`: say "showing `returned` of `total`". `project-health` uses `stuckCount`/`stuckReturned`/`stuckTruncated`, `duplicateCount`/`duplicatesTruncated`; `flow-metrics` uses `agingTotal`/`agingReturned`/`agingTruncated`.
- `partial: true` (a boolean on `project-health`, `standup-brief`, `find-stuck-issues`, `find-similar-issues`) means the search hit its page budget (up to 5 pages of 100) or the time limit (searching stops at 18 s), or blocker lookups were cut by it: counts are lower bounds. On `project-health` it is also true (with `doneTruncated: true`) when the finished-issue search was cut. On `standup-brief` it is also true when the check for blockers finished in the last 24 hours was cut. `fetched` says how many issues were read. On `flow-metrics` and `forecast-delivery`, `partial` is an object, `{done, open}`.
- `flow-metrics`: `partial.statusesUnread: true` means the site's status list could not be read, and `unclassifiedStatuses` lists statuses counted as work without being sure (also those seen only on open issues; an `aging` row with `unclassified` may be too old). Say so before quoting efficiency, cycle times or an overdue alert.
- `rankingSubset: true` means `today` and `rootBlockers` come from the `blockedTraced` of `blockedCount` blocked issues whose chains were followed to the end (chains behind the biggest blockers first). Say so.
- `traceTruncated` or `truncated` means a chain was cut; `restricted` (on `trace-blockers`) or `restrictedBlockers` (on `project-health`) lists issues the user cannot see. `unverifiedBlockedCount` is issues whose only blockers are hidden or unresolved: not counted as blocked. Say so and do not guess the missing issues.
- `idleDays` of `null` on a root blocker means the age is unknown (no status history returned): say "unknown", never a number; `estimated: true` with a number means partial history, an upper bound. The stuck lists and the score use confirmed ages only. `historyCoverage` gives `{complete, truncated, missing}`. `find-stuck-issues` lists confirmed ages in `issues` and upper-bound ones apart in `possiblyStuck` (`maxDays`): say "possibly stuck, at most N days". Only started work counts as stuck; unstarted tickets idle that long are in `backlogIdle` (`backlogIdleTotal`), for triage.
- Blockers are links of type Blocks or any type labelled "is blocked by". A custom type with another label is not seen.
- A forecast with `estimated: true` came from a cut history read. Say the dates may be too optimistic.
- A forecast has `sample` (`completed` issues, `nonzeroWeeks`, `weeks`). Quote the completed count with the dates, and when `sample.small` is true say the dates are rough. `error` on a forecast: relay its text as written. It can mean no completed issues, less than one full week of history, or an open backlog larger than the fetch (then pass `remaining`). A date after `horizonWeeks` is null, so say "beyond two years".
- New projects have no history, so stuck lists and forecasts are empty. Say that instead of reporting a healthy project.

## Rules
Never claim to have changed Jira. Propose actions for a person to take. Quote issue keys verbatim. One call per project.
