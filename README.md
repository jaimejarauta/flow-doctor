# Flow Doctor

Fix D-6 today. It frees 2 issues, Ana owns it, and clearing it brings the delivery date about a week closer.

That is the kind of answer Flow Doctor gives a Jira team. It is a Forge app, built for AI assistants. It runs as seven read-only MCP tools (`rovo:mcp`), so it works from Rovo or any MCP client. It also has a **Flow health** project page for people who do not use an agent. It runs as the signed-in user inside Atlassian, with no API tokens, and no data leaves Atlassian.

The page looks like Jira. It uses UI Kit components and Atlassian design tokens, with status in lozenges and data in plain tables.

## What you get

Terms used below. An issue is a Jira ticket. A root blocker is an open issue that others wait on and that waits on nothing open itself. A root blocker frees an issue when that issue has no other open blocker.

Ask `project-health` and the first thing back is up to three actions. Each has an owner, a reason and the issues it frees:

```
1. Fix D-6 today. It frees 2 issues. Ana owns it. Clearing it brings the delivery date
   about 1 week closer (estimate). It has held up work for about 60 issue-days.
2. Fix D-13 today. It frees 1 issue. Nobody owns it. It has held up work for about 19 issue-days.
```

This output is illustrative: made-up owners and ages. The JSON carries the same facts as fields: `unblocks`, `downstream`, `issueDaysWaiting`, `deliveryImpactDays` and `deliveryImpactCaveat`.

Two numbers need a plain explanation.

- **Issue-days waiting** is the sum, over the issues behind a blocker, of the days each has waited. We read it from the changelog where we can. It breaks ties between blockers.
- **Delivery impact** is an estimate. We run the same seeded forecast twice. In one run the freed issues join the work queue now. In the other they join after the blocker has been stuck about as long again as it already has. The gap is the number of days sooner the 85% date comes. It is often 0, because a team with plenty of other work loses nothing while it waits. It needs finished issues from the last 12 weeks and a confirmed idle time. Without them it is `null`.

The same call returns root blockers, stuck issues, possible duplicates and a health score from 0 to 100, with the points each factor cost. It also returns `suggestedLinks`: open issues whose summary or description names another open issue with no link between them, such as "D-12 mentions D-4, but they are not linked".

`standup-brief` is the same view for a spoken stand-up. One call returns the actions, the issues that became blocked or unblocked in the last 24 hours, and the top stuck issues, as short sentences in `brief`.

## How it differs

Blocker apps show chains but give no action and no date. Flow apps forecast but ignore blockers. Rovo lists tickets in a Blocked status but does not find the root. Flow Doctor joins the three: it finds the root blocker, names the owner, and estimates what clearing it does to the delivery date.

**Blocker map.** The **Blocker map** page (Apps menu in Jira) draws the whole blocker web at a glance. Each circle is an issue. Bigger circles free more issues. Purple is a root blocker, orange is blocked, grey is hidden or unchecked, green is done, and loops are red. The top action's root pulses. Hover it and the issues it frees light up. Click any issue to open it. A table view and a text summary sit under the picture. The page is Custom UI, bundled locally with no CDN and no external calls. It shows at most 150 issues and says "Showing N of M" when it cuts. Forge allows one project page per app, so the map lives in the Apps menu and has its own project picker. To rebuild the bundle, run `npm run build` in `flow-doctor/`; the output in `static/map/dist` is committed.

| Tool | Answers |
|---|---|
| `project-health(projectKey, days?)` | What do we unblock today, and how healthy is the flow |
| `trace-blockers(issueKey)` | Why is this issue late: its "is blocked by" tree, root blockers with owner and idle days, loops |
| `find-stuck-issues(projectKey, days?)` | Open issues that have not changed status for N days, oldest first |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0 to 1 |
| `flow-metrics(projectKey)` | Cycle time, flow efficiency, time per status, aging work in progress |
| `forecast-delivery(projectKey, remaining?)` | Delivery dates reached in 50, 85 and 95% of simulated runs |
| `standup-brief(projectKey)` | Actions, what changed in the last 24 hours, top stuck issues, as sentences to read aloud |

