# Flow Doctor

Assign an owner to the security review today. It frees 2 issues.

That is the answer Flow Doctor gives a Jira team: who to ask, and what moves next. The example is the three-ticket project in the two-minute check below, and `npm test` checks it. It is a Forge app built for AI assistants. It runs as seven read-only MCP tools (`rovo:mcp`), so it works from Rovo or compatible MCP clients. It also has a **Flow health** project page for people who do not use an agent. It runs as the signed-in user inside Atlassian, with no API tokens. The app sends nothing outside Atlassian. An MCP client you connect receives the results it asks for.

The page looks like Jira. It uses UI Kit components and Atlassian design tokens, with status in lozenges and data in plain tables.

## What you get

Ask `project-health` and the first thing back is up to three actions. Each has an owner, a reason and the issues it frees:

```
Fix FR-2 today. It frees 2 issues. Nobody owns it.
```

That is the real output for the three-ticket fixture in `flow-doctor/fixtures/first-run.json`. On a project with history the same line can also carry a delivery scenario and the age of the links, as described next. The JSON carries the facts as fields: `unblocks`, `downstream`, `issueDaysWaiting`, `deliveryImpactDays` and `deliveryImpactCaveat`. When several blockers are needed together, it also carries `jointFrees` and `needsLine`.

Two numbers come with a plain rule.

- **Issue-days of link age.** An issue "frees" when the blocker is its only open blocker. For each issue behind a blocker we count the days since its link to the blocker chain was added, as the changelog shows. This is the age of the links, not proof of time spent blocked: the blocker may have been Done for part of it. With no link event, the age is unknown and the line says so. This number breaks ties between blockers.
- **Delivery impact.** It is a scenario in whole weeks, and it assumes all other open work is ready to start. We run the same seeded forecast twice. In one run the freed issues join the work queue now. In the other they join after the blocker has been stuck about as long again as it already has. The gap is how much sooner the 85% date comes. It is often 0: with plenty of other ready work, the 85% date does not move by a whole week. A blocker in the same project is counted as finished the moment it is cleared, never as queued work. There is no estimate (`null`, with the reason) when the blocker has been stuck under a week, when its idle time is unknown, or when the open or finished-issue search was cut.

The same call returns root blockers, stuck issues, possible duplicates and a health score from 0 to 100, with the points each factor cost. It also returns `suggestedLinks`: open issues whose summary or description names another open issue with no link between them, such as "D-12 mentions D-4, but they are not linked".

`standup-brief` is the same view for a spoken stand-up. One call returns the actions, the issues that became blocked or unblocked in the last 24 hours, and the top stuck issues, as short sentences in `brief`. The **Stand-up** tab on Flow health shows the same sentences, so a team without an agent can read them at stand-up.

## How it differs

Many tools draw blocker chains, and many forecast delivery. We join the two. From the chain we pick one root blocker, name its owner, and estimate what clearing it does to the delivery date.

**Blocker map.** The **Blocker map** page, in the Jira Apps menu, draws the issues that have blocker links, up to 150, as circles (root blockers are squares): bigger shapes free more issues, loops are red, and hovering the top root lights up what it frees. It is bundled locally with no CDN and no external calls, and it has a table view; rebuild it with `npm run build` in `flow-doctor/`.

| Tool | Answers |
|---|---|
| `project-health(projectKey, days?)` | What do we unblock today, and how healthy is the flow |
| `trace-blockers(issueKey)` | Why is this issue late: its "is blocked by" tree, root blockers with owner and idle days, loops |
| `find-stuck-issues(projectKey, days?)` | Started issues that have not changed status for N days, oldest first; unstarted backlog that old is listed apart |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0 to 1 |
| `flow-metrics(projectKey)` | Cycle time, estimated flow efficiency, time per status, aging work in progress |
| `forecast-delivery(projectKey, remaining?)` | Delivery dates reached in 50, 85 and 95% of simulated runs |
| `standup-brief(projectKey)` | Actions, what changed in the last 24 hours, top stuck issues, as sentences to read aloud |

## Install and first run (judges)

Use the install link in the Devpost entry. You need a Jira Cloud site where you can install apps. The link is a Forge production sharing link, so you build and deploy nothing.

1. Install the app on the site.
2. Open a project and choose **Flow health** in the project tabs. In new Jira navigation, click **+** at the end of the tabs, then **Flow health**.
3. Optional: use the tools from an agent. The panel needs none of this, and `rovo:mcp` is in preview. Follow the steps below.

Agent setup:

