# Flow Doctor
"Stand-up in one prompt." A Forge app that exposes Jira delivery-flow analysis as six MCP tools (`rovo:mcp`) plus a Jira project page, so AI assistant, Cursor, Rovo agents and humans all get the same answers.

| Tool | Answers |
|---|---|
| `find-stuck-issues(projectKey, days?)` | Which open issues sat in their current status >= N days (from the changelog), oldest first, with a nudge |
| `trace-blockers(issueKey)` | Full "is blocked by" tree, unresolved root blockers, dependency-cycle flag |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0-1 |
| `project-health(projectKey, days?)` | Flow score 0-100, stuck list, root blockers ranked by issues blocked, duplicate suspects |
| `flow-metrics(projectKey)` | Cycle-time p50/p70/p85/p95 and flow efficiency rebuilt from resolved issues' changelogs, time share per status (bottleneck), aging-WIP alerts (open issues older than historical p50 = watch, p85 = overdue) |
| `forecast-delivery(projectKey, remaining?)` | Monte Carlo (10,000 bootstrap runs over 12 weeks of throughput, seeded so results are reproducible): dates at 50/85/95% confidence for the remaining issues |

The same `project-health` logic renders in Jira: project > **Flow health** (UI Kit, threshold selector).

## Design
- `src/core.js`: pure logic (changelog age, cycle-safe/depth-limited graph walk, Jaccard similarity, health score). No Forge imports, unit-tested offline.
- `src/service.js`: Jira REST glue, runs `asUser` (caller's permissions apply), project/issue keys validated before entering JQL.
- Read-only: single scope `read:jira-work`. `app.rovo` metadata included (required for `rovo:mcp` from 2027-01-05).
- `skill.md`: drop-in skill for third-party agents (playbooks: what to unblock today, why X is late, triage).

## Analytics depth (`src/flow.js`)
- Status timelines are reconstructed from changelog history; work start = first transition out of the initial status. Waiting statuses (names matching blocked/wait/hold/backlog/to do/pending/review/queue) count against flow efficiency (documented heuristic).
- Forecast resamples weekly throughput with replacement until the backlog is exhausted (capped at 104 weeks, flagged `capped`); it refuses to forecast with zero history.
- Runtime limits: per call at most 2 Jira searches of 100 issues each (84-day resolved window, so very large projects are sampled, not exhaustive); the simulation is ~10 ms CPU, far under Forge's function timeout (check the current limit in the Forge docs before raising trials/window). Memory 256 MB is ample.
- Not built: a write action (comment/label with the diagnosis). Confirmation semantics for `rovo:mcp` write tools are not verified in ../VERIFIED_FACTS.md, and the app is deliberately read-only (single scope `read:jira-work`).

## Judge setup (5 min)
1. Open the install link, install on a Jira site.
2. Atlassian Administration > Apps > Sites > your site > Connected apps > Flow Doctor > enable tools (rovo:mcp is Preview and needs admin opt-in).
3. `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/<APP_UUID>`, run `/mcp`, authorize, ask "what is stuck in DEMO?".
4. No MCP client? Jira project > Flow health shows the same data. New projects have no history: set threshold to 0 days.

## Dev
`npm install && npm test` (14 tests incl. changelog fixtures for cycle time, flow efficiency, aging, deterministic forecast, and manifest-to-handler consistency); `node scripts/validate-manifest.mjs`; `node scripts/seed-demo.mjs --dry-run`; deploy steps in ../HANDOFF.md.