## Install and first run (judges)

Use the install link in the Devpost entry. You need a Jira Cloud site where you can install apps. The link is a Forge production sharing link, so you build and deploy nothing.

1. Install the app on the site.
2. Open a project and choose **Flow health** in the project tabs. In new Jira navigation, click **+** at the end of the tabs, then **Flow health**.
3. To use the tools from an agent, a site admin opens Atlassian Administration, then **Apps**, **Sites**, your site, **Connected apps**, **Flow Doctor**, and turns on each tool. The tools are off until then. Atlassian also requires that each user has an app consent entry under Connected apps (https://id.atlassian.com/manage-profile/apps). Without it, calls made from a client can fail. Open **Flow health** once as that user before you connect a client. The panel needs none of this. `rovo:mcp` is in preview.

Custom agents in Rovo Studio and compatible external MCP clients can then use the tools. For an external client, run this with the install link's endpoint:

```
AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f
```

Then run `/mcp` and authorize in the browser. Select the same site you enabled the tools on. Ask: "Give me a health check of <KEY> and tell me what to unblock first."

### Two-minute check on a new project

Create a project (any key; we write `KEY`) and three issues. Link them with Jira's standard link type, on the issue that waits: **Link issue**, "is blocked by".

| Issue | Summary | Link |
|---|---|---|
| KEY-1 | Ship the checkout redesign | is blocked by KEY-2 |
| KEY-2 | Approve the security review | none |
| KEY-3 | Write the data migration plan | is blocked by KEY-2 |

Leave the assignee empty. Open **Flow health** with the default threshold of 7 days. You should see:

- One action under Unblock today: "Assign an owner to KEY-2". Clearing it frees KEY-1 and KEY-3. If Jira auto-assigns issues, the action reads "Ask <name> to clear KEY-2" instead.
- KEY-2 as the root blocker, freeing KEY-1 and KEY-3.
- A score of 80 out of 100: 100, minus 20 for blocked work. Nothing is stuck yet because the issues are new.
- "No usable cycle-time sample yet" on the Flow and forecast tab. That is correct for a new project.

The `project-health` tool on the same project returns the same action in `today`. `flow-doctor/fixtures/first-run.json` holds this fixture, and `npm test` checks the expected values.

### What the empty states mean

| You see | It means |
|---|---|
| Nothing to unblock | No open issue is blocked or idle past the threshold, and none waits on a hidden blocker. |
| Blocked by issues you can't see | Some issues wait on blockers that permissions hide, or that could not be looked up in time. No action is named for them, and they are not counted as blocked. |
| No single blocker to clear | Issues are blocked but no root blocker was found. They wait on each other in a loop (break one link), or their blockers are hidden or were not reached. |
| History: N complete, N truncated, N missing | Only complete history counts toward stuck. Truncated history gives an upper-bound age. Missing history gives none. All three still count as open. |
| No usable cycle-time sample yet | No finished issue has a history that shows work starting. The forecast needs only completion dates, so it can still appear. |
| Forecast error text | Shown as returned: no completed issues, under one full week of history, or an open backlog too large to fetch. |

A new project has no history beyond creation, so stuck counts and forecasts stay thin until issues age and get resolved. Set the threshold to 0 days to list every issue whose age is known. [docs/demo-data.md](docs/demo-data.md) explains how we built history for the demo site.

## How it works

- `src/core.js` is pure logic with no Forge imports: issue age from the changelog, a cycle-safe walk over "is blocked by" links, word-overlap similarity and the score. It is tested offline.
- `src/flow.js` rebuilds each issue's status timeline from its changelog. From that it computes cycle time, flow efficiency, aging and a seeded Monte Carlo forecast.
- `src/service.js` is the Jira REST glue. Every call runs as the signed-in user, so Jira permissions apply. Keys are validated before they reach JQL.
- `skill.md` tells other agents which tool to call and what to say about missing data.

The tools compute the blocker graph and the ranking inside the function. The model gets a short answer, not raw issues. Root blockers are ranked by issues freed (counted over every fetched issue), then by issues further down the chain, then by idle time. The top one carries its owner, so "what first?" has one name and one issue key as the answer.

The score is `100 - 50*stuck - 30*blocked - 20*duplicates`, rounded. Each factor is the share of open issues affected. Issues with unknown age count as open and are never scored as stuck. The score is a heuristic, and `scoreBreakdown` shows what cost the points.

How flow metrics are computed:
- Work starts at the first status that is not backlog. Issues with no known start are left out of cycle stats, and the excluded count is reported.
- "Done" means the Done status category, so issues without a Resolution count.
- Done issues with no completion time are left out (`excludedNoCompletion`).
- Waiting time follows one rule. A status counts as waiting if its name looks like blocked, waiting, hold, pending, review or queue, or if it is a backlog status such as Backlog, To Do, Por hacer, Open or Triage. Time spent back in a backlog status after work started is waiting, not active. The rule matches names and has no per-site setting.
- The forecast resamples weekly throughput and returns the weeks it used (`throughputWeeksUsed`, at most 12). The window starts at the oldest created issue it fetched, so a young project gets no empty weeks. Dates hold only if throughput stays like that sample and scope is fixed. A run that does not finish within two years has a null date.

## Limits

- Read-only. One scope: `read:jira-work`. We built no write action because we could not verify how `rovo:mcp` confirms writes.
- Each search reads at most 5 pages of 100 issues, and finished work from the last 84 days. A capped search is flagged `partial`.
- The delivery impact is an estimate from one simple model (see above). The 24-hour changes come from link edits in changelogs and from blockers finished in that time. A move into a Blocked status is not detected. `suggestedLinks` reads only the fetched open issues and their descriptions. It misses keys of issues outside that set.
- When the search for finished issues is cut, the forecast carries `estimated: true` and the small-sample warning. It then uses only the most recent weeks and can look too optimistic.
- Capped lists return `total`, `returned` and `truncated`, and the panel shows "N of M".
- `project-health` traces the first 10 blocked issues, least recently updated first. With more, `rankingSubset` is true and the panel says so.
- Blockers are links of type Blocks, or any type whose inward label reads "is blocked by". Other custom types, such as "depends on", are not detected.
- Ages come in three kinds. Complete history gives a confirmed age, used for the stuck list and the score. An empty history counts from creation. Truncated history gives only an upper bound, listed apart as `possiblyStuck` with `maxDays`. Missing history gives no age (`null`). The last two are left out of cycle statistics and still count as open. `historyCoverage` shows the split.
- A blocker is read from the fetched issue first, then from the status in the link. Unknown blockers are looked up, at most 30, five at a time. A blocker the user cannot see, or that was not looked up, is reported as unverified. It is not counted as blocking, and its dependent is never offered as an issue with no open blocker.
- Each call has one 20-second budget, covering search, lookups and tracing. Jira cuts a call off at 25 seconds. When the budget runs out, the result comes back with `partial: true`.
- A reopened issue's cycle time leaves out the time it sat Done. Done statuses are matched by name (Done, Closed, Resolved, Completed, Released, Cancelled, Won't do, Rejected) plus the issue's own Done status. A custom name for an earlier Done spell is not recognised. An issue created straight in Done has no work start and is excluded.
- Duplicate detection compares words, not meaning. A person confirms.
- `rovo:mcp` is in preview. Each site needs an admin to turn the tools on.

## Contributor setup (your own copy)

Judges do not need this. It builds your own copy of the app under your Atlassian account.

Tested with Forge CLI 16.0.0 (`npm i -g @forge/cli@16.0.0`) on Node 24, the latest release on npm (`npm view @forge/cli version`).

`forge lint` passes ("No issues found") but does not check the manifest against the schema. The schema bundled with the CLI (`@forge/manifest` 13.9.1) does not know `app.rovo`, so a schema check fails until a CLI release catches up. The `next` and `experimental` releases do not know it either. Check it yourself:

```
node scripts/check-manifest.mjs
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
