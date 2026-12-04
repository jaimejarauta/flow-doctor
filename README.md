# Flow Doctor

A Forge app for Jira that answers "what should we unblock today?" It runs as six read-only MCP tools (`rovo:mcp`) for Rovo and any MCP client, and as a project page for people who don't use an agent.

The panel is built to look like Jira: UI Kit components and Atlassian design tokens, with status shown in lozenges and data in plain tables.

## What you get

Ask `project-health` and the first thing back is up to three actions (fewer when little is blocked), each with an owner, a reason and the issues it frees:

```
1. Ask Ana to clear D-6  (Approve security review for Kafka)
   Clearing it frees D-5; D-4 stays blocked further down. To Do for 19d.
2. Ask Ana to clear D-13 (Cache dashboard queries)
   Clearing it frees D-12. To Do for 19d.
```
Illustrative: this is the shape of the output, on the seed issues in `flow-doctor/fixtures/demo-issues.json` with made-up owners and ages. "Frees" means issues whose only open blocker is that issue. `downstream` in the JSON also lists issues further down the chain or with other open blockers.

The same call returns root blockers ranked by issues freed, stuck issues, duplicate suspects, and a 0-100 score with a breakdown of each deduction.

| Tool | Answers |
|---|---|
| `project-health(projectKey, days?)` | What do we unblock today, and how healthy is the flow |
| `trace-blockers(issueKey)` | Why is this issue late: the "is blocked by" tree, root blockers with owner and idle days, cycle flag |
| `find-stuck-issues(projectKey, days?)` | Open issues idle in their status for N days or more, oldest first |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0 to 1 |
| `flow-metrics(projectKey)` | Cycle-time percentiles, flow efficiency, time per status, aging work in progress |
| `forecast-delivery(projectKey, remaining?)` | Monte Carlo dates at 50, 85 and 95% confidence |

## Install and first run (judges)

Use the install link in the Devpost entry. You need a Jira Cloud site where you can install apps; the link is a Forge production sharing link, so nothing is built or deployed on your side.

1. Install the app on the site.
2. Open a project and choose **Flow health** in the project tabs (in new Jira navigation: click **+** at the end of the tabs, then **Flow health**).
3. Agents (the panel needs none of this; `rovo:mcp` is in preview). A site admin opens Atlassian Administration, then **Apps**, **Sites**, your site, **Connected apps**, **Flow Doctor**, and turn on each tool you want (they are off until an admin does). Custom agents in Rovo Studio and compatible external MCP clients can then use them. For an external client, with the install link's endpoint:

```
AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f
```

Run `/mcp`, authorize in the browser (select the same site you enabled the tools on), and ask: "Give me a health check of <KEY> and tell me what to unblock first."

### Two-minute check on a new project

Create a project (any key; we write `KEY`) and three issues, then link them with Jira's standard link type, on the issue that waits: **Link issue**, "is blocked by".

| Issue | Summary | Link |
|---|---|---|
| KEY-1 | Ship the checkout redesign | is blocked by KEY-2 |
| KEY-2 | Approve the security review | none |
| KEY-3 | Write the data migration plan | is blocked by KEY-2 |

Leave the assignee empty. Open **Flow health** with the default threshold (7 days). Expected:

- Unblock today, first and only action: "Assign an owner to KEY-2", clearing it frees KEY-1 and KEY-3. If Jira auto-assigns issues, the action reads "Ask <name> to clear KEY-2" instead.
- Root blockers: KEY-2, frees KEY-1, KEY-3.
- Score 80 / 100: 100 - 0 (stuck) - 20 (blocked) - 0 (duplicates). Nothing is stuck yet because the issues are new.
- Flow and forecast tab: "No usable cycle-time sample yet". That is correct for a new project.

The MCP call `project-health` on the same project returns the same action in `today`. `flow-doctor/fixtures/first-run.json` holds this fixture and `npm test` checks the expected values.

### Empty states

| You see | It means |
|---|---|
| Nothing to unblock | No open issue is blocked, and none is idle past the threshold. Never shown when some issues wait on hidden blockers. |
| Blocked by issues you can't see | Issues wait on blockers hidden by permissions or that could not be looked up in time. No action is named for them, and they are not counted as blocked. |
| No single blocker to clear | Issues are blocked but no root was found: they wait on each other in a loop (break a link), or their blockers are hidden by permissions or cut at the trace limit. |
| History: N complete, N truncated, N missing | Only complete history counts toward stuck. Truncated history gives an upper-bound age, missing history gives none. Both still count as open. |
| No usable cycle-time sample yet | No finished issue whose history shows work starting. The forecast needs only completion dates, so it can still appear. |
| Forecast error text | Quoted as is: no completed issues, under one full week of history, or an open backlog larger than the fetch. |

A new project has no status history beyond creation, so stuck counts and forecasts stay thin until issues age and get resolved. Set the threshold to 0 days to list every issue whose age is known. [docs/demo-data.md](docs/demo-data.md) explains how we built history for the demo site.

## How it works

- `src/core.js` is pure logic with no Forge imports: changelog age, a cycle-safe depth-limited walk over "is blocked by" links, Jaccard similarity, the score. It is tested offline.
- `src/flow.js` rebuilds each issue's status timeline from its changelog: cycle time, flow efficiency, aging, and a seeded Monte Carlo forecast.
- `src/service.js` is the Jira REST glue. Every call runs as the invoking user, so Jira permissions apply. Keys are validated before they reach JQL.
- `skill.md` teaches third-party agents which tool to call and how to report caveats.

The tools compute the blocker graph and the ranking inside the function instead of handing raw issues to the model. A root blocker is an unresolved issue with nothing open behind it. We rank roots by issues freed (open issues whose only remaining blocker is that root, counted over every fetched issue), then by downstream issues traced, then by idle time, and attach the owner, so the answer to "what first?" is one name and one issue key.

