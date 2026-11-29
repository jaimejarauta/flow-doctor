# Flow Doctor
"Stand-up in one prompt." A Forge app that exposes Jira delivery-flow analysis as six MCP tools (`rovo:mcp`) plus a Jira project page, so any MCP-capable agent, Rovo agents and humans all get the same answers.

| Tool | Answers |
|---|---|
| `find-stuck-issues(projectKey, days?)` | Which open issues sat in their current status >= N days (from the changelog), oldest first, with a nudge |
| `trace-blockers(issueKey)` | Full "is blocked by" tree, unresolved root blockers, dependency-cycle flag |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0-1 |
| `project-health(projectKey, days?)` | Flow score 0-100, stuck list, root blockers ranked by issues blocked, duplicate suspects |
| `flow-metrics(projectKey)` | Cycle-time p50/p70/p85/p95 and flow efficiency rebuilt from resolved issues' changelogs, time share per status (bottleneck), aging-WIP alerts (open issues older than historical p50 = watch, p85 = overdue) |
| `forecast-delivery(projectKey, remaining?)` | Monte Carlo (10,000 bootstrap runs over 12 weeks of throughput, seeded so results are reproducible): dates at 50/85/95% confidence for the remaining issues |

The Jira project page **Flow health** (UI Kit) renders health (stuck, root blockers, duplicates), flow metrics (cycle time, flow efficiency, bottleneck, aging WIP) and the Monte Carlo forecast, each with its own loading/error state, plus an onboarding card for empty projects with the MCP connection command.

## Design
- `src/core.js`: pure logic (changelog age, cycle-safe/depth-limited graph walk, Jaccard similarity, health score). No Forge imports, unit-tested offline.
- `src/service.js`: Jira REST glue, runs `asUser` (caller's permissions apply), project/issue keys validated before entering JQL.
- Read-only: single scope `read:jira-work`. `app.rovo` metadata included (required for `rovo:mcp` from 2027-01-05).
- `skill.md`: drop-in skill for third-party agents (playbooks: what to unblock today, why X is late, triage).

## Analytics depth (`src/flow.js`)
- Status timelines are reconstructed from changelog history, ignoring transitions after completion. Work start = entry into the first non-backlog status (born in one = creation). Issues with unknown start (still in backlog, direct To Do to Done, truncated changelog) are excluded from cycle stats and aging WIP; the excluded count is reported.
- "Done" = status category, so issues without a Resolution count; completion date = Resolution date, else status-category change date.
- Every search follows `nextPageToken` up to 5 pages x 100 issues; capped results are flagged `partial`, the forecast then uses only the span of history actually read, and the default backlog size is withheld (pass `remaining`).
- Blocker traversal shares one issue cache with the health search, has a node/time budget, prints repeated nodes once, and reports 403/404 blockers as `restricted` instead of failing.
- The bottleneck is the status with the most time, including waiting statuses such as Blocked or In Review. Waiting statuses (names matching blocked/wait/hold/backlog/to do/pending/review/queue) count against flow efficiency (documented heuristic).
- Forecast resamples weekly throughput with replacement until the backlog is exhausted (104-week horizon; trials that do not finish are reported as "beyond horizon" with null dates, never as fake dates; dates are UTC); it refuses to forecast with zero history.
- List caps are explicit: `find-stuck-issues` returns `total` (all stuck issues found), `returned` and `truncated` (list cut at 25); `project-health` has `stuckCount`/`stuckTruncated` (list of 10) and `duplicateCount`/`duplicatesTruncated`; `find-similar-issues` has `total`/`returned`/`truncated` (5 shown). Clients must say "showing N of M" when `truncated` is true.
- Runtime limits: per search at most 5 pages of 100 issues (84-day done window; larger projects are flagged `partial`); the simulation is ~10 ms CPU, far under Forge's function timeout (check the current limit in the Forge docs before raising trials/window). Memory 256 MB is ample.
- Not built: a write action (comment/label with the diagnosis). Confirmation semantics for `rovo:mcp` write tools are not verified in ../VERIFIED_FACTS.md, and the app is deliberately read-only (single scope `read:jira-work`).

## Judge setup (5 min)
1. Open the install link, install on a Jira site.
2. Consent: the app calls Jira as the invoking user. The first time a user connects from an external MCP client, they must authorize in the browser; if a tool answers "no access", open the connected-apps list (Atlassian Administration > Apps > Connected apps, and the user's own Atlassian account > Connected apps) and confirm Flow Doctor has consent for that user. Admins may also need to enable the tools.
   Atlassian Administration > Apps > Sites > your site > Connected apps > Flow Doctor > enable tools (rovo:mcp is Preview and needs admin opt-in).
3. `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`, run `/mcp`, authorize, ask "what is stuck in DEMO?".
4. No MCP client? Jira project > Flow health shows the same data (the onboarding card there prints the exact MCP command with this app's UUID). A new project has no history: stuck lists and forecasts stay empty until issues age and get resolved; set the threshold to 0 days, or load history with the CSV plan in DEMO_SCRIPT.md.

## Dev
`npm install && npm test` (tests incl. the emitted search URL, pagination, blocker traversal, changelog fixtures for cycle time, flow efficiency, aging, deterministic forecast, and manifest-to-handler consistency); `node scripts/validate-manifest.mjs`; `node scripts/seed-demo.mjs --dry-run`; deploy steps in ../HANDOFF.md.

## Try these prompts (judges)
1. "Give me a health check of <PROJECT> and tell me what to unblock first." (project-health: ranked root blockers)
2. "Why is <KEY> not shipping?" (trace-blockers: chain, root blocker, cycle/restricted flags)
3. "List everything stuck, threshold 0 days." (find-stuck-issues; says total vs returned)
4. "How fast does <PROJECT> move and when will the open work be done?" (flow-metrics, forecast-delivery; needs resolved issues with history, otherwise it says so)
Issues whose status history is missing are flagged as estimated, never counted as real days stuck.