1. A site admin opens Atlassian Administration, then **Apps**, **Sites**, your site, **Connected apps**, **Flow Doctor**, and turns on each tool. They are off until then.
2. Each user opens **Flow health** once. Atlassian needs an app consent entry for the user (see https://id.atlassian.com/manage-profile/apps). Without it, calls from a client can fail.
3. Custom agents in Rovo Studio can now use the tools. For an external MCP client, run `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`.
4. Run `/mcp` and authorize in the browser. Pick the same site you enabled the tools on.
5. Ask: "Give me a health check of <KEY> and tell me what to unblock first."

### Two-minute check on a new project

Create a project (any key; we write `KEY`) and three issues. Link them with Jira's standard link type, on the issue that waits: **Link issue**, "is blocked by".

| Issue | Summary | Link |
|---|---|---|
| KEY-1 | Ship the checkout redesign | is blocked by KEY-2 |
| KEY-2 | Approve the security review | none |
| KEY-3 | Write the data migration plan | is blocked by KEY-2 |

Leave the assignee empty. Open **Flow health** with the default threshold of 7 days. You should see:

- One action, headed "Clear KEY-2 first", with the line "Nobody owns it." Clearing it frees KEY-1 and KEY-3. If Jira auto-assigns issues, the line names the assignee instead ("<name> owns it.").
- KEY-2 as the root blocker, freeing KEY-1 and KEY-3.
- A score of 80 out of 100: 100, minus 20 for blocked work. Nothing is stuck yet because the issues are new.
- "No usable cycle-time sample yet" on the Flow and forecast tab. That is correct for a new project.
- On the Stand-up tab, the first line "Fix KEY-2 today. It frees 2 issues. Nobody owns it." (or the assignee's name).

The `project-health` tool on the same project returns the same action in `today`. `flow-doctor/fixtures/first-run.json` holds this fixture, and `npm test` checks the expected values.

### What the empty states mean

| You see | It means |
|---|---|
| Nothing to unblock | No open issue is blocked or idle past the threshold, and none waits on a hidden blocker. |
| Blockers we could not check | Some issues wait on blockers that permissions hide, or that could not be looked up in time. No action is named for them, and they are not counted as blocked. |
| No single blocker to clear | Issues are blocked but no root blocker was found. They wait on each other in a loop (break one link), or their blockers are hidden or were not reached. |
| Status history is complete for N, cut short for N and missing for N | Only complete history counts toward stuck. Truncated history gives an upper-bound age. Missing history gives none. All three still count as open. |
| No usable cycle-time sample yet | No finished issue has a history that shows work starting. The forecast needs only completion dates, so it can still appear. |
| Forecast error text | Shown as returned: no completed issues, under one full week of history, or an open backlog too large to fetch. |

A new project has no history beyond creation, so stuck counts and forecasts stay thin until issues age and get resolved. Set the threshold to 0 days to list every started issue whose age is known. [docs/demo-data.md](docs/demo-data.md) explains how we built history for the demo site.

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
- Waiting time follows one rule. A status counts as waiting if its name looks like blocked, waiting, hold, pending, review or queue (also the common Spanish words), or if it is a backlog status such as Backlog, To Do, Por hacer, Pendiente, Open or Triage. When an issue is sitting in a status now, Jira tells us that status's category, and the category wins over the name. Jira's status list is read for the whole site and matched by status id, so a status no issue sits in today, and two statuses with one name, are classified correctly. If that list cannot be read, or a status has no category and no familiar name, it counts as work, and the report lists it in `unclassifiedStatuses` and the Flow tab says so. The statuses counted as waiting are listed in `waitingStatuses` and under the status table on the Flow and forecast tab. There is no per-site setting, so flow efficiency is an estimate from status names, not measured working time: a review status counts as waiting even while someone reviews, and a custom approval step counts as work.
- The forecast resamples weekly throughput and returns the weeks it used (`throughputWeeksUsed`, at most 12). The window starts at the oldest created issue it fetched, so a young project gets no empty weeks. Dates hold only if throughput stays like that sample and scope is fixed. A run that does not finish within two years has a null date.

## Size of the answer

On our 74-issue NOVA test project, the project-health answer is about 8 KB, while the issue and history data it is worked out from is about 53 KB, so the assistant reads the answer, not the raw data. Run `npm run bench` in `flow-doctor` to check; it is offline and counts only the fields Flow Doctor asks Jira for, so a plain Jira client would read more.

## Limits

- Read-only. One scope: `read:jira-work`. We built no write action because we could not verify how `rovo:mcp` confirms writes.
- Each search reads at most 5 pages of 100 issues, and finished work from the last 84 days. A capped search is flagged `partial`.
- The delivery impact is an estimate from one simple model (see above). The 24-hour changes come from link edits in changelogs, from blockers finished in that time, and from blockers reopened in it. A blocker's state at the start of the window is read from the status it left in its first status change in the window, placed by status id and the category in the site's status list, else by a familiar name or a cleared Resolution. A status we cannot place makes the change unconfirmed. Each issue is reported once per brief: its blockers at the start are compared with its blockers now, and every change to it is named in that one line. A blocker that cannot be read is never counted as open or done; changes that depend on it are listed as unconfirmed. For blockers in other projects, up to 10 that are linked now, or whose link changed in the window, are looked up one by one; the brief says when the check was incomplete. A move into a Blocked status is not detected. `suggestedLinks` reads only the fetched open issues and their descriptions. It misses keys of issues outside that set.
- When the search for finished issues is cut, the forecast carries `estimated: true` and the small-sample warning. It then uses only the most recent weeks and can look too optimistic.
- Capped lists return `total`, `returned` and `truncated`, and the panel shows "N of M".
- `project-health` follows the chains of up to 10 blocked issues with its request budget, starting behind the blockers that free the most. Chains already fetched cost nothing. When some chain is not followed to the end, `rankingSubset` is true and the panel says so.
- Blockers are links of type Blocks, or any type whose inward label reads "is blocked by". Changelog lines are read in English, in the inward label the issue's own links carry, and, for the stand-up, in the inward label of every block link type on the site, so a renamed label works even after the last link is removed. Other custom types, such as "depends on", are not detected.
- Only started work counts as stuck. Unstarted tickets (To Do category) idle past the threshold are listed apart as `backlogIdle`, for triage, and do not lower the score or become actions.
- Ages come in three kinds. Complete history gives a confirmed age, used for the stuck list and the score. An empty history counts from creation. Truncated history gives only an upper bound, listed apart as `possiblyStuck` with `maxDays`. Missing history gives no age (`null`). The last two are left out of cycle statistics and still count as open. `historyCoverage` shows the split.
- A blocker is read from the fetched issue first, then from the status in the link. Unknown blockers are looked up, at most 30, five at a time. A blocker the user cannot see, or that was not looked up, is reported as unverified. It is not counted as blocking, and its dependent is never offered as an issue with no open blocker.
- Searching and lookups stop after 18 seconds (a single `trace-blockers` call after 15), and the result comes back with `partial: true`. Jira cuts a call off at 25 seconds.
- A reopened issue's cycle time leaves out the time it sat Done. Done statuses are recognised by their Jira category, matched by status id through the site's status list. If that list cannot be read, they are matched by name (Done, Closed, Resolved, Completed, Released, Cancelled, Won't do, Rejected) plus the issue's own Done status. An issue created straight in Done has no work start and is excluded.
- Duplicate detection compares words, not meaning. A person confirms.
- `rovo:mcp` is in preview. Each site needs an admin to turn the tools on.

## Contributor setup (your own copy)

Judges do not need this. It builds your own copy of the app under your Atlassian account.

Tested with Forge CLI 16.0.0 (`npm i -g @forge/cli@16.0.0`) on Node 24, the latest release on npm (`npm view @forge/cli version`).

`forge lint` passes ("No issues found") but does not check the manifest against the schema. The schema bundled with the CLI (`@forge/manifest` 13.9.1) does not know `app.rovo`, so a schema check fails until a CLI release catches up. The `next` and `experimental` releases do not know it either. Check it yourself:

```
cd flow-doctor && node scripts/check-manifest.mjs
/app has an unknown property: rovo
manifest does not validate against this CLI schema
```

This is expected, not a bug in your copy. Keep the `app.rovo` block. Atlassian requires it for `rovo:mcp` apps from 2027-01-05, and `npm test` checks its length limits. Watch Atlassian's Forge changelog for the CLI release that adds it to the schema.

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

Your copy has its own app id, so its MCP endpoint is `https://mcp.atlassian.com/forge/<your app id>`, not the one above. The id is the part of `app.id` after `app/`. An admin must still turn the tools on: Atlassian Administration, then **Apps**, **Sites**, your site, **Connected apps**, **Flow Doctor**.

Two scripts build demo data. `flow-doctor/scripts/seed-demo.mjs` creates issues and links from `fixtures/demo-issues.json`. It needs `JIRA_SITE`, `JIRA_EMAIL` and `JIRA_API_TOKEN`, and `--dry-run` prints the calls offline. `age-demo.mjs` moves a few issues one status per day, so the demo project builds real history. It needs `JIRA_SITE` (there is no default) and reads the token from the macOS keychain item `jira-api-token`. Its `--dry-run` is not offline: it still reads the keychain and Jira, and only skips the status changes.

## Privacy and licence

Flow Doctor reads Jira data inside Forge and stores none of it. An MCP client you connect receives the results you ask for: see [PRIVACY.md](PRIVACY.md). MIT licence.