The score is `100 - 50*stuck - 30*blocked - 20*duplicates`, rounded, where each factor is the share of open issues affected. Issues with unknown age count as open and are never scored as stuck. It is a heuristic, and `scoreBreakdown` shows what cost the points, to one decimal.

Flow metrics details:
- Work starts at the first non-backlog status. Issues with an unknown start (still in backlog, truncated history) are left out of cycle stats and the excluded count is reported.
- "Done" means status category, so issues without a Resolution count.
- Done issues with no completion timestamp are left out of the cycle statistics (`excludedNoCompletion`).
- Waiting time is one rule: statuses named like blocked, waiting, hold, pending, review or queue, plus backlog statuses (Backlog, To Do, Por hacer, Open, Icebox, New, Triage, Selected for Development, Ready for development). Time back in a backlog status after work started counts as waiting, never as active. This is a name heuristic with no per-site setting.
- The forecast resamples weekly throughput for up to 104 weeks and returns the weeks it used (`throughputWeeksUsed`, up to 12). The window starts at the oldest created issue it fetched, so a young project is not given phantom zero-throughput weeks. The dates are conditional: they hold if throughput stays like that sample and scope is fixed. Runs that don't finish within the horizon are reported as "beyond horizon" with a null date. It refuses to forecast with no completed issues.

## Limits

- Read-only. One scope: `read:jira-work`. A write action (assign, link duplicates) is not built, because confirmation semantics for `rovo:mcp` write tools are unverified.
- Each search reads at most 5 pages of 100 issues, and finished work from the last 84 days. Beyond that results are flagged `partial`. Capped lists return `total`, `returned` and `truncated`, and the panel shows "N of M".
- `project-health` traces the first 10 blocked issues (least recently updated first). With more, `rankingSubset` is true and the panel says which subset the actions come from.
- Blockers are links of type Blocks, or any type whose inward label reads "is blocked by". A custom link type with another label (for example "depends on") is not detected.
- Ages come in three kinds. Complete history (an empty one counts from creation) gives a confirmed age, used for the stuck list and the score. Truncated history gives only an upper bound: `find-stuck-issues` lists those apart as `possiblyStuck` (`maxDays`). Missing history gives no age (`null`). Truncated and missing issues are excluded from cycle-time statistics and still count as open in the score. `historyCoverage` shows the split.
- Blocker state uses one source order everywhere: the fetched issue first, then the status embedded in the link. Unknown blockers are looked up (at most 30, five at a time) and counts are recomputed after tracing. A blocker the user cannot see, or that was not looked up, is reported as unverified: it is not counted as blocking, and its dependent is never offered as a "no open blocker" action.
- Every call has one 20 s budget from its start (the Jira UI cuts a call off at 25 s) covering the search, the lookups and the trace. When it runs out the result is returned with `partial: true`.
- Cycle time of a reopened issue excludes the time it sat Done. Terminal statuses are matched by name (Done, Closed, Resolved, Completed, Released, Cancelled, Won't do, Rejected) plus the issue's own Done status; a custom name for a reopened issue's earlier Done spell is not recognised. A ticket created straight in Done has no work start and is excluded.
- Duplicate detection is word overlap, not semantic. A human confirms.
- Waiting-status detection is by name. Rename your statuses oddly and flow efficiency shifts.
- `rovo:mcp` is preview. Tools need admin opt-in on each site.

## Contributor setup (your own copy)

Judges do not need this. It builds an independent copy of the app under your Atlassian account.

Tested with Forge CLI 16.0.0 (`npm i -g @forge/cli@16.0.0`) on Node 24, the latest release on npm (`npm view @forge/cli version`).

`forge lint` passes ("No issues found") but does not check the manifest against the schema. The schema bundled with the CLI (`@forge/manifest` 13.9.1) does not know `app.rovo`, so a schema check fails until a CLI release catches up. The `next` and `experimental` releases do not know it either. Check it yourself:

```
node scripts/check-manifest.mjs
/app has an unknown property: rovo
manifest does not validate against this CLI schema
```

That is expected, not a bug in your copy. Keep the `app.rovo` block: Atlassian requires it for `rovo:mcp` apps from 2027-01-05, and the metadata limits are tested in `npm test`. Check Atlassian's Forge changelog for the CLI release that adds it.

```
cd flow-doctor
npm ci
npm test                       # offline
forge login
forge register                 # new app id: rewrites app.id in manifest.yml
forge lint
forge deploy -e production     # or -e development
forge install -e production --site yoursite.atlassian.net --product jira
```

Your copy has a different app id, so its MCP endpoint is `https://mcp.atlassian.com/forge/<your app id>`, not the one above. The id is the part of `app.id` after `app/`. An admin still has to enable the tools: Atlassian Administration, then **Apps**, **Sites**, your site, **Connected apps**, **Flow Doctor**, and turn on each tool you want (they are off until an admin does).

`flow-doctor/scripts/seed-demo.mjs` creates demo issues and links from `fixtures/demo-issues.json` (it needs `JIRA_SITE`, `JIRA_EMAIL`, `JIRA_API_TOKEN`; `--dry-run` prints the calls offline). `age-demo.mjs` moves a few issues one status per day so the demo project builds real history. It needs `JIRA_SITE` (no default), reads the token from the macOS keychain item `jira-api-token`, and its `--dry-run` is authenticated: it still reads the keychain and Jira, and only skips the transitions.

## Privacy and licence

Flow Doctor processes Jira data in Forge and stores none of it. Connected MCP clients receive the results you request: [PRIVACY.md](PRIVACY.md). MIT licence.
