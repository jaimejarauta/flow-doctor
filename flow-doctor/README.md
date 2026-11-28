# Flow Doctor
"Stand-up in one prompt." A Forge app that exposes Jira delivery-flow analysis as four MCP tools (`rovo:mcp`) plus a Jira project page, so AI assistant, Cursor, Rovo agents and humans all get the same answers.

| Tool | Answers |
|---|---|
| `find-stuck-issues(projectKey, days?)` | Which open issues sat in their current status >= N days (from the changelog), oldest first, with a nudge |
| `trace-blockers(issueKey)` | Full "is blocked by" tree, unresolved root blockers, dependency-cycle flag |
| `find-similar-issues(issueKey)` | Likely duplicates from the last 90 days, scored 0-1 |
| `project-health(projectKey, days?)` | Flow score 0-100, stuck list, root blockers ranked by issues blocked, duplicate suspects |

The same `project-health` logic renders in Jira: project > **Flow health** (UI Kit, threshold selector).

## Design
- `src/core.js`: pure logic (changelog age, cycle-safe/depth-limited graph walk, Jaccard similarity, health score). No Forge imports, unit-tested offline.
- `src/service.js`: Jira REST glue, runs `asUser` (caller's permissions apply), project/issue keys validated before entering JQL.
- Read-only: single scope `read:jira-work`. `app.rovo` metadata included (required for `rovo:mcp` from 2027-01-05).
- `skill.md`: drop-in skill for third-party agents (playbooks: what to unblock today, why X is late, triage).

## Judge setup (5 min)
1. Open the install link, install on a Jira site.
2. Atlassian Administration > Apps > Sites > your site > Connected apps > Flow Doctor > enable tools (rovo:mcp is Preview and needs admin opt-in).
3. `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/<APP_UUID>`, run `/mcp`, authorize, ask "what is stuck in DEMO?".
4. No MCP client? Jira project > Flow health shows the same data. New projects have no history: set threshold to 0 days.

## Dev
`npm install && npm test` (8 tests incl. manifest-to-handler consistency); `node scripts/validate-manifest.mjs`; `node scripts/seed-demo.mjs --dry-run`; deploy steps in ../HANDOFF.md.
