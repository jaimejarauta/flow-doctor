# Devpost text: Flow Doctor

Category: Apps for Software Teams. Bonus: Best app with Atlassian MCP.

## Tagline
Ask what to unblock today and get three named actions from your Jira data.

## Inspiration
Our stand-ups kept ending in the same question: of the three tickets marked blocked, which one do we clear first? Jira shows each ticket. It doesn't show that two of them wait on the same security review, that the review has no assignee, and that it has sat untouched for 20 days. Dashboards gave us counts of blocked issues, not the one ticket to clear first.

## What it does
Six read-only tools on the Atlassian MCP server, usable from Rovo or any MCP client, plus a Jira project page.

- `project-health` returns up to three actions for today. Each has an owner, a reason and the issues it blocks, for example "Ask Ana to clear D-6. Blocks 2 issues (D-4, D-5); To Do for 19d." It also gives root blockers ranked by issues blocked, stuck issues, duplicate suspects, and a 0-100 score with a breakdown of what cost the points.
- `trace-blockers` follows "is blocked by" links from one issue and returns the tree, the unresolved root blockers with owner and idle days, and flags dependency loops.
- `find-stuck-issues` lists open issues idle in their status for N days, computed from the changelog.
- `find-similar-issues` scores likely duplicates from the last 90 days.
- `flow-metrics` rebuilds status timelines from changelogs: cycle-time percentiles, flow efficiency, time per status, and aging work in progress.
- `forecast-delivery` runs a seeded Monte Carlo over 12 weeks of throughput and gives dates at 50, 85 and 95% confidence.

The **Flow health** project page shows the same data in two tabs, for people who don't use an agent.

## How we built it
A Forge app with `rovo:mcp`, `action`, `function` and `jira:projectPage` (UI Kit) modules, one scope (`read:jira-work`), and calls made as the invoking user. Logic is split by purpose: `core.js` (cycle-safe blocker walk, scoring, similarity), `flow.js` (timelines, statistics, forecast), `service.js` (Jira REST). The first two have no Forge imports and are covered by 37 offline tests, including one that fails if a tool in the manifest lacks an action, a function or a handler, or if `skill.md` names a tool that doesn't exist.

The blocker walk and the ranking run inside the Forge function, so the model gets a short answer instead of raw issues. A root blocker is an unresolved issue with nothing open behind it. We rank roots by open issues behind them, break ties by idle time, and attach the owner. The agent reports one name and one key.

## Meeting the technical requirement
Forge manifest with `rovo:mcp`, `action`, `function` and `jira:projectPage` modules. It reads Jira through REST v3 (`/search/jql`, `/issue`) and exposes the tools at `mcp.atlassian.com/forge/<app-id>`. `app.rovo` metadata is included for the 2027-01-05 requirement.

## Bonus: Best app with Atlassian MCP
The six tools are the product; the project page is a second client of the same functions. `flow-doctor/skill.md` is an open-source skill for other agents. It maps questions to tools, gives four playbooks (stand-up, blocker root cause, delivery confidence, duplicates) and lists the flags an agent must relay: `truncated`, `partial`, `restricted`, `estimated`. Each tool description starts with "Use when" so an agent picks the right one. Each tool maps to one team question, and a test checks that every manifest description starts that way. Everything runs as the caller, so an agent can't see more than its user can.

## Challenges
`rovo:mcp` is in preview, so each site's admin must enable the tools. We wrote the setup into the README and the panel's empty state. REST-created demo issues can't be backdated, so the demo project builds real history with a daily script that moves a few issues one status at a time. Early on, an issue with no changelog was reported as "28 days stuck". It now shows an unknown age and is left out of cycle-time statistics. Lists are capped and say so, and searches stop at 500 issues and say that too.

## Accomplishments
Turning a dependency graph into named next actions that anyone can check in Jira. Data gaps are reported (excluded counts, partial flags, unknown ages) instead of estimated. One read-only scope, and tests that run without a Jira site.

## What we learned
Agents do better with tools shaped like questions than with thin API wrappers. Running as the caller makes it safe to hand an MCP server to a whole team.

## What's next
Write actions behind confirmation (assign an owner, link duplicates). Stale pull requests from Bitbucket as another blocker signal. A per-site setting for which statuses count as waiting.
